import { expect, test } from 'playwright/test';

test.setTimeout(60000);

async function login(page) {
  await page.goto('/');
  await page.getByRole('button', { name: '登录' }).click();
  await expect(page.getByRole('heading', { name: '工作台', exact: true })).toBeVisible();
}

test('FT-033/034/035/039 角色 CRUD、授权事务与权限版本', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const beforeVersion = await db.runSql({ sql: 'SELECT COALESCE(MAX(permissions_version), 0) AS v FROM app_session', mode: 'read', params: [] });
    const created = await db.transact({ statements: [{ statementId: 'role.save', params: { role_name: '全量角色', role_key: 'full.role', role_sort: 88, data_scope: '1', status: '0', remark: '' } }] });
    const roleId = created.lastInsertRowId;
    await db.transact({ statements: [{ statementId: 'role.save', params: { role_id: roleId, role_name: '全量角色', role_key: 'full.role', role_sort: 88, data_scope: '1', status: '1' } }] });
    const disabled = await db.query('role.detail', { roleId });
    await db.transact({ statements: [{ statementId: 'role.save', params: { role_id: roleId, role_name: '全量角色', role_key: 'full.role', role_sort: 88, data_scope: '1', status: '0' } }] });
    let duplicateRejected = false;
    try { await db.transact({ statements: [{ statementId: 'role.save', params: { role_name: '重复角色', role_key: 'full.role', role_sort: 89, data_scope: '1', status: '0' } }] }); } catch { duplicateRejected = true; }
    await db.transact({ statements: [{ statementId: 'role.auth', params: { roleId, menuIds: [1, 3, 11], deptIds: [103] } }] });
    const detail = await db.query('role.detail', { roleId });
    const afterVersion = await db.runSql({ sql: 'SELECT COALESCE(MAX(permissions_version), 0) AS v FROM app_session', mode: 'read', params: [] });
    await db.transact({ statements: [{ statementId: 'role.delete', params: { roleId } }] });
    const list = await db.query('role.list', { page: 1, pageSize: 100, keyword: 'full.role' });
    return { duplicateRejected, disabledStatus: disabled.status, menuIds: detail.menuIds, deptIds: detail.deptIds, versionIncreased: afterVersion.rows[0].v > beforeVersion.rows[0].v, remaining: list.total };
  });
  expect(result.duplicateRejected).toBe(true);
  expect(result.disabledStatus).toBe('1');
  expect(result.menuIds.sort((a, b) => a - b)).toEqual([1, 3, 11]);
  expect(result.deptIds).toEqual([103]);
  expect(result.versionIncreased).toBe(true);
  expect(result.remaining).toBe(0);
});

test('FT-036/037/038/041/042/043 菜单树、权限、CRUD、防环与删除约束', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const tree = await db.query('menu.tree', { flat: true });
    const permissions = await db.query('permission.current', { userId: 1, permissionsVersion: 1 });
    const parent = await db.transact({ statements: [{ statementId: 'menu.save', params: { menu_name: '全量菜单', parent_id: 2, order_num: 90, url: '#/system/full', menu_type: 'C', visible: '0', perms: 'system:full:list', icon: '' } }] });
    const parentId = parent.lastInsertRowId;
    const child = await db.transact({ statements: [{ statementId: 'menu.save', params: { menu_name: '全量子菜单', parent_id: parentId, order_num: 1, url: '#', menu_type: 'F', visible: '0', perms: 'system:full:add', icon: '' } }] });
    const childId = child.lastInsertRowId;
    let cycleRejected = false;
    try { await db.transact({ statements: [{ statementId: 'menu.save', params: { menuId: parentId, menu_name: '全量菜单', parent_id: childId, order_num: 90, url: '#/system/full', menu_type: 'C', visible: '0' } }] }); } catch (error) { cycleRejected = /后代/.test(error.message); }
    let deleteParentRejected = false;
    try { await db.transact({ statements: [{ statementId: 'menu.delete', params: { menuId: parentId } }] }); } catch (error) { deleteParentRejected = /子菜单/.test(error.message); }
    await db.transact({ statements: [{ statementId: 'menu.delete', params: { menuId: childId } }] });
    await db.transact({ statements: [{ statementId: 'menu.delete', params: { menuId: parentId } }] });
    return { total: tree.total, hasDashboard: tree.rows.some((row) => row.url === '#/dashboard'), hasWildcard: permissions.permissions.includes('*:*:*'), cycleRejected, deleteParentRejected };
  });
  expect(result).toMatchObject({ hasDashboard: true, hasWildcard: true, cycleRejected: true, deleteParentRejected: true });
  expect(result.total).toBeGreaterThan(20);
});

test('FT-044/045/046/047/048 五种数据范围在 SQL 中生效', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const adminToken = sessionStorage.getItem('ruoyi.token');
    const originalRole = await db.query('role.detail', { roleId: 2 });
    const originalDepts = originalRole.deptIds;
    const insertUser = (loginName, deptId, createBy) => db.runSql({
      sql: "INSERT INTO sys_user(login_name, user_name, dept_id, status, create_by, create_time) VALUES (?, ?, ?, '0', ?, CURRENT_TIMESTAMP)",
      mode: 'write',
      params: [loginName, loginName, deptId, createBy]
    });
    await insertUser('scope_self', 104, 'ry');
    await insertUser('scope_other', 103, 'admin');
    await insertUser('scope_dept', 104, 'admin');
    const ry = await db.login({ loginName: 'ry', password: 'admin123' });
    sessionStorage.setItem('ruoyi.token', ry.token);

    const setScope = async (scope) => {
      await db.runSql({ sql: 'UPDATE sys_role SET data_scope = ? WHERE role_id = 2', mode: 'write', params: [scope] });
      if (scope === '2') {
        await db.runSql({ sql: 'DELETE FROM sys_role_dept WHERE role_id = 2', mode: 'write', params: [] });
        await db.runSql({ sql: 'INSERT INTO sys_role_dept(role_id, dept_id) VALUES (2, 103)', mode: 'write', params: [] });
      }
      const list = await db.query('user.list', { page: 1, pageSize: 100 });
      return list.total;
    };

    const all = await setScope('1');
    const custom = await setScope('2');
    const dept = await setScope('3');
    const deptAndChildren = await setScope('4');
    const self = await setScope('5');

    sessionStorage.setItem('ruoyi.token', adminToken);
    await db.runSql({ sql: 'UPDATE sys_role SET data_scope = ? WHERE role_id = 2', mode: 'write', params: [originalRole.data_scope] });
    await db.runSql({ sql: 'DELETE FROM sys_role_dept WHERE role_id = 2', mode: 'write', params: [] });
    for (const deptId of originalDepts) await db.runSql({ sql: 'INSERT OR IGNORE INTO sys_role_dept(role_id, dept_id) VALUES (2, ?)', mode: 'write', params: [deptId] });
    await db.runSql({ sql: "DELETE FROM sys_user WHERE login_name IN ('scope_self','scope_other','scope_dept')", mode: 'write', params: [] });
    return { all, custom, dept, deptAndChildren, self };
  });
  expect(result.all).toBe(5);
  expect(result.custom).toBe(2);
  expect(result.dept).toBe(3);
  expect(result.deptAndChildren).toBe(3);
  expect(result.self).toBe(2);
});

test('FT-049/050/051/052/053/054 字典与参数完整 CRUD', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const type = await db.transact({ statements: [{ statementId: 'dictType.save', params: { dict_name: '全量字典', dict_type: 'full_dict', status: '0' } }] });
    const typeId = type.lastInsertRowId;
    let typeDuplicate = false;
    try { await db.transact({ statements: [{ statementId: 'dictType.save', params: { dict_name: '重复字典', dict_type: 'full_dict', status: '0' } }] }); } catch { typeDuplicate = true; }
    const data = await db.transact({ statements: [{ statementId: 'dictData.save', params: { dict_type: 'full_dict', dict_label: '启用', dict_value: '1', dict_sort: 1, status: '0', is_default: 'Y' } }] });
    const dataId = data.lastInsertRowId;
    let dataDuplicate = false;
    try { await db.transact({ statements: [{ statementId: 'dictData.save', params: { dict_type: 'full_dict', dict_label: '重复', dict_value: '1', dict_sort: 2, status: '0' } }] }); } catch { dataDuplicate = true; }
    const options = await db.query('dictData.options', { dictType: 'full_dict' });
    await db.transact({ statements: [{ statementId: 'dictData.delete', params: { dict_code: dataId } }] });
    await db.transact({ statements: [{ statementId: 'dictType.delete', params: { dict_id: typeId } }] });

    const config = await db.transact({ statements: [{ statementId: 'config.save', params: { config_name: '全量参数', config_key: 'full.config', config_value: '42', config_type: 'Y' } }] });
    const configId = config.lastInsertRowId;
    let configDuplicate = false;
    try { await db.transact({ statements: [{ statementId: 'config.save', params: { config_name: '重复参数', config_key: 'full.config', config_value: '1', config_type: 'Y' } }] }); } catch { configDuplicate = true; }
    const byKey = await db.query('config.byKey', { configKey: 'full.config' });
    await db.transact({ statements: [{ statementId: 'config.delete', params: { config_id: configId } }] });
    return { typeDuplicate, dataDuplicate, optionCount: options.rows.length, configDuplicate, configValue: byKey.config_value };
  });
  expect(result).toEqual({ typeDuplicate: true, dataDuplicate: true, optionCount: 1, configDuplicate: true, configValue: '42' });
});

test('FT-055/056/057/058/059 公告 CRUD、已读、统计与富文本清洗', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const created = await db.transact({ statements: [{ statementId: 'notice.save', params: { notice_title: '全量公告', notice_type: '2', notice_content: '<p>正文</p><script>alert(1)</script>', status: '0' } }] });
    const noticeId = created.lastInsertRowId;
    await db.transact({ statements: [{ statementId: 'notice.read', params: { userId: 1, noticeId } }] });
    await db.transact({ statements: [{ statementId: 'notice.read', params: { userId: 1, noticeId } }] });
    const readers = await db.query('notice.readUsers', { noticeId });
    const list = await db.query('notice.list', { page: 1, pageSize: 100, noticeTitle: '全量公告' });
    const { sanitizeRichText } = await import('/src/ui/rich-text.js');
    const sanitized = sanitizeRichText('<p onclick="x()">安全</p><script>alert(1)</script><a href="javascript:alert(1)">链接</a>');
    await db.transact({ statements: [{ statementId: 'notice.delete', params: { notice_id: noticeId } }] });
    return { readerCount: readers.rows.length, readCount: list.rows[0].read_count, sanitized };
  });
  expect(result.readerCount).toBe(1);
  expect(result.readCount).toBe(1);
  expect(result.sanitized).toContain('<p>安全</p>');
  expect(result.sanitized).not.toContain('<script>');
  expect(result.sanitized).not.toContain('onclick');
  expect(result.sanitized).not.toContain('javascript:');
});
