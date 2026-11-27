ALTER TABLE app_form_definition ADD COLUMN target_table TEXT;
ALTER TABLE app_form_definition ADD COLUMN field_mapping_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE app_form_definition ADD COLUMN target_key_mapping_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE app_form_definition ADD COLUMN submit_mode TEXT NOT NULL DEFAULT 'json';
ALTER TABLE app_form_submission ADD COLUMN target_key_json TEXT NOT NULL DEFAULT '{}';

ALTER TABLE sys_job ADD COLUMN next_run_at TEXT;
ALTER TABLE sys_job ADD COLUMN last_run_at TEXT;
ALTER TABLE sys_job ADD COLUMN last_status TEXT;
ALTER TABLE sys_job ADD COLUMN last_message TEXT;

ALTER TABLE sys_user_online ADD COLUMN client_id TEXT;
ALTER TABLE sys_user_online ADD COLUMN current_route TEXT;

CREATE TABLE IF NOT EXISTS app_page_definition (
  page_id INTEGER PRIMARY KEY AUTOINCREMENT,
  page_key TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  page_type TEXT NOT NULL,
  definition_json TEXT NOT NULL DEFAULT '{}',
  permission TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '0',
  create_by TEXT NOT NULL DEFAULT '',
  create_time TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  update_time TEXT
);

CREATE TABLE IF NOT EXISTS app_metric_snapshot (
  snapshot_id INTEGER PRIMARY KEY AUTOINCREMENT,
  captured_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  users INTEGER NOT NULL DEFAULT 0,
  roles INTEGER NOT NULL DEFAULT 0,
  notices INTEGER NOT NULL DEFAULT 0,
  online INTEGER NOT NULL DEFAULT 0,
  operations INTEGER NOT NULL DEFAULT 0,
  tables INTEGER NOT NULL DEFAULT 0,
  db_bytes INTEGER NOT NULL DEFAULT 0,
  storage_usage INTEGER NOT NULL DEFAULT 0,
  queue_length INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS app_alert_rule (
  rule_id INTEGER PRIMARY KEY AUTOINCREMENT,
  rule_name TEXT NOT NULL,
  metric TEXT NOT NULL,
  operator TEXT NOT NULL,
  threshold REAL NOT NULL,
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 1,
  last_status TEXT NOT NULL DEFAULT 'ok',
  condition_since TEXT,
  last_value REAL,
  create_time TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  update_time TEXT
);

CREATE TABLE IF NOT EXISTS app_alert_event (
  event_id INTEGER PRIMARY KEY AUTOINCREMENT,
  rule_id INTEGER NOT NULL,
  metric TEXT NOT NULL,
  value REAL NOT NULL,
  threshold REAL NOT NULL,
  status TEXT NOT NULL,
  message TEXT NOT NULL,
  acknowledged INTEGER NOT NULL DEFAULT 0,
  create_time TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(rule_id) REFERENCES app_alert_rule(rule_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS app_form_attachment (
  attachment_id INTEGER PRIMARY KEY AUTOINCREMENT,
  submission_id INTEGER,
  form_id INTEGER NOT NULL,
  field_name TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  opfs_path TEXT NOT NULL,
  data BLOB,
  create_time TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(form_id) REFERENCES app_form_definition(form_id),
  FOREIGN KEY(submission_id) REFERENCES app_form_submission(submission_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_app_page_definition_key ON app_page_definition(page_key, status);
CREATE INDEX IF NOT EXISTS idx_app_metric_snapshot_time ON app_metric_snapshot(captured_at DESC);
CREATE INDEX IF NOT EXISTS idx_app_alert_rule_enabled ON app_alert_rule(enabled, rule_id);
CREATE INDEX IF NOT EXISTS idx_app_alert_event_time ON app_alert_event(create_time DESC);
CREATE INDEX IF NOT EXISTS idx_app_form_attachment_form ON app_form_attachment(form_id, field_name);
CREATE INDEX IF NOT EXISTS idx_sys_job_schedule ON sys_job(status, next_run_at);

INSERT OR IGNORE INTO sys_menu(menu_id, menu_name, parent_id, order_num, url, menu_type, visible, perms, icon, create_by, create_time)
VALUES (27, '告警中心', 16, 4, '#/monitor/alerts', 'C', '0', 'monitor:alert:list', 'bell', 'admin', CURRENT_TIMESTAMP);

INSERT OR IGNORE INTO sys_role_menu(role_id, menu_id)
SELECT 1, menu_id FROM sys_menu
WHERE menu_id = 27 AND EXISTS (SELECT 1 FROM sys_role WHERE role_id = 1);