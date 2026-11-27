let region = null;

function getRegion() {
  if (!region) {
    region = document.createElement('div');
    region.className = 'toast-region';
    region.setAttribute('aria-live', 'polite');
    document.body.append(region);
  }
  return region;
}

export function toast(message, type = 'info', duration = 3200) {
  const item = document.createElement('div');
  item.className = `toast toast-${type}`;
  item.textContent = message;
  getRegion().append(item);
  setTimeout(() => {
    item.classList.add('toast-leave');
    setTimeout(() => item.remove(), 180);
  }, duration);
}
