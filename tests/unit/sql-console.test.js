import { describe, expect, it } from 'vitest';
import { assertSqlAllowed, classifySql } from '../../workers/sqlite/sql-console.js';

describe('SQL console policy', () => {
  it('allows read statements in read mode', () => {
    expect(() => assertSqlAllowed('SELECT * FROM sys_user', 'read')).not.toThrow();
    expect(() => assertSqlAllowed('EXPLAIN QUERY PLAN SELECT * FROM sys_user', 'read')).not.toThrow();
  });

  it('allows DML in write mode and rejects high-risk statements', () => {
    expect(() => assertSqlAllowed("INSERT INTO sys_config(config_key) VALUES ('x')", 'write')).not.toThrow();
    expect(() => assertSqlAllowed('DROP TABLE sys_user', 'write')).toThrow('高风险语句已禁用');
    expect(() => assertSqlAllowed('PRAGMA journal_mode = WAL', 'write')).toThrow('PRAGMA 写入已禁用');
  });

  it('rejects write operations hidden in WITH or later statements', () => {
    expect(() => assertSqlAllowed('WITH x AS (SELECT 1) DELETE FROM sys_user', 'read')).toThrow('WITH');
    expect(() => assertSqlAllowed('WITH x AS (SELECT 1) DELETE FROM sys_user', 'write')).not.toThrow();
    expect(() => assertSqlAllowed('SELECT 1; DROP TABLE sys_user', 'write')).toThrow('高风险语句已禁用');
    expect(() => assertSqlAllowed("SELECT ';' AS value; SELECT 2", 'read')).not.toThrow();
    expect(classifySql('SELECT 1')).toBe('read');
  });
});
