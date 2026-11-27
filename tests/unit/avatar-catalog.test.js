import { describe, expect, it } from 'vitest';
import { avatarCatalog, DEFAULT_AVATAR_KEY, getAvatar, isAvatarKey, normalizeAvatarKey } from '../../shared/avatar-catalog.js';

describe('avatar catalog', () => {
  it('contains twelve unique neutral avatar keys', () => {
    expect(avatarCatalog).toHaveLength(12);
    expect(new Set(avatarCatalog.map((item) => item.key)).size).toBe(12);
    expect(avatarCatalog.every((item) => /^avatar-\d{2}$/.test(item.key))).toBe(true);
  });

  it('falls back to the default avatar for empty or unknown keys', () => {
    expect(DEFAULT_AVATAR_KEY).toBe('avatar-01');
    expect(normalizeAvatarKey('')).toBe('avatar-01');
    expect(normalizeAvatarKey('avatar-99')).toBe('avatar-01');
    expect(isAvatarKey('avatar-12')).toBe(true);
    expect(isAvatarKey('avatar-13')).toBe(false);
    expect(getAvatar('avatar-07').label).toBe('方块');
  });
});