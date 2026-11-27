import { expect, test } from 'playwright/test';

async function login(page) {
  await page.goto('/');
  await page.waitForSelector('[data-login]');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page.locator('.metric-grid')).toBeVisible();
}

test('服务端模式登录、查询与新增用户', async ({ page }) => {
  await login(page);
  expect(await page.evaluate(() => window.__ruoyi.client.mode)).toBe('server');
  await page.evaluate(() => { location.hash = '#/system/user'; });
  await expect(page.locator('.user-tree-layout')).toBeVisible();
  await page.getByRole('button', { name: '新增', exact: true }).click();
  const modal = page.locator('.modal-card');
  await modal.locator('input[name="login_name"]').fill('server.e2e');
  await modal.locator('input[name="user_name"]').fill('服务端 E2E');
  await modal.locator('input[name="password"]').fill('serverpass123');
  await modal.getByRole('button', { name: '保存', exact: true }).click();
  await expect(modal).toHaveCount(0);
  await expect(page.locator('tbody')).toContainText('server.e2e');
});

test('两个浏览器上下文共享同一服务端数据库', async ({ browser }) => {
  const contextA = await browser.newContext();
  const contextB = await browser.newContext();
  const pageA = await contextA.newPage();
  const pageB = await contextB.newPage();
  await login(pageA);
  await login(pageB);
  const loginName = `shared.${Date.now()}`;
  await pageA.evaluate(async (name) => {
    await window.__ruoyi.client.transact({ operation: 'user.save', entity: 'user', statements: [{ statementId: 'user.save', params: { login_name: name, user_name: '共享用户', password: 'sharedpass123', status: '0' } }] });
  }, loginName);
  const rows = await pageB.evaluate(async (name) => {
    const result = await window.__ruoyi.client.query('user.list', { page: 1, pageSize: 100, loginName: name });
    return result.rows;
  }, loginName);
  expect(rows.some((row) => row.login_name === loginName)).toBe(true);
  await contextA.close();
  await contextB.close();
});

test('服务端事件轮询与调度状态可用', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const client = window.__ruoyi.client;
    const before = await client.query('user.list', { page: 1, pageSize: 1 });
    await client.transact({ operation: 'user.status', entity: 'user', statements: [{ statementId: 'user.status', params: { userId: 2, status: '0' } }] });
    const token = sessionStorage.getItem('ruoyi.token');
    const validated = await client.validateSession(token);
    if (!validated.valid) throw new Error(`RPC 会话校验失败: ${token?.length || 0}`);
    const eventResponse = await fetch('/api/events?after=0', { headers: { authorization: `Bearer ${token}` } });
    const events = await eventResponse.json();
    if (!eventResponse.ok) throw new Error(JSON.stringify(events));
    return { total: before.total, types: events.events.map((event) => event.type), scheduler: await client.schedulerStatus() };
  });
  expect(result.types).toContain('db.changed');
  expect(result.scheduler.enabled).toBe(true);
});

test('服务端模式在 390px H5 视口无横向溢出', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  await page.evaluate(() => { location.hash = '#/system/user'; });
  await expect(page.locator('.user-tree-layout')).toBeVisible();
  const metrics = await page.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth }));
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.width + 1);
});
