import { expect, test } from 'playwright/test';

async function login(page) {
  await page.goto('/');
  await page.getByRole('button', { name: '登录' }).click();
  await expect(page.getByRole('heading', { name: '工作台', exact: true })).toBeVisible();
}

test('侧栏菜单层级与原 RuoYi 一致', async ({ page }) => {
  await login(page);
  const systemGroup = page.locator('.menu-group').filter({ has: page.locator('.menu-group-title', { hasText: '系统管理' }) });
  const monitorGroup = page.locator('.menu-group').filter({ has: page.locator('.menu-group-title', { hasText: '系统监控' }) });
  await expect(systemGroup.getByRole('button', { name: '通知公告', exact: true })).toHaveCount(1);
  await expect(monitorGroup.getByRole('button', { name: '在线用户', exact: true })).toHaveCount(1);
  await expect(monitorGroup.getByRole('button', { name: '本地任务', exact: true })).toHaveCount(1);
  await expect(monitorGroup.locator('.menu-item', { hasText: '监控概览' })).toHaveCount(1);
  await expect(page.getByRole('button', { name: '表单中心', exact: true })).toHaveCount(0);
});

test('用户管理左侧部门树可展开收起并按部门筛选', async ({ page }) => {
  await login(page);
  await page.evaluate(() => { location.hash = '#/system/user'; });
  await expect(page.getByRole('heading', { name: '用户管理', exact: true })).toBeVisible();
  const tree = page.locator('.user-tree-layout .tree-panel');
  await expect(tree.getByRole('button', { name: '收起全部' })).toBeVisible();
  await expect(tree.locator('[data-node-id="103"] .tree-toggle')).toHaveCount(0);
  await tree.locator('[data-node-id="100"] > .tree-row .tree-toggle').click();
  await expect(tree.getByRole('button', { name: '深圳总公司', exact: true })).toBeHidden();
  await tree.locator('[data-node-id="100"] > .tree-row .tree-toggle').click();
  await expect(tree.getByRole('button', { name: '深圳总公司', exact: true })).toBeVisible();
  await tree.getByRole('button', { name: '收起全部' }).click();
  await expect(tree.getByRole('button', { name: '深圳总公司', exact: true })).toBeHidden();
  await tree.getByRole('button', { name: '展开全部' }).click();
  await expect(tree.getByRole('button', { name: '深圳总公司', exact: true })).toBeVisible();
  await tree.getByRole('button', { name: '研发部门', exact: true }).click();
  await expect(page.locator('tbody')).toContainText('admin');
  await expect(page.locator('tbody')).not.toContainText('ry');
});

test('部门管理树表支持全部展开和全部收起', async ({ page }) => {
  await login(page);
  await page.evaluate(() => { location.hash = '#/system/dept'; });
  await expect(page.getByRole('heading', { name: '部门管理', exact: true })).toBeVisible();
  const table = page.locator('.tree-table-panel');
  await table.locator('tr[data-node-id="100"] .tree-toggle').click();
  await expect(table.getByText('深圳总公司', { exact: true })).toBeHidden();
  await table.locator('tr[data-node-id="100"] .tree-toggle').click();
  await expect(table.getByText('深圳总公司', { exact: true })).toBeVisible();
  await table.getByRole('button', { name: '收起全部' }).click();
  await expect(table.getByText('深圳总公司', { exact: true })).toBeHidden();
  await table.getByRole('button', { name: '展开全部' }).click();
  await expect(table.getByText('深圳总公司', { exact: true })).toBeVisible();
});

test('菜单管理树表支持全部展开和全部收起', async ({ page }) => {
  await login(page);
  await page.evaluate(() => { location.hash = '#/system/menu'; });
  await expect(page.getByRole('heading', { name: '菜单管理', exact: true })).toBeVisible();
  const table = page.locator('.tree-table-panel');
  await expect(table.locator('tr[data-node-id="1"]')).toContainText('菜单');
  await expect(table.locator('tr[data-node-id="101"] .tree-toggle')).toHaveCount(0);
  const userMenuRow = table.locator('tr[data-node-id="3"]');
  await userMenuRow.locator('.tree-toggle').click();
  await expect(table.getByText('用户查询', { exact: true })).toBeHidden();
  await expect(table.getByText('用户管理', { exact: true })).toBeVisible();
  await userMenuRow.locator('.tree-toggle').click();
  await expect(table.getByText('用户查询', { exact: true })).toBeVisible();
  await table.getByRole('button', { name: '收起全部' }).click();
  await expect(table.getByText('用户管理', { exact: true })).toBeHidden();
  await table.getByRole('button', { name: '展开全部' }).click();
  await expect(table.getByText('用户管理', { exact: true })).toBeVisible();
});

test('角色授权弹窗使用可展开收起的菜单树和部门树', async ({ page }) => {
  await login(page);
  await page.evaluate(() => { location.hash = '#/system/role'; });
  await expect(page.getByRole('heading', { name: '角色管理', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '授权', exact: true }).first().click();
  const modal = page.locator('.modal-card');
  await expect(modal).toBeVisible();
  const trees = modal.locator('.tree-panel');
  await expect(trees).toHaveCount(2);
  await expect(trees.nth(0).getByRole('button', { name: '收起全部' })).toBeVisible();
  await expect(trees.nth(1).getByRole('button', { name: '收起全部' })).toBeVisible();
  await trees.nth(0).locator('[data-node-id="2"] > .tree-row .tree-toggle').click();
  await expect(trees.nth(0).getByRole('button', { name: '用户管理', exact: true })).toBeHidden();
  await trees.nth(0).locator('[data-node-id="2"] > .tree-row .tree-toggle').click();
  await expect(trees.nth(0).getByRole('button', { name: '用户管理', exact: true })).toBeVisible();
  await trees.nth(0).getByRole('button', { name: '收起全部' }).click();
  await trees.nth(0).getByRole('button', { name: '展开全部' }).click();
  const firstCheckbox = trees.nth(0).locator('input[type="checkbox"]').first();
  await firstCheckbox.check();
  expect(await trees.nth(0).locator('input[type="checkbox"]:checked').count()).toBeGreaterThan(1);
});

test('部门新增表单的父级选择使用可展开树', async ({ page }) => {
  await login(page);
  await page.evaluate(() => { location.hash = '#/system/dept'; });
  await expect(page.getByRole('heading', { name: '部门管理', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '新增', exact: true }).click();
  const modal = page.locator('.modal-card');
  await expect(modal.locator('.tree-panel')).toBeVisible();
  await modal.locator('.tree-node[data-node-id="100"] > .tree-row .tree-toggle').click();
  await expect(modal.getByRole('button', { name: '深圳总公司', exact: true })).toBeHidden();
  await modal.locator('.tree-node[data-node-id="100"] > .tree-row .tree-toggle').click();
  await expect(modal.getByRole('button', { name: '深圳总公司', exact: true })).toBeVisible();
  await modal.getByRole('button', { name: '收起全部', exact: true }).click();
  await expect(modal.getByRole('button', { name: '深圳总公司', exact: true })).toBeHidden();
  await modal.getByRole('button', { name: '展开全部', exact: true }).click();
  await expect(modal.getByRole('button', { name: '深圳总公司', exact: true })).toBeVisible();
});
