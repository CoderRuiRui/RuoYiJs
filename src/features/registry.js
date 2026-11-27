import { dashboardPage } from './dashboard/dashboard-page.js';
import { usersPage } from './organization/user-page.js';
import { profilePage } from './organization/profile-page.js';
import { deptsPage } from './organization/dept-page.js';
import { postPage } from './organization/post-page.js';
import { rolePage } from './permissions/role-page.js';
import { menusPage } from './permissions/menu-page.js';
import { dictTypePage } from './content/dict-page.js';
import { dictDataPage } from './content/dict-data-page.js';
import { configPage } from './content/config-page.js';
import { noticePage } from './content/notice-page.js';
import { operLogPage } from './audit/oper-log-page.js';
import { loginLogPage } from './audit/login-log-page.js';
import { onlinePage } from './audit/online-page.js';
import { monitorPage } from './monitor/monitor-page.js';
import { alertCenterPage } from './monitor/alert-center-page.js';
import { sqlConsolePage } from './tools/sql-console-page.js';
import { databaseIoPage } from './tools/database-io-page.js';
import { jobPage } from './tools/jobs-page.js';
import { formPage } from './tools/form-builder-page.js';
import { formCenterPage } from './tools/form-center-page.js';
import { formRuntimePage } from './tools/form-runtime-page.js';
import { formSubmissionsPage } from './tools/form-submissions-page.js';
import { generatorPage } from './tools/generator-page.js';
import { dataDictionaryPage } from './tools/data-dictionary-page.js';

export const pageRegistry = {
  dashboard: dashboardPage,
  'system/user': usersPage,
  'system/profile': profilePage,
  'system/role': rolePage,
  'system/menu': menusPage,
  'system/dept': deptsPage,
  'system/post': postPage,
  'system/dict': dictTypePage,
  'system/dict-data': dictDataPage,
  'system/config': configPage,
  'content/notice': noticePage,
  'audit/oper-log': operLogPage,
  'audit/login-log': loginLogPage,
  'audit/online': onlinePage,
  monitor: monitorPage,
  'monitor/alerts': alertCenterPage,
  'tools/sql-console': sqlConsolePage,
  'tools/database-io': databaseIoPage,
  'tools/jobs': jobPage,
  'tools/form-builder': formPage,
  'tools/form-center': formCenterPage,
  'tools/form-fill': formRuntimePage,
  'tools/form-submissions': formSubmissionsPage,
  'tools/generator': generatorPage,
  'tools/data-dictionary': dataDictionaryPage
};

export const routePermissions = {
  'system/user': 'system:user:list',
  'system/role': 'system:role:list',
  'system/menu': 'system:menu:list',
  'system/dept': 'system:dept:list',
  'system/post': 'system:post:list',
  'system/dict': 'system:dict:list',
  'system/dict-data': 'system:dict:list',
  'system/config': 'system:config:list',
  'content/notice': 'content:notice:list',
  'audit/oper-log': 'audit:operlog:list',
  'audit/login-log': 'audit:loginlog:list',
  'audit/online': 'audit:online:list',
  monitor: 'monitor:sqlite:list',
  'monitor/alerts': 'monitor:alert:list',
  'tools/sql-console': 'tools:sql:list',
  'tools/database-io': 'tools:db:list',
  'tools/jobs': 'tools:job:list',
  'tools/form-builder': 'tools:form:list',
  'tools/form-center': 'tools:form:submit',
  'tools/form-fill': 'tools:form:submit',
  'tools/form-submissions': 'tools:form:submission',
  'tools/generator': 'tools:gen:list',
  'tools/data-dictionary': 'tools:dict:list'
};

export const routeTitles = {
  dashboard: '工作台', 'system/user': '用户管理', 'system/profile': '个人中心', 'system/role': '角色管理', 'system/menu': '菜单管理', 'system/dept': '部门管理', 'system/post': '岗位管理',
  'system/dict': '字典管理', 'system/dict-data': '字典数据', 'system/config': '参数设置', 'content/notice': '通知公告', 'audit/oper-log': '操作日志', 'audit/login-log': '登录日志',
  'audit/online': '在线用户', monitor: '系统监控', 'tools/sql-console': 'SQL 控制台', 'tools/database-io': '数据库导入导出', 'tools/jobs': '本地任务',
  'tools/form-builder': '表单构建器', 'tools/form-center': '表单中心', 'tools/form-fill': '填写表单', 'tools/form-submissions': '提交记录', 'tools/generator': '代码生成器', 'tools/data-dictionary': '数据字典',
  'monitor/alerts': '告警中心'
};
