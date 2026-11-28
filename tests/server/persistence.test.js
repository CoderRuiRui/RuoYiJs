import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseRuntime } from '../../workers/sqlite/runtime.js';
import { openServerDatabase } from '../../server/db/open-database.js';
import { loadMigrations, loadSeeds } from '../../server/db/sql-loader.js';

const dirs = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe('server persistence', () => {
  it('keeps data and sessions after restart and prevents a second owner', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ruoyi-persistence-'));
    dirs.push(dir);
    const file = path.join(dir, 'admin.sqlite');
    const lockFile = path.join(dir, 'admin.sqlite.lock');
    const migrations = loadMigrations();
    const seeds = loadSeeds();
    const first = openServerDatabase({ file, lockFile });
    const runtime = new DatabaseRuntime(null, { db: first.db, storage: 'server-file', postMessage: () => {} });
    await runtime.initialize({ migrations, seeds, adminPassword: 'admin123' });
    const session = await runtime.authLogin({ loginName: 'admin', password: 'admin123' });
    await runtime.transact({ statements: [{ statementId: 'config.save', params: { config_name: '持久化', config_key: 'persist.test', config_value: 'ok', config_type: 'Y' } }] }, session.token);
    expect(() => openServerDatabase({ file, lockFile })).toThrow(/占用/);
    first.close();

    const second = openServerDatabase({ file, lockFile });
    try {
      const reopened = new DatabaseRuntime(null, { db: second.db, storage: 'server-file', postMessage: () => {} });
      await reopened.initialize({ migrations, seeds, adminPassword: 'admin123' });
      const config = await reopened.query('config.byKey', { configKey: 'persist.test' }, session.token);
      const validated = await reopened.authValidate({ token: session.token });
      expect(config.config_value).toBe('ok');
      expect(validated.valid).toBe(true);
    } finally {
      second.close();
    }
  });
});
