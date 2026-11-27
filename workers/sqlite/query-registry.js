import * as dashboard from './repositories/dashboard.js';
import * as organization from './repositories/organization.js';
import * as permissions from './repositories/permissions.js';
import * as content from './repositories/content.js';
import * as audit from './repositories/audit.js';
import * as monitor from './repositories/monitor.js';
import * as jobs from './repositories/jobs.js';
import * as forms from './repositories/forms.js';
import * as generator from './repositories/generator.js';
import * as alerts from './repositories/alerts.js';
import * as pages from './repositories/pages.js';
import { txRegistry } from './tx-registry.js';
import { buildProtocolManifest } from './protocol-manifest.js';

export function protocolManifest() {
  return buildProtocolManifest(Object.keys(queryRegistry), Object.keys(txRegistry));
}

export const queryRegistry = Object.freeze({
  'dashboard.summary': dashboard.dashboardSummary,
  'user.list': organization.userList,
  'user.detail': organization.userDetail,
  'user.profile': organization.userProfile,
  'role.options': permissions.roleOptions,
  'post.options': organization.postOptions,
  'dept.tree': organization.deptTree,
  'dept.list': organization.deptList,
  'post.list': organization.postList,
  'role.list': permissions.roleList,
  'role.detail': permissions.roleDetail,
  'menu.tree': permissions.menuTree,
  'menu.userTree': permissions.menuTree,
  'permission.current': permissions.permissionCurrent,
  'dictType.list': content.dictTypeList,
  'dictData.list': content.dictDataList,
  'dictData.options': content.dictDataOptions,
  'config.list': content.configList,
  'config.byKey': content.configByKey,
  'notice.list': content.noticeList,
  'notice.detail': content.noticeDetail,
  'notice.readUsers': content.noticeReadUsers,
  'operLog.list': audit.operLogList,
  'operLog.detail': audit.operLogDetail,
  'operLog.summary': audit.operLogSummary,
  'loginLog.list': audit.loginLogList,
  'loginLog.detail': audit.loginLogDetail,
  'online.list': audit.onlineList,
  'monitor.sqlite': monitor.monitorSqlite,
  'monitor.storage': monitor.monitorStorage,
  'metric.history': monitor.metricHistory,
  'metric.latest': monitor.metricLatest,
  'alert.ruleList': alerts.alertRuleList,
  'alert.eventList': alerts.alertEventList,
  'page.list': pages.pageList,
  'page.detail': pages.pageDetail,
  'page.resolve': pages.pageResolve,
  'job.list': jobs.jobList,
  'job.logList': jobs.jobLogList,
  'form.list': forms.formList,
  'form.detail': forms.formDetail,
  'form.publishedList': forms.formPublishedList,
  'form.published': forms.formPublished,
  'form.versionList': forms.formVersionList,
  'form.submissionList': forms.formSubmissionList,
  'form.submissionDetail': forms.formSubmissionDetail,
  'form.attachmentList': forms.formAttachmentList,
  'form.attachmentData': forms.formAttachmentData,
  'gen.tables': generator.generatorTables,
  'gen.columns': generator.generatorColumns,
  'gen.configs': generator.generatorConfigs,
  'dataDictionary.tables': generator.dataDictionary,
  'dataDictionary.protocol': protocolManifest
});

export function runRegisteredQuery(db, queryId, params = {}, context = {}) {
  const query = queryRegistry[queryId];
  if (!query) {
    const error = new Error('未知 queryId: ' + queryId);
    error.code = 'UNKNOWN_QUERY';
    throw error;
  }
  return query(db, params, context);
}
