import { userSave, userDelete, deptSave, userAvatarSelect, userChangePassword, userResetPassword, userStatus } from './repositories/organization.js';
import { roleAuth, menuSave } from './repositories/permissions.js';
import { noticeRead } from './repositories/content.js';
import { onlineRevoke, recordAudit, loginLogClear } from './repositories/audit.js';
import { simpleStatement } from './repositories/common.js';
import { runJob } from './repositories/jobs.js';
import { generatorConfigSave, generatorInstall } from './repositories/generator.js';
import { formSave, formPublish, formUnpublish, formRestoreVersion, formDelete, formSubmit } from './repositories/forms.js';
import { alertRuleSave, alertRuleDelete, alertEventAck } from './repositories/alerts.js';
import { pageSave, pageDelete } from './repositories/pages.js';

export const txRegistry = {
  'user.save': userSave,
  'user.avatarSelect': userAvatarSelect,
  'user.changePassword': userChangePassword,
  'user.resetPassword': userResetPassword,
  'user.status': userStatus,
  'loginLog.clear': loginLogClear,
  'user.delete': userDelete,
  'dept.save': deptSave,
  'dept.delete': (db, params) => {
    const id = Number(params.deptId);
    if (Number(db.selectValue("SELECT COUNT(*) FROM sys_dept WHERE parent_id = ? AND del_flag = '0'", [id])) > 0) throw new Error('存在子部门，不能删除');
    if (Number(db.selectValue("SELECT COUNT(*) FROM sys_user WHERE dept_id = ? AND del_flag = '0'", [id])) > 0) throw new Error('部门下存在用户，不能删除');
    db.prepare("UPDATE sys_dept SET del_flag = '2' WHERE dept_id = ?").bind([id]).stepFinalize();
    return { id };
  },
  'role.auth': roleAuth,
  'role.delete': (db, params) => {
    db.prepare("UPDATE sys_role SET del_flag = '2' WHERE role_id = ?").bind([Number(params.roleId)]).stepFinalize();
    return { id: Number(params.roleId) };
  },
  'menu.delete': (db, params) => {
    const id = Number(params.menuId);
    if (Number(db.selectValue('SELECT COUNT(*) FROM sys_menu WHERE parent_id = ?', [id])) > 0) throw new Error('存在子菜单，不能删除');
    db.prepare('DELETE FROM sys_menu WHERE menu_id = ?').bind([id]).stepFinalize();
    return { id };
  },
  'post.delete': (db, params) => {
    const id = Number(params.post_id || params.postId);
    if (Number(db.selectValue('SELECT COUNT(*) FROM sys_user_post WHERE post_id = ?', [id])) > 0) throw new Error('岗位已分配用户，不能删除');
    db.prepare('DELETE FROM sys_post WHERE post_id = ?').bind([id]).stepFinalize();
    return { id };
  },
  'notice.read': noticeRead,
  'online.revoke': onlineRevoke,
  'operLog.clear': (db) => {
    db.prepare('DELETE FROM sys_oper_log').stepFinalize();
    return { cleared: true };
  },
  'audit.record': recordAudit,
  'job.run': runJob,
  'gen.configSave': generatorConfigSave,
  'gen.install': generatorInstall,
  'form.save': formSave,
  'form.publish': formPublish,
  'form.unpublish': formUnpublish,
  'form.restoreVersion': formRestoreVersion,
  'form.delete': formDelete,
  'form.submit': formSubmit,
  'alert.ruleSave': alertRuleSave,
  'alert.ruleDelete': alertRuleDelete,
  'alert.eventAck': alertEventAck,
  'page.save': pageSave,
  'page.delete': pageDelete
};

txRegistry['menu.save'] = menuSave;

for (const key of ['role', 'post', 'dictType', 'dictData', 'config', 'notice', 'job']) {
  txRegistry[`${key}.save`] = simpleStatement(key, 'save');
  if (key !== 'role' && key !== 'post') txRegistry[`${key}.delete`] = simpleStatement(key, 'delete');
}
Object.freeze(txRegistry);

export function runRegisteredStatement(db, statementId, params = {}) {
  const statement = txRegistry[statementId];
  if (!statement) {
    const error = new Error(`未知 statementId: ${statementId}`);
    error.code = 'UNKNOWN_STATEMENT';
    throw error;
  }
  return statement(db, params);
}
