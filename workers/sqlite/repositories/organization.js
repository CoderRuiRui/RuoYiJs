import { page, sortMaps, sortTree, buildDataScope } from './common.js';
import { isAvatarKey, normalizeAvatarKey } from '../../../shared/avatar-catalog.js';

export function userList(db, params = {}, context = {}) {
  const sort = sortMaps.user[params.sortField] || 'u.create_time, u.user_id';
  const direction = params.sortOrder === 'asc' ? 'ASC' : 'DESC';
  const scope = buildDataScope(db, context);
  const where = `FROM sys_user u LEFT JOIN sys_dept d ON d.dept_id = u.dept_id
    WHERE u.del_flag = '0'
      AND (? = '' OR u.login_name LIKE ?)
      AND (? = '' OR u.user_name LIKE ?)
      AND (? = '' OR u.status = ?)
      AND (? = 0 OR u.dept_id = ? OR u.dept_id IN (
        SELECT dept_id FROM sys_dept WHERE instr(',' || ancestors || ',', ',' || ? || ',') > 0
      ))
      ${scope.sql}`;
  const binds = [
    params.loginName || '', `%${params.loginName || ''}%`,
    params.userName || '', `%${params.userName || ''}%`,
    params.status || '', params.status || '',
    Number(params.deptId) || 0, Number(params.deptId) || 0, Number(params.deptId) || 0,
    ...scope.binds
  ];
  return page(db,
    `SELECT u.user_id, u.dept_id, u.login_name, u.user_name, u.email, u.phonenumber, u.sex, u.status, u.create_time, d.dept_name ${where} ORDER BY ${sort} ${direction}`,
    `SELECT COUNT(*) ${where}`,
    binds,
    params
  );
}

export function userDetail(db, params = {}) {
  const user = db.selectObjects(`SELECT u.*, d.dept_name FROM sys_user u LEFT JOIN sys_dept d ON d.dept_id = u.dept_id WHERE u.user_id = ?`, [params.userId])[0] || null;
  if (!user) return null;
  delete user.password;
  delete user.password_hash;
  delete user.auth_salt;
  return {
    ...user,
    avatar: normalizeAvatarKey(user.avatar),
    roleIds: db.selectValues('SELECT role_id FROM sys_user_role WHERE user_id = ?', [params.userId]),
    postIds: db.selectValues('SELECT post_id FROM sys_user_post WHERE user_id = ?', [params.userId])
  };
}

export function roleOptions(db) {
  return { rows: db.selectObjects("SELECT role_id, role_name, role_key FROM sys_role WHERE status = '0' AND del_flag = '0' ORDER BY role_sort, role_id") };
}

export function postOptions(db) {
  return { rows: db.selectObjects("SELECT post_id, post_name, post_code FROM sys_post WHERE status = '0' ORDER BY post_sort, post_id") };
}

export function deptTree(db, params = {}) {
  const rows = db.selectObjects(`WITH RECURSIVE tree AS (
    SELECT dept_id, parent_id, ancestors, dept_name, order_num, status, 0 AS depth, CAST(dept_id AS TEXT) AS path
    FROM sys_dept WHERE parent_id = 0 AND del_flag = '0'
    UNION ALL
    SELECT d.dept_id, d.parent_id, d.ancestors, d.dept_name, d.order_num, d.status, t.depth + 1, t.path || ',' || d.dept_id
    FROM sys_dept d JOIN tree t ON d.parent_id = t.dept_id WHERE d.del_flag = '0'
  ) SELECT * FROM tree ORDER BY path`);
  const byId = new Map();
  const roots = [];
  for (const row of rows) {
    const node = { ...row, children: [] };
    byId.set(row.dept_id, node);
  }
  for (const node of byId.values()) {
    if (node.parent_id === 0) roots.push(node);
    else byId.get(node.parent_id)?.children.push(node);
  }
  return { rows: params.flat ? rows : sortTree(roots), total: rows.length };
}

export function deptList(db, params = {}) {
  const where = `FROM sys_dept WHERE del_flag = '0' AND (? = '' OR dept_name LIKE ?) AND (? = '' OR status = ?)`;
  const binds = [params.deptName || '', `%${params.deptName || ''}%`, params.status || '', params.status || ''];
  return page(db, `SELECT * ${where} ORDER BY parent_id, order_num, dept_id`, `SELECT COUNT(*) ${where}`, binds, params);
}

export function postList(db, params = {}) {
  const where = `FROM sys_post WHERE (? = '' OR post_name LIKE ? OR post_code LIKE ?) AND (? = '' OR status = ?)`;
  const binds = [params.keyword || '', `%${params.keyword || ''}%`, `%${params.keyword || ''}%`, params.status || '', params.status || ''];
  return page(db, `SELECT * ${where} ORDER BY ${sortMaps.post[params.sortField] || 'post_sort, post_id'} ${params.sortOrder === 'asc' ? 'ASC' : 'DESC'}`, `SELECT COUNT(*) ${where}`, binds, params);
}

export function userSave(db, params) {
  const id = Number(params.userId) || 0;
  const hasRoleIds = Array.isArray(params.roleIds);
  const hasPostIds = Array.isArray(params.postIds);
  const roleIds = hasRoleIds ? params.roleIds.map(Number) : [];
  const postIds = hasPostIds ? params.postIds.map(Number) : [];
  let userId = id;
  if (id) {
    db.prepare(`UPDATE sys_user SET dept_id = ?, login_name = ?, user_name = ?, email = ?, phonenumber = ?, sex = ?, status = ?, remark = ?, update_by = ?, update_time = CURRENT_TIMESTAMP WHERE user_id = ?`)
      .bind([params.dept_id || null, params.login_name || '', params.user_name || '', params.email || '', params.phonenumber || '', params.sex || '0', params.status || '0', params.remark || '', params.operator || 'admin', id]).stepFinalize();
  } else {
    db.prepare(`INSERT INTO sys_user(dept_id, login_name, user_name, email, phonenumber, sex, status, password_hash, auth_salt, auth_algorithm, auth_iterations, pwd_update_date, create_by, create_time)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, CURRENT_TIMESTAMP)`)
      .bind([params.dept_id || null, params.login_name || '', params.user_name || '', params.email || '', params.phonenumber || '', params.sex || '0', params.status || '0', params.passwordHash || '', params.authSalt || '', params.authAlgorithm || 'PBKDF2-SHA256', Number(params.authIterations) || 210000, params.operator || 'admin']).stepFinalize();
    userId = Number(db.selectValue('SELECT last_insert_rowid()') || 0);
  }
  if (hasRoleIds) {
    db.prepare('DELETE FROM sys_user_role WHERE user_id = ?').bind([userId]).stepFinalize();
    for (const roleId of roleIds) db.prepare('INSERT OR IGNORE INTO sys_user_role(user_id, role_id) VALUES (?, ?)').bind([userId, roleId]).stepFinalize();
  }
  if (hasPostIds) {
    db.prepare('DELETE FROM sys_user_post WHERE user_id = ?').bind([userId]).stepFinalize();
    for (const postId of postIds) db.prepare('INSERT OR IGNORE INTO sys_user_post(user_id, post_id) VALUES (?, ?)').bind([userId, postId]).stepFinalize();
  }
  return { id: userId };
}

export function userProfile(db, params = {}, context = {}) {
  const user = db.selectObjects(`SELECT u.user_id, u.dept_id, u.login_name, u.user_name, u.email, u.phonenumber, u.sex, u.status, u.avatar, u.remark, d.dept_name
    FROM sys_user u LEFT JOIN sys_dept d ON d.dept_id = u.dept_id WHERE u.user_id = ?`, [context.userId])[0] || null;
  return user ? { ...user, avatar: normalizeAvatarKey(user.avatar) } : null;
}

export function userAvatarSelect(db, params = {}) {
  const userId = Number(params.context?.userId) || 0;
  if (!userId) throw new Error('缺少当前用户');
  const avatar = String(params.avatar || '');
  if (!isAvatarKey(avatar)) throw new Error('未知头像');
  db.prepare('UPDATE sys_user SET avatar = ?, update_by = ?, update_time = CURRENT_TIMESTAMP WHERE user_id = ?')
    .bind([avatar, params.operator || 'admin', userId]).stepFinalize();
  return { avatar };
}

export function userChangePassword(db, params) {
  db.prepare(`UPDATE sys_user SET password_hash = ?, auth_salt = ?, auth_algorithm = ?, auth_iterations = ?, pwd_update_date = CURRENT_TIMESTAMP WHERE user_id = ?`)
    .bind([params.passwordHash, params.authSalt, params.authAlgorithm, params.authIterations, Number(params.userId)]).stepFinalize();
  db.prepare(`UPDATE app_session SET revoked_at = CURRENT_TIMESTAMP, revoked_reason = 'password-changed'
    WHERE user_id = ? AND token_hash <> ? AND revoked_at IS NULL`)
    .bind([Number(params.userId), params.tokenHash || '']).stepFinalize();
  db.prepare(`DELETE FROM sys_user_online WHERE session_id IN (
    SELECT token_hash FROM app_session WHERE user_id = ? AND revoked_at IS NOT NULL
  )`).bind([Number(params.userId)]).stepFinalize();
  return { changed: true };
}

export function userResetPassword(db, params) {
  db.prepare(`UPDATE sys_user SET password_hash = ?, auth_salt = ?, auth_algorithm = ?, auth_iterations = ?, pwd_update_date = CURRENT_TIMESTAMP WHERE user_id = ?`)
    .bind([params.passwordHash, params.authSalt, params.authAlgorithm, params.authIterations, Number(params.userId)]).stepFinalize();
  db.prepare(`UPDATE app_session SET revoked_at = CURRENT_TIMESTAMP, revoked_reason = 'password-reset'
    WHERE user_id = ? AND revoked_at IS NULL`).bind([Number(params.userId)]).stepFinalize();
  db.prepare(`DELETE FROM sys_user_online WHERE session_id IN (
    SELECT token_hash FROM app_session WHERE user_id = ? AND revoked_at IS NOT NULL
  )`).bind([Number(params.userId)]).stepFinalize();
  return { reset: true };
}

function assertNotLastAdmin(db, userId) {
  const isAdmin = Number(db.selectValue(`SELECT COUNT(*) FROM sys_user_role ur
    JOIN sys_role r ON r.role_id = ur.role_id
    WHERE ur.user_id = ? AND r.role_key = 'admin'`, [userId])) > 0;
  if (!isAdmin) return;
  const activeAdmins = Number(db.selectValue(`SELECT COUNT(DISTINCT u.user_id) FROM sys_user u
    JOIN sys_user_role ur ON ur.user_id = u.user_id
    JOIN sys_role r ON r.role_id = ur.role_id
    WHERE r.role_key = 'admin' AND u.status = '0' AND u.del_flag = '0'`));
  if (activeAdmins <= 1) throw new Error('不能删除或停用最后一个可用管理员');
}

export function userDelete(db, params) {
  const userId = Number(params.userId) || 0;
  assertNotLastAdmin(db, userId);
  db.prepare("UPDATE sys_user SET del_flag = '2' WHERE user_id = ?").bind([userId]).stepFinalize();
  db.prepare('DELETE FROM sys_user_role WHERE user_id = ?').bind([userId]).stepFinalize();
  db.prepare('DELETE FROM sys_user_post WHERE user_id = ?').bind([userId]).stepFinalize();
  return { id: userId };
}

export function userStatus(db, params) {
  const userId = Number(params.userId) || 0;
  if (String(params.status) !== '0') assertNotLastAdmin(db, userId);
  db.prepare('UPDATE sys_user SET status = ?, update_by = ?, update_time = CURRENT_TIMESTAMP WHERE user_id = ?')
    .bind([String(params.status), params.operator || 'admin', userId]).stepFinalize();
  if (String(params.status) !== '0') {
    db.prepare(`UPDATE app_session SET revoked_at = CURRENT_TIMESTAMP, revoked_reason = 'user-disabled'
      WHERE user_id = ? AND revoked_at IS NULL`).bind([Number(params.userId)]).stepFinalize();
    db.prepare(`DELETE FROM sys_user_online WHERE session_id IN (
      SELECT token_hash FROM app_session WHERE user_id = ? AND revoked_at IS NOT NULL
    )`).bind([Number(params.userId)]).stepFinalize();
  }
  return { status: params.status };
}

export function deptSave(db, params) {
  const id = Number(params.dept_id || params.deptId) || 0;
  const parentId = Number(params.parent_id || params.parentId) || 0;
  if (id && id === parentId) throw new Error('父级不能选择自己');
  if (id && Number(db.selectValue(`SELECT COUNT(*) FROM sys_dept
    WHERE dept_id = ? AND instr(',' || ancestors || ',', ',' || ? || ',') > 0`, [parentId, id])) > 0) {
    throw new Error('父级不能选择当前部门的后代');
  }
  const previous = id ? db.selectObjects('SELECT ancestors FROM sys_dept WHERE dept_id = ?', [id])[0] : null;
  const parent = db.selectObjects('SELECT ancestors FROM sys_dept WHERE dept_id = ?', [parentId])[0];
  const ancestors = parentId === 0 ? '0' : `${parent?.ancestors || '0'},${parentId}`;
  if (id) {
    db.prepare(`UPDATE sys_dept SET parent_id = ?, ancestors = ?, dept_name = ?, order_num = ?, leader = ?, phone = ?, email = ?, status = ?, update_by = ?, update_time = CURRENT_TIMESTAMP WHERE dept_id = ?`)
      .bind([parentId, ancestors, params.dept_name || '', Number(params.order_num) || 0, params.leader || '', params.phone || '', params.email || '', params.status || '0', params.operator || 'admin', id]).stepFinalize();
    db.prepare(`UPDATE sys_dept SET ancestors = ? || substr(ancestors, length(?) + 1) WHERE instr(',' || ancestors || ',', ',' || ? || ',') > 0 AND dept_id <> ?`)
      .bind([ancestors, previous?.ancestors || '', id, id]).stepFinalize();
  } else {
    db.prepare(`INSERT INTO sys_dept(parent_id, ancestors, dept_name, order_num, leader, phone, email, status, create_by, create_time)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`)
      .bind([parentId, ancestors, params.dept_name || '', Number(params.order_num) || 0, params.leader || '', params.phone || '', params.email || '', params.status || '0', params.operator || 'admin']).stepFinalize();
  }
  return { id };
}
