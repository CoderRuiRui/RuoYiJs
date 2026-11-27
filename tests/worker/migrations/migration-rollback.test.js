import { beforeAll, describe, expect, it } from 'vitest';
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { migrations } from '../../../workers/sqlite/migrations/index.js';
import { migrate } from '../../../workers/sqlite/schema.js';

let sqlite3;

beforeAll(async () => {
  sqlite3 = await sqlite3InitModule();
});

describe('migration rollback', () => {
  it('rolls back the whole pending batch when a later migration fails', () => {
    const db = new sqlite3.oo1.DB(':memory:');
    try {
      db.exec(migrations[0].sql);
      db.exec("INSERT INTO app_meta(key, value) VALUES ('schema_version', '1')");
      db.exec("INSERT INTO app_meta(key, value) VALUES ('seed_version', '0')");
      db.exec("INSERT INTO schema_migrations(version, name) VALUES (1, 'initial')");
      db.exec("INSERT INTO sys_menu(menu_id, menu_name, parent_id, menu_type) VALUES (1, '测试菜单', 0, 'M')");
      db.exec('ALTER TABLE sys_user ADD COLUMN avatar_attachment_id INTEGER');

      expect(() => migrate(db, migrations)).toThrow();
      expect(db.selectValue("SELECT value FROM app_meta WHERE key = 'schema_version'")).toBe('1');
      expect(db.selectValue('SELECT menu_type FROM sys_menu WHERE menu_id = 1')).toBe('M');
      expect(db.selectValues('SELECT version FROM schema_migrations ORDER BY version')).toEqual([1]);
    } finally {
      db.close();
    }
  });
});
