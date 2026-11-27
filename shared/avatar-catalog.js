export const DEFAULT_AVATAR_KEY = 'avatar-01';

const catalog = [
  { key: 'avatar-01', label: '经典', background: '#e8f1ff', face: '#0969da', accent: '#0969da', pattern: 'none' },
  { key: 'avatar-02', label: '圆环', background: '#e6f7f5', face: '#0f766e', accent: '#14b8a6', pattern: 'ring' },
  { key: 'avatar-03', label: '弧线', background: '#eef0ff', face: '#4338ca', accent: '#818cf8', pattern: 'arc' },
  { key: 'avatar-04', label: '点阵', background: '#f1f3f5', face: '#475569', accent: '#94a3b8', pattern: 'dots' },
  { key: 'avatar-05', label: '斜纹', background: '#e8f5ff', face: '#0369a1', accent: '#38bdf8', pattern: 'stripes' },
  { key: 'avatar-06', label: '双环', background: '#eaf8ee', face: '#15803d', accent: '#4ade80', pattern: 'double-ring' },
  { key: 'avatar-07', label: '方块', background: '#fff7e6', face: '#b45309', accent: '#f59e0b', pattern: 'square' },
  { key: 'avatar-08', label: '星光', background: '#fff0f4', face: '#be123c', accent: '#fb7185', pattern: 'star' },
  { key: 'avatar-09', label: '波纹', background: '#f5edff', face: '#7e22ce', accent: '#c084fc', pattern: 'waves' },
  { key: 'avatar-10', label: '极简', background: '#f8fafc', face: '#64748b', accent: '#cbd5e1', pattern: 'minimal' },
  { key: 'avatar-11', label: '徽章', background: '#e7edf7', face: '#1e3a8a', accent: '#60a5fa', pattern: 'badge' },
  { key: 'avatar-12', label: '轮廓', background: '#f3f4f6', face: '#111827', accent: '#6b7280', pattern: 'outline', outline: true }
].map((item) => Object.freeze(item));

export const avatarCatalog = Object.freeze(catalog);

const avatarByKey = new Map(avatarCatalog.map((item) => [item.key, item]));

export function isAvatarKey(value) {
  return avatarByKey.has(String(value || ''));
}

export function normalizeAvatarKey(value) {
  return isAvatarKey(value) ? String(value) : DEFAULT_AVATAR_KEY;
}

export function getAvatar(value) {
  return avatarByKey.get(normalizeAvatarKey(value));
}