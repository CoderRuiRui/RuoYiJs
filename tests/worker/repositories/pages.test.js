import { beforeAll, describe, expect, it } from 'vitest';
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { migrate } from '../../../workers/sqlite/schema.js';
import { migrations } from '../../../workers/sqlite/migrations/index.js';
import { pageSave, pageResolve, pageDelete } from '../../../workers/sqlite/repositories/pages.js';

let sqlite3;
let db;

beforeAll(async () => {
  sqlite3 = await sqlite3InitModule();
  db = new sqlite3.oo1.DB(':memory:');
  migrate(db, migrations);
});

describe('dynamic pages', () => {
  it('saves, resolves and deletes a declarative CRUD page', () => {
    const saved = pageSave(db, { page_key: 'dynamic/test', title: '动态测试', page_type: 'crud', permission: 'system:user:list', definition_json: JSON.stringify({ table: 'sys_user', columns: ['user_id', 'login_name'], primaryKeys: ['user_id'] }) });
    expect(pageResolve(db, { pageKey: 'dynamic/test' })).toMatchObject({ page_id: saved.id, title: '动态测试', page_type: 'crud' });
    pageDelete(db, { page_id: saved.id });
    expect(pageResolve(db, { pageKey: 'dynamic/test' })).toBeNull();
  });
});
