import { describe, expect, it } from 'vitest';
import { zipSync, unzipSync, strToU8 } from 'fflate';
import { generate } from '../../src/features/tools/generator-core.js';

describe('generator ZIP', () => {
  it('packs and unpacks the complete CRUD file set', () => {
    const output = generate('sys_post', [
      { name: 'post_id', type: 'INTEGER', pk: 1, notnull: 1 },
      { name: 'post_name', type: 'TEXT', notnull: 1 }
    ], { business_name: 'post' });
    const entries = {};
    for (const [path, content] of Object.entries(output.files)) entries[`post-crud/${path}`] = strToU8(content);
    const bytes = zipSync(entries);
    expect(new TextDecoder().decode(bytes.slice(0, 4))).toBe('PK\u0003\u0004');
    const unpacked = unzipSync(bytes);
    expect(Object.keys(unpacked).sort()).toEqual([
      'post-crud/README.md',
      'post-crud/manifest.json',
      'post-crud/pages/post-page.css',
      'post-crud/pages/post-page.js',
      'post-crud/registry-snippet.js',
      'post-crud/sql/post-crud.sql'
    ]);
    expect(new TextDecoder().decode(unpacked['post-crud/pages/post-page.js'])).toContain('client.runSql');
  });
});
