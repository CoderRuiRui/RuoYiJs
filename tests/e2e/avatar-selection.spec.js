import { expect, test } from 'playwright/test';

test.setTimeout(60000);

async function login(page) {
  await page.goto('/');
  await page.getByRole('button', { name: '登录' }).click();
  await expect(page.getByRole('heading', { name: '工作台', exact: true })).toBeVisible();
}

test('个人中心切换 SVG 头像并持久化，用户管理不再上传图片', async ({ page }) => {
  await login(page);
  await page.evaluate(() => { location.hash = '#/system/profile'; });
  await expect(page.getByRole('heading', { name: '个人中心', exact: true })).toBeVisible();

  const panel = page.locator('.profile-panel');
  await expect(panel.locator('.avatar-option')).toHaveCount(12);
  await expect(panel.locator('input[type="file"]')).toHaveCount(0);
  await expect(panel.locator('.avatar-option[data-avatar-key="avatar-01"]')).toHaveAttribute('aria-pressed', 'true');

  const before = await page.evaluate(async () => (await window.__ruoyi.client.query('user.profile')).avatar);
  expect(before).toBe('avatar-01');

  await panel.locator('.avatar-option[data-avatar-key="avatar-07"]').click();
  await expect(panel.locator('[data-avatar] .avatar')).toHaveAttribute('data-avatar-key', 'avatar-07');
  const unsaved = await page.evaluate(async () => (await window.__ruoyi.client.query('user.profile')).avatar);
  expect(unsaved).toBe('avatar-01');

  await Promise.all([
    page.waitForNavigation({ waitUntil: 'load' }).catch(() => {}),
    page.getByRole('button', { name: '保存资料', exact: true }).click()
  ]);
  await expect(page.getByRole('heading', { name: '个人中心', exact: true })).toBeVisible();
  await expect(page.locator('.profile-panel [data-avatar] .avatar')).toHaveAttribute('data-avatar-key', 'avatar-07');
  await expect(page.locator('[data-profile]')).toHaveAttribute('data-avatar-key', 'avatar-07');
  const saved = await page.evaluate(async () => (await window.__ruoyi.client.query('user.profile')).avatar);
  expect(saved).toBe('avatar-07');

  await page.evaluate(() => { location.hash = '#/system/user'; });
  await expect(page.getByRole('heading', { name: '用户管理', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '编辑', exact: true }).first().click();
  const modal = page.locator('.modal-card');
  await expect(modal).toBeVisible();
  await expect(modal.locator('input[type="file"]')).toHaveCount(0);
  await expect(modal.getByText('更换头像', { exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(modal).toHaveCount(0);
});