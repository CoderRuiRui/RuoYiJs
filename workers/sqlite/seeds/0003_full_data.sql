INSERT OR IGNORE INTO sys_dict_type(dict_id, dict_name, dict_type, status, create_by, create_time) VALUES
(4, '公告类型', 'sys_notice_category', '0', 'admin', CURRENT_TIMESTAMP),
(5, '数据范围', 'sys_data_scope', '0', 'admin', CURRENT_TIMESTAMP),
(6, '任务状态', 'sys_job_status', '0', 'admin', CURRENT_TIMESTAMP);

INSERT OR IGNORE INTO sys_dict_data(dict_code, dict_sort, dict_label, dict_value, dict_type, list_class, is_default, status, create_by, create_time) VALUES
(8, 1, '全部数据', '1', 'sys_data_scope', 'primary', 'Y', '0', 'admin', CURRENT_TIMESTAMP),
(9, 2, '自定部门', '2', 'sys_data_scope', 'warning', 'N', '0', 'admin', CURRENT_TIMESTAMP),
(10, 3, '本部门', '3', 'sys_data_scope', 'success', 'N', '0', 'admin', CURRENT_TIMESTAMP),
(11, 4, '本部门及以下', '4', 'sys_data_scope', 'info', 'N', '0', 'admin', CURRENT_TIMESTAMP),
(12, 5, '仅本人', '5', 'sys_data_scope', 'danger', 'N', '0', 'admin', CURRENT_TIMESTAMP),
(13, 1, '正常', '0', 'sys_job_status', 'success', 'Y', '0', 'admin', CURRENT_TIMESTAMP),
(14, 2, '暂停', '1', 'sys_job_status', 'danger', 'N', '0', 'admin', CURRENT_TIMESTAMP),
(15, 1, '系统通知', '1', 'sys_notice_category', 'warning', 'Y', '0', 'admin', CURRENT_TIMESTAMP),
(16, 2, '维护公告', '2', 'sys_notice_category', 'success', 'N', '0', 'admin', CURRENT_TIMESTAMP);

INSERT OR IGNORE INTO sys_config(config_id, config_name, config_key, config_value, config_type, create_by, create_time, remark) VALUES
(4, '会话有效小时数', 'session.expireHours', '12', 'Y', 'admin', CURRENT_TIMESTAMP, '本地体验参数'),
(5, '心跳间隔秒数', 'session.heartbeatSeconds', '30', 'Y', 'admin', CURRENT_TIMESTAMP, '页面打开期间更新在线状态'),
(6, 'SQL 结果最大行数', 'sql.maxRows', '500', 'Y', 'admin', CURRENT_TIMESTAMP, '防止一次返回过多数据'),
(7, '本地任务开关', 'job.enabled', 'true', 'Y', 'admin', CURRENT_TIMESTAMP, '关闭页面后任务停止');

INSERT OR IGNORE INTO sys_notice(notice_id, notice_title, notice_type, notice_content, status, create_by, create_time, remark) VALUES
(2, '数据库备份提醒', '1', '<p>请定期通过“数据库导入导出”下载 <strong>admin.sqlite</strong>。</p>', '0', 'admin', CURRENT_TIMESTAMP, ''),
(3, '本地任务运行说明', '1', '<p>定时任务只在页面打开期间运行，关闭页面后自动暂停。</p>', '0', 'admin', CURRENT_TIMESTAMP, '');

INSERT OR IGNORE INTO sys_job(job_id, job_name, job_group, invoke_target, status, create_by, create_time, remark) VALUES
(2, '数据库完整性检查', 'DEFAULT', 'db.check', '0', 'admin', CURRENT_TIMESTAMP, '执行 PRAGMA quick_check'),
(3, '清理过期在线会话', 'DEFAULT', 'audit.cleanup', '0', 'admin', CURRENT_TIMESTAMP, '清理过期本地会话');

INSERT OR IGNORE INTO sys_role_menu(role_id, menu_id) VALUES (1, 26), (1, 27), (2, 28);

INSERT OR IGNORE INTO app_form_definition(form_id, form_name, form_key, definition_json, status, create_by, create_time) VALUES
(1, '演示联系表单', 'demo.contact', '{"fields":[{"name":"title","label":"标题","type":"text","required":true},{"name":"content","label":"内容","type":"textarea","required":true}]}', '0', 'admin', CURRENT_TIMESTAMP);
