import { page, sortMaps, sortTree } from './common.js';

export function operLogList(db, params = {}) {
  const where = `FROM sys_oper_log o WHERE (? = '' OR o.module LIKE ?) AND (? = '' OR o.oper_name LIKE ?) AND (? = '' OR o.status = ?)`;
  const binds = [params.module || '', `%${params.module || ''}%`, params.operName || '', `%${params.operName || ''}%`, params.status || '', params.status || ''];
  return page(db, `SELECT * ${where} ORDER BY ${sortMaps.operLog[params.sortField] || 'o.oper_time DESC, o.oper_id DESC'}`, `SELECT COUNT(*) ${where}`, binds, params);
}

export function operLogDetail(db, params = {}) {
  return db.selectObjects('SELECT * FROM sys_oper_log WHERE oper_id = ?', [Number(params.operId)])[0] || null;
}

export function operLogSummary(db) {
  return {
    total: Number(db.selectValue('SELECT COUNT(*) FROM sys_oper_log') || 0),
    success: Number(db.selectValue("SELECT COUNT(*) FROM sys_oper_log WHERE status = '0'") || 0),
    failed: Number(db.selectValue("SELECT COUNT(*) FROM sys_oper_log WHERE status = '1'") || 0)
  };
}

export function loginLogList(db, params = {}) {
  const where = `FROM sys_logininfor l WHERE (? = '' OR l.login_name LIKE ?) AND (? = '' OR l.status = ?)`;
  const binds = [params.loginName || '', `%${params.loginName || ''}%`, params.status || '', params.status || ''];
  return page(db, `SELECT * ${where} ORDER BY ${sortMaps.loginLog[params.sortField] || 'l.login_time DESC, l.info_id DESC'}`, `SELECT COUNT(*) ${where}`, binds, params);
}

export function loginLogDetail(db, params = {}) {
  return db.selectObjects('SELECT * FROM sys_logininfor WHERE info_id = ?', [Number(params.infoId)])[0] || null;
}

export function onlineList(db) {
  return { rows: db.selectObjects(`SELECT session_id, login_name, dept_name, ipaddr, browser, os, status, start_timestamp, last_access_time
    FROM sys_user_online WHERE status = '0' AND expire_time > ? ORDER BY last_access_time DESC`, [Date.now()]) };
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

export function loginLogClear(db) {
  db.prepare('DELETE FROM sys_logininfor').stepFinalize();
  return { cleared: true };
}

export function onlineRevoke(db, params) {
  db.prepare('UPDATE app_session SET revoked_at = CURRENT_TIMESTAMP WHERE token_hash = ? AND revoked_at IS NULL')
    .bind([params.sessionId]).stepFinalize();
  db.prepare('DELETE FROM sys_user_online WHERE session_id = ?').bind([params.sessionId]).stepFinalize();
  return { revoked: true };
}
