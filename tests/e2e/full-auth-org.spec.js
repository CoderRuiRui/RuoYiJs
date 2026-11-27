import { expect, test } from 'playwright/test';

test.setTimeout(60000);

async function login(page, name = 'admin', password = 'admin123') {
  await page.goto('/');
  await page.locator('input[name="loginName"]').fill(name);
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole('button', { name: '登录' }).click();
  await expect(page.getByRole('heading', { name: '工作台', exact: true })).toBeVisible();
}

test('FT-009/010/012/013 登录、错误密码、会话恢复与退出', async ({ page }) => {
  await page.goto('/');
  await page.locator('input[name="loginName"]').fill('admin');
  await page.locator('input[name="password"]').fill('wrong-password');
  await page.getByRole('button', { name: '登录' }).click();
  await expect(page.locator('.login-error')).toContainText('登录名或密码错误');

  await page.locator('input[name="password"]').fill('admin123');
  await page.getByRole('button', { name: '登录' }).click();
  await expect(page.getByRole('heading', { name: '工作台', exact: true })).toBeVisible();
  const user = await page.evaluate(() => JSON.parse(sessionStorage.getItem('ruoyi.user')));
  expect(user).toMatchObject({ userId: 1, loginName: 'admin' });

  await page.reload();
  await expect(page.getByRole('heading', { name: '工作台', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '退出登录' }).click();
  await expect(page.getByRole('heading', { name: '欢迎回来' })).toBeVisible();
});

test('FT-014/015/018 改密、重置密码与密码存储', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const stored = await db.runSql({ sql: "SELECT password, password_hash, auth_algorithm FROM sys_user WHERE login_name = 'admin'", mode: 'read', params: [] });

    await db.transact({ statements: [{ statementId: 'user.changePassword', params: { oldPassword: 'admin123', newPassword: 'changed123' } }] });
    let oldAdminRejected = false;
    let newAdminAccepted = false;
    try { await db.login({ loginName: 'admin', password: 'admin123' }); } catch { oldAdminRejected = true; }
    try { await db.login({ loginName: 'admin', password: 'changed123' }); newAdminAccepted = true; } catch { /* handled by assertion */ }
    await db.transact({ statements: [{ statementId: 'user.changePassword', params: { oldPassword: 'changed123', newPassword: 'admin123' } }] });

    await db.transact({ statements: [{ statementId: 'user.resetPassword', params: { userId: 2, newPassword: 'rynew123' } }] });
    let oldRyRejected = false;
    let newRyAccepted = false;
    try { await db.login({ loginName: 'ry', password: 'admin123' }); } catch { oldRyRejected = true; }
    try { await db.login({ loginName: 'ry', password: 'rynew123' }); newRyAccepted = true; } catch { /* handled by assertion */ }
    await db.transact({ statements: [{ statementId: 'user.resetPassword', params: { userId: 2, newPassword: 'admin123' } }] });

    return { stored: stored.rows[0], oldAdminRejected, newAdminAccepted, oldRyRejected, newRyAccepted };
  });
  expect(result.stored.password).toBe('');
  expect(result.stored.password_hash.length).toBeGreaterThan(20);
  expect(result.stored.auth_algorithm).toBe('PBKDF2-SHA256');
  expect(result).toMatchObject({ oldAdminRejected: true, newAdminAccepted: true, oldRyRejected: true, newRyAccepted: true });
});

test('FT-017 头像 key 持久化并可读回', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const sessionUser = JSON.parse(sessionStorage.getItem('ruoyi.user'));
    await db.transact({ statements: [{ statementId: 'user.avatarSelect', params: { avatar: 'avatar-07' } }] });
    const detail = await db.query('user.detail', { userId: 1 });
    const profile = await db.query('user.profile');
    let invalidRejected = false;
    try { await db.transact({ statements: [{ statementId: 'user.avatarSelect', params: { avatar: 'avatar-99' } }] }); }
    catch { invalidRejected = true; }
    await db.transact({ statements: [{ statementId: 'user.avatarSelect', params: { avatar: 'avatar-01' } }] });
    return { sessionAvatar: sessionUser.avatar, detailAvatar: detail.avatar, profileAvatar: profile.avatar, invalidRejected };
  });
  expect(result).toEqual({ sessionAvatar: 'avatar-01', detailAvatar: 'avatar-07', profileAvatar: 'avatar-07', invalidRejected: true });
});

test('FT-019/020/021/022/024 用户 CRUD、关联、状态与删除', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const created = await db.transact({
      statements: [{ statementId: 'user.save', params: { login_name: 'full.user', user_name: '全量用户', dept_id: 103, email: 'full@example.com', phonenumber: '13700000000', sex: '0', status: '0', roleIds: [2], postIds: [2] } }],
      refresh: [{ queryId: 'user.list', params: { page: 1, pageSize: 100, loginName: 'full.user' } }]
    });
    const userId = created.lastInsertRowId;
    const detail = await db.query('user.detail', { userId });
    await db.transact({ statements: [{ statementId: 'user.save', params: { userId, login_name: 'full.user', user_name: '全量用户-更新', dept_id: 104, email: 'full2@example.com', phonenumber: '13700000001', sex: '1', status: '0', roleIds: [2], postIds: [3] } }], refresh: [{ queryId: 'user.list', params: { page: 1, pageSize: 100, loginName: 'full.user' } }] });
    const updated = await db.query('user.detail', { userId });
    await db.transact({ statements: [{ statementId: 'user.status', params: { userId, status: '1' } }] });
    const disabled = await db.query('user.detail', { userId });
    await db.transact({ statements: [{ statementId: 'user.status', params: { userId, status: '0' } }] });
    await db.transact({ statements: [{ statementId: 'user.delete', params: { userId } }] });
    const afterDelete = await db.query('user.list', { page: 1, pageSize: 100, loginName: 'full.user' });
    return {
      roleIds: detail.roleIds,
      postIds: detail.postIds,
      updatedName: updated.user_name,
      updatedDept: updated.dept_id,
      updatedPosts: updated.postIds,
      disabledStatus: disabled.status,
      afterDelete: afterDelete.total
    };
  });
  expect(result).toEqual({
    roleIds: [2], postIds: [2], updatedName: '全量用户-更新', updatedDept: 104, updatedPosts: [3], disabledStatus: '1', afterDelete: 0
  });
});

test('FT-011 停用用户不能登录', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    await db.transact({ statements: [{ statementId: 'user.status', params: { userId: 2, status: '1' } }] });
    let rejected = false;
    try { await db.login({ loginName: 'ry', password: 'admin123' }); } catch { rejected = true; }
    await db.transact({ statements: [{ statementId: 'user.status', params: { userId: 2, status: '0' } }] });
    return { rejected };
  });
  expect(result.rejected).toBe(true);
});

test('FT-023 最后一个可用管理员不能被删除或停用', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    let deleteRejected = false;
    let disableRejected = false;
    try { await db.transact({ statements: [{ statementId: 'user.delete', params: { userId: 1 } }] }); } catch (error) { deleteRejected = /最后一个可用管理员/.test(error.message); }
    try { await db.transact({ statements: [{ statementId: 'user.status', params: { userId: 1, status: '1' } }] }); } catch (error) { disableRejected = /最后一个可用管理员/.test(error.message); }
    return { deleteRejected, disableRejected };
  });
  expect(result).toEqual({ deleteRejected: true, disableRejected: true });
});

test('FT-025/026/027/028/029 部门树、新增、移动、防环与删除约束', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const parent = await db.transact({ statements: [{ statementId: 'dept.save', params: { parent_id: 101, dept_name: '全量部门', order_num: 90, status: '0' } }] });
    const parentId = parent.lastInsertRowId;
    const child = await db.transact({ statements: [{ statementId: 'dept.save', params: { parent_id: parentId, dept_name: '全量子部门', order_num: 1, status: '0' } }] });
    const childId = child.lastInsertRowId;
    await db.transact({ statements: [{ statementId: 'dept.save', params: { dept_id: parentId, parent_id: 102, dept_name: '全量部门', order_num: 90, status: '0' } }] });
    const tree = await db.query('dept.tree', { flat: true });
    const movedParent = tree.rows.find((row) => row.dept_id === parentId);
    const movedChild = tree.rows.find((row) => row.dept_id === childId);
    let cycleRejected = false;
    try { await db.transact({ statements: [{ statementId: 'dept.save', params: { dept_id: parentId, parent_id: childId, dept_name: '全量部门', order_num: 90, status: '0' } }] }); } catch (error) { cycleRejected = /后代/.test(error.message); }
    let deleteParentRejected = false;
    try { await db.transact({ statements: [{ statementId: 'dept.delete', params: { deptId: parentId } }] }); } catch (error) { deleteParentRejected = /子部门/.test(error.message); }
    await db.transact({ statements: [{ statementId: 'dept.delete', params: { deptId: childId } }] });
    await db.transact({ statements: [{ statementId: 'dept.delete', params: { deptId: parentId } }] });
    return { parentAncestors: movedParent.ancestors, childAncestors: movedChild.ancestors, cycleRejected, deleteParentRejected };
  });
  expect(result).toMatchObject({ cycleRejected: true, deleteParentRejected: true });
  expect(result.parentAncestors).toBe('0,100,102');
  expect(result.childAncestors).toBe(`0,100,102,${result.childAncestors.split(',').at(-1)}`);
});

test('FT-030/031/032 岗位 CRUD、编码唯一与删除约束', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const created = await db.transact({ statements: [{ statementId: 'post.save', params: { post_code: 'full.post', post_name: '全量岗位', post_sort: 80, status: '0' } }] });
    const postId = created.lastInsertRowId;
    let duplicateRejected = false;
    try { await db.transact({ statements: [{ statementId: 'post.save', params: { post_code: 'full.post', post_name: '重复岗位', post_sort: 81, status: '0' } }] }); } catch { duplicateRejected = true; }
    await db.transact({ statements: [{ statementId: 'user.save', params: { userId: 2, login_name: 'ry', user_name: '测试员', dept_id: 104, email: 'ry@example.com', phonenumber: '13900000000', sex: '1', status: '0', roleIds: [2], postIds: [postId] } }] });
    let deleteAssignedRejected = false;
    try { await db.transact({ statements: [{ statementId: 'post.delete', params: { post_id: postId } }] }); } catch { deleteAssignedRejected = true; }
    await db.transact({ statements: [{ statementId: 'user.save', params: { userId: 2, login_name: 'ry', user_name: '测试员', dept_id: 104, email: 'ry@example.com', phonenumber: '13900000000', sex: '1', status: '0', roleIds: [2], postIds: [2] } }] });
    await db.transact({ statements: [{ statementId: 'post.delete', params: { post_id: postId } }] });
    const list = await db.query('post.list', { page: 1, pageSize: 100, keyword: 'full.post' });
    return { duplicateRejected, deleteAssignedRejected, remaining: list.total };
  });
  expect(result).toEqual({ duplicateRejected: true, deleteAssignedRejected: true, remaining: 0 });
});

test('FT-020 新增用户可直接设置密码并立即登录', async ({ page }) => {
  await login(page);
  const loginName = `pwuser${Date.now().toString().slice(-6)}`;
  const password = 'newpass123';
  await page.evaluate(() => { location.hash = '#/system/user'; });
  await expect(page.getByRole('heading', { name: '用户管理', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '新增', exact: true }).click();
  const modal = page.locator('.modal-card');
  await modal.locator('input[name="login_name"]').fill(loginName);
  await modal.locator('input[name="user_name"]').fill('密码测试用户');
  await modal.locator('input[name="password"]').fill(password);
  await modal.getByRole('button', { name: '显示密码', exact: true }).click();
  await expect(modal.locator('input[name="password"]')).toHaveAttribute('type', 'text');
  await modal.getByRole('button', { name: '隐藏密码', exact: true }).click();
  await expect(modal.locator('input[name="password"]')).toHaveAttribute('type', 'password');
  await modal.getByRole('button', { name: '保存', exact: true }).click();
  await expect(modal).toHaveCount(0);
  await expect(page.locator('tbody')).toContainText(loginName);
  await page.getByRole('button', { name: '退出登录' }).click();
  await login(page, loginName, password);
  const user = await page.evaluate(() => JSON.parse(sessionStorage.getItem('ruoyi.user')));
  expect(user.loginName).toBe(loginName);
});
