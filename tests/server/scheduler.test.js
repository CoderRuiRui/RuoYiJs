import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseRuntime } from '../../workers/sqlite/runtime.js';
import { openServerDatabase } from '../../server/db/open-database.js';
import { loadMigrations, loadSeeds } from '../../server/db/sql-loader.js';
import { EventHub } from '../../server/services/events.js';
import { createScheduler } from '../../server/services/scheduler.js';

const dirs = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe('server scheduler', () => {
  it('executes due jobs and samples metrics without a browser', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ruoyi-scheduler-'));
    dirs.push(dir);
    const store = openServerDatabase({ file: path.join(dir, 'admin.sqlite'), lockFile: path.join(dir, 'admin.sqlite.lock') });
    const runtime = new DatabaseRuntime(null, { db: store.db, storage: 'server-file', postMessage: () => {} });
    await runtime.initialize({ migrations: loadMigrations(), seeds: loadSeeds(), adminPassword: 'admin123' });
    const scheduler = createScheduler(runtime, new EventHub());
    try {
      store.db.prepare("INSERT INTO sys_job(job_name, invoke_target, status, next_run_at) VALUES (?, ?, '0', ?)")
        .bind(['server.scheduler.test', 'db.check', new Date(Date.now() - 1000).toISOString()]).stepFinalize();
      await new Promise((resolve) => setTimeout(resolve, 5500));
      const log = store.db.selectValue("SELECT COUNT(*) FROM sys_job_log WHERE job_name = 'server.scheduler.test'");
      const snapshots = store.db.selectValue('SELECT COUNT(*) FROM app_metric_snapshot');
      expect(log).toBe(1);
      expect(snapshots).toBeGreaterThan(0);
      expect(scheduler.status().enabled).toBe(true);
      scheduler.pause();
      expect(store.db.selectValue("SELECT value FROM app_meta WHERE key = 'scheduler_enabled'")).toBe('0');
      scheduler.resume();
      expect(store.db.selectValue("SELECT value FROM app_meta WHERE key = 'scheduler_enabled'")).toBe('1');
    } finally {
      scheduler.stop();
      store.close();
    }
  }, 15000);
});
