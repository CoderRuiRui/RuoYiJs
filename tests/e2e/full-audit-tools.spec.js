import { expect, test } from 'playwright/test';
import fs from 'node:fs/promises';
import { unzipSync } from 'fflate';

test.setTimeout(60000);

async function login(page) {
  await page.goto('/');
  await page.getByRole('button', { name: '登录' }).click();
  await expect(page.getByRole('heading', { name: '工作台', exact: true })).toBeVisible();
}

test('FT-060/061/062/063/064/065 操作日志自动记录、详情、清理与导出', async ({ page }) => {
  await login(page);
  const api = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    await db.transact({ statements: [{ statementId: 'config.save', params: { config_name: '日志测试', config_key: 'audit.test', config_value: '1', config_type: 'Y' } }] });
    const list = await db.query('operLog.list', { page: 1, pageSize: 20, module: 'config' });
    const detail = await db.query('operLog.detail', { operId: list.rows[0].oper_id });
    const summary = await db.query('operLog.summary');
    return { total: list.total, module: detail.module, summary: summary.total };
  });
  expect(api.total).toBeGreaterThan(0);
  expect(api.module).toBe('config');
  expect(api.summary).toBeGreaterThan(0);

  await page.evaluate(() => { location.hash = '#/audit/oper-log'; });
  await expect(page.getByRole('heading', { name: '操作日志', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '详情', exact: true }).first().click();
  await expect(page.locator('.modal-card')).toContainText('config');
  await page.locator('.modal-card [data-submit]').click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: '导出', exact: true }).click()
  ]);
  expect(download.suggestedFilename()).toBe('oper-log.csv');
  const csv = await fs.readFile(await download.path(), 'utf8');
  expect(csv).toContain('oper_id');
  const afterClear = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    await db.transact({ statements: [{ statementId: 'operLog.clear' }] });
    return db.query('operLog.summary');
  });
  expect(afterClear.total).toBeLessThanOrEqual(1);
});

test('FT-066/067 登录日志查询、详情、导出与清理', async ({ page }) => {
  await login(page);
  await page.evaluate(() => { location.hash = '#/audit/login-log'; });
  await expect(page.getByRole('heading', { name: '登录日志', exact: true })).toBeVisible();
  await expect(page.locator('tbody')).toContainText('admin');
  await page.getByRole('button', { name: '详情', exact: true }).first().click();
  await expect(page.locator('.modal-card')).toContainText('admin');
  await page.locator('.modal-card [data-submit]').click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: '导出', exact: true }).click()
  ]);
  expect(download.suggestedFilename()).toBe('login-log.csv');
  const csv = await fs.readFile(await download.path(), 'utf8');
  expect(csv).toContain('login_name');
  await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    await db.transact({ statements: [{ statementId: 'loginLog.clear' }] });
  });
  const total = await page.evaluate(() => window.__ruoyi.client.query('loginLog.list', { page: 1, pageSize: 10 }));
  expect(total.total).toBe(0);
});

test('FT-068/069/070 在线心跳、过期过滤与强制下线', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const heartbeat = await db.heartbeat();
    await db.runSql({ sql: "INSERT INTO sys_user_online(session_id, login_name, dept_name, ipaddr, status, start_timestamp, last_access_time, expire_time) VALUES ('expired-session', 'expired', '', 'local', '0', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 1)", mode: 'write', params: [] });
    const online = await db.query('online.list');
    const ry = await db.login({ loginName: 'ry', password: 'admin123' });
    const withRy = await db.query('online.list');
    const ryRow = withRy.rows.find((row) => row.login_name === 'ry');
    await db.transact({ statements: [{ statementId: 'online.revoke', params: { sessionId: ryRow.session_id } }] });
    const valid = await db.validateSession(ry.token);
    return { heartbeat: heartbeat.alive, hasExpired: online.rows.some((row) => row.login_name === 'expired'), revoked: !valid.valid };
  });
  expect(result).toEqual({ heartbeat: true, hasExpired: false, revoked: true });
});

test('FT-071/072/073 SQLite、存储与 Worker 监控指标真实', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const sqlite = await db.query('monitor.sqlite');
    const storage = await db.query('monitor.storage');
    const status = await db.status();
    return { sqlite, storage, status };
  });
  expect(result.sqlite.pageCount).toBeGreaterThan(0);
  expect(result.sqlite.tableCount).toBeGreaterThan(20);
  expect(result.sqlite.indexCount).toBeGreaterThan(5);
  expect(result.storage.supported).toBe(true);
  expect(result.status).toMatchObject({ ready: true, vfs: 'opfs-sahpool', inTransaction: false });
});

test('FT-074/075/076/077/078/079/080 SQL 控制台完整能力', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const named = await db.runSql({ sql: 'SELECT :value AS value', mode: 'read', params: { value: 9 } });
    const explain = await db.runSql({ sql: 'EXPLAIN QUERY PLAN SELECT * FROM sys_user WHERE user_id = ?', mode: 'read', params: [1] });
    await db.runSql({ sql: "INSERT INTO sys_config(config_name, config_key, config_value, config_type) VALUES ('SQL测试','sql.full','1','Y')", mode: 'write', params: [] });
    await db.runSql({ sql: "UPDATE sys_config SET config_value = '2' WHERE config_key = 'sql.full'", mode: 'write', params: [] });
    const updated = await db.query('config.byKey', { configKey: 'sql.full' });
    await db.runSql({ sql: "DELETE FROM sys_config WHERE config_key = 'sql.full'", mode: 'write', params: [] });
    const truncated = await db.runSql({ sql: 'SELECT user_id FROM sys_user ORDER BY user_id', mode: 'read', params: [], maxRows: 1 });
    let highRisk = '';
    try { await db.runSql({ sql: 'DROP TABLE sys_user', mode: 'write', params: [] }); } catch (error) { highRisk = error.message; }
    return { named: named.rows[0].value, planRows: explain.rows.length, updated: updated.config_value, truncated: truncated.truncated, highRisk };
  });
  expect(result.named).toBe(9);
  expect(result.planRows).toBeGreaterThan(0);
  expect(result.updated).toBe('2');
  expect(result.truncated).toBe(true);
  expect(result.highRisk).toContain('高风险语句已禁用');
});

test('FT-081/083/086 数据库 IO 页面导出、非法导入与取消', async ({ page }) => {
  await login(page);
  await page.evaluate(() => { location.hash = '#/tools/database-io'; });
  await expect(page.getByRole('heading', { name: '数据库导入导出', exact: true })).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: '导出 admin.sqlite' }).click()
  ]);
  expect(download.suggestedFilename()).toBe('admin.sqlite');
  const bytes = await fs.readFile(await download.path());
  expect(new TextDecoder().decode(bytes.slice(0, 16))).toBe('SQLite format 3\0');

  await page.locator('input[type="file"]').setInputFiles({ name: 'bad.sqlite', mimeType: 'application/x-sqlite3', buffer: Buffer.from('not a sqlite database') });
  await expect(page.locator('.modal-card')).toBeVisible();
  await page.locator('.modal-card [data-submit]').click();
  await expect(page.locator('.toast-error').last()).toContainText('文件头不是 SQLite format 3');
});

test('FT-087/088/089 本地任务 CRUD、执行与日志', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const created = await db.transact({ statements: [{ statementId: 'job.save', params: { job_name: '全量任务', job_group: 'DEFAULT', invoke_target: 'db.check', cron_expression: '*/5 * * * *', misfire_policy: '3', concurrent: '1', status: '0' } }] });
    const jobId = created.lastInsertRowId;
    await db.transact({ statements: [{ statementId: 'job.run', params: { jobName: '全量任务', invokeTarget: 'db.check' } }] });
    const logs = await db.query('job.logList', { page: 1, pageSize: 20 });
    await db.transact({ statements: [{ statementId: 'job.delete', params: { job_id: jobId } }] });
    return { logCount: logs.rows.filter((row) => row.job_name === '全量任务').length, message: logs.rows.find((row) => row.job_name === '全量任务')?.job_message };
  });
  expect(result.logCount).toBe(1);
  expect(result.message).toBe('quick_check: ok');
});

test('FT-090/091 表单构建器设计、保存草稿、发布与预览', async ({ page }) => {
  await login(page);
  await page.evaluate(() => { location.hash = '#/tools/form-builder'; });
  await expect(page.getByRole('heading', { name: '表单构建器', exact: true })).toBeVisible();
  await page.locator('[data-form-name]').fill('全量表单');
  await page.locator('[data-form-key]').fill('full.form');
  await page.locator('[data-palette] button[data-type="text"]').dragTo(page.locator('[data-canvas]'));
  await expect(page.locator('.builder-field')).toHaveCount(1);
  await page.locator('.builder-properties input[name="label"]').fill('标题字段');
  await page.locator('.builder-properties input[name="name"]').fill('title');
  await page.getByRole('button', { name: '保存草稿', exact: true }).click();
  await expect(page.locator('.toast-success').last()).toContainText('表单草稿已保存');
  await page.getByRole('button', { name: '发布', exact: true }).click();
  await expect(page.locator('.toast-success').last()).toContainText('表单已发布');
  await page.getByRole('button', { name: '预览', exact: true }).click();
  await expect(page.locator('.modal-card')).toContainText('标题字段');
});

test('FT-092/093/094 生成器配置、ZIP 下载与数据字典', async ({ page }) => {
  await login(page);
  await page.evaluate(() => { location.hash = '#/tools/generator'; });
  await expect(page.getByRole('heading', { name: '代码生成器', exact: true })).toBeVisible();
  await page.locator('[data-table-select]').selectOption('sys_post');
  await expect(page.locator('.code-preview')).toContainText('client.runSql');
  await page.getByRole('button', { name: '保存配置', exact: true }).click();
  await expect(page.locator('.modal-card')).toBeVisible();
  await page.locator('.modal-card input[name="business_name"]').fill('post');
  await page.locator('.modal-card input[name="route_key"]').fill('generated/post');
  await page.locator('.modal-card input[name="permission"]').fill('generated:post:list');
  await page.locator('.modal-card').getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.locator('.toast-success').last()).toContainText('生成配置已保存');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: '下载 ZIP', exact: true }).click()
  ]);
  expect(download.suggestedFilename()).toBe('post-crud.zip');
  const bytes = await fs.readFile(await download.path());
  const files = unzipSync(bytes);
  const paths = Object.keys(files);
  expect(paths).toContain('post-crud/pages/post-page.js');
  expect(paths).toContain('post-crud/sql/post-crud.sql');
  expect(paths).toContain('post-crud/README.md');
  const generated = new TextDecoder().decode(files['post-crud/pages/post-page.js']);
  expect(generated).toContain('client.runSql');
  expect(generated).toContain('LIMIT ? OFFSET ?');
  expect(generated).not.toContain('queryId');

  await page.evaluate(() => { location.hash = '#/tools/data-dictionary'; });
  await expect(page.getByRole('heading', { name: '数据字典', exact: true })).toBeVisible();
  await expect(page.locator('.dict-details').first()).toBeVisible();
  await expect(page.locator('.protocol-list').first()).toContainText('query.run');
});

test('FT-095/103 全路由无脚本错误且金融紧凑样式生效', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await login(page);
  const routes = ['dashboard', 'system/user', 'system/profile', 'system/role', 'system/menu', 'system/dept', 'system/post', 'system/dict', 'system/config', 'content/notice', 'audit/oper-log', 'audit/login-log', 'audit/online', 'monitor', 'monitor/alerts', 'tools/sql-console', 'tools/database-io', 'tools/jobs', 'tools/form-builder', 'tools/form-center', 'tools/form-submissions', 'tools/generator', 'tools/data-dictionary'];
  for (const route of routes) {
    await page.evaluate((value) => { location.hash = `#/${value}`; }, route);
    await page.waitForTimeout(120);
    expect(await page.locator('.error-panel').count(), route).toBe(0);
  }
  const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.evaluate(() => { location.hash = '#/system/user'; });
  await expect(page.getByRole('heading', { name: '用户管理', exact: true })).toBeVisible();
  const cellPadding = await page.evaluate(() => getComputedStyle(document.querySelector('th')).padding);
  await page.evaluate(() => { location.hash = '#/dashboard'; });
  await expect(page.getByRole('heading', { name: '工作台', exact: true })).toBeVisible();
  const metricHeight = await page.evaluate(() => getComputedStyle(document.querySelector('.metric-card')).minHeight);
  await page.screenshot({ path: 'test-results/finance-dashboard.png', fullPage: true });
  expect(background).toBe('rgb(255, 255, 255)');
  expect(cellPadding).toBe('6px 10px');
  expect(metricHeight).toBe('72px');
  expect(pageErrors).toEqual([]);

  await page.evaluate(() => { location.hash = '#/system/user'; });
  await page.getByRole('button', { name: '新增', exact: true }).click();
  await expect(page.locator('.modal-card')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.modal-card')).toHaveCount(0);
});
