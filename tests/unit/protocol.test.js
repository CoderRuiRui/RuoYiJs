import { describe, expect, it } from 'vitest';
import { MessageType, createRequest, isErrorResponse, isResultResponse } from '../../src/db/protocol.js';
import { createMockClient } from '../../src/db/client.js';

describe('database protocol', () => {
  it('creates unique request envelopes', () => {
    const first = createRequest(MessageType.QUERY_RUN, { queryId: 'user.list' });
    const second = createRequest(MessageType.QUERY_RUN, { queryId: 'user.list' });
    expect(first.id).not.toBe(second.id);
    expect(first.payload.queryId).toBe('user.list');
  });

  it('recognizes result and error envelopes', () => {
    expect(isResultResponse({ type: MessageType.RESULT })).toBe(true);
    expect(isErrorResponse({ type: MessageType.ERROR })).toBe(true);
  });
});

describe('mock client', () => {
  it('returns an empty current page without storing business rows', async () => {
    const client = createMockClient();
    await client.init();
    const page = await client.query('user.list', { page: 2, pageSize: 50 });
    expect(page).toMatchObject({ queryId: 'user.list', page: 2, pageSize: 50, rows: [], total: 0 });
  });
});
