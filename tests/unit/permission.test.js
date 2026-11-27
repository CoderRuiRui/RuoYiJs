import { describe, expect, it } from 'vitest';
import { hasPermission, setPermissionContext } from '../../src/ui/permission.js';

describe('permission helpers', () => {
  it('supports exact and wildcard permissions', () => {
    setPermissionContext(['system:user:list', 'system:role:*']);
    expect(hasPermission('system:user:list')).toBe(true);
    expect(hasPermission('system:user:add')).toBe(false);
    expect(hasPermission('system:role:add')).toBe(true);
    setPermissionContext(['*:*:*']);
    expect(hasPermission('content:notice:list')).toBe(true);
  });
});
