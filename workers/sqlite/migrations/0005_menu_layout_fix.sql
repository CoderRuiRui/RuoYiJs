UPDATE sys_menu SET parent_id = 2, order_num = 6 WHERE menu_id = 11;
UPDATE sys_menu SET parent_id = 16, order_num = 1 WHERE menu_id = 15;
UPDATE sys_menu SET parent_id = 16, order_num = 2 WHERE menu_id = 20;
UPDATE sys_menu SET menu_type = 'M', url = '#', perms = '' WHERE menu_id = 16;

INSERT OR IGNORE INTO sys_menu(menu_id, menu_name, parent_id, order_num, url, menu_type, visible, perms, icon, create_by, create_time)
VALUES (16, '系统监控', 0, 6, '#', 'M', '0', '', 'monitor', 'admin', CURRENT_TIMESTAMP);

INSERT OR IGNORE INTO sys_menu(menu_id, menu_name, parent_id, order_num, url, menu_type, visible, perms, icon, create_by, create_time)
VALUES (24, '系统监控', 16, 3, '#/monitor', 'C', '0', 'monitor:sqlite:list', 'monitor', 'admin', CURRENT_TIMESTAMP);

INSERT OR IGNORE INTO sys_role_menu(role_id, menu_id)
SELECT 1, menu_id FROM sys_menu
WHERE EXISTS (SELECT 1 FROM sys_role WHERE role_id = 1);

DELETE FROM sys_role_menu WHERE role_id = 2 AND menu_id = 16;
INSERT OR IGNORE INTO sys_role_menu(role_id, menu_id)
SELECT 2, menu_id FROM sys_menu
WHERE menu_id IN (1, 3, 6, 7, 9, 11, 13, 24)
  AND EXISTS (SELECT 1 FROM sys_role WHERE role_id = 2);
