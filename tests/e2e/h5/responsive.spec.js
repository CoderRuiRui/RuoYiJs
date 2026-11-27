import { expect, test } from 'playwright/test';

const routes = [
  'dashboard', 'system/user', 'system/profile', 'system/role', 'system/menu', 'system/dept', 'system/post',
  'system/dict', 'system/dict-data', 'system/config', 'content/notice', 'audit/oper-log', 'audit/login-log',
  'audit/online', 'monitor', 'monitor/alerts', 'tools/sql-console', 'tools/database-io', 'tools/jobs',
  'tools/form-builder', 'tools/form-center', 'tools/form-submissions', 'tools/generator', 'tools/data-dictionary'
];

async function login(page) {
  await page.goto('/');
  await page.waitForSelector('[data-login]');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page.locator('.metric-grid')).toBeVisible();
}

async function overflowMetrics(page) {
  return page.evaluate(() => ({
    innerWidth: window.innerWidth,
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth
  }));
}

async function expectNoPageOverflow(page, expectedWidth) {
  const metrics = await overflowMetrics(page);
  expect(metrics.innerWidth, `layout viewport expanded: ${JSON.stringify(metrics)}`).toBeLessThanOrEqual(expectedWidth + 1);
  expect(metrics.scrollWidth, `page overflowed: ${JSON.stringify(metrics)}`).toBeLessThanOrEqual(expectedWidth + 1);
}

test('登录页在目标视口无溢出并显示版权栏', async ({ page }) => {
  const width = page.viewportSize().width;
  await page.goto('/');
  await page.waitForSelector('[data-login]');
  await expectNoPageOverflow(page, width);
  await expect(page.locator('.login-foot')).toContainText('Copyright ©');
  await expect(page.locator('.login-foot')).toContainText('码工瑞瑞');
});

test('移动抽屉可打开、关闭并选择路由', async ({ page }) => {
  const width = page.viewportSize().width;
  test.skip(width > 1023, 'desktop keeps the persistent sidebar');
  await login(page);
  const toggle = page.locator('[data-menu-toggle]');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('.sidebar')).toHaveClass(/open/);
  await expect(page.locator('body')).toHaveClass(/drawer-open/);
  await page.keyboard.press('Escape');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await toggle.click();
  await page.locator('.menu-item').filter({ hasText: '用户管理' }).click();
  await expect(page).toHaveURL(/#\/system\/user/);
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expectNoPageOverflow(page, width);
});

test('用户管理卡片、筛选与移动底部弹层可用', async ({ page }) => {
  const width = page.viewportSize().width;
  await login(page);
  await page.evaluate(() => { location.hash = '#/system/user'; });
  await expect(page.locator('.user-tree-layout')).toBeVisible();
  await expect(page.locator('tbody tr').first()).toBeVisible();
  await expectNoPageOverflow(page, width);

  if (width <= 767) {
    await expect(page.locator('.mobile-primary').first()).toContainText('ry');
    const filter = page.locator('[data-filter-toggle]');
    await expect(filter).toBeVisible();
    await filter.click();
    await expect(page.locator('.filter-form')).toBeVisible();
    await expect(filter).toHaveAttribute('aria-expanded', 'true');
  }

  const add = page.getByRole('button', { name: '新增', exact: true });
  await add.click();
  const modal = page.locator('.modal-card');
  await expect(modal).toBeVisible();
  if (width <= 767) {
    const box = await modal.boundingBox();
    expect(box.x).toBeLessThanOrEqual(1);
    expect(box.width).toBeGreaterThanOrEqual(width - 1);
    expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize().height + 1);
  }
  await page.keyboard.press('Escape');
  await expect(modal).toHaveCount(0);
  await expect(add).toBeFocused();
});

test('全部静态路由在目标视口无页面级横向溢出', async ({ page }) => {
  const width = page.viewportSize().width;
  await login(page);
  const failures = [];
  for (const route of routes) {
    await page.evaluate((next) => { location.hash = `#/${next}`; }, route);
    await page.waitForTimeout(250);
    const metrics = await overflowMetrics(page);
    if (metrics.innerWidth > width + 1 || metrics.scrollWidth > width + 1) failures.push({ route, ...metrics });
  }
  expect(failures, JSON.stringify(failures, null, 2)).toEqual([]);
});

test('树表只在小屏容器内部横向滚动', async ({ page }) => {
  const width = page.viewportSize().width;
  await login(page);
  await page.evaluate(() => { location.hash = '#/system/menu'; });
  await expect(page.locator('.tree-table-panel')).toBeVisible();
  await expectNoPageOverflow(page, width);
  if (width <= 1023) {
    const metrics = await page.locator('.tree-table-panel .table-wrap').evaluate((element) => ({
      clientWidth: element.clientWidth,
      scrollWidth: element.scrollWidth,
      overflowX: getComputedStyle(element).overflowX
    }));
    expect(metrics.overflowX).toBe('auto');
    expect(metrics.scrollWidth).toBeGreaterThanOrEqual(metrics.clientWidth);
    if (width <= 767) expect(metrics.scrollWidth).toBeGreaterThan(metrics.clientWidth);
  }
});

test('构建器与生成器具备小屏分区模式', async ({ page }) => {
  const width = page.viewportSize().width;
  await login(page);
  await page.evaluate(() => { location.hash = '#/tools/form-builder'; });
  await expect(page.locator('.builder-panel')).toBeVisible();
  await expectNoPageOverflow(page, width);
  if (width <= 1023) {
    const tabs = page.locator('[data-mobile-tabs]');
    await expect(tabs).toBeVisible();
    await tabs.getByRole('button', { name: '字段', exact: true }).click();
    await expect(page.locator('.builder-palette')).toBeVisible();
    await expect(page.locator('.builder-canvas')).toBeHidden();
    await tabs.getByRole('button', { name: '属性', exact: true }).click();
    await expect(page.locator('.builder-properties')).toBeVisible();
  }

  await page.evaluate(() => { location.hash = '#/tools/generator'; });
  await expect(page.locator('.generator-layout')).toBeVisible();
  await expectNoPageOverflow(page, width);
  if (width <= 1023) {
    const picker = page.locator('.generator-table-picker');
    await expect(picker).not.toHaveAttribute('open', '');
    await picker.locator('summary').click();
    await expect(picker).toHaveAttribute('open', '');
  }
});

test('动态 CRUD 页面继承 H5 表格与筛选布局', async ({ page }) => {
  const width = page.viewportSize().width;
  await login(page);
  await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    await db.transact({ statements: [{ statementId: 'page.save', params: {
      page_key: 'dynamic/h5-posts', title: 'H5 动态岗位', page_type: 'crud', permission: 'system:post:list',
      definition_json: JSON.stringify({ table: 'sys_post', title: 'H5 动态岗位', columns: ['post_id', 'post_code', 'post_name', 'post_sort', 'status'], primaryKeys: ['post_id'], filters: ['post_code', 'post_name'] })
    } }] });
  });
  await page.evaluate(() => { location.hash = '#/dynamic/h5-posts'; });
  await expect(page.getByRole('heading', { name: 'H5 动态岗位', exact: true, level: 1 })).toBeVisible();
  await expect(page.locator('tbody')).toContainText('研发工程师');
  await expectNoPageOverflow(page, width);
  if (width <= 767) await expect(page.locator('.mobile-primary').first()).toBeVisible();
});

test('真实表单运行时在目标视口可填写且无溢出', async ({ page }) => {
  const width = page.viewportSize().width;
  await login(page);
  const formKey = await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const key = 'h5.runtime';
    const list = await db.query('form.list', { page: 1, pageSize: 100 });
    let formId = list.rows?.find((row) => row.form_key === key)?.form_id || 0;
    if (!formId) {
      const definition = { fields: [{ name: 'name', label: '姓名', type: 'text', required: true }] };
      const settings = { submitText: '提交', successMessage: '提交成功', columns: 1 };
      const saved = await db.transact({ statements: [{ statementId: 'form.save', params: {
        form_name: 'H5 运行时表单', form_key: key, definition_json: JSON.stringify(definition), settings_json: JSON.stringify(settings)
      } }] });
      formId = saved.statementResults[0].id;
    }
    await db.transact({ statements: [{ statementId: 'form.publish', params: { form_id: formId } }] });
    return key;
  });
  await page.evaluate((key) => { location.hash = `#/tools/form-fill?formKey=${encodeURIComponent(key)}`; }, formKey);
  await expect(page.locator('.form-runtime-panel')).toBeVisible();
  await expectNoPageOverflow(page, width);
  if (width <= 767) {
    const fontSize = await page.locator('.form-runtime-panel input').first().evaluate((element) => getComputedStyle(element).fontSize);
    expect(parseFloat(fontSize)).toBeGreaterThanOrEqual(16);
  }
});
