ALTER TABLE app_form_definition ADD COLUMN description TEXT NOT NULL DEFAULT '';
ALTER TABLE app_form_definition ADD COLUMN settings_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE app_form_definition ADD COLUMN published_version INTEGER;
ALTER TABLE app_form_definition ADD COLUMN published_at TEXT;
ALTER TABLE app_form_definition ADD COLUMN update_by TEXT NOT NULL DEFAULT '';
ALTER TABLE app_form_definition ADD COLUMN del_flag TEXT NOT NULL DEFAULT '0';

CREATE TABLE IF NOT EXISTS app_form_version (
  version_id INTEGER PRIMARY KEY AUTOINCREMENT,
  form_id INTEGER NOT NULL,
  version_no INTEGER NOT NULL,
  definition_json TEXT NOT NULL,
  settings_json TEXT NOT NULL,
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(form_id, version_no),
  FOREIGN KEY(form_id) REFERENCES app_form_definition(form_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS app_form_submission (
  submission_id INTEGER PRIMARY KEY AUTOINCREMENT,
  form_id INTEGER NOT NULL,
  form_key TEXT NOT NULL,
  form_version INTEGER NOT NULL,
  payload_json TEXT NOT NULL,
  submitted_by INTEGER NOT NULL,
  submitted_name TEXT NOT NULL DEFAULT '',
  create_time TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(form_id) REFERENCES app_form_definition(form_id),
  FOREIGN KEY(submitted_by) REFERENCES sys_user(user_id)
);

CREATE INDEX IF NOT EXISTS idx_app_form_definition_status
  ON app_form_definition(status, del_flag, form_id DESC);
CREATE INDEX IF NOT EXISTS idx_app_form_version_form
  ON app_form_version(form_id, version_no DESC);
CREATE INDEX IF NOT EXISTS idx_app_form_submission_form_time
  ON app_form_submission(form_id, create_time DESC);
CREATE INDEX IF NOT EXISTS idx_app_form_submission_user_time
  ON app_form_submission(submitted_by, create_time DESC);

UPDATE app_form_definition
SET published_version = definition_version,
    published_at = CURRENT_TIMESTAMP
WHERE status = '0' AND published_version IS NULL;

INSERT OR IGNORE INTO sys_menu(menu_id, menu_name, parent_id, order_num, url, menu_type, visible, perms, icon, create_by, create_time)
VALUES (25, '表单中心', 0, 8, '#/tools/form-center', 'C', '0', 'tools:form:submit', 'form', 'admin', CURRENT_TIMESTAMP);

INSERT OR IGNORE INTO sys_menu(menu_id, menu_name, parent_id, order_num, url, menu_type, visible, perms, icon, create_by, create_time)
VALUES (26, '提交记录', 17, 7, '#/tools/form-submissions', 'C', '0', 'tools:form:submission', 'log', 'admin', CURRENT_TIMESTAMP);

INSERT OR IGNORE INTO sys_role_menu(role_id, menu_id)
SELECT 1, menu_id FROM sys_menu
WHERE menu_id IN (25, 26) AND EXISTS (SELECT 1 FROM sys_role WHERE role_id = 1);

INSERT OR IGNORE INTO sys_role_menu(role_id, menu_id)
SELECT 2, menu_id FROM sys_menu
WHERE menu_id = 25 AND EXISTS (SELECT 1 FROM sys_role WHERE role_id = 2);