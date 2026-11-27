import { expect, test } from 'playwright/test';
import fs from 'node:fs/promises';

test.setTimeout(60000);

async function login(page) {
  await page.goto('/');
  await page.getByRole('button', { name: '登录' }).click();
  await expect(page.getByRole('heading', { name: '工作台', exact: true })).toBeVisible();
}

async function createPublishedForm(page) {
  return page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const definition = {
      fields: [
        { name: 'title', label: '标题', type: 'text', required: true },
        { name: 'amount', label: '金额', type: 'number', min: 0, max: 1000 },
        { name: 'category', label: '分类', type: 'select', required: true, options: [{ value: 'a', label: 'A 类' }, { value: 'b', label: 'B 类' }] },
        { name: 'agree', label: '确认', type: 'checkbox', required: true }
      ]
    };
    const saved = await db.transact({
      statements: [{ statementId: 'form.save', params: { form_name: '运行时测试表单', form_key: 'runtime.e2e', description: '完整闭环测试', definition_json: JSON.stringify(definition), settings_json: JSON.stringify({ submitText: '提交表单', successMessage: '表单提交成功', columns: 1 }) } }]
    });
    const formId = saved.statementResults[0].id;
    await db.transact({ statements: [{ statementId: 'form.publish', params: { form_id: formId } }] });
    return formId;
  });
}

test('表单设计发布后可在表单中心填写、提交、查看记录并导出 CSV', async ({ page }) => {
  await login(page);
  const formId = await createPublishedForm(page);
  await page.evaluate(() => { location.hash = '#/tools/form-center'; });
  await expect(page.getByRole('heading', { name: '表单中心', exact: true })).toBeVisible();
  await expect(page.locator('tbody')).toContainText('运行时测试表单');
  await page.getByRole('button', { name: '填写', exact: true }).first().click();
  await expect(page.getByRole('heading', { name: '运行时测试表单', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '提交表单', exact: true }).click();
  await expect(page.locator('.toast-error').last()).toContainText('必填');
  await page.locator('input[name="title"]').fill('生产级表单');
  await page.locator('input[name="amount"]').fill('88.5');
  await page.locator('select[name="category"]').selectOption('a');
  await page.locator('input[name="agree"]').check();
  await page.getByRole('button', { name: '提交表单', exact: true }).click();
  await expect(page.getByRole('heading', { name: '表单提交成功', exact: true })).toBeVisible();

  await page.evaluate(() => { location.hash = '#/tools/form-submissions'; });
  await expect(page.getByRole('heading', { name: '提交记录', exact: true })).toBeVisible();
  await expect(page.locator('tbody')).toContainText('运行时测试表单');
  await page.getByRole('button', { name: '详情', exact: true }).first().click();
  await expect(page.locator('.modal-card')).toContainText('生产级表单');
  await expect(page.locator('.modal-card')).toContainText('88.5');
  await page.locator('.modal-card [data-submit]').click();

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: '导出 CSV', exact: true }).click()
  ]);
  expect(download.suggestedFilename()).toBe('form-submissions.csv');
  const csv = await fs.readFile(await download.path(), 'utf8');
  expect(csv).toContain('标题');
  expect(csv).toContain('生产级表单');

  const persisted = await page.evaluate(async (id) => {
    const db = window.__ruoyi.client;
    const detail = await db.query('form.detail', { formId: id });
    const submissions = await db.query('form.submissionList', { formId: id, page: 1, pageSize: 10 });
    return { status: detail.status, version: detail.published_version, total: submissions.total };
  }, formId);
  expect(persisted).toEqual({ status: '0', version: 1, total: 1 });
});

test('普通用户可进入表单中心填写，但不能进入表单构建器', async ({ page }) => {
  await login(page);
  await createPublishedForm(page);
  await page.evaluate(async () => {
    const db = window.__ruoyi.client;
    const session = await db.login({ loginName: 'ry', password: 'admin123' });
    sessionStorage.setItem('ruoyi.token', session.token);
    sessionStorage.setItem('ruoyi.user', JSON.stringify(session.user));
  });
  await page.reload();
  await expect(page.getByRole('heading', { name: '工作台', exact: true })).toBeVisible();
  await page.evaluate(() => { location.hash = '#/tools/form-center'; });
  await expect(page.getByRole('heading', { name: '表单中心', exact: true })).toBeVisible();
  await expect(page.locator('tbody')).toContainText('运行时测试表单');
  await page.evaluate(() => { location.hash = '#/tools/form-builder'; });
  await expect(page.getByRole('heading', { name: '无权访问', exact: true })).toBeVisible();
});
