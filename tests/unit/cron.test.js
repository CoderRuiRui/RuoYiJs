import { describe, expect, it } from 'vitest';
import { nextCronRun, shouldRunJob } from '../../src/features/tools/cron.js';

describe('cron helpers', () => {
  it('computes the next matching minute', () => {
    const next = nextCronRun('*/5 * * * *', new Date('2026-11-26T07:01:20Z'));
    expect(next.toISOString()).toBe('2026-11-26T07:05:00.000Z');
  });

  it('supports ranges and lists', () => {
    const next = nextCronRun('0 9-17 * * 1-5', new Date(2026, 10, 26, 15, 1, 20));
    expect(next.toISOString()).toBe(new Date(2026, 10, 26, 16, 0, 0).toISOString());
  });

  it('falls back to one minute when cron is empty', () => {
    const last = new Date('2026-11-26T07:00:00Z');
    expect(shouldRunJob({ cron_expression: '' }, new Date('2026-11-26T07:00:30Z'), last)).toBe(false);
    expect(shouldRunJob({ cron_expression: '' }, new Date('2026-11-26T07:01:00Z'), last)).toBe(true);
  });
});
