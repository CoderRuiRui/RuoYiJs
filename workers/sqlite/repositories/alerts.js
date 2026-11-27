import { page } from './common.js';

const metrics = new Set(['users', 'roles', 'notices', 'online', 'operations', 'tables', 'db_bytes', 'storage_usage', 'queue_length']);
const operators = new Set(['>', '>=', '<', '<=', '==', '!=']);

export function alertRuleList(db, params = {}) {
  return page(db,
    'SELECT * FROM app_alert_rule ORDER BY rule_id DESC',
    'SELECT COUNT(*) FROM app_alert_rule',
    [],
    params
  );
}

export function alertRuleSave(db, params = {}) {
  const id = Number(params.rule_id) || 0;
  const name = String(params.rule_name || '').trim();
  const metric = String(params.metric || '');
  const operator = String(params.compare_operator || params.operator || '>');
  const threshold = Number(params.threshold);
  if (!name) throw new Error('规则名称不能为空');
  if (!metrics.has(metric)) throw new Error('不支持的指标');
  if (!operators.has(operator)) throw new Error('不支持的比较符');
  if (!Number.isFinite(threshold)) throw new Error('阈值必须是数字');
  const duration = Math.max(0, Number(params.duration_seconds) || 0);
  const enabled = params.enabled === false || params.enabled === '0' ? 0 : 1;
  if (id) {
    db.prepare(`UPDATE app_alert_rule SET rule_name = ?, metric = ?, operator = ?, threshold = ?, duration_seconds = ?, enabled = ?, update_time = CURRENT_TIMESTAMP WHERE rule_id = ?`)
      .bind([name, metric, operator, threshold, duration, enabled, id]).stepFinalize();
    return { id };
  }
  db.prepare(`INSERT INTO app_alert_rule(rule_name, metric, operator, threshold, duration_seconds, enabled) VALUES (?, ?, ?, ?, ?, ?)`)
    .bind([name, metric, operator, threshold, duration, enabled]).stepFinalize();
  return { id: Number(db.selectValue('SELECT last_insert_rowid()') || 0) };
}

export function alertRuleDelete(db, params = {}) {
  db.prepare('DELETE FROM app_alert_rule WHERE rule_id = ?').bind([Number(params.rule_id)]).stepFinalize();
  return { id: Number(params.rule_id) };
}

export function alertEventList(db, params = {}) {
  const where = `WHERE (? = '' OR e.status = ?)`;
  const binds = [params.status || '', params.status || ''];
  return page(db,
    `SELECT e.*, r.rule_name FROM app_alert_event e JOIN app_alert_rule r ON r.rule_id = e.rule_id ${where} ORDER BY e.create_time DESC, e.event_id DESC`,
    `SELECT COUNT(*) FROM app_alert_event e ${where}`,
    binds,
    params
  );
}

export function alertEventAck(db, params = {}) {
  db.prepare('UPDATE app_alert_event SET acknowledged = 1 WHERE event_id = ?').bind([Number(params.event_id)]).stepFinalize();
  return { id: Number(params.event_id) };
}
