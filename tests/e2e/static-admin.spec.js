import { expect, test } from 'playwright/test';

test('login, query SQLite and export a valid database', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '欢迎回来' })).toBeVisible();
  await page.getByRole('button', { name: '登录' }).click();
  await expect(page.getByRole('heading', { name: '工作台', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '导出备份', exact: true })).toHaveCount(0);
  await expect(page.getByText('本地数据库已连接', { exact: true })).toHaveCount(0);

  const result = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const users = await db.query('user.list', { page: 1, pageSize: 10 });
    const beforeAudit = await db.query('operLog.summary');
    const bytes = await db.exportDatabase();
    const afterAudit = await db.query('operLog.summary');
    return {
      total: users.total,
      names: users.rows.map((row) => row.login_name),
      header: new TextDecoder().decode(bytes.slice(0, 16)),
      size: bytes.length,
      auditDelta: afterAudit.total - beforeAudit.total
    };
  });
  expect(result.total).toBeGreaterThanOrEqual(2);
  expect(result.names).toContain('admin');
  expect(result.header).toBe('SQLite format 3\0');
  expect(result.size).toBeGreaterThan(4096);
  expect(result.auditDelta).toBe(1);
});

test('user page renders SQL-paginated rows', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '登录' }).click();
  await expect(page.getByRole('heading', { name: '工作台', exact: true })).toBeVisible();
  await page.evaluate(() => { location.hash = '#/system/user'; });
  await expect(page.getByRole('heading', { name: '用户管理', exact: true })).toBeVisible();
  await expect(page.locator('tbody')).toContainText('admin');
  await expect(page.locator('tbody')).toContainText('ry');
});
