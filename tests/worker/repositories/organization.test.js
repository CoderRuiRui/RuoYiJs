import { beforeAll, describe, expect, it } from 'vitest';
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { migrate, seed } from '../../../workers/sqlite/schema.js';
import { migrations } from '../../../workers/sqlite/migrations/index.js';
import { seeds } from '../../../workers/sqlite/seeds/index.js';
import { userSave, userDelete, userStatus, deptSave, userAvatarSelect } from '../../../workers/sqlite/repositories/organization.js';
import { login } from '../../../workers/sqlite/repositories/auth.js';
import { menuSave } from '../../../workers/sqlite/repositories/permissions.js';

let sqlite3;
let db;

beforeAll(async () => {
  sqlite3 = await sqlite3InitModule();
  db = new sqlite3.oo1.DB(':memory:');
  migrate(db, migrations);
  await seed(db, seeds);
});

describe('organization data integrity', () => {
  it('preserves role and post relations when profile save omits them', () => {
    const beforeRoles = db.selectValues('SELECT role_id FROM sys_user_role WHERE user_id = 1 ORDER BY role_id');
    const beforePosts = db.selectValues('SELECT post_id FROM sys_user_post WHERE user_id = 1 ORDER BY post_id');
    userSave(db, { userId: 1, login_name: 'admin', user_name: '管理员', email: 'admin@example.com', phonenumber: '13800000000', sex: '1', status: '0', remark: '更新' });
    expect(db.selectValues('SELECT role_id FROM sys_user_role WHERE user_id = 1 ORDER BY role_id')).toEqual(beforeRoles);
    expect(db.selectValues('SELECT post_id FROM sys_user_post WHERE user_id = 1 ORDER BY post_id')).toEqual(beforePosts);
  });

  it('protects the last active administrator', () => {
    expect(() => userDelete(db, { userId: 1 })).toThrow('最后一个可用管理员');
    expect(() => userStatus(db, { userId: 1, status: '1' })).toThrow('最后一个可用管理员');
  });

  it('returns a normalized user contract on login', async () => {
    const session = await login(db, { loginName: 'admin', password: 'admin123' });
    expect(session.user).toMatchObject({ userId: 1, loginName: 'admin', userName: '管理员', avatar: 'avatar-01' });
  });

  it('selects an avatar only for the current session user', () => {
    userAvatarSelect(db, { avatar: 'avatar-07', userId: 2, context: { userId: 1 }, operator: 'admin' });
    expect(db.selectValue('SELECT avatar FROM sys_user WHERE user_id = 1')).toBe('avatar-07');
    expect(db.selectValue('SELECT avatar FROM sys_user WHERE user_id = 2')).not.toBe('avatar-07');
    expect(() => userAvatarSelect(db, { avatar: 'avatar-99', context: { userId: 1 } })).toThrow('未知头像');
  });

  it('rejects moving a department under its descendant', () => {
    expect(() => deptSave(db, { dept_id: 100, parent_id: 103, dept_name: '若依科技', order_num: 0, status: '0' })).toThrow('后代');
  });

  it('rejects moving a menu under its descendant', () => {
    expect(() => menuSave(db, { menuId: 2, parent_id: 3, menu_name: '系统管理', order_num: 2, url: '#', menu_type: 'M', visible: '0' })).toThrow('后代');
  });

  it('updates descendant ancestors after a valid move', () => {
    deptSave(db, { dept_id: 101, parent_id: 102, dept_name: '深圳总公司', order_num: 1, status: '0' });
    expect(db.selectValue('SELECT ancestors FROM sys_dept WHERE dept_id = 101')).toBe('0,100,102');
    expect(db.selectValue('SELECT ancestors FROM sys_dept WHERE dept_id = 103')).toBe('0,100,102,101');
    deptSave(db, { dept_id: 101, parent_id: 100, dept_name: '深圳总公司', order_num: 1, status: '0' });
  });
});
