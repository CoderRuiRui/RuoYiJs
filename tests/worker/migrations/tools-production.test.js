import { beforeAll, describe, expect, it } from 'vitest';
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { migrations } from '../../../workers/sqlite/migrations/index.js';
import { migrate } from '../../../workers/sqlite/schema.js';

let sqlite3;

beforeAll(async () => {
  sqlite3 = await sqlite3InitModule();
});

describe('tools production migration', () => {
  it('creates schema v10 tables and removes the form center menu', () => {
    const db = new sqlite3.oo1.DB(':memory:');
    try {
      expect(migrate(db, migrations).schemaVersion).toBe(10);
      const tables = db.selectValues("SELECT name FROM sqlite_master WHERE type = 'table'");
      expect(tables).toEqual(expect.arrayContaining(['app_form_definition', 'app_form_version', 'app_form_submission']));
      const columns = db.selectObjects('PRAGMA table_info(app_form_definition)').map((column) => column.name);
      expect(columns).toEqual(expect.arrayContaining(['description', 'settings_json', 'published_version', 'published_at', 'del_flag']));
      expect(db.selectValue("SELECT COUNT(*) FROM sys_menu WHERE menu_id = 26")).toBe(1);
      expect(db.selectValue("SELECT COUNT(*) FROM sys_menu WHERE menu_id = 25")).toBe(0);
      expect(db.selectValue("SELECT COUNT(*) FROM sys_menu WHERE menu_id = 28 AND menu_type = 'F' AND visible = '1'")).toBe(1);
      expect(db.selectValue("SELECT COUNT(*) FROM sys_role_menu WHERE role_id = 2 AND menu_id = 28")).toBe(0);
    } finally { db.close(); }
  });

  it('marks existing normal forms as published', () => {
    const db = new sqlite3.oo1.DB(':memory:');
    try {
      for (const migration of migrations.filter((item) => item.version <= 7)) db.exec(migration.sql);
      db.exec("INSERT INTO app_meta(key, value) VALUES ('schema_version', '7') ON CONFLICT(key) DO UPDATE SET value = '7'");
      for (const migration of migrations.filter((item) => item.version <= 7)) {
        db.prepare('INSERT OR IGNORE INTO schema_migrations(version, name) VALUES (?, ?)').bind([migration.version, migration.name]).stepFinalize();
      }
      db.exec(`INSERT INTO sys_role(role_id, role_name, role_key, role_sort, data_scope, status, del_flag)
        VALUES (1, '管理员', 'admin', 1, '1', '0', '0'), (2, '普通', 'common', 2, '3', '0', '0')`);
      db.exec(`INSERT INTO app_form_definition(form_id, form_name, form_key, definition_json, definition_version, status)
        VALUES (1, '旧表单', 'old.form', '{"fields":[{"name":"title","label":"标题","type":"text"}]}', 1, '0')`);
      migrate(db, migrations);
      expect(db.selectValue('SELECT published_version FROM app_form_definition WHERE form_id = 1')).toBe(1);
      expect(db.selectValue("SELECT COUNT(*) FROM sys_role_menu WHERE role_id = 2 AND menu_id = 25")).toBe(0);
      expect(db.selectValue("SELECT COUNT(*) FROM sys_role_menu WHERE role_id = 2 AND menu_id = 28")).toBe(1);
    } finally { db.close(); }
  });
});
