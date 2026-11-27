INSERT OR IGNORE INTO sys_menu(menu_id, menu_name, parent_id, order_num, url, menu_type, visible, perms, icon, create_by, create_time)
VALUES (28, '表单填写权限', 17, 9, '#', 'F', '1', 'tools:form:submit', '', 'admin', CURRENT_TIMESTAMP);

INSERT OR IGNORE INTO sys_role_menu(role_id, menu_id)
SELECT 2, 28 WHERE EXISTS (SELECT 1 FROM sys_role WHERE role_id = 2);

DELETE FROM sys_role_menu WHERE menu_id = 25;
DELETE FROM sys_menu WHERE menu_id = 25;