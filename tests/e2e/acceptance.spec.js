import { expect, test } from 'playwright/test';

test.setTimeout(60000);

async function login(page) {
  await page.goto('/');
  await page.getByRole('button', { name: '登录' }).click();
  await expect(page.getByRole('heading', { name: '工作台', exact: true })).toBeVisible();
}

test('T01/T02/T15 初始化、幂等与刷新持久化', async ({ page }) => {
  await login(page);
  const status = await page.evaluate(() => window.__ruoyi.client.status());
  expect(status).toMatchObject({ schemaVersion: 10, seedVersion: 3, ready: true, vfs: 'opfs-sahpool' });
  await page.evaluate(() => window.__ruoyi.client.transact({
    statements: [{ statementId: 'config.save', params: { config_name: '持久化测试', config_key: 'test.persist', config_value: 'kept', config_type: 'Y' } }]
  }));
  await page.reload();
  await expect(page.getByRole('heading', { name: '工作台', exact: true })).toBeVisible();
  const value = await page.evaluate(() => window.__ruoyi.client.query('config.byKey', { configKey: 'test.persist' }));
  expect(value.config_value).toBe('kept');
});

test('T05 多表写入失败整体回滚', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    let rejected = false;
    try {
      await db.transact({
        statements: [{ statementId: 'user.save', params: { login_name: 'rollback.user', user_name: '回滚用户', dept_id: 103, status: '0', roleIds: [999999], postIds: [] } }]
      });
    } catch { rejected = true; }
    const users = await db.query('user.list', { page: 1, pageSize: 100, loginName: 'rollback.user' });
    return { rejected, total: users.total };
  });
  expect(result).toEqual({ rejected: true, total: 0 });
});

test('T04 SQL 参数按字面量绑定且写事务失败回滚', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const payload = "x' OR 1=1 --";
    const selected = await db.runSql({ sql: 'SELECT ? AS value', mode: 'read', params: [payload] });
    let rejected = false;
    try {
      await db.runSql({
        sql: "INSERT INTO sys_config(config_name, config_key, config_value, config_type) VALUES ('回滚测试','test.rollback','1','Y'); INSERT INTO sys_config(config_name, config_key, config_value, config_type) VALUES ('重复','app.name','x','Y');",
        mode: 'write',
        params: []
      });
    } catch { rejected = true; }
    const config = await db.query('config.byKey', { configKey: 'test.rollback' });
    return { value: selected.rows[0].value, rejected, config };
  });
  expect(result.value).toBe("x' OR 1=1 --");
  expect(result.rejected).toBe(true);
  expect(result.config).toBeNull();
});

test('公告重复已读只保留一条记录', async ({ page }) => {
  await login(page);
  const count = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    await db.transact({ statements: [{ statementId: 'notice.read', params: { userId: 1, noticeId: 1 } }] });
    await db.transact({ statements: [{ statementId: 'notice.read', params: { userId: 1, noticeId: 1 } }] });
    const readers = await db.query('notice.readUsers', { noticeId: 1 });
    return readers.rows.filter((reader) => reader.user_id === 1).length;
  });
  expect(count).toBe(1);
});

test('T11/T12/T20 非法导入拒绝、有效导入恢复、文件头正确', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const bytes = await db.exportDatabase();
    const header = new TextDecoder().decode(bytes.slice(0, 16));
    let invalidRejected = false;
    try { await db.importDatabase(new TextEncoder().encode('not a sqlite database')); }
    catch { invalidRejected = true; }
    const imported = await db.importDatabase(bytes, 'admin.sqlite');
    return { header, invalidRejected, imported, size: bytes.length };
  });
  expect(result.header).toBe('SQLite format 3\0');
  expect(result.invalidRejected).toBe(true);
  expect(result.imported).toMatchObject({ schemaVersion: 10, seedVersion: 3 });
  expect(result.size).toBeGreaterThan(4096);
});

test('T08/T09 双标签页共享数据库且 Leader 关闭后自动接管', async ({ page, context }) => {
  await login(page);
  const second = await context.newPage();
  await second.goto('/');
  await second.getByRole('button', { name: '登录' }).click();
  await expect(second.getByRole('heading', { name: '工作台', exact: true })).toBeVisible();
  const before = await Promise.all([
    page.evaluate(async () => (await window.__ruoyi.client.query('user.list', { page: 1, pageSize: 10 })).total),
    second.evaluate(async () => (await window.__ruoyi.client.query('user.list', { page: 1, pageSize: 10 })).total)
  ]);
  expect(before).toEqual([2, 2]);
  await page.close();
  await expect.poll(() => second.evaluate(async () => (await window.__ruoyi.client.query('user.list', { page: 1, pageSize: 10 })).total)).toBe(2);
});

test('T17 角色授权变更立即影响普通用户菜单', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const adminToken = sessionStorage.getItem('ruoyi.token');
    const original = await db.query('role.detail', { roleId: 2 });
    await db.transact({ statements: [{ statementId: 'role.auth', params: { roleId: 2, menuIds: [1, 11], deptIds: [103] } }] });
    const ry = await db.login({ loginName: 'ry', password: 'admin123' });
    sessionStorage.setItem('ruoyi.token', ry.token);
    const menus = await db.query('menu.userTree', { userId: ry.user.userId });
    const hasUserMenu = menus.rows.some((menu) => menu.url === '#/system/user');
    sessionStorage.setItem('ruoyi.token', adminToken);
    await db.transact({ statements: [{ statementId: 'role.auth', params: { roleId: 2, menuIds: original.menuIds, deptIds: original.deptIds } }] });
    await db.logout(ry.token);
    return { hasUserMenu };
  });
  expect(result.hasUserMenu).toBe(false);
});

test('T18 页面只请求静态资源，不调用业务 API', async ({ page }) => {
  const requests = [];
  page.on('request', (request) => requests.push(request.url()));
  await login(page);
  await page.evaluate(() => { location.hash = '#/system/user'; });
  await expect(page.getByRole('heading', { name: '用户管理', exact: true })).toBeVisible();
  expect(requests.some((url) => /\/(api\/(?!health($|\?))|actuator|swagger)(\/|$)/i.test(url))).toBe(false);
});

test('T06/T07 SQL 分页与写后 refresh 返回新值', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const saved = await db.transact({
      statements: [{ statementId: 'post.save', params: { post_code: 'page.test', post_name: '分页测试', post_sort: 99, status: '0' } }],
      refresh: [{ queryId: 'post.list', params: { page: 1, pageSize: 10, keyword: 'page.test' } }]
    });
    const row = saved.results[0].data.rows.find((item) => item.post_code === 'page.test');
    await db.transact({ statements: [{ statementId: 'post.delete', params: { post_id: row.post_id } }] });
    return { total: saved.results[0].data.total, page: saved.results[0].data.page, name: row.post_name };
  });
  expect(result).toEqual({ total: 1, page: 1, name: '分页测试' });
});

test('T16 密码不以明文或 MD5 存储，错误密码失败', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const rows = await db.runSql({ sql: "SELECT password, password_hash, auth_algorithm FROM sys_user WHERE login_name = 'admin'", mode: 'read', params: [] });
    let rejected = false;
    try { await db.login({ loginName: 'admin', password: 'wrong-password' }); }
    catch { rejected = true; }
    return { row: rows.rows[0], rejected };
  });
  expect(result.row.password).toBe('');
  expect(result.row.password_hash.length).toBeGreaterThan(20);
  expect(result.row.auth_algorithm).toBe('PBKDF2-SHA256');
  expect(result.rejected).toBe(true);
});

test('1 万行数据下列表查询 P95 低于 300ms', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    await db.runSql({
      sql: `WITH RECURSIVE cnt(x) AS (VALUES(1) UNION ALL SELECT x+1 FROM cnt WHERE x < 10000)
        INSERT INTO sys_user(login_name, user_name, dept_id, status, create_by, create_time)
        SELECT 'perf_' || x, '性能测试', 103, '0', 'admin', CURRENT_TIMESTAMP FROM cnt`,
      mode: 'write',
      params: []
    });
    const samples = [];
    for (let index = 0; index < 20; index += 1) {
      const started = performance.now();
      await db.query('user.list', { page: 1, pageSize: 20, loginName: 'perf_' });
      samples.push(performance.now() - started);
    }
    await db.runSql({ sql: "DELETE FROM sys_user WHERE login_name LIKE 'perf_%'", mode: 'write', params: [] });
    samples.sort((a, b) => a - b);
    return { p95: samples[Math.floor(samples.length * 0.95) - 1], max: samples.at(-1) };
  });
  expect(result.p95).toBeLessThan(300);
});

test('菜单分组可收起并在刷新后保持状态', async ({ page }) => {
  await login(page);
  const group = page.getByRole('button', { name: '系统管理', exact: true });
  const userMenu = page.getByRole('button', { name: '用户管理', exact: true });
  await expect(group).toHaveAttribute('aria-expanded', 'true');
  await group.click();
  await expect(group).toHaveAttribute('aria-expanded', 'false');
  await expect(userMenu).toBeHidden();
  await page.reload();
  await expect(page.getByRole('heading', { name: '工作台', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '系统管理', exact: true })).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('button', { name: '用户管理', exact: true })).toBeHidden();
  await page.getByRole('button', { name: '系统管理', exact: true }).click();
  await expect(page.getByRole('button', { name: '用户管理', exact: true })).toBeVisible();
});

test('普通用户首次登录只看到授权菜单且不能直达未授权路由', async ({ page }) => {
  await login(page);
  await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const adminToken = sessionStorage.getItem('ruoyi.token');
    sessionStorage.setItem('ruoyi.adminToken', adminToken);
    const original = await db.query('role.detail', { roleId: 2 });
    await db.transact({ statements: [{ statementId: 'role.auth', params: { roleId: 2, menuIds: [1, 11], deptIds: [103] } }] });
    const ry = await db.login({ loginName: 'ry', password: 'admin123' });
    sessionStorage.setItem('ruoyi.token', ry.token);
    sessionStorage.setItem('ruoyi.user', JSON.stringify(ry.user));
  });
  await page.reload();
  await expect(page.getByRole('heading', { name: '工作台', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '用户管理', exact: true })).toHaveCount(0);
  await page.evaluate(() => { location.hash = '#/system/user'; });
  await expect(page.getByRole('heading', { name: '无权访问' })).toBeVisible();
  await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    sessionStorage.setItem('ruoyi.token', sessionStorage.getItem('ruoyi.adminToken'));
    const original = await db.query('role.detail', { roleId: 2 });
    await db.transact({ statements: [{ statementId: 'role.auth', params: { roleId: 2, menuIds: [1, 3, 6, 7, 9, 11, 13, 16], deptIds: original.deptIds } }] });
  });
});

test('个人中心保存不清空角色和岗位关联', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    await db.transact({ statements: [{ statementId: 'user.save', params: { userId: 1, login_name: 'admin', user_name: '管理员', email: 'admin@example.com', phonenumber: '13800000000', sex: '1', status: '0', remark: '个人资料更新' } }] });
    const detail = await db.query('user.detail', { userId: 1 });
    return { roles: detail.roleIds, posts: detail.postIds };
  });
  expect(result.roles).toContain(1);
  expect(result.posts).toContain(1);
});

test('部门不能移动到自己的后代', async ({ page }) => {
  await login(page);
  const rejected = await page.evaluate(async () => {
    try {
      await window.__ruoyi.client.transact({ statements: [{ statementId: 'dept.save', params: { dept_id: 100, parent_id: 103, dept_name: '若依科技', order_num: 0, status: '0' } }] });
      return false;
    } catch (error) { return /后代/.test(error.message); }
  });
  expect(rejected).toBe(true);
});

test('SQL 高风险语句被拒绝且失败进入审计', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const before = await db.query('operLog.summary');
    let message = '';
    try { await db.runSql({ sql: 'DROP TABLE sys_user', mode: 'write', params: [] }); }
    catch (error) { message = error.message; }
    const after = await db.query('operLog.summary');
    return { message, before: before.failed, after: after.failed };
  });
  expect(result.message).toContain('高风险语句已禁用');
  expect(result.after).toBe(result.before + 1);
});

test('本地任务只执行注册动作并记录成功/失败', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const success = await db.transact({ statements: [{ statementId: 'job.run', params: { jobName: '完整性检查', invokeTarget: 'db.check' } }] });
    let rejected = false;
    try { await db.transact({ statements: [{ statementId: 'job.run', params: { jobName: '非法任务', invokeTarget: 'java.reflect' } }] }); }
    catch { rejected = true; }
    const logs = await db.query('job.logList', { page: 1, pageSize: 20 });
    return { success: success.changes > 0, rejected, messages: logs.rows.map((row) => row.job_message), statuses: logs.rows.map((row) => row.status) };
  });
  expect(result.success).toBe(true);
  expect(result.rejected).toBe(true);
  expect(result.messages).toContain('quick_check: ok');
  expect(result.statuses).toContain('1');
});

test('表单构建器重复保存更新同一条定义', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const existing = await db.query('form.list', { page: 1, pageSize: 100 });
    for (const row of existing.rows.filter((item) => item.form_key === 'f2.repeat')) await db.transact({ statements: [{ statementId: 'form.delete', params: { form_id: row.form_id } }] });
    const first = await db.transact({ statements: [{ statementId: 'form.save', params: { form_name: '重复保存测试', form_key: 'f2.repeat', definition_json: '{"fields":[]}', status: '0' } }] });
    await db.transact({ statements: [{ statementId: 'form.save', params: { form_id: first.statementResults[0].id, form_name: '重复保存测试-更新', form_key: 'f2.repeat', definition_json: '{"fields":[{"name":"title","label":"标题","type":"text"}]}', status: '0' } }], refresh: [{ queryId: 'form.list', params: { page: 1, pageSize: 100 } }] });
    const rows = (await db.query('form.list', { page: 1, pageSize: 100 })).rows.filter((row) => row.form_key === 'f2.repeat');
    await db.transact({ statements: [{ statementId: 'form.delete', params: { form_id: rows[0].form_id } }] });
    return { count: rows.length, name: rows[0].form_name };
  });
  expect(result).toEqual({ count: 1, name: '重复保存测试-更新' });
});

test('生成配置与数据字典协议可持久化/读取', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    await db.transact({ statements: [{ statementId: 'gen.configSave', params: { table_name: 'sys_user', table_comment: '用户表', business_name: 'user', module_name: 'system', options: { api: 'static' } } }], refresh: [{ queryId: 'gen.configs', params: {} }] });
    const configs = await db.query('gen.configs');
    const dictionary = await db.query('dataDictionary.tables');
    const protocol = await db.query('dataDictionary.protocol');
    const userTable = dictionary.rows.find((row) => row.table === 'sys_user');
    return { config: configs.rows.find((row) => row.table_name === 'sys_user')?.business_name, indexes: userTable.indexes.length, rows: userTable.rowCount, hasQuery: protocol.coreRequests.includes('query.run'), queryCount: protocol.meta.queryCount, statementCount: protocol.meta.statementCount };
  });
  expect(result.config).toBe('user');
  expect(result.indexes).toBeGreaterThan(0);
  expect(result.rows).toBeGreaterThanOrEqual(2);
  expect(result.hasQuery).toBe(true);
  expect(result.queryCount).toBeGreaterThan(40);
  expect(result.statementCount).toBeGreaterThan(30);
});

test('导入可在关闭连接前取消且旧库继续可用', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const bytes = await db.exportDatabase();
    let cancelled = false;
    const importing = db.importDatabase(bytes, 'cancel-test.sqlite');
    setTimeout(() => db.cancelImport(), 0);
    try { await importing; }
    catch (error) { cancelled = error.code === 'CANCELLED' || /取消/.test(error.message); }
    const status = await db.status();
    const users = await db.query('user.list', { page: 1, pageSize: 10 });
    return { cancelled, ready: status.ready, users: users.total };
  });
  expect(result).toEqual({ cancelled: true, ready: true, users: 2 });
});

test('SQL 控制台硬超时可中断长查询', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    try {
      await window.__ruoyi.client.runSql({
        sql: 'WITH RECURSIVE cnt(x) AS (VALUES(1) UNION ALL SELECT x+1 FROM cnt WHERE x < 10000000) SELECT sum(x) FROM cnt',
        mode: 'read',
        params: [],
        maxMs: 50
      });
      return { timedOut: false, message: '' };
    } catch (error) { return { timedOut: /超时|interrupted/i.test(error.message), message: error.message }; }
  });
  expect(result.timedOut).toBe(true);
});

test('T13/T14 高版本或损坏库导入被拒绝并恢复旧库', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const backup = await db.exportDatabase();
    await db.runSql({ sql: "UPDATE app_meta SET value = '999' WHERE key = 'schema_version'", mode: 'write', params: [] });
    const highVersion = await db.exportDatabase();
    await db.importDatabase(backup, 'backup.sqlite');
    let rejected = false;
    let message = '';
    try { await db.importDatabase(highVersion, 'high.sqlite'); }
    catch (error) { rejected = true; message = error.message; }
    const status = await db.status();
    const users = await db.query('user.list', { page: 1, pageSize: 10 });
    return { rejected, message, status, users: users.total };
  });
  expect(result.rejected).toBe(true);
  expect(result.message).toMatch(/Schema|版本/);
  expect(result.status).toMatchObject({ schemaVersion: 10, seedVersion: 3, ready: true });
  expect(result.users).toBe(2);
});
