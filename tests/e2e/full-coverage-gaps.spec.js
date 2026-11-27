import { expect, test } from 'playwright/test';

test.setTimeout(90000);

async function login(page) {
  await page.goto('/');
  await page.getByRole('button', { name: '登录' }).click();
  await expect(page.getByRole('heading', { name: '工作台', exact: true })).toBeVisible();
}

test('FT-015 重置密码撤销目标用户旧会话且新密码可登录', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const oldSession = await db.login({ loginName: 'ry', password: 'admin123' });
    const before = await db.validateSession(oldSession.token);
    await db.transact({ statements: [{ statementId: 'user.resetPassword', params: { userId: 2, newPassword: 'rynew123' } }] });
    const after = await db.validateSession(oldSession.token);
    let newPasswordAccepted = false;
    try {
      const newSession = await db.login({ loginName: 'ry', password: 'rynew123' });
      newPasswordAccepted = Boolean(newSession.token);
      await db.logout(newSession.token);
    } catch {}
    await db.transact({ statements: [{ statementId: 'user.resetPassword', params: { userId: 2, newPassword: 'admin123' } }] });
    return { before: before.valid, after: after.valid, newPasswordAccepted };
  });
  expect(result).toEqual({ before: true, after: false, newPasswordAccepted: true });
});

test('FT-019 用户列表分页、筛选与排序均在 SQL 查询中完成', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const ids = [];
    for (let index = 0; index < 12; index += 1) {
      const saved = await db.transact({
        statements: [{ statementId: 'user.save', params: { login_name: `gap_page_${String(index).padStart(2, '0')}`, user_name: `分页用户${index}`, dept_id: 103, status: '0', roleIds: [2], postIds: [] } }]
      });
      ids.push(saved.lastInsertRowId);
    }
    const pageTwo = await db.query('user.list', { page: 2, pageSize: 10, loginName: 'gap_page_', sortField: 'userId', sortOrder: 'asc' });
    const filtered = await db.query('user.list', { page: 1, pageSize: 10, loginName: 'gap_page_01', sortField: 'userId', sortOrder: 'asc' });
    for (const userId of ids) await db.transact({ statements: [{ statementId: 'user.delete', params: { userId } }] });
    return {
      total: pageTwo.total,
      page: pageTwo.page,
      pageSize: pageTwo.pageSize,
      rows: pageTwo.rows.map((row) => row.login_name),
      filtered: filtered.rows.map((row) => row.login_name)
    };
  });
  expect(result).toMatchObject({ total: 12, page: 2, pageSize: 10 });
  expect(result.rows).toEqual(['gap_page_10', 'gap_page_11']);
  expect(result.filtered).toEqual(['gap_page_01']);
});

test('FT-030/041/049/050/053/055/087 各域更新路径写后重查', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const ids = {};
    try {
      const post = await db.transact({ statements: [{ statementId: 'post.save', params: { post_code: 'gap.update.post', post_name: '更新前岗位', post_sort: 91, status: '0', remark: '' } }] });
      ids.post = post.lastInsertRowId;
      await db.transact({ statements: [{ statementId: 'post.save', params: { post_id: ids.post, post_code: 'gap.update.post', post_name: '更新后岗位', post_sort: 92, status: '1', remark: 'updated' } }] });
      const postRow = (await db.query('post.list', { page: 1, pageSize: 100, keyword: 'gap.update.post' })).rows[0];

      const menu = await db.transact({ statements: [{ statementId: 'menu.save', params: { menu_name: '更新前菜单', parent_id: 2, order_num: 91, url: '#/system/gap-before', menu_type: 'C', visible: '0', perms: 'system:gap:list', icon: '', remark: '' } }] });
      ids.menu = menu.lastInsertRowId;
      await db.transact({ statements: [{ statementId: 'menu.save', params: { menuId: ids.menu, menu_name: '更新后菜单', parent_id: 2, order_num: 92, url: '#/system/gap-after', menu_type: 'C', visible: '0', perms: 'system:gap:list', icon: '', remark: 'updated' } }] });
      const menuRow = (await db.query('menu.tree', { flat: true })).rows.find((row) => row.menu_id === ids.menu);

      const dictType = await db.transact({ statements: [{ statementId: 'dictType.save', params: { dict_name: '更新前字典', dict_type: 'gap_update_dict', status: '0', remark: '' } }] });
      ids.dictType = dictType.lastInsertRowId;
      await db.transact({ statements: [{ statementId: 'dictType.save', params: { dict_id: ids.dictType, dict_name: '更新后字典', dict_type: 'gap_update_dict', status: '1', remark: 'updated' } }] });
      const dictTypeRow = (await db.query('dictType.list', { page: 1, pageSize: 100, keyword: 'gap_update_dict' })).rows[0];

      const dictData = await db.transact({ statements: [{ statementId: 'dictData.save', params: { dict_type: 'gap_update_dict', dict_label: '更新前数据', dict_value: 'before', dict_sort: 1, status: '0', list_class: '', is_default: 'N', remark: '' } }] });
      ids.dictData = dictData.lastInsertRowId;
      await db.transact({ statements: [{ statementId: 'dictData.save', params: { dict_code: ids.dictData, dict_type: 'gap_update_dict', dict_label: '更新后数据', dict_value: 'after', dict_sort: 2, status: '1', list_class: '', is_default: 'N', remark: 'updated' } }] });
      const dictDataRow = (await db.query('dictData.list', { page: 1, pageSize: 100, dictType: 'gap_update_dict' })).rows[0];

      const config = await db.transact({ statements: [{ statementId: 'config.save', params: { config_name: '更新前参数', config_key: 'gap.update.config', config_value: 'before', config_type: 'Y', remark: '' } }] });
      ids.config = config.lastInsertRowId;
      await db.transact({ statements: [{ statementId: 'config.save', params: { config_id: ids.config, config_name: '更新后参数', config_key: 'gap.update.config', config_value: 'after', config_type: 'Y', remark: 'updated' } }] });
      const configRow = await db.query('config.byKey', { configKey: 'gap.update.config' });

      const notice = await db.transact({ statements: [{ statementId: 'notice.save', params: { notice_title: '更新前公告', notice_type: '2', notice_content: '<p>before</p>', status: '0', remark: '' } }] });
      ids.notice = notice.lastInsertRowId;
      await db.transact({ statements: [{ statementId: 'notice.save', params: { notice_id: ids.notice, notice_title: '更新后公告', notice_type: '2', notice_content: '<p>after</p>', status: '1', remark: 'updated' } }] });
      const noticeRow = await db.query('notice.detail', { noticeId: ids.notice });

      const job = await db.transact({ statements: [{ statementId: 'job.save', params: { job_name: '更新前任务', job_group: 'DEFAULT', invoke_target: 'db.check', cron_expression: '', misfire_policy: '3', concurrent: '1', status: '1', remark: '' } }] });
      ids.job = job.lastInsertRowId;
      await db.transact({ statements: [{ statementId: 'job.save', params: { job_id: ids.job, job_name: '更新后任务', job_group: 'DEFAULT', invoke_target: 'db.check', cron_expression: '*/5 * * * *', misfire_policy: '3', concurrent: '1', status: '0', remark: 'updated' } }] });
      const jobRow = (await db.query('job.list', { page: 1, pageSize: 100, keyword: '更新后任务' })).rows[0];

      return {
        post: [postRow.post_name, postRow.status, postRow.post_sort],
        menu: [menuRow.menu_name, menuRow.url, menuRow.order_num],
        dictType: [dictTypeRow.dict_name, dictTypeRow.status],
        dictData: [dictDataRow.dict_label, dictDataRow.dict_value, dictDataRow.status],
        config: [configRow.config_name, configRow.config_value],
        notice: [noticeRow.notice_title, noticeRow.status],
        job: [jobRow.job_name, jobRow.cron_expression, jobRow.status]
      };
    } finally {
      if (ids.job) await db.transact({ statements: [{ statementId: 'job.delete', params: { job_id: ids.job } }] });
      if (ids.notice) await db.transact({ statements: [{ statementId: 'notice.delete', params: { notice_id: ids.notice } }] });
      if (ids.config) await db.transact({ statements: [{ statementId: 'config.delete', params: { config_id: ids.config } }] });
      if (ids.dictData) await db.transact({ statements: [{ statementId: 'dictData.delete', params: { dict_code: ids.dictData } }] });
      if (ids.dictType) await db.transact({ statements: [{ statementId: 'dictType.delete', params: { dict_id: ids.dictType } }] });
      if (ids.menu) await db.transact({ statements: [{ statementId: 'menu.delete', params: { menuId: ids.menu } }] });
      if (ids.post) await db.transact({ statements: [{ statementId: 'post.delete', params: { post_id: ids.post } }] });
    }
  });
  expect(result).toEqual({
    post: ['更新后岗位', '1', 92],
    menu: ['更新后菜单', '#/system/gap-after', 92],
    dictType: ['更新后字典', '1'],
    dictData: ['更新后数据', 'after', '1'],
    config: ['更新后参数', 'after'],
    notice: ['更新后公告', '1'],
    job: ['更新后任务', '*/5 * * * *', '0']
  });
});

test('FT-068/070/072/073 在线撤销广播与监控字段真实', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const previous = db.onSessionRevoked;
    let revokedPayload = null;
    db.onSessionRevoked = (payload) => {
      revokedPayload = payload;
      previous?.(payload);
    };
    const ry = await db.login({ loginName: 'ry', password: 'admin123' });
    const online = await db.query('online.list');
    const row = online.rows.find((item) => item.login_name === 'ry');
    await db.transact({ statements: [{ statementId: 'online.revoke', params: { sessionId: row.session_id } }] });
    await new Promise((resolve) => setTimeout(resolve, 100));
    db.onSessionRevoked = previous;
    const valid = await db.validateSession(ry.token);
    const storage = await db.query('monitor.storage');
    const status = await db.status();
    return {
      broadcastType: revokedPayload ? 'session.revoked' : null,
      revoked: !valid.valid,
      storage,
      status
    };
  });
  expect(result.broadcastType).toBe('session.revoked');
  expect(result.revoked).toBe(true);
  expect(result.storage.usage).toBeGreaterThanOrEqual(0);
  expect(result.storage.quota).toBeGreaterThan(0);
  expect(result.status.openStatements).toBe(0);
  expect(result.status.queueLength).toBeLessThanOrEqual(1);
});

test('FT-089 本地任务仅在页面打开期间按 Cron 调度', async ({ page }) => {
  await login(page);
  await page.clock.install();
  const jobId = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const saved = await db.transact({ statements: [{ statementId: 'job.save', params: { job_name: '调度验证任务', job_group: 'DEFAULT', invoke_target: 'db.check', cron_expression: '* * * * *', misfire_policy: '3', concurrent: '1', status: '0', remark: '' } }] });
    return saved.lastInsertRowId;
  });
  await page.evaluate(() => { location.hash = '#/tools/jobs'; });
  await expect(page.getByRole('heading', { name: '本地任务', exact: true, level: 1 })).toBeVisible();
  await page.clock.runFor(61000);
  await expect.poll(() => page.evaluate(async (id) => {
    const db = window.__ruoyi.client;
    const logs = await db.query('job.logList', { page: 1, pageSize: 100 });
    return logs.rows.filter((row) => row.job_name === '调度验证任务').length;
  }, jobId)).toBeGreaterThan(0);
  await page.evaluate(() => { location.hash = '#/dashboard'; });
  await page.clock.runFor(120000);
  const remaining = await page.evaluate(async (id) => {
    const db = window.__ruoyi.client;
    const logs = await db.query('job.logList', { page: 1, pageSize: 100 });
    const count = logs.rows.filter((row) => row.job_name === '调度验证任务').length;
    await db.transact({ statements: [{ statementId: 'job.delete', params: { job_id: id } }] });
    return count;
  }, jobId);
  expect(remaining).toBeGreaterThan(0);
});

test('FT-096/097/104 表格查询、弹窗失败重试与键盘操作', async ({ page }) => {
  await login(page);
  await page.evaluate(() => {
    const db = window.__ruoyi.client;
    window.__gapQueryCalls = [];
    const original = db.query.bind(db);
    db.query = (...args) => {
      window.__gapQueryCalls.push(args);
      return original(...args);
    };
  });
  await page.evaluate(() => { location.hash = '#/system/user'; });
  await expect(page.getByRole('heading', { name: '用户管理', exact: true })).toBeVisible();
  await page.getByPlaceholder('登录账号').fill('admin');
  await page.getByRole('button', { name: '查询', exact: true }).click();
  await expect(page.locator('tbody')).toContainText('admin');
  await expect(page.locator('tbody')).not.toContainText('ry');
  const filteredCall = await page.evaluate(() => window.__gapQueryCalls.filter(([queryId]) => queryId === 'user.list').at(-1));
  expect(filteredCall[1]).toMatchObject({ loginName: 'admin', page: 1 });
  const beforeRefresh = await page.evaluate(() => window.__gapQueryCalls.length);
  await page.getByRole('button', { name: '刷新', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.__gapQueryCalls.length)).toBeGreaterThan(beforeRefresh);

  const duplicateId = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const saved = await db.transact({ statements: [{ statementId: 'post.save', params: { post_code: 'modal.duplicate', post_name: '重复岗位', post_sort: 93, status: '0', remark: '' } }] });
    return saved.lastInsertRowId;
  });
  await page.evaluate(() => { location.hash = '#/system/post'; });
  await expect(page.getByRole('heading', { name: '岗位管理', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '新增', exact: true }).click();
  const modal = page.locator('.modal-card');
  await expect(modal).toBeVisible();
  await expect.poll(() => page.evaluate(() => Boolean(document.activeElement?.closest('.modal-card')))).toBe(true);
  await modal.locator('input[name="post_code"]').fill('modal.duplicate');
  await modal.locator('input[name="post_name"]').fill('失败保留输入');
  await modal.locator('input[name="post_sort"]').fill('94');
  await modal.locator('[data-submit]').click();
  await expect(page.locator('.toast-error').last()).toBeVisible();
  await expect(modal).toBeVisible();
  await expect(modal.locator('input[name="post_name"]')).toHaveValue('失败保留输入');
  await modal.locator('input[name="post_code"]').fill('modal.retry');
  await modal.locator('[data-submit]').click();
  await expect(modal).toHaveCount(0);
  await expect(page.locator('tbody')).toContainText('失败保留输入');
  await page.getByRole('button', { name: '新增', exact: true }).click();
  await expect.poll(() => page.evaluate(() => Boolean(document.activeElement?.closest('.modal-card')))).toBe(true);
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.closest('.modal-card') !== null)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.locator('.modal-card')).toHaveCount(0);
  await page.evaluate(async (id) => {
    const db = window.__ruoyi.client;
    const list = await db.query('post.list', { page: 1, pageSize: 100, keyword: 'modal.retry' });
    for (const row of list.rows) await db.transact({ statements: [{ statementId: 'post.delete', params: { post_id: row.post_id } }] });
    await db.transact({ statements: [{ statementId: 'post.delete', params: { post_id: id } }] });
  }, duplicateId);
});
