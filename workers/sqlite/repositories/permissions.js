import { page, sortMaps, sortTree, buildDataScope } from './common.js';

export function roleOptions(db) {
  return { rows: db.selectObjects("SELECT role_id, role_name, role_key FROM sys_role WHERE status = '0' AND del_flag = '0' ORDER BY role_sort, role_id") };
}

export function postOptions(db) {
  return { rows: db.selectObjects("SELECT post_id, post_name, post_code FROM sys_post WHERE status = '0' ORDER BY post_sort, post_id") };
}

export function roleList(db, params = {}, context = {}) {
  const scope = buildDataScope(db, context, { dept: 'cu.dept_id', createBy: 'r.create_by', userId: 'cu.user_id' });
  const where = `FROM sys_role r LEFT JOIN sys_user cu ON cu.login_name = r.create_by
    WHERE r.del_flag = '0' AND (? = '' OR r.role_name LIKE ? OR r.role_key LIKE ?) AND (? = '' OR r.status = ?)
    ${scope.sql}`;
  const binds = [params.keyword || '', `%${params.keyword || ''}%`, `%${params.keyword || ''}%`, params.status || '', params.status || '', ...scope.binds];
  return page(db, `SELECT r.*, (SELECT COUNT(*) FROM sys_user_role ur WHERE ur.role_id = r.role_id) AS user_count ${where}
    ORDER BY ${sortMaps.role[params.sortField] || 'r.role_sort, r.role_id'} ${params.sortOrder === 'asc' ? 'ASC' : 'DESC'}`, `SELECT COUNT(*) ${where}`, binds, params);
}

export function roleDetail(db, params = {}) {
  const role = db.selectObjects('SELECT * FROM sys_role WHERE role_id = ?', [params.roleId])[0] || null;
  if (!role) return null;
  role.menuIds = db.selectValues('SELECT menu_id FROM sys_role_menu WHERE role_id = ?', [params.roleId]);
  role.deptIds = db.selectValues('SELECT dept_id FROM sys_role_dept WHERE role_id = ?', [params.roleId]);
  return role;
}

export function menuTree(db, params = {}) {
  const userId = Number(params.userId) || 0;
  const rows = db.selectObjects(`WITH RECURSIVE tree AS (
    SELECT m.*, 0 AS depth, CAST(m.menu_id AS TEXT) AS path FROM sys_menu m WHERE m.parent_id = 0
    UNION ALL
    SELECT m.*, t.depth + 1, t.path || ',' || m.menu_id FROM sys_menu m JOIN tree t ON m.parent_id = t.menu_id
  ) SELECT * FROM tree ORDER BY path`);
  const byId = new Map();
  const roots = [];
  for (const row of rows) {
    const node = { ...row, children: [] };
    byId.set(row.menu_id, node);
  }
  for (const node of byId.values()) {
    if (node.parent_id === 0) roots.push(node);
    else byId.get(node.parent_id)?.children.push(node);
  }

  if (userId) {
    const allowed = new Set(db.selectValues(`SELECT rm.menu_id FROM sys_role_menu rm
      JOIN sys_user_role ur ON ur.role_id = rm.role_id WHERE ur.user_id = ?`, [userId]));
    const prune = (nodes) => {
      const kept = [];
      for (const node of nodes) {
        node.children = prune(node.children);
        if (allowed.has(node.menu_id) || node.children.length) kept.push(node);
      }
      return kept;
    };
    roots.splice(0, roots.length, ...prune(roots));
  }

  const sorted = sortTree(roots);
  const flat = [];
  const collect = (nodes) => {
    for (const node of nodes) {
      flat.push(node);
      collect(node.children);
    }
  };
  collect(sorted);
  return { rows: params.flat ? flat : sorted, total: flat.length };
}

export function permissionCurrent(db, params = {}) {
  const isAdmin = Number(db.selectValue(`SELECT COUNT(*) FROM sys_user_role ur
    JOIN sys_role r ON r.role_id = ur.role_id
    WHERE ur.user_id = ? AND r.role_key = 'admin' AND r.status = '0'`, [params.userId])) > 0;
  if (isAdmin) return { permissions: ['*:*:*'], version: Number(params.permissionsVersion) || 1 };
  const rows = db.selectObjects(`SELECT DISTINCT m.perms FROM sys_menu m
    JOIN sys_role_menu rm ON rm.menu_id = m.menu_id
    JOIN sys_user_role ur ON ur.role_id = rm.role_id
    WHERE ur.user_id = ? AND m.perms IS NOT NULL AND m.perms <> ''`, [params.userId]);
  return { permissions: rows.map((row) => row.perms), version: Number(params.permissionsVersion) || 1 };
}

export function menuSave(db, params) {
  const id = Number(params.menuId) || 0;
  const parentId = Number(params.parent_id) || 0;
  if (id && id === parentId) throw new Error('父级不能选择自己');
  if (id && Number(db.selectValue(`WITH RECURSIVE descendants(id) AS (
      SELECT ?
      UNION ALL
      SELECT m.menu_id FROM sys_menu m JOIN descendants d ON m.parent_id = d.id
    ) SELECT COUNT(*) FROM descendants WHERE id = ?`, [id, parentId])) > 0) {
    throw new Error('父级不能选择当前菜单的后代');
  }
  const fields = ['menu_name', 'parent_id', 'order_num', 'url', 'menu_type', 'visible', 'perms', 'icon', 'remark'];
  const values = fields.map((field) => params[field] ?? null);
  if (id) {
    db.prepare(`UPDATE sys_menu SET ${fields.map((field) => `${field} = ?`).join(', ')}, update_by = ?, update_time = CURRENT_TIMESTAMP WHERE menu_id = ?`)
      .bind([...values, params.operator || 'admin', id]).stepFinalize();
  } else {
    db.prepare(`INSERT INTO sys_menu(${fields.join(', ')}, create_by, create_time) VALUES (${fields.map(() => '?').join(', ')}, ?, CURRENT_TIMESTAMP)`)
      .bind([...values, params.operator || 'admin']).stepFinalize();
  }
  return { id };
}

export function roleAuth(db, params) {
  const roleId = Number(params.roleId) || 0;
  db.prepare('DELETE FROM sys_role_menu WHERE role_id = ?').bind([roleId]).stepFinalize();
  db.prepare('DELETE FROM sys_role_dept WHERE role_id = ?').bind([roleId]).stepFinalize();
  for (const menuId of params.menuIds || []) db.prepare('INSERT OR IGNORE INTO sys_role_menu(role_id, menu_id) VALUES (?, ?)').bind([roleId, Number(menuId)]).stepFinalize();
  for (const deptId of params.deptIds || []) db.prepare('INSERT OR IGNORE INTO sys_role_dept(role_id, dept_id) VALUES (?, ?)').bind([roleId, Number(deptId)]).stepFinalize();
  db.prepare('UPDATE app_session SET permissions_version = permissions_version + 1').stepFinalize();
  return { roleId };
}
