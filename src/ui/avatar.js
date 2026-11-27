import { getAvatar, normalizeAvatarKey } from '../../shared/avatar-catalog.js';

function patternMarkup(item) {
  const { accent } = item;
  switch (item.pattern) {
    case 'ring':
      return `<circle cx="32" cy="32" r="26" fill="none" stroke="${accent}" stroke-width="2.5" opacity=".55"/>`;
    case 'arc':
      return `<path d="M6 47c8-9 16-13 26-13s18 4 26 13" fill="none" stroke="${accent}" stroke-width="3" stroke-linecap="round" opacity=".55"/>`;
    case 'dots':
      return `<g fill="${accent}" opacity=".55"><circle cx="15" cy="15" r="2"/><circle cx="25" cy="12" r="1.5"/><circle cx="49" cy="14" r="2"/><circle cx="53" cy="24" r="1.5"/><circle cx="12" cy="30" r="1.5"/><circle cx="51" cy="52" r="1.5"/></g>`;
    case 'stripes':
      return `<g stroke="${accent}" stroke-width="4" opacity=".22"><path d="M-4 44L40-4"/><path d="M6 62L62 6"/><path d="M28 68L68 24"/></g>`;
    case 'double-ring':
      return `<circle cx="32" cy="32" r="27" fill="none" stroke="${accent}" stroke-width="2" opacity=".45"/><circle cx="32" cy="32" r="21" fill="none" stroke="${accent}" stroke-width="1.5" opacity=".35"/>`;
    case 'square':
      return `<rect x="14" y="14" width="36" height="36" rx="7" fill="none" stroke="${accent}" stroke-width="2.5" opacity=".5" transform="rotate(12 32 32)"/>`;
    case 'star':
      return `<path d="M32 5l4.6 20.4L57 30l-20.4 4.6L32 55l-4.6-20.4L7 30l20.4-4.6z" fill="${accent}" opacity=".38"/>`;
    case 'waves':
      return `<g fill="none" stroke="${accent}" stroke-width="2" opacity=".45"><path d="M0 50c8-5 16-5 24 0s16 5 24 0 16-5 24 0"/><path d="M0 57c8-5 16-5 24 0s16 5 24 0 16-5 24 0"/></g>`;
    case 'badge':
      return `<circle cx="48" cy="43" r="5" fill="${accent}" opacity=".9"/><circle cx="48" cy="43" r="2" fill="#fff" opacity=".85"/>`;
    case 'outline':
      return `<circle cx="32" cy="32" r="24" fill="none" stroke="${accent}" stroke-width="1.5" opacity=".3"/>`;
    default:
      return '';
  }
}

function personMarkup(item) {
  if (item.outline) {
    return `<circle cx="32" cy="23.5" r="9.5" fill="none" stroke="${item.face}" stroke-width="3"/><path d="M13 59c1.6-12 8.7-18 19-18s17.4 6 19 18" fill="none" stroke="${item.face}" stroke-width="3" stroke-linecap="round"/>`;
  }
  return `<circle cx="32" cy="23.5" r="10" fill="${item.face}"/><path d="M11 59c1.8-12.8 9.4-19 21-19s19.2 6.2 21 19" fill="${item.face}"/>`;
}

export function avatarSvg(value) {
  const item = getAvatar(value);
  return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><rect width="64" height="64" fill="${item.background}"/>${patternMarkup(item)}${personMarkup(item)}</svg>`;
}

function safeSize(size) {
  return Math.max(16, Math.min(160, Number(size) || 40));
}

export function avatarHtml(value, size = 40, withLabel = true) {
  const item = getAvatar(value);
  const accessible = withLabel ? ` role="img" aria-label="头像：${item.label}"` : ' aria-hidden="true"';
  return `<span class="avatar" data-avatar-key="${item.key}" style="--avatar-size:${safeSize(size)}px"${accessible}>${avatarSvg(item.key)}</span>`;
}

export function createAvatar({ key, size = 40, label = true } = {}) {
  const item = getAvatar(key);
  const element = document.createElement('span');
  element.className = 'avatar';
  element.dataset.avatarKey = item.key;
  element.style.setProperty('--avatar-size', `${safeSize(size)}px`);
  if (label) {
    element.setAttribute('role', 'img');
    element.setAttribute('aria-label', `头像：${item.label}`);
  } else {
    element.setAttribute('aria-hidden', 'true');
  }
  element.innerHTML = avatarSvg(item.key);
  return element;
}

export function avatarLabel(value) {
  return getAvatar(value).label;
}

export { normalizeAvatarKey };