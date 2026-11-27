import { page, sortMaps, sortTree, buildDataScope } from './common.js';

export function dictTypeList(db, params = {}) {
  const where = `FROM sys_dict_type d WHERE (? = '' OR d.dict_name LIKE ? OR d.dict_type LIKE ?) AND (? = '' OR d.status = ?)`;
  const binds = [params.keyword || '', `%${params.keyword || ''}%`, `%${params.keyword || ''}%`, params.status || '', params.status || ''];
  return page(db, `SELECT d.*, (SELECT COUNT(*) FROM sys_dict_data x WHERE x.dict_type = d.dict_type) AS data_count ${where}
    ORDER BY ${sortMaps.dictType[params.sortField] || 'd.create_time DESC, d.dict_id DESC'}`, `SELECT COUNT(*) ${where}`, binds, params);
}

export function dictDataList(db, params = {}) {
  const where = `FROM sys_dict_data d WHERE d.dict_type = ? AND (? = '' OR d.dict_label LIKE ? OR d.dict_value LIKE ?) AND (? = '' OR d.status = ?)`;
  const binds = [params.dictType || '', params.keyword || '', `%${params.keyword || ''}%`, `%${params.keyword || ''}%`, params.status || '', params.status || ''];
  return page(db, `SELECT d.* ${where} ORDER BY ${sortMaps.dictData[params.sortField] || 'd.dict_sort, d.dict_code'} ${params.sortOrder === 'asc' ? 'ASC' : 'DESC'}`, `SELECT COUNT(*) ${where}`, binds, params);
}

export function dictDataOptions(db, params = {}) {
  return { rows: db.selectObjects("SELECT dict_code, dict_label, dict_value, list_class, is_default FROM sys_dict_data WHERE dict_type = ? AND status = '0' ORDER BY dict_sort, dict_code", [params.dictType]) };
}

export function configList(db, params = {}) {
  const where = `FROM sys_config c WHERE (? = '' OR c.config_name LIKE ? OR c.config_key LIKE ?)`;
  const binds = [params.keyword || '', `%${params.keyword || ''}%`, `%${params.keyword || ''}%`];
  return page(db, `SELECT * ${where} ORDER BY ${sortMaps.config[params.sortField] || 'c.config_id'}`, `SELECT COUNT(*) ${where}`, binds, params);
}

export function configByKey(db, params = {}) {
  return db.selectObjects('SELECT * FROM sys_config WHERE config_key = ?', [params.configKey])[0] || null;
}

export function noticeList(db, params = {}, context = {}) {
  const scope = buildDataScope(db, context, { dept: 'cu.dept_id', createBy: 'n.create_by', userId: 'cu.user_id' });
  const where = `FROM sys_notice n LEFT JOIN sys_user cu ON cu.login_name = n.create_by
    WHERE (? = '' OR n.notice_title LIKE ?) AND (? = '' OR n.notice_type = ?) AND (? = '' OR n.status = ?)
    ${scope.sql}`;
  const binds = [params.noticeTitle || '', `%${params.noticeTitle || ''}%`, params.noticeType || '', params.noticeType || '', params.status || '', params.status || '', ...scope.binds];
  return page(db, `SELECT n.*, (SELECT COUNT(*) FROM sys_notice_read r WHERE r.notice_id = n.notice_id) AS read_count ${where}
    ORDER BY ${sortMaps.notice[params.sortField] || 'n.create_time DESC, n.notice_id DESC'}`, `SELECT COUNT(*) ${where}`, binds, params);
}

export function noticeDetail(db, params = {}) {
  return db.selectObjects('SELECT * FROM sys_notice WHERE notice_id = ?', [params.noticeId])[0] || null;
}

export function noticeReadUsers(db, params = {}) {
  return { rows: db.selectObjects(`SELECT u.user_id, u.user_name, u.login_name, r.read_time
    FROM sys_notice_read r JOIN sys_user u ON u.user_id = r.user_id
    WHERE r.notice_id = ? ORDER BY r.read_time DESC`, [Number(params.noticeId)]) };
}

export function noticeRead(db, params) {
  db.prepare('INSERT OR IGNORE INTO sys_notice_read(user_id, notice_id, read_time) VALUES (?, ?, CURRENT_TIMESTAMP)')
    .bind([Number(params.userId), Number(params.noticeId)]).stepFinalize();
  return { read: true };
}
