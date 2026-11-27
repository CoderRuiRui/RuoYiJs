import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { generate } from '../../src/features/tools/generator-core.js';

const columns = [
  { name: 'post_id', type: 'INTEGER', pk: 1, notnull: 1 },
  { name: 'post_code', type: 'TEXT', pk: 0, notnull: 1 },
  { name: 'post_name', type: 'TEXT', pk: 0, notnull: 1 },
  { name: 'post_sort', type: 'INTEGER', pk: 0, notnull: 0 },
  { name: 'status', type: 'TEXT', pk: 0, notnull: 0 }
];

describe('generator output', () => {
  it('generates a syntactically valid CRUD module with parameterized SQL', () => {
    const output = generate('sys_post', columns, { business_name: 'post', route_key: 'generated/post', permission: 'generated:post:list' });
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ruoyi-gen-'));
    const file = path.join(directory, 'post-page.mjs');
    fs.writeFileSync(file, output.js);
    const checked = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
    fs.rmSync(directory, { recursive: true, force: true });
    expect(checked.status).toBe(0);
    expect(Object.keys(output.files)).toHaveLength(6);
    expect(output.files['pages/post-page.js']).toContain('client.runSql');
    expect(output.files['pages/post-page.js']).toContain('LIMIT ? OFFSET ?');
    expect(output.files['pages/post-page.js']).toContain('INSERT INTO');
    expect(output.files['pages/post-page.js']).toContain('UPDATE');
    expect(output.files['pages/post-page.js']).toContain('DELETE FROM');
    expect(output.files['pages/post-page.js']).not.toContain('queryId');
    expect(output.meta).toMatchObject({ fullCrud: true, primaryKeys: ['post_id'], fileCount: 6 });
  });

  it('degrades tables without a primary key to list and insert', () => {
    const output = generate('no_key', [{ name: 'title', type: 'TEXT' }], { business_name: 'noKey' });
    expect(output.meta.fullCrud).toBe(false);
    expect(output.js).toContain('当前表没有主键');
    expect(output.js).toContain('rowActions: CAN_CRUD ?');
  });

  it('uses the configured module directory for imports and registration', () => {
    const output = generate('sys_post', columns, { business_name: 'post', module_dir: 'src/features/custom/posts' });
    expect(output.js).toContain("from '../../../ui/table.js'");
    expect(output.registry).toContain("from './custom/posts/post-page.js'");
    expect(output.readme).toContain('src/features/custom/posts/');
  });

  it('rejects invalid table and column identifiers', () => {
    expect(() => generate('sys_post; DROP TABLE sys_user', columns)).toThrow('不合法');
    expect(() => generate('sys_post', [{ name: 'bad-name', type: 'TEXT' }])).toThrow('不合法');
  });
});
