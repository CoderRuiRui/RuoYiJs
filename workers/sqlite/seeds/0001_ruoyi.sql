INSERT OR IGNORE INTO app_meta(key, value) VALUES ('schema_version', '0');
INSERT OR IGNORE INTO app_meta(key, value) VALUES ('seed_version', '0');

INSERT OR IGNORE INTO sys_dept(dept_id, parent_id, ancestors, dept_name, order_num, leader, phone, email, status, del_flag, create_by, create_time)
VALUES (100, 0, '0', '若依科技', 0, '管理员', '13800000000', 'admin@example.com', '0', '0', 'admin', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO sys_dept(dept_id, parent_id, ancestors, dept_name, order_num, leader, phone, email, status, del_flag, create_by, create_time)
VALUES (101, 100, '0,100', '深圳总公司', 1, '管理员', '13800000000', 'admin@example.com', '0', '0', 'admin', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO sys_dept(dept_id, parent_id, ancestors, dept_name, order_num, leader, phone, email, status, del_flag, create_by, create_time)
VALUES (102, 100, '0,100', '长沙分公司', 2, '管理员', '13800000000', 'admin@example.com', '0', '0', 'admin', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO sys_dept(dept_id, parent_id, ancestors, dept_name, order_num, leader, phone, email, status, del_flag, create_by, create_time)
VALUES (103, 101, '0,100,101', '研发部门', 1, '管理员', '13800000000', 'admin@example.com', '0', '0', 'admin', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO sys_dept(dept_id, parent_id, ancestors, dept_name, order_num, leader, phone, email, status, del_flag, create_by, create_time)
VALUES (104, 101, '0,100,101', '测试部门', 2, '管理员', '13800000000', 'admin@example.com', '0', '0', 'admin', CURRENT_TIMESTAMP);

INSERT OR IGNORE INTO sys_user(user_id, dept_id, login_name, user_name, email, phonenumber, sex, status, del_flag, create_by, create_time, remark)
VALUES (1, 103, 'admin', '管理员', 'admin@example.com', '13800000000', '1', '0', '0', 'admin', CURRENT_TIMESTAMP, '演示管理员');
INSERT OR IGNORE INTO sys_user(user_id, dept_id, login_name, user_name, email, phonenumber, sex, status, del_flag, create_by, create_time, remark)
VALUES (2, 104, 'ry', '测试员', 'ry@example.com', '13900000000', '1', '0', '0', 'admin', CURRENT_TIMESTAMP, '演示普通用户');

INSERT OR IGNORE INTO sys_post(post_id, post_code, post_name, post_sort, status, create_by, create_time)
VALUES (1, 'ceo', '董事长', 1, '0', 'admin', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO sys_post(post_id, post_code, post_name, post_sort, status, create_by, create_time)
VALUES (2, 'dev', '研发工程师', 2, '0', 'admin', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO sys_post(post_id, post_code, post_name, post_sort, status, create_by, create_time)
VALUES (3, 'qa', '测试工程师', 3, '0', 'admin', CURRENT_TIMESTAMP);

INSERT OR IGNORE INTO sys_role(role_id, role_name, role_key, role_sort, data_scope, status, del_flag, create_by, create_time, remark)
VALUES (1, '超级管理员', 'admin', 1, '1', '0', '0', 'admin', CURRENT_TIMESTAMP, '全部数据权限');
INSERT OR IGNORE INTO sys_role(role_id, role_name, role_key, role_sort, data_scope, status, del_flag, create_by, create_time, remark)
VALUES (2, '普通角色', 'common', 2, '3', '0', '0', 'admin', CURRENT_TIMESTAMP, '本部门数据');

INSERT OR IGNORE INTO sys_user_role(user_id, role_id) VALUES (1, 1);
INSERT OR IGNORE INTO sys_user_role(user_id, role_id) VALUES (2, 2);
INSERT OR IGNORE INTO sys_user_post(user_id, post_id) VALUES (1, 1);
INSERT OR IGNORE INTO sys_user_post(user_id, post_id) VALUES (2, 2);
INSERT OR IGNORE INTO sys_role_dept(role_id, dept_id) VALUES (1, 100);
INSERT OR IGNORE INTO sys_role_dept(role_id, dept_id) VALUES (2, 103);

INSERT OR IGNORE INTO sys_menu(menu_id, menu_name, parent_id, order_num, url, menu_type, visible, perms, icon, create_by, create_time) VALUES (1, '工作台', 0, 1, '#/dashboard', 'C', '0', '', 'dashboard', 'admin', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO sys_menu(menu_id, menu_name, parent_id, order_num, url, menu_type, visible, perms, icon, create_by, create_time) VALUES (2, '系统管理', 0, 2, '#', 'M', '0', '', 'system', 'admin', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO sys_menu(menu_id, menu_name, parent_id, order_num, url, menu_type, visible, perms, icon, create_by, create_time) VALUES (3, '用户管理', 2, 1, '#/system/user', 'C', '0', 'system:user:list', 'user', 'admin', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO sys_menu(menu_id, menu_name, parent_id, order_num, url, menu_type, visible, perms, icon, create_by, create_time) VALUES (4, '角色管理', 2, 2, '#/system/role', 'C', '0', 'system:role:list', 'role', 'admin', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO sys_menu(menu_id, menu_name, parent_id, order_num, url, menu_type, visible, perms, icon, create_by, create_time) VALUES (5, '菜单管理', 2, 3, '#/system/menu', 'C', '0', 'system:menu:list', 'menu', 'admin', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO sys_menu(menu_id, menu_name, parent_id, order_num, url, menu_type, visible, perms, icon, create_by, create_time) VALUES (6, '部门管理', 2, 4, '#/system/dept', 'C', '0', 'system:dept:list', 'dept', 'admin', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO sys_menu(menu_id, menu_name, parent_id, order_num, url, menu_type, visible, perms, icon, create_by, create_time) VALUES (7, '岗位管理', 2, 5, '#/system/post', 'C', '0', 'system:post:list', 'post', 'admin', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO sys_menu(menu_id, menu_name, parent_id, order_num, url, menu_type, visible, perms, icon, create_by, create_time) VALUES (8, '系统配置', 0, 3, '#', 'M', '0', '', 'config', 'admin', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO sys_menu(menu_id, menu_name, parent_id, order_num, url, menu_type, visible, perms, icon, create_by, create_time) VALUES (9, '字典管理', 8, 1, '#/system/dict', 'C', '0', 'system:dict:list', 'dict', 'admin', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO sys_menu(menu_id, menu_name, parent_id, order_num, url, menu_type, visible, perms, icon, create_by, create_time) VALUES (10, '参数设置', 8, 2, '#/system/config', 'C', '0', 'system:config:list', 'setting', 'admin', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO sys_menu(menu_id, menu_name, parent_id, order_num, url, menu_type, visible, perms, icon, create_by, create_time) VALUES (11, '通知公告', 2, 6, '#/content/notice', 'C', '0', 'content:notice:list', 'notice', 'admin', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO sys_menu(menu_id, menu_name, parent_id, order_num, url, menu_type, visible, perms, icon, create_by, create_time) VALUES (12, '日志管理', 0, 5, '#', 'M', '0', '', 'log', 'admin', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO sys_menu(menu_id, menu_name, parent_id, order_num, url, menu_type, visible, perms, icon, create_by, create_time) VALUES (13, '操作日志', 12, 1, '#/audit/oper-log', 'C', '0', 'audit:operlog:list', 'log', 'admin', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO sys_menu(menu_id, menu_name, parent_id, order_num, url, menu_type, visible, perms, icon, create_by, create_time) VALUES (14, '登录日志', 12, 2, '#/audit/login-log', 'C', '0', 'audit:loginlog:list', 'login', 'admin', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO sys_menu(menu_id, menu_name, parent_id, order_num, url, menu_type, visible, perms, icon, create_by, create_time) VALUES (15, '在线用户', 16, 1, '#/audit/online', 'C', '0', 'audit:online:list', 'online', 'admin', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO sys_menu(menu_id, menu_name, parent_id, order_num, url, menu_type, visible, perms, icon, create_by, create_time) VALUES (16, '系统监控', 0, 6, '#', 'M', '0', '', 'monitor', 'admin', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO sys_menu(menu_id, menu_name, parent_id, order_num, url, menu_type, visible, perms, icon, create_by, create_time) VALUES (17, '系统工具', 0, 7, '#', 'M', '0', '', 'tool', 'admin', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO sys_menu(menu_id, menu_name, parent_id, order_num, url, menu_type, visible, perms, icon, create_by, create_time) VALUES (18, 'SQL 控制台', 17, 1, '#/tools/sql-console', 'C', '0', 'tools:sql:list', 'sql', 'admin', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO sys_menu(menu_id, menu_name, parent_id, order_num, url, menu_type, visible, perms, icon, create_by, create_time) VALUES (19, '数据库导入导出', 17, 2, '#/tools/database-io', 'C', '0', 'tools:db:list', 'database', 'admin', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO sys_menu(menu_id, menu_name, parent_id, order_num, url, menu_type, visible, perms, icon, create_by, create_time) VALUES (20, '本地任务', 16, 2, '#/tools/jobs', 'C', '0', 'tools:job:list', 'job', 'admin', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO sys_menu(menu_id, menu_name, parent_id, order_num, url, menu_type, visible, perms, icon, create_by, create_time) VALUES (21, '表单构建器', 17, 4, '#/tools/form-builder', 'C', '0', 'tools:form:list', 'form', 'admin', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO sys_menu(menu_id, menu_name, parent_id, order_num, url, menu_type, visible, perms, icon, create_by, create_time) VALUES (22, '代码生成器', 17, 5, '#/tools/generator', 'C', '0', 'tools:gen:list', 'code', 'admin', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO sys_menu(menu_id, menu_name, parent_id, order_num, url, menu_type, visible, perms, icon, create_by, create_time) VALUES (23, '数据字典', 17, 6, '#/tools/data-dictionary', 'C', '0', 'tools:dict:list', 'dictionary', 'admin', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO sys_menu(menu_id, menu_name, parent_id, order_num, url, menu_type, visible, perms, icon, create_by, create_time) VALUES (24, '监控概览', 16, 3, '#/monitor', 'C', '0', 'monitor:sqlite:list', 'monitor', 'admin', CURRENT_TIMESTAMP);

INSERT OR IGNORE INTO sys_role_menu(role_id, menu_id)
SELECT 1, menu_id FROM sys_menu;
INSERT OR IGNORE INTO sys_role_menu(role_id, menu_id)
SELECT 2, menu_id FROM sys_menu WHERE menu_id IN (1, 3, 6, 7, 9, 11, 13, 24);

INSERT OR IGNORE INTO sys_dict_type(dict_id, dict_name, dict_type, status, create_by, create_time) VALUES (1, '用户性别', 'sys_user_sex', '0', 'admin', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO sys_dict_type(dict_id, dict_name, dict_type, status, create_by, create_time) VALUES (2, '通知类型', 'sys_notice_type', '0', 'admin', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO sys_dict_type(dict_id, dict_name, dict_type, status, create_by, create_time) VALUES (3, '系统状态', 'sys_normal_disable', '0', 'admin', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO sys_dict_data(dict_code, dict_sort, dict_label, dict_value, dict_type, list_class, is_default, status, create_by, create_time) VALUES (1, 1, '男', '0', 'sys_user_sex', 'primary', 'Y', '0', 'admin', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO sys_dict_data(dict_code, dict_sort, dict_label, dict_value, dict_type, list_class, is_default, status, create_by, create_time) VALUES (2, 2, '女', '1', 'sys_user_sex', 'danger', 'N', '0', 'admin', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO sys_dict_data(dict_code, dict_sort, dict_label, dict_value, dict_type, list_class, is_default, status, create_by, create_time) VALUES (3, 3, '未知', '2', 'sys_user_sex', 'info', 'N', '0', 'admin', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO sys_dict_data(dict_code, dict_sort, dict_label, dict_value, dict_type, list_class, is_default, status, create_by, create_time) VALUES (4, 1, '通知', '1', 'sys_notice_type', 'warning', 'Y', '0', 'admin', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO sys_dict_data(dict_code, dict_sort, dict_label, dict_value, dict_type, list_class, is_default, status, create_by, create_time) VALUES (5, 2, '公告', '2', 'sys_notice_type', 'success', 'N', '0', 'admin', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO sys_dict_data(dict_code, dict_sort, dict_label, dict_value, dict_type, list_class, is_default, status, create_by, create_time) VALUES (6, 1, '正常', '0', 'sys_normal_disable', 'success', 'Y', '0', 'admin', CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO sys_dict_data(dict_code, dict_sort, dict_label, dict_value, dict_type, list_class, is_default, status, create_by, create_time) VALUES (7, 2, '停用', '1', 'sys_normal_disable', 'danger', 'N', '0', 'admin', CURRENT_TIMESTAMP);

INSERT OR IGNORE INTO sys_config(config_id, config_name, config_key, config_value, config_type, create_by, create_time, remark)
VALUES (1, '应用名称', 'app.name', 'RuoYi 静态管理后台', 'Y', 'admin', CURRENT_TIMESTAMP, '');
INSERT OR IGNORE INTO sys_config(config_id, config_name, config_key, config_value, config_type, create_by, create_time, remark)
VALUES (2, '默认分页大小', 'app.pageSize', '20', 'Y', 'admin', CURRENT_TIMESTAMP, '');
INSERT OR IGNORE INTO sys_config(config_id, config_name, config_key, config_value, config_type, create_by, create_time, remark)
VALUES (3, '本地任务开关', 'job.enabled', 'true', 'Y', 'admin', CURRENT_TIMESTAMP, '');

INSERT OR IGNORE INTO sys_notice(notice_id, notice_title, notice_type, notice_content, status, create_by, create_time)
VALUES (1, '欢迎使用 RuoYi 静态管理后台', '2', '<p>数据已迁移到浏览器 OPFS，请定期导出备份。</p>', '0', 'admin', CURRENT_TIMESTAMP);

INSERT OR IGNORE INTO sys_job(job_id, job_name, job_group, invoke_target, status, create_by, create_time, remark)
VALUES (1, '清理过期审计', 'DEFAULT', 'audit.cleanup', '1', 'admin', CURRENT_TIMESTAMP, '仅在页面打开时运行');
