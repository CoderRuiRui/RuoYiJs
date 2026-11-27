import { page, sortMaps } from './common.js';

const allowedTargets = new Set(['audit.cleanup', 'db.check', 'db.checkpoint']);

export function jobList(db, params = {}) {
  const where = `FROM sys_job j WHERE (? = '' OR j.job_name LIKE ?) AND (? = '' OR j.status = ?)`;
  const binds = [params.keyword || '', `%${params.keyword || ''}%`, params.status || '', params.status || ''];
  return page(db, `SELECT * ${where} ORDER BY ${sortMaps.job[params.sortField] || 'j.job_id'}`, `SELECT COUNT(*) ${where}`, binds, params);
}

export function jobLogList(db, params = {}) {
  return page(db, 'SELECT * FROM sys_job_log ORDER BY start_time DESC, job_log_id DESC', 'SELECT COUNT(*) FROM sys_job_log', [], params);
}

export function runJob(db, params) {
  const target = String(params.invokeTarget || '');
  if (!allowedTargets.has(target)) throw new Error(`未注册的本地动作: ${target}`);
  let message = '';
  if (target === 'audit.cleanup') {
    db.prepare('DELETE FROM sys_user_online WHERE expire_time <= ?').bind([Date.now()]).stepFinalize();
    db.prepare('UPDATE app_session SET revoked_at = CURRENT_TIMESTAMP WHERE expires_at < CURRENT_TIMESTAMP AND revoked_at IS NULL').stepFinalize();
    message = '过期会话与在线记录已清理';
  } else if (target === 'db.check') {
    const result = db.selectValues('PRAGMA quick_check');
    if (result.length !== 1 || result[0] !== 'ok') throw new Error('数据库完整性检查失败');
    message = 'quick_check: ok';
  } else if (target === 'db.checkpoint') {
    const result = db.selectValues('PRAGMA wal_checkpoint');
    message = `checkpoint: ${result[0]}`;
  }
  db.prepare(`INSERT INTO sys_job_log(job_name, job_group, invoke_target, job_message, status, start_time, end_time)
    VALUES (?, 'DEFAULT', ?, ?, '0', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`)
    .bind([params.jobName || '本地任务', target, message]).stepFinalize();
  return { ran: true, message };
}

export { allowedTargets };
