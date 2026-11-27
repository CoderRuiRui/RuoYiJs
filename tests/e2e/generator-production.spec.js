import { expect, test } from 'playwright/test';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { unzipSync } from 'fflate';

test.setTimeout(60000);

test('生成器输出 ZIP 完整 CRUD 模块并通过 JS 语法检查', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '登录' }).click();
  await expect(page.getByRole('heading', { name: '工作台', exact: true })).toBeVisible();
  await page.evaluate(() => { location.hash = '#/tools/generator'; });
  await expect(page.getByRole('heading', { name: '代码生成器', exact: true })).toBeVisible();
  await page.locator('[data-table-select]').selectOption('sys_post');
  await expect(page.locator('[data-summary]')).toContainText('完整 CRUD');
  await page.getByRole('button', { name: 'SQL', exact: true }).click();
  await expect(page.locator('.code-preview')).toContainText('LIMIT ? OFFSET ?');
  await page.getByRole('button', { name: 'README', exact: true }).click();
  await expect(page.locator('.code-preview')).toContainText('安装');
  await page.getByRole('button', { name: '保存配置', exact: true }).click();
  await page.locator('.modal-card input[name="business_name"]').fill('genProd');
  await page.locator('.modal-card').getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.locator('.toast-success').last()).toContainText('生成配置已保存');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: '下载 ZIP', exact: true }).click()
  ]);
  expect(download.suggestedFilename()).toBe('genProd-crud.zip');
  const files = unzipSync(await fs.readFile(await download.path()));
  expect(Object.keys(files)).toContain('genProd-crud/pages/genProd-page.js');
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'ruoyi-generated-'));
  const file = path.join(directory, 'genProd-page.mjs');
  await fs.writeFile(file, files['genProd-crud/pages/genProd-page.js']);
  const checked = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  await fs.rm(directory, { recursive: true, force: true });
  expect(checked.status).toBe(0);
});
