import { page, sortMaps, sortTree } from './common.js';

export function dashboardSummary(db) {
  const count = (table, where = '') => Number(db.selectValue(`SELECT COUNT(*) FROM ${table} ${where}`) || 0);
  return {
    users: count('sys_user', "WHERE del_flag = '0'"),
    roles: count('sys_role', "WHERE del_flag = '0'"),
    notices: count('sys_notice', "WHERE status = '0'"),
    online: count('sys_user_online', "WHERE status = '0'"),
    operations: count('sys_oper_log'),
    tables: Number(db.selectValue("SELECT COUNT(*) FROM sqlite_master WHERE type = 'table'") || 0)
  };
}
