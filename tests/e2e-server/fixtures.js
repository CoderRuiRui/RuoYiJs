import { test as base } from 'playwright/test';

export const test = base.extend({
  _reset: [async ({ request }, use) => {
    const response = await request.post('/api/test/reset');
    if (!response.ok()) throw new Error(`测试数据库重置失败: ${response.status()}`);
    await use();
  }, { auto: true }]
});

export { expect } from 'playwright/test';
