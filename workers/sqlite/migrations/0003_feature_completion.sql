ALTER TABLE sys_user ADD COLUMN avatar_attachment_id INTEGER REFERENCES app_attachment(attachment_id);
ALTER TABLE app_session ADD COLUMN last_seen_at TEXT;
ALTER TABLE app_session ADD COLUMN revoked_reason TEXT;
ALTER TABLE app_form_definition ADD COLUMN definition_version INTEGER NOT NULL DEFAULT 1;

CREATE INDEX IF NOT EXISTS idx_sys_user_avatar ON sys_user(avatar_attachment_id);
CREATE INDEX IF NOT EXISTS idx_app_session_last_seen ON app_session(last_seen_at);
CREATE INDEX IF NOT EXISTS idx_app_audit_module_action ON app_audit(module, action, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sys_user_online_login ON sys_user_online(login_name, last_access_time DESC);
CREATE INDEX IF NOT EXISTS idx_sys_notice_read_user ON sys_notice_read(user_id, notice_id);
CREATE INDEX IF NOT EXISTS idx_sys_job_log_start ON sys_job_log(start_time DESC);
