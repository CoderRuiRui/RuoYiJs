const listeners = new Set();

export function currentRoute() {
  const raw = location.hash.replace(/^#\/?/, '');
  return raw || 'dashboard';
}

export function navigate(route, params = {}) {
  const query = new URLSearchParams(params).toString();
  location.hash = `/${route}${query ? `?${query}` : ''}`;
}

export function parseRoute() {
  const [route, query = ''] = currentRoute().split('?');
  return { route, params: Object.fromEntries(new URLSearchParams(query)) };
}

export function subscribeRouter(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

window.addEventListener('hashchange', () => {
  for (const listener of listeners) listener(parseRoute());
});
