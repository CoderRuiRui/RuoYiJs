import { expect, test } from './fixtures.js';
import fs from 'node:fs/promises';
import { unzipSync } from 'fflate';

async function login(page, name = 'admin', password = 'admin123') {
  await page.goto('/');
  await page.waitForSelector('[data-login]');
  await page.locator('input[name="loginName"]').fill(name);
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page.locator('.metric-grid')).toBeVisible();
}

test('全部静态路由在服务端模式可打开且无页面级溢出', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await login(page);
  const routes = [
    'dashboard', 'system/user', 'system/profile', 'system/role', 'system/menu', 'system/dept', 'system/post',
    'system/dict', 'system/dict-data', 'system/config', 'content/notice', 'audit/oper-log', 'audit/login-log',
    'audit/online', 'monitor', 'monitor/alerts', 'tools/sql-console', 'tools/database-io', 'tools/jobs',
    'tools/form-builder', 'tools/form-center', 'tools/form-submissions', 'tools/generator', 'tools/data-dictionary'
  ];
  for (const route of routes) {
    await page.evaluate((next) => { location.hash = `#/${next}`; }, route);
    await page.waitForTimeout(180);
    expect(await page.locator('.error-panel').count(), route).toBe(0);
    const metrics = await page.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth }));
    expect(metrics.scrollWidth, route).toBeLessThanOrEqual(metrics.width + 1);
  }
  expect(errors).toEqual([]);
});

test('服务端登录、会话恢复、新增用户密码与立即登录', async ({ page, browser }) => {
  await login(page);
  const loginName = `server.user.${Date.now()}`;
  const created = await page.evaluate(async (name) => {
    const result = await window.__ruoyi.client.transact({ operation: 'user.save', entity: 'user', statements: [{ statementId: 'user.save', params: { login_name: name, user_name: '服务端新用户', password: 'newpass123', status: '0' } }] });
    return result.statementResults[0].id;
  }, loginName);
  expect(created).toBeGreaterThan(0);
  const list = await page.evaluate(async (name) => window.__ruoyi.client.query('user.list', { page: 1, pageSize: 100, loginName: name }), loginName);
  expect(list.rows[0].login_name).toBe(loginName);

  const context = await browser.newContext();
  const second = await context.newPage();
  await login(second, loginName, 'newpass123');
  expect(await second.evaluate(() => window.__ruoyi.client.mode)).toBe('server');
  await context.close();
});

test('角色、菜单、部门、岗位与权限版本在服务端生效', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const before = await db.runSql({ sql: 'SELECT COALESCE(MAX(permissions_version), 0) AS v FROM app_session', mode: 'read', params: [] });
    const role = await db.transact({ statements: [{ statementId: 'role.save', params: { role_name: '服务端角色', role_key: 'server.role', role_sort: 90, data_scope: '1', status: '0' } }] });
    const roleId = role.lastInsertRowId;
    await db.transact({ statements: [{ statementId: 'role.auth', params: { roleId, menuIds: [1, 3, 11], deptIds: [103] } }] });
    const detail = await db.query('role.detail', { roleId });
    const after = await db.runSql({ sql: 'SELECT COALESCE(MAX(permissions_version), 0) AS v FROM app_session', mode: 'read', params: [] });

    const menu = await db.transact({ statements: [{ statementId: 'menu.save', params: { menu_name: '服务端菜单', parent_id: 2, order_num: 91, url: '#/system/server', menu_type: 'C', visible: '0', perms: 'system:server:list' } }] });
    const menuId = menu.lastInsertRowId;
    let cycleRejected = false;
    try { await db.transact({ statements: [{ statementId: 'menu.save', params: { menuId, menu_name: '服务端菜单', parent_id: menuId, order_num: 91, url: '#/system/server', menu_type: 'C', visible: '0' } }] }); } catch (error) { cycleRejected = /自己|后代/.test(error.message); }

    const dept = await db.transact({ statements: [{ statementId: 'dept.save', params: { dept_name: '服务端部门', parent_id: 100, order_num: 92, status: '0' } }] });
    const deptId = dept.lastInsertRowId;
    const post = await db.transact({ statements: [{ statementId: 'post.save', params: { post_code: 'server.post', post_name: '服务端岗位', post_sort: 93, status: '0' } }] });
    const postId = post.lastInsertRowId;

    await db.transact({ statements: [{ statementId: 'post.delete', params: { post_id: postId } }, { statementId: 'dept.delete', params: { deptId } }, { statementId: 'menu.delete', params: { menuId } }, { statementId: 'role.delete', params: { roleId } }] });
    return { menuIds: detail.menuIds.sort((a, b) => a - b), deptIds: detail.deptIds, versionIncreased: after.rows[0].v > before.rows[0].v, cycleRejected };
  });
  expect(result.menuIds).toEqual([1, 3, 11]);
  expect(result.deptIds).toEqual([103]);
  expect(result.versionIncreased).toBe(true);
  expect(result.cycleRejected).toBe(true);
});

test('字典、参数、公告与审计日志完整闭环', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const type = await db.transact({ statements: [{ statementId: 'dictType.save', params: { dict_name: '服务端字典', dict_type: 'server_dict', status: '0' } }] });
    const typeId = type.lastInsertRowId;
    const data = await db.transact({ statements: [{ statementId: 'dictData.save', params: { dict_type: 'server_dict', dict_label: '启用', dict_value: '1', dict_sort: 1, status: '0', is_default: 'Y' } }] });
    const options = await db.query('dictData.options', { dictType: 'server_dict' });
    await db.transact({ statements: [{ statementId: 'dictData.delete', params: { dict_code: data.lastInsertRowId } }, { statementId: 'dictType.delete', params: { dict_id: typeId } }] });

    const config = await db.transact({ statements: [{ statementId: 'config.save', params: { config_name: '服务端参数', config_key: 'server.config', config_value: '42', config_type: 'Y' } }] });
    const configValue = await db.query('config.byKey', { configKey: 'server.config' });
    const operLog = await db.query('operLog.list', { page: 1, pageSize: 20, module: 'config' });

    const notice = await db.transact({ statements: [{ statementId: 'notice.save', params: { notice_title: '服务端公告', notice_type: '2', notice_content: '<p>正文</p><script>alert(1)</script>', status: '0' } }] });
    const noticeId = notice.lastInsertRowId;
    await db.transact({ statements: [{ statementId: 'notice.read', params: { userId: 1, noticeId } }, { statementId: 'notice.read', params: { userId: 1, noticeId } }] });
    const readers = await db.query('notice.readUsers', { noticeId });
    const notices = await db.query('notice.list', { page: 1, pageSize: 10, noticeTitle: '服务端公告' });
    await db.transact({ statements: [{ statementId: 'notice.delete', params: { notice_id: noticeId } }, { statementId: 'config.delete', params: { config_id: config.lastInsertRowId } }] });
    return { optionCount: options.rows.length, configValue: configValue.config_value, operLogTotal: operLog.total, readerCount: readers.rows.length, readCount: notices.rows[0].read_count };
  });
  expect(result).toMatchObject({ optionCount: 1, configValue: '42', readerCount: 1, readCount: 1 });
  expect(result.operLogTotal).toBeGreaterThan(0);
});

test('在线 Presence、定向下线与登录日志在服务端生效', async ({ page, browser }) => {
  await login(page);
  const context = await browser.newContext();
  const second = await context.newPage();
  await login(second, 'ry', 'admin123');
  const before = await page.evaluate(async () => (await window.__ruoyi.client.presenceList()).rows.length);
  expect(before).toBe(2);
  await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const rows = (await db.presenceList()).rows;
    const target = rows.find((row) => row.login_name === 'ry');
    await db.transact({ statements: [{ statementId: 'online.revoke', params: { sessionId: target.session_id } }] });
  });
  await second.bringToFront();
  await expect(second.getByRole('heading', { name: '欢迎回来', exact: true })).toBeVisible();
  const after = await page.evaluate(async () => (await window.__ruoyi.client.presenceList()).rows.length);
  expect(after).toBe(1);
  const loginLogs = await page.evaluate(async () => window.__ruoyi.client.query('loginLog.list', { page: 1, pageSize: 20 }));
  expect(loginLogs.total).toBeGreaterThan(0);
  await context.close();
});

test('服务端监控、指标历史、告警与 SQL 控制台', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const status = await db.status();
    const sqlite = await db.query('monitor.sqlite');
    await db.sampleMetricsNow();
    const history = await db.query('metric.history', { hours: 24 });
    const rule = await db.transact({ statements: [{ statementId: 'alert.ruleSave', params: { rule_name: '服务端告警', metric: 'operations', compare_operator: '>', threshold: -1, duration_seconds: 0, enabled: true } }] });
    await db.sampleMetricsNow();
    const events = await db.query('alert.eventList', { page: 1, pageSize: 20, status: 'alert' });
    const named = await db.runSql({ sql: 'SELECT :value AS value', mode: 'read', params: { value: 9 } });
    await db.runSql({ sql: "INSERT INTO sys_config(config_name, config_key, config_value, config_type) VALUES ('服务端SQL','server.sql','1','Y')", mode: 'write', params: [] });
    const updated = await db.query('config.byKey', { configKey: 'server.sql' });
    await db.runSql({ sql: "DELETE FROM sys_config WHERE config_key = 'server.sql'", mode: 'write', params: [] });
    let highRisk = '';
    try { await db.runSql({ sql: 'DROP TABLE sys_user', mode: 'write', params: [] }); } catch (error) { highRisk = error.message; }
    let timeout = '';
    try { await db.runSql({ sql: 'WITH RECURSIVE cnt(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM cnt WHERE x < 100000000) SELECT sum(x) FROM cnt', mode: 'read', params: [], maxMs: 50 }); } catch (error) { timeout = error.message; }
    await db.transact({ statements: [{ statementId: 'alert.ruleDelete', params: { rule_id: rule.lastInsertRowId } }] });
    return { status, sqlite, history: history.total, alertEvents: events.total, named: named.rows[0].value, updated: updated.config_value, highRisk, timeout };
  });
  expect(result.status).toMatchObject({ ready: true, vfs: 'server-file', inTransaction: false });
  expect(result.sqlite.tableCount).toBeGreaterThan(20);
  expect(result.history).toBeGreaterThan(0);
  expect(result.alertEvents).toBeGreaterThan(0);
  expect(result.named).toBe(9);
  expect(result.updated).toBe('1');
  expect(result.highRisk).toContain('高风险');
  expect(result.timeout).toContain('超时');
});

test('服务端数据库导出、非法导入拒绝与有效导入恢复', async ({ page }) => {
  await login(page);
  const bytes = await page.evaluate(async () => Array.from(await window.__ruoyi.client.exportDatabase()));
  expect(new TextDecoder().decode(Uint8Array.from(bytes.slice(0, 16)))).toBe('SQLite format 3\0');
  await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    await db.transact({ statements: [{ statementId: 'config.save', params: { config_name: '导入前', config_key: 'before.import', config_value: '1', config_type: 'Y' } }] });
  });
  await page.evaluate(async (data) => {
    await window.__ruoyi.client.importDatabase(Uint8Array.from(data), 'admin.sqlite');
  }, bytes);
  const after = await page.evaluate(async () => window.__ruoyi.client.query('config.byKey', { configKey: 'before.import' }));
  expect(after).toBeNull();
  let invalid = '';
  try { await page.evaluate(async () => window.__ruoyi.client.importDatabase(Uint8Array.from([1, 2, 3]), 'bad.sqlite')); } catch (error) { invalid = error.message; }
  expect(invalid).toContain('数据库文件');
});

test('服务端定时任务在无浏览器页面时执行且支持暂停恢复', async ({ page, browser }) => {
  await login(page);
  const jobId = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const created = await db.transact({ statements: [{ statementId: 'job.save', params: { job_name: '服务端常驻任务', job_group: 'DEFAULT', invoke_target: 'db.check', cron_expression: '* * * * *', misfire_policy: '3', concurrent: '1', status: '0' } }] });
    return created.lastInsertRowId;
  });
  await page.evaluate(async (id) => {
    const db = window.__ruoyi.client;
    await db.runSql({ sql: 'UPDATE sys_job SET next_run_at = ? WHERE job_id = ?', mode: 'write', params: [new Date(Date.now() - 1000).toISOString(), id] });
  }, jobId);
  await page.close();
  await new Promise((resolve) => setTimeout(resolve, 6500));

  const verifier = await browser.newPage();
  await login(verifier);
  const firstCount = await verifier.evaluate(async () => {
    const logs = await window.__ruoyi.client.query('job.logList', { page: 1, pageSize: 100 });
    return logs.rows.filter((row) => row.job_name === '服务端常驻任务').length;
  });
  expect(firstCount).toBeGreaterThan(0);

  await verifier.evaluate(async (id) => {
    const db = window.__ruoyi.client;
    await db.pauseScheduler();
    await db.runSql({ sql: 'UPDATE sys_job SET next_run_at = ? WHERE job_id = ?', mode: 'write', params: [new Date(Date.now() - 1000).toISOString(), id] });
  }, jobId);
  await new Promise((resolve) => setTimeout(resolve, 6000));
  const pausedCount = await verifier.evaluate(async () => {
    const logs = await window.__ruoyi.client.query('job.logList', { page: 1, pageSize: 100 });
    return logs.rows.filter((row) => row.job_name === '服务端常驻任务').length;
  });
  expect(pausedCount).toBe(firstCount);

  await verifier.evaluate(async (id) => {
    const db = window.__ruoyi.client;
    await db.resumeScheduler();
    await db.runSql({ sql: 'UPDATE sys_job SET next_run_at = ? WHERE job_id = ?', mode: 'write', params: [new Date(Date.now() - 1000).toISOString(), id] });
  }, jobId);
  await new Promise((resolve) => setTimeout(resolve, 6000));
  const resumedCount = await verifier.evaluate(async () => {
    const logs = await window.__ruoyi.client.query('job.logList', { page: 1, pageSize: 100 });
    return logs.rows.filter((row) => row.job_name === '服务端常驻任务').length;
  });
  expect(resumedCount).toBeGreaterThan(pausedCount);
  await verifier.close();
});

test('表单条件联动、物理表提交与非图片附件在服务端可用', async ({ page }) => {
  await login(page);
  const formKey = 'server.advanced.form';
  await page.evaluate(async (key) => {
    const db = window.__ruoyi.client;
    const definition = { fields: [
      { name: 'category', label: '分类', type: 'select', required: true, options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }] },
      { name: 'detail', label: '详情', type: 'text', required: true, visibleIf: { field: 'category', operator: 'eq', value: 'a' } },
      { name: 'title', label: '标题', type: 'text', required: true },
      { name: 'content', label: '内容', type: 'textarea', required: true },
      { name: 'file', label: '附件', type: 'file', required: true }
    ] };
    const settings = { submitText: '提交表单', successMessage: '服务端表单提交成功', columns: 1, targetTable: 'sys_notice', submitMode: 'insert', fieldMapping: { title: 'notice_title', content: 'notice_content' }, keyMapping: {} };
    const saved = await db.transact({ statements: [{ statementId: 'form.save', params: { form_name: '服务端高级表单', form_key: key, definition_json: JSON.stringify(definition), settings_json: JSON.stringify(settings), target_table: 'sys_notice', submit_mode: 'insert', field_mapping_json: JSON.stringify(settings.fieldMapping), target_key_mapping_json: '{}' } }] });
    await db.transact({ statements: [{ statementId: 'form.publish', params: { form_id: saved.statementResults[0].id } }] });
  }, formKey);
  await page.evaluate((key) => { location.hash = `#/tools/form-fill?formKey=${key}`; }, formKey);
  await expect(page.getByRole('heading', { name: '服务端高级表单', exact: true })).toBeVisible();
  await expect(page.locator('[data-field-name="detail"]')).toBeHidden();
  await page.locator('select[name="category"]').selectOption('a');
  await expect(page.locator('[data-field-name="detail"]')).toBeVisible();
  await page.locator('input[name="detail"]').fill('服务端详情');
  await page.locator('input[name="title"]').fill('服务端表单公告');
  await page.locator('textarea[name="content"]').fill('服务端表单内容');
  await page.locator('input[type="file"]').setInputFiles({ name: 'server.txt', mimeType: 'text/plain', buffer: Buffer.from('server attachment') });
  await page.getByRole('button', { name: '提交表单', exact: true }).click();
  await expect(page.getByRole('heading', { name: '服务端表单提交成功', exact: true })).toBeVisible();
  const result = await page.evaluate(async (key) => {
    const db = window.__ruoyi.client;
    const form = (await db.query('form.list', { page: 1, pageSize: 100, keyword: key })).rows[0];
    const submissions = await db.query('form.submissionList', { formId: form.form_id, page: 1, pageSize: 10 });
    const detail = await db.query('form.submissionDetail', { submissionId: submissions.rows[0].submission_id });
    const attachments = await db.query('form.attachmentList', { submissionId: submissions.rows[0].submission_id });
    const notice = await db.query('notice.list', { page: 1, pageSize: 10, noticeTitle: '服务端表单公告' });
    return { total: submissions.total, attachments: attachments.rows.length, payload: detail.payload, notice: notice.total };
  }, formKey);
  expect(result.total).toBe(1);
  expect(result.attachments).toBe(1);
  expect(result.payload).toMatchObject({ category: 'a', detail: '服务端详情', title: '服务端表单公告' });
  expect(result.notice).toBe(1);
});

test('代码生成器 ZIP、一键安装与动态 CRUD 在服务端可用', async ({ page }) => {
  await login(page);
  await page.evaluate(() => { location.hash = '#/tools/generator'; });
  await expect(page.locator('.generator-layout')).toBeVisible();
  await page.locator('[data-table-select]').selectOption('sys_post');
  await expect(page.locator('.code-preview')).toContainText('client.runSql');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: '下载 ZIP', exact: true }).click()
  ]);
  expect(download.suggestedFilename()).toBe('post-crud.zip');
  const files = unzipSync(await fs.readFile(await download.path()));
  expect(Object.keys(files)).toContain('post-crud/pages/post-page.js');
  await page.getByRole('button', { name: '安装到应用', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'sys_post', exact: true, level: 1 })).toBeVisible();
  await expect(page.locator('tbody')).toContainText('研发工程师');
});

test('两个独立浏览器上下文共享数据并收到服务端事件', async ({ page, browser }) => {
  await login(page);
  const context = await browser.newContext();
  const second = await context.newPage();
  await login(second);
  const loginName = `shared.${Date.now()}`;
  await page.evaluate(async (name) => {
    await window.__ruoyi.client.transact({ operation: 'user.save', entity: 'user', statements: [{ statementId: 'user.save', params: { login_name: name, user_name: '共享用户', password: 'sharedpass123', status: '0' } }] });
  }, loginName);
  const rows = await second.evaluate(async (name) => window.__ruoyi.client.query('user.list', { page: 1, pageSize: 100, loginName: name }), loginName);
  expect(rows.rows.some((row) => row.login_name === loginName)).toBe(true);
  const eventTypes = await second.evaluate(async () => {
    const token = sessionStorage.getItem('ruoyi.token');
    const response = await fetch('/api/events?after=0', { headers: { authorization: `Bearer ${token}` } });
    const data = await response.json();
    return data.events.map((event) => event.type);
  });
  expect(eventTypes).toContain('db.changed');
  await context.close();
});
