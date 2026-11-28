import { Worker } from 'node:worker_threads';
import fs from 'node:fs';
import { DatabaseRuntime } from '../../workers/sqlite/runtime.js';
import { assertSqlAllowed } from '../../workers/sqlite/sql-console.js';
import { runRegisteredStatement } from '../../workers/sqlite/tx-registry.js';
import { NodeSqliteAdapter } from '../db/node-sqlite-adapter.js';
import { openServerDatabase, readDatabaseFile } from '../db/open-database.js';
import { loadMigrations, loadSeeds } from '../db/sql-loader.js';
import { config } from '../config.js';

function removeSidecars(file) {
  fs.rmSync(`${file}-wal`, { force: true });
  fs.rmSync(`${file}-shm`, { force: true });
}

function reopen(runtime) {
  const db = new NodeSqliteAdapter(runtime.store.file);
  runtime.store.db = db;
  runtime.db = db;
  return runtime.initialize({
    migrations: runtime.migrations,
    seeds: runtime.seeds,
    adminPassword: config.adminPassword
  });
}

function runSqlWorker(runtime, params) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('../workers/sql-console.worker.js', import.meta.url), { workerData: params });
    const timer = setTimeout(() => {
      worker.terminate();
      reject(new Error(`SQL 执行超时（${params.maxMs}ms）`));
    }, params.maxMs + 250);
    worker.once('message', (message) => {
      clearTimeout(timer);
      worker.terminate();
      if (message.error) reject(new Error(message.error));
      else resolve(message);
    });
    worker.once('error', (error) => {
      clearTimeout(timer);
      worker.terminate();
      reject(error);
    });
  });
}

export async function createServerRuntime(postMessage = () => {}) {
  const store = openServerDatabase({ file: config.databaseFile, lockFile: config.lockFile });
  const runtime = new DatabaseRuntime(null, { postMessage, db: store.db, storage: 'server-file' });
  runtime.store = store;
  runtime.migrations = loadMigrations();
  runtime.seeds = loadSeeds();
  runtime.onChanged = (change) => postMessage({ type: 'db.changed', payload: change });

  runtime.exportServerDatabase = async () => readDatabaseFile(store);
  runtime.importServerDatabase = async (bytes, token) => {
    if (runtime.inTransaction) throw new Error('事务中不能导入');
    runtime.postEvent('db.import.progress', { stage: 'backup', progress: 0.1 });
    const backup = await runtime.exportServerDatabase();
    runtime.ready = false;
    runtime.db.close();
    removeSidecars(store.file);
    fs.rmSync(store.file, { force: true });
    const temp = `${store.file}.import-${Date.now()}`;
    try {
      fs.writeFileSync(temp, bytes);
      fs.copyFileSync(temp, store.file);
      runtime.postEvent('db.import.progress', { stage: 'reopen', progress: 0.5 });
      const migrated = await reopen(runtime);
      runtime.postEvent('db.import.progress', { stage: 'done', progress: 1 });
      runtime.revision += 1;
      runtime.onChanged?.({ revision: runtime.revision, operation: 'db.import', entity: 'database', at: new Date().toISOString() });
      return migrated;
    } catch (error) {
      runtime.db?.close();
      removeSidecars(store.file);
      fs.writeFileSync(store.file, backup);
      await reopen(runtime);
      throw error;
    } finally {
      fs.rmSync(temp, { force: true });
      runtime.cancelImport = false;
    }
  };

  runtime.runServerSql = async (params, token) => {
    const context = await runtime.resolveContext(token);
    const sql = String(params.sql || '').trim();
    if (!sql) throw new Error('SQL 不能为空');
    const mode = params.mode === 'write' ? 'write' : 'read';
    assertSqlAllowed(sql, mode);
    const firstKeyword = sql.split(/\s+/, 1)[0].toUpperCase();
    const readOnly = ['SELECT', 'WITH', 'EXPLAIN', 'PRAGMA'].includes(firstKeyword);
    const maxMs = Math.max(50, Math.min(30000, Number(params.maxMs) || 5000));
    const startedAt = performance.now();
    const result = await runSqlWorker(runtime, {
      file: store.file,
      sql,
      params: params.params || [],
      mode,
      readOnly,
      maxMs
    });
    const maxRows = Math.max(1, Math.min(5000, Number(params.maxRows) || 500));
    const allRows = result.rows || [];
    const rows = allRows.slice(0, maxRows);
    const truncated = allRows.length > maxRows;
    runRegisteredStatement(runtime.db, 'audit.record', {
      module: 'sql-console',
      action: mode,
      operator: context.operator,
      params: { keyword: firstKeyword, rowCount: rows.length, truncated },
      summary: `SQL ${mode} ${firstKeyword}`
    });
    return {
      columns: rows[0] ? Object.keys(rows[0]) : [],
      rows,
      changes: Number(result.changes || 0),
      durationMs: performance.now() - startedAt,
      truncated
    };
  };

  runtime.resetForTest = async () => {
    runtime.ready = false;
    store.db.close();
    for (const suffix of ['', '-wal', '-shm']) fs.rmSync(`${store.file}${suffix}`, { force: true });
    store.db = new NodeSqliteAdapter(store.file);
    runtime.db = store.db;
    await runtime.initialize({ migrations: runtime.migrations, seeds: runtime.seeds, adminPassword: config.adminPassword });
  };

  await runtime.initialize({ migrations: runtime.migrations, seeds: runtime.seeds, adminPassword: config.adminPassword });
  return runtime;
}
