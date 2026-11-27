import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseRuntime } from '../../workers/sqlite/runtime.js';
import { openServerDatabase, readDatabaseFile } from '../../server/db/open-database.js';
import { loadMigrations, loadSeeds } from '../../server/db/sql-loader.js';

const dirs = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

function tempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ruoyi-server-'));
  dirs.push(dir);
  return dir;
}

async function runtimeFixture() {
  const dir = tempDir();
  const store = openServerDatabase({ file: path.join(dir, 'admin.sqlite'), lockFile: path.join(dir, 'admin.sqlite.lock') });
  const runtime = new DatabaseRuntime(null, { db: store.db, storage: 'server-file', postMessage: () => {} });
  await runtime.initialize({ migrations: loadMigrations(), seeds: loadSeeds(), adminPassword: 'admin123' });
  return { dir, store, runtime };
}

describe('node:sqlite server adapter', () => {
  it('runs migrations, login, queries and transactions', async () => {
    const { store, runtime } = await runtimeFixture();
    try {
      const session = await runtime.authLogin({ loginName: 'admin', password: 'admin123' });
      expect(session.user.loginName).toBe('admin');
      const result = await runtime.transact({ operation: 'user.save', entity: 'user', statements: [{ statementId: 'user.save', params: { login_name: 'server.test', user_name: '服务端测试', password: 'testpass123', status: '0' } }] }, session.token);
      expect(result.statementResults[0].id).toBeGreaterThan(0);
      const list = await runtime.query('user.list', { page: 1, pageSize: 10, loginName: 'server.test' }, session.token);
      expect(list.rows[0].login_name).toBe('server.test');
      expect(readDatabaseFile(store).length).toBeGreaterThan(16);
    } finally {
      store.close();
    }
  });

  it('rolls back failed transactions and preserves BLOB values', async () => {
    const { store } = await runtimeFixture();
    try {
      store.db.exec('CREATE TABLE blob_test(id INTEGER PRIMARY KEY, data BLOB)');
      const bytes = Uint8Array.from([1, 2, 3, 255]);
      store.db.prepare('INSERT INTO blob_test(data) VALUES (?)').bind([bytes]).stepFinalize();
      expect(store.db.selectValue('SELECT data FROM blob_test')).toEqual(bytes);
      expect(() => store.db.transaction('IMMEDIATE', () => {
        store.db.prepare('INSERT INTO blob_test(data) VALUES (?)').bind([Uint8Array.from([9])]).stepFinalize();
        throw new Error('rollback');
      })).toThrow('rollback');
      expect(store.db.selectValue('SELECT COUNT(*) FROM blob_test')).toBe(1);
    } finally {
      store.close();
    }
  });
});
