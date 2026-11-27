import { describe, expect, it } from 'vitest';
import { queryRegistry } from '../../workers/sqlite/query-registry.js';
import { txRegistry } from '../../workers/sqlite/tx-registry.js';
import { buildProtocolManifest } from '../../workers/sqlite/protocol-manifest.js';

describe('protocol manifest', () => {
  it('matches the live query and statement registries', () => {
    const manifest = buildProtocolManifest(Object.keys(queryRegistry), Object.keys(txRegistry));
    expect(manifest.meta.queryCount).toBe(Object.keys(queryRegistry).length);
    expect(manifest.meta.statementCount).toBe(Object.keys(txRegistry).length);
    expect(manifest.queries).toContain('page.resolve');
    expect(manifest.queries).toContain('metric.history');
    expect(manifest.statements).toContain('gen.install');
    expect(manifest.statements).toContain('form.submit');
    expect(manifest.sharedRequests).toContain('presence.hello');
  });
});
