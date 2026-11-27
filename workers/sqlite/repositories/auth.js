import { verifyPassword } from '../schema.js';
import { normalizeAvatarKey } from '../../../shared/avatar-catalog.js';

export async function sha256Hex(value) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function login(db, params) {
  const { loginName = '', password = '' } = params;
  const user = db.selectObjects('SELECT * FROM sys_user WHERE login_name = ? AND del_flag = ?', [loginName, '0'])[0];
  if (!user || !(await verifyPassword(password, user))) {
    db.prepare(`INSERT INTO sys_logininfor(login_name, ipaddr, status, msg, login_time)
      VALUES (?, 'local', '1', '登录失败', CURRENT_TIMESTAMP)`).bind([loginName]).stepFinalize();
    const error = new Error('登录名或密码错误');
    error.code = 'AUTH_FAILED';
    throw error;
  }
  if (user.status !== '0') {
    const error = new Error('账号已停用');
    error.code = 'AUTH_DISABLED';
    throw error;
  }

  const token = crypto.randomUUID();
  const tokenHash = await sha256Hex(token);
  const expiresAt = new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString();
  const roles = db.selectValues('SELECT role_id FROM sys_user_role WHERE user_id = ?', [user.user_id]);
  const browserInfo = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const platformInfo = typeof navigator !== 'undefined' ? navigator.platform : '';
  const permissionsVersion = Number(db.selectValue(`SELECT COALESCE(MAX(rm.role_id), 0)
    FROM sys_user_role ur JOIN sys_role_menu rm ON rm.role_id = ur.role_id WHERE ur.user_id = ?`, [user.user_id])) || 1;

  db.transaction('IMMEDIATE', () => {
    db.prepare('UPDATE sys_user SET login_ip = ?, login_date = CURRENT_TIMESTAMP WHERE user_id = ?')
      .bind(['local', user.user_id]).stepFinalize();
    db.prepare(`INSERT INTO app_session(session_id, token_hash, user_id, display_name, permissions_version, expires_at)
      VALUES (?, ?, ?, ?, ?, ?)`)
      .bind([crypto.randomUUID(), tokenHash, user.user_id, user.user_name, permissionsVersion, expiresAt]).stepFinalize();
    db.prepare(`INSERT INTO sys_user_online(session_id, login_name, dept_name, ipaddr, browser, os, status, start_timestamp, last_access_time, expire_time)
      VALUES (?, ?, ?, 'local', ?, ?, '0', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, ?)`)
      .bind([tokenHash, user.login_name, db.selectValue('SELECT dept_name FROM sys_dept WHERE dept_id = ?', [user.dept_id]) || '', browserInfo, platformInfo, Date.now() + 12 * 60 * 60 * 1000]).stepFinalize();
    db.prepare(`INSERT INTO sys_logininfor(login_name, ipaddr, browser, os, status, msg, login_time)
      VALUES (?, 'local', ?, ?, '0', '登录成功', CURRENT_TIMESTAMP)`).bind([user.login_name, browserInfo, platformInfo]).stepFinalize();
  });

  const safeUser = {
    userId: user.user_id,
    loginName: user.login_name,
    userName: user.user_name,
    deptId: user.dept_id,
    email: user.email,
    phonenumber: user.phonenumber,
    sex: user.sex,
    status: user.status,
    avatar: normalizeAvatarKey(user.avatar)
  };
  return { token, user: safeUser, permissionsVersion, expiresAt, roles };
}

export async function validateSession(db, token) {
  const tokenHash = await sha256Hex(token || '');
  const row = db.selectObjects(`
    SELECT s.*, u.login_name, u.user_name, u.avatar, u.status, u.del_flag
    FROM app_session s JOIN sys_user u ON u.user_id = s.user_id
    WHERE s.token_hash = ? AND s.revoked_at IS NULL
  `, [tokenHash])[0];
  if (!row || new Date(row.expires_at).getTime() < Date.now() || row.status !== '0' || row.del_flag !== '0') {
    return { valid: false };
  }
  return {
    valid: true,
    user: { userId: row.user_id, loginName: row.login_name, userName: row.user_name, avatar: normalizeAvatarKey(row.avatar) },
    tokenHash: row.token_hash,
    permissionsVersion: row.permissions_version,
    expiresAt: row.expires_at
  };
}

export async function logout(db, token) {
  const tokenHash = await sha256Hex(token || '');
  db.transaction('IMMEDIATE', () => {
    db.prepare('UPDATE app_session SET revoked_at = CURRENT_TIMESTAMP WHERE token_hash = ? AND revoked_at IS NULL')
      .bind([tokenHash]).stepFinalize();
    db.prepare('DELETE FROM sys_user_online WHERE session_id = ?').bind([tokenHash]).stepFinalize();
  });
  return { revoked: true };
}
