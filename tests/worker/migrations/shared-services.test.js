import { beforeAll, describe, expect, it } from 'vitest';
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { migrations } from '../../../workers/sqlite/migrations/index.js';
import { migrate } from '../../../workers/sqlite/schema.js';

let sqlite3;

beforeAll(async () => {
  sqlite3 = await sqlite3InitModule();
});

describe('shared services migration', () => {
  it('creates schema v9 service tables and menus', () => {
    const db = new sqlite3.oo1.DB(':memory:');
    try {
      expect(migrate(db, migrations).schemaVersion).toBe(10);
      const tables = db.selectValues("SELECT name FROM sqlite_master WHERE type = 'table'");
      expect(tables).toEqual(expect.arrayContaining([
        'app_page_definition', 'app_metric_snapshot', 'app_alert_rule', 'app_alert_event', 'app_form_attachment'
      ]));
      const formColumns = db.selectObjects('PRAGMA table_info(app_form_definition)').map((column) => column.name);
      expect(formColumns).toEqual(expect.arrayContaining(['target_table', 'field_mapping_json', 'target_key_mapping_json', 'submit_mode']));
      const jobColumns = db.selectObjects('PRAGMA table_info(sys_job)').map((column) => column.name);
      expect(jobColumns).toEqual(expect.arrayContaining(['next_run_at', 'last_run_at', 'last_status', 'last_message']));
      expect(db.selectValue("SELECT COUNT(*) FROM sys_menu WHERE menu_id = 27")).toBe(1);
      expect(db.selectValue("SELECT COUNT(*) FROM sys_menu WHERE menu_id = 25")).toBe(0);
      expect(db.selectValue("SELECT COUNT(*) FROM sys_menu WHERE menu_id = 28 AND menu_type = 'F' AND visible = '1'")).toBe(1);
    } finally { db.close(); }
  });
});
