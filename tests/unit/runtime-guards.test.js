import { describe, expect, it } from 'vitest';
import { DatabaseRuntime } from '../../workers/sqlite/runtime.js';
import { validateSchema } from '../../workers/sqlite/schema.js';

describe('runtime guards', () => {
  it('rejects export while a transaction is active', async () => {
    const runtime = new DatabaseRuntime({});
    runtime.ready = true;
    runtime.inTransaction = true;
    runtime.db = { isOpen: () => true, openStatementCount: () => 0 };
    await expect(runtime.exportDatabase()).rejects.toThrow('事务中不能导出');
  });

  it('rejects a database missing required tables', () => {
    const db = {
      selectValues: () => ['app_meta'],
      selectObjects: () => []
    };
    expect(() => validateSchema(db)).toThrow('数据库缺少表');
  });
});
