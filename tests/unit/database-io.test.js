import { describe, expect, it } from 'vitest';
import { hasSqliteHeader, SQLITE_HEADER } from '../../workers/sqlite/database-io.js';
import { classifySql, requiresConfirmation } from '../../workers/sqlite/sql-console.js';
import { migrations } from '../../workers/sqlite/migrations/index.js';
import { seeds } from '../../workers/sqlite/seeds/index.js';

describe('database IO', () => {
  it('accepts only a valid SQLite header', () => {
    const bytes = new TextEncoder().encode(SQLITE_HEADER);
    expect(hasSqliteHeader(bytes)).toBe(true);
    expect(hasSqliteHeader(bytes.slice(0, 8))).toBe(false);
    expect(hasSqliteHeader(new TextEncoder().encode('not a sqlite file'))).toBe(false);
  });
});

describe('SQL console classification', () => {
  it('requires confirmation for writes', () => {
    expect(classifySql('SELECT * FROM sys_user')).toBe('read');
    expect(classifySql('WITH x AS (SELECT 1) SELECT * FROM x')).toBe('read');
    expect(classifySql('DELETE FROM sys_user')).toBe('write');
    expect(requiresConfirmation('UPDATE sys_user SET status = 1')).toBe(true);
  });
});

describe('migration registry', () => {
  it('contains ordered schema and seed versions', () => {
    expect(migrations.map((item) => item.version)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(seeds.map((item) => item.version)).toEqual([1, 2, 3]);
    expect(migrations[0].sql).toContain('CREATE TABLE IF NOT EXISTS sys_user');
    expect(migrations[0].sql).toContain('CREATE TABLE IF NOT EXISTS app_session');
  });
});
