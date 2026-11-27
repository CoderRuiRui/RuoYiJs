let permissions = new Set();

export function setPermissionContext(nextPermissions) {
  permissions = new Set(nextPermissions || []);
}

export function getPermissionContext() {
  return [...permissions];
}

export function hasPermission(permission) {
  if (!permission) return true;
  if (permissions.has(permission) || permissions.has('*:*:*')) return true;
  const requested = String(permission).split(':');
  for (const granted of permissions) {
    const parts = granted.split(':');
    if (parts.length !== requested.length) continue;
    if (parts.every((part, index) => part === '*' || part === requested[index])) return true;
  }
  return false;
}

export function permissionButton({ label, permission, className = 'button primary', onClick, icon }) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.innerHTML = `${icon || ''}${label}`;
  button.hidden = !hasPermission(permission);
  button.addEventListener('click', onClick);
  return button;
}
