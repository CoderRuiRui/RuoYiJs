export const pageSizes = new Set([10, 20, 50, 100]);
const sortMaps = {
  user: { createTime: 'u.create_time', userId: 'u.user_id', loginName: 'u.login_name' },
  role: { createTime: 'r.create_time', roleId: 'r.role_id', roleSort: 'r.role_sort' },
  post: { createTime: 'p.create_time', postId: 'p.post_id', postSort: 'p.post_sort' },
  dictType: { createTime: 'd.create_time', dictId: 'd.dict_id' },
  dictData: { dictSort: 'd.dict_sort', dictCode: 'd.dict_code' },
  config: { createTime: 'c.create_time', configId: 'c.config_id' },
  notice: { createTime: 'n.create_time', noticeId: 'n.notice_id' },
  operLog: { operTime: 'o.oper_time', operId: 'o.oper_id' },
  loginLog: { loginTime: 'l.login_time', infoId: 'l.info_id' },
  job: { createTime: 'j.create_time', jobId: 'j.job_id' }
};

function pageParams(params) {
  const page = Math.max(1, Number(params.page) || 1);
  const requestedSize = Number(params.pageSize) || 20;
  const pageSize = pageSizes.has(requestedSize) ? requestedSize : 20;
  return { page, pageSize, offset: (page - 1) * pageSize };
}

export function page(db, sql, countSql, binds, params) {
  const { page, pageSize, offset } = pageParams(params);
  const total = Number(db.selectValue(countSql, binds.length ? binds : undefined) || 0);
  const rows = db.selectObjects(`${sql} LIMIT ? OFFSET ?`, [...binds, pageSize, offset]);
  return { rows, total, page, pageSize };
}

export function sortTree(nodes) {
  nodes.sort((a, b) => Number(a.order_num || 0) - Number(b.order_num || 0) || Number(a.dept_id || a.menu_id || 0) - Number(b.dept_id || b.menu_id || 0));
  for (const node of nodes) sortTree(node.children || []);
  return nodes;
}

export function buildDataScope(db, context = {}, columns = {}) {
  const deptColumn = columns.dept || 'u.dept_id';
  const createByColumn = columns.createBy || 'u.create_by';
  const userIdColumn = columns.userId || 'u.user_id';
  const roles = context.roles || [];
  if (!roles.length || roles.some((role) => String(role.data_scope) === '1')) return { sql: '', binds: [] };
  const clauses = [];
  const binds = [];
  for (const role of roles) {
    const scope = String(role.data_scope);
    if (scope === '2') {
      clauses.push(`${deptColumn} IN (SELECT dept_id FROM sys_role_dept WHERE role_id = ?)`);
      binds.push(Number(role.role_id));
    } else if (scope === '3') {
      clauses.push(`${deptColumn} = ?`);
      binds.push(Number(context.deptId) || 0);
    } else if (scope === '4') {
      clauses.push(`${deptColumn} IN (SELECT dept_id FROM sys_dept WHERE dept_id = ? OR instr(',' || ancestors || ',', ',' || ? || ',') > 0)`);
      binds.push(Number(context.deptId) || 0, Number(context.deptId) || 0);
    } else if (scope === '5') {
      clauses.push(`(${createByColumn} = ? OR ${userIdColumn} = ?)`);
      binds.push(context.loginName || '', Number(context.userId) || 0);
    }
  }
  if (!clauses.length) return { sql: '', binds: [] };
  return { sql: `AND (${clauses.join(' OR ')})`, binds };
}

const simpleTables = {
  role: { table: 'sys_role', id: 'role_id', fields: ['role_name', 'role_key', 'role_sort', 'data_scope', 'status', 'remark'] },
  menu: { table: 'sys_menu', id: 'menu_id', fields: ['menu_name', 'parent_id', 'order_num', 'url', 'menu_type', 'visible', 'perms', 'icon', 'remark'] },
  post: { table: 'sys_post', id: 'post_id', fields: ['post_code', 'post_name', 'post_sort', 'status', 'remark'] },
  dictType: { table: 'sys_dict_type', id: 'dict_id', fields: ['dict_name', 'dict_type', 'status', 'remark'] },
  dictData: { table: 'sys_dict_data', id: 'dict_code', fields: ['dict_sort', 'dict_label', 'dict_value', 'dict_type', 'list_class', 'is_default', 'status', 'remark'] },
  config: { table: 'sys_config', id: 'config_id', fields: ['config_name', 'config_key', 'config_value', 'config_type', 'remark'] },
  notice: { table: 'sys_notice', id: 'notice_id', fields: ['notice_title', 'notice_type', 'notice_content', 'status', 'remark'] },
  job: { table: 'sys_job', id: 'job_id', fields: ['job_name', 'job_group', 'invoke_target', 'cron_expression', 'misfire_policy', 'concurrent', 'status', 'remark'] },
  form: { table: 'app_form_definition', id: 'form_id', fields: ['form_name', 'form_key', 'definition_json', 'status'] }
};

export const simpleSaveRegistry = Object.freeze(Object.fromEntries(Object.entries(simpleTables).map(([key, config]) => [key, config])));

function saveSimple(db, key, params) {
  const config = simpleTables[key];
  let id = Number(params[config.id]) || 0;
  const operator = params.operator || 'admin';
  if (id) {
    const assignments = config.fields.map((field) => `${field} = ?`).join(', ');
    const values = config.fields.map((field) => params[field] ?? null);
    if (key === 'form') {
      db.prepare(`UPDATE ${config.table} SET ${assignments}, update_time = CURRENT_TIMESTAMP WHERE ${config.id} = ?`)
        .bind([...values, id]).stepFinalize();
    } else {
      db.prepare(`UPDATE ${config.table} SET ${assignments}, update_by = ?, update_time = CURRENT_TIMESTAMP WHERE ${config.id} = ?`)
        .bind([...values, operator, id]).stepFinalize();
    }
  } else {
    const fields = [...config.fields, 'create_by', 'create_time'];
    const placeholders = fields.map(() => '?').join(', ');
    const values = [...config.fields.map((field) => params[field] ?? null), operator, 'CURRENT_TIMESTAMP'];
    db.prepare(`INSERT INTO ${config.table}(${fields.join(', ')}) VALUES (${placeholders})`).bind(values).stepFinalize();
    id = Number(db.selectValue('SELECT last_insert_rowid()') || 0);
  }
  return { id };
}

function deleteSimple(db, key, params) {
  const config = simpleTables[key];
  const id = Number(params[config.id]) || 0;
  if (!id) throw new Error('缺少主键');
  db.prepare(`DELETE FROM ${config.table} WHERE ${config.id} = ?`).bind([id]).stepFinalize();
  return { id };
}

export function userSave(db, params) {
  const id = Number(params.userId) || 0;
  const roleIds = (params.roleIds || []).map(Number);
  const postIds = (params.postIds || []).map(Number);
  let userId = id;
  if (id) {
    db.prepare(`UPDATE sys_user SET dept_id = ?, login_name = ?, user_name = ?, email = ?, phonenumber = ?, sex = ?, status = ?, remark = ?, update_by = ?, update_time = CURRENT_TIMESTAMP WHERE user_id = ?`)
      .bind([params.dept_id || null, params.login_name || '', params.user_name || '', params.email || '', params.phonenumber || '', params.sex || '0', params.status || '0', params.remark || '', params.operator || 'admin', id]).stepFinalize();
  } else {
    db.prepare(`INSERT INTO sys_user(dept_id, login_name, user_name, email, phonenumber, sex, status, create_by, create_time)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`)
      .bind([params.dept_id || null, params.login_name || '', params.user_name || '', params.email || '', params.phonenumber || '', params.sex || '0', params.status || '0', params.operator || 'admin']).stepFinalize();
    userId = Number(db.selectValue('SELECT last_insert_rowid()') || 0);
  }
  db.prepare('DELETE FROM sys_user_role WHERE user_id = ?').bind([userId]).stepFinalize();
  db.prepare('DELETE FROM sys_user_post WHERE user_id = ?').bind([userId]).stepFinalize();
  for (const roleId of roleIds) db.prepare('INSERT OR IGNORE INTO sys_user_role(user_id, role_id) VALUES (?, ?)').bind([userId, roleId]).stepFinalize();
  for (const postId of postIds) db.prepare('INSERT OR IGNORE INTO sys_user_post(user_id, post_id) VALUES (?, ?)').bind([userId, postId]).stepFinalize();
  return { id: userId };
}

export function deptSave(db, params) {
  const id = Number(params.dept_id || params.deptId) || 0;
  const parentId = Number(params.parent_id || params.parentId) || 0;
  if (id && id === parentId) throw new Error('父级不能选择自己');
  const parent = db.selectObjects('SELECT ancestors FROM sys_dept WHERE dept_id = ?', [parentId])[0];
  const ancestors = parentId === 0 ? '0' : `${parent?.ancestors || '0'},${parentId}`;
  if (id) {
    db.prepare(`UPDATE sys_dept SET parent_id = ?, ancestors = ?, dept_name = ?, order_num = ?, leader = ?, phone = ?, email = ?, status = ?, update_by = ?, update_time = CURRENT_TIMESTAMP WHERE dept_id = ?`)
      .bind([parentId, ancestors, params.dept_name || '', Number(params.order_num) || 0, params.leader || '', params.phone || '', params.email || '', params.status || '0', params.operator || 'admin', id]).stepFinalize();
    db.prepare(`UPDATE sys_dept SET ancestors = ? || substr(ancestors, length(?) + 1) WHERE instr(',' || ancestors || ',', ',' || ? || ',') > 0 AND dept_id <> ?`)
      .bind([ancestors, params.oldAncestors || '', id, id]).stepFinalize();
  } else {
    db.prepare(`INSERT INTO sys_dept(parent_id, ancestors, dept_name, order_num, leader, phone, email, status, create_by, create_time)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`)
      .bind([parentId, ancestors, params.dept_name || '', Number(params.order_num) || 0, params.leader || '', params.phone || '', params.email || '', params.status || '0', params.operator || 'admin']).stepFinalize();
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

export function recordAudit(db, params) {
  const summary = params.summary || params.action || '操作';
  db.prepare(`INSERT INTO app_audit(module, action, operator, summary, params_json, status) VALUES (?, ?, ?, ?, ?, ?)`)
    .bind([params.module || 'system', params.action || 'update', params.operator || 'admin', summary, JSON.stringify(params.params || {}), params.status || '0']).stepFinalize();
  db.prepare(`INSERT INTO sys_oper_log(module, business_type, method, request_method, oper_name, oper_url, oper_ip, oper_param, oper_result, status, error_msg, oper_time, cost_time)
    VALUES (?, ?, ?, ?, ?, ?, 'local', ?, ?, ?, '', CURRENT_TIMESTAMP, ?)`)
    .bind([params.module || 'system', Number(params.businessType) || 0, params.action || 'update', 'LOCAL', params.operator || 'admin', params.action || 'local', JSON.stringify(params.params || {}), JSON.stringify({ ok: true }), params.status || '0', Number(params.costTime) || 0]).stepFinalize();
  return { recorded: true };
}

export function noticeRead(db, params) {
  db.prepare('INSERT OR IGNORE INTO sys_notice_read(user_id, notice_id, read_time) VALUES (?, ?, CURRENT_TIMESTAMP)')
    .bind([Number(params.userId), Number(params.noticeId)]).stepFinalize();
  return { read: true };
}

export function onlineRevoke(db, params) {
  db.prepare('UPDATE app_session SET revoked_at = CURRENT_TIMESTAMP WHERE token_hash = ? AND revoked_at IS NULL')
    .bind([params.sessionId]).stepFinalize();
  db.prepare('DELETE FROM sys_user_online WHERE session_id = ?').bind([params.sessionId]).stepFinalize();
  return { revoked: true };
}

export function simpleStatement(key, operation) {
  return (db, params) => operation === 'delete' ? deleteSimple(db, key, params) : saveSimple(db, key, params);
}

export { sortMaps };
