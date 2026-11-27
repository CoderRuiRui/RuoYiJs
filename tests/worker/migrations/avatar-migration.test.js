import { beforeAll, describe, expect, it } from 'vitest';
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { migrations } from '../../../workers/sqlite/migrations/index.js';
import { migrate } from '../../../workers/sqlite/schema.js';

let sqlite3;

beforeAll(async () => {
  sqlite3 = await sqlite3InitModule();
});

describe('avatar schema migration', () => {
  it('creates schema v9 without the attachment table or column', () => {
    const db = new sqlite3.oo1.DB(':memory:');
    try {
      const result = migrate(db, migrations);
      expect(result.schemaVersion).toBe(10);
      const columns = db.selectObjects('PRAGMA table_info(sys_user)').map((column) => column.name);
      expect(columns).not.toContain('avatar_attachment_id');
      expect(Number(db.selectValue("SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'app_attachment'"))).toBe(0);
    } finally {
      db.close();
    }
  });

  it('drops legacy avatar data and normalizes invalid keys', () => {
    const db = new sqlite3.oo1.DB(':memory:');
    try {
      db.exec(`
        CREATE TABLE app_attachment(attachment_id INTEGER PRIMARY KEY, data BLOB);
        CREATE TABLE sys_user(
          user_id INTEGER PRIMARY KEY,
          avatar TEXT NOT NULL DEFAULT '',
          avatar_attachment_id INTEGER REFERENCES app_attachment(attachment_id)
        );
        CREATE INDEX idx_sys_user_avatar ON sys_user(avatar_attachment_id);
        INSERT INTO app_attachment(attachment_id, data) VALUES (1, x'89504e47');
        INSERT INTO sys_user(user_id, avatar, avatar_attachment_id) VALUES (1, 'legacy.png', 1);
        INSERT INTO sys_user(user_id, avatar, avatar_attachment_id) VALUES (2, 'avatar-07', NULL);
      `);
      const migration = migrations.find((item) => item.version === 7);
      db.transaction('IMMEDIATE', () => db.exec(migration.sql));
      expect(db.selectValue('SELECT avatar FROM sys_user WHERE user_id = 1')).toBe('avatar-01');
      expect(db.selectValue('SELECT avatar FROM sys_user WHERE user_id = 2')).toBe('avatar-07');
      expect(Number(db.selectValue("SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'app_attachment'"))).toBe(0);
      expect(db.selectObjects('PRAGMA table_info(sys_user)').map((column) => column.name)).not.toContain('avatar_attachment_id');
    } finally {
      db.close();
    }
  });
});