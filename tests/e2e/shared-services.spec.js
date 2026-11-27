import { expect, test } from 'playwright/test';

test.setTimeout(90000);

async function login(page) {
  await page.goto('/');
  await page.getByRole('button', { name: '登录' }).click();
  await expect(page.getByRole('heading', { name: '工作台', exact: true })).toBeVisible();
}

test('SharedWorker 多标签页 Presence 与定向强制下线', async ({ page, context }) => {
  await login(page);
  const second = await context.newPage();
  await login(second);
  const before = await page.evaluate(async () => (await window.__ruoyi.client.presenceList()).rows.length);
  expect(before).toBe(2);
  await page.evaluate(() => { location.hash = '#/audit/online'; });
  await expect(page.getByRole('heading', { name: '在线用户', exact: true, level: 1 })).toBeVisible();
  await expect(page.locator('tbody tr')).toHaveCount(2);
  await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const presence = await db.presenceList();
    const target = presence.rows.find((row) => row.client_id !== db.clientId);
    await db.transact({ statements: [{ statementId: 'online.revoke', params: { sessionId: target.token_hash } }] });
  });
  await expect(second.getByRole('heading', { name: '欢迎回来', exact: true })).toBeVisible();
  const after = await page.evaluate(async () => (await window.__ruoyi.client.presenceList()).rows.length);
  expect(after).toBe(1);
});

test('SharedWorker 后台调度、指标采样与告警', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const job = await db.transact({ statements: [{ statementId: 'job.save', params: { job_name: '共享后台任务', job_group: 'DEFAULT', invoke_target: 'db.check', cron_expression: '* * * * *', misfire_policy: '3', concurrent: '1', status: '0', remark: '' } }] });
    const jobId = job.statementResults[0].id;
    await new Promise((resolve) => setTimeout(resolve, 6500));
    const logs = await db.query('job.logList', { page: 1, pageSize: 100 });
    const scheduler = await db.schedulerStatus();
    await db.sampleMetricsNow();
    const history = await db.query('metric.history', { hours: 24 });
    const rule = await db.transact({ statements: [{ statementId: 'alert.ruleSave', params: { rule_name: '共享告警', metric: 'operations', compare_operator: '>', threshold: -1, duration_seconds: 0, enabled: true } }] });
    await db.sampleMetricsNow();
    const events = await db.query('alert.eventList', { page: 1, pageSize: 20, status: 'alert' });
    await db.transact({ statements: [{ statementId: 'job.delete', params: { job_id: jobId } }, { statementId: 'alert.ruleDelete', params: { rule_id: rule.statementResults[0].id } }] });
    return {
      jobLogs: logs.rows.filter((row) => row.job_name === '共享后台任务').length,
      schedulerEnabled: scheduler.enabled,
      metricSnapshots: history.total,
      alertEvents: events.total
    };
  });
  expect(result.jobLogs).toBeGreaterThan(0);
  expect(result.schedulerEnabled).toBe(true);
  expect(result.metricSnapshots).toBeGreaterThan(0);
  expect(result.alertEvents).toBeGreaterThan(0);
});

test('动态页面路由与生成器一键安装', async ({ page }) => {
  await login(page);
  await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    await db.transact({ statements: [{ statementId: 'page.save', params: { page_key: 'dynamic/posts', title: '动态岗位', page_type: 'crud', permission: 'system:post:list', definition_json: JSON.stringify({ table: 'sys_post', title: '动态岗位', columns: ['post_id', 'post_code', 'post_name', 'post_sort', 'status'], primaryKeys: ['post_id'], filters: ['post_code', 'post_name'] }) } }] });
  });
  await page.evaluate(() => { location.hash = '#/dynamic/posts'; });
  await expect(page.getByRole('heading', { name: '动态岗位', exact: true, level: 1 })).toBeVisible();
  await expect(page.locator('tbody')).toContainText('研发工程师');
  await page.evaluate(() => { location.hash = '#/tools/generator'; });
  await expect(page.getByRole('heading', { name: '代码生成器', exact: true })).toBeVisible();
  await page.locator('[data-table-select]').selectOption('sys_post');
  await page.getByRole('button', { name: '安装到应用', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'sys_post', exact: true, level: 1 })).toBeVisible();
  await expect(page.locator('tbody')).toContainText('研发工程师');
});

test('表单条件联动、物理表提交与非图片附件', async ({ page }) => {
  await login(page);
  const formKey = 'advanced.e2e';
  await page.evaluate(async (key) => {
    const db = window.__ruoyi.client;
    const definition = { fields: [
      { name: 'category', label: '分类', type: 'select', required: true, options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }] },
      { name: 'detail', label: '详情', type: 'text', required: true, visibleIf: { field: 'category', operator: 'eq', value: 'a' } },
      { name: 'title', label: '标题', type: 'text', required: true },
      { name: 'content', label: '内容', type: 'textarea', required: true },
      { name: 'file', label: '附件', type: 'file', required: true }
    ] };
    const settings = { submitText: '提交表单', successMessage: '高级表单提交成功', columns: 1, targetTable: 'sys_notice', submitMode: 'insert', fieldMapping: { title: 'notice_title', content: 'notice_content' }, keyMapping: {} };
    const saved = await db.transact({ statements: [{ statementId: 'form.save', params: { form_name: '高级E2E表单', form_key: key, definition_json: JSON.stringify(definition), settings_json: JSON.stringify(settings), target_table: 'sys_notice', submit_mode: 'insert', field_mapping_json: JSON.stringify(settings.fieldMapping), target_key_mapping_json: '{}' } }] });
    await db.transact({ statements: [{ statementId: 'form.publish', params: { form_id: saved.statementResults[0].id } }] });
  }, formKey);
  await page.evaluate((key) => { location.hash = `#/tools/form-fill?formKey=${key}`; }, formKey);
  await expect(page.getByRole('heading', { name: '高级E2E表单', exact: true })).toBeVisible();
  await expect(page.locator('[data-field-name="detail"]')).toBeHidden();
  await page.locator('select[name="category"]').selectOption('a');
  await expect(page.locator('[data-field-name="detail"]')).toBeVisible();
  await page.locator('input[name="detail"]').fill('详情内容');
  await page.locator('input[name="title"]').fill('高级E2E公告');
  await page.locator('textarea[name="content"]').fill('高级表单内容');
  await page.locator('input[type="file"]').setInputFiles({ name: 'test.txt', mimeType: 'text/plain', buffer: Buffer.from('hello attachment') });
  await page.getByRole('button', { name: '提交表单', exact: true }).click();
  await expect(page.getByRole('heading', { name: '高级表单提交成功', exact: true })).toBeVisible();
  const result = await page.evaluate(async (key) => {
    const db = window.__ruoyi.client;
    const form = await db.query('form.detail', { formId: (await db.query('form.list', { page: 1, pageSize: 100, keyword: key })).rows[0].form_id });
    const submissions = await db.query('form.submissionList', { formId: form.form_id, page: 1, pageSize: 10 });
    const detail = await db.query('form.submissionDetail', { submissionId: submissions.rows[0].submission_id });
    const attachments = await db.query('form.attachmentList', { submissionId: submissions.rows[0].submission_id });
    const notice = await db.query('notice.list', { page: 1, pageSize: 10, noticeTitle: '高级E2E公告' });
    return { submissionTotal: submissions.total, attachmentCount: attachments.rows.length, payload: detail.payload, noticeTotal: notice.total };
  }, formKey);
  expect(result.submissionTotal).toBe(1);
  expect(result.attachmentCount).toBe(1);
  expect(result.payload).toMatchObject({ category: 'a', detail: '详情内容', title: '高级E2E公告', content: '高级表单内容' });
  expect(result.noticeTotal).toBe(1);
});
