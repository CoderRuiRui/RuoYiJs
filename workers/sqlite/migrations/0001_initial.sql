CREATE TABLE IF NOT EXISTS app_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sys_dept (
  dept_id INTEGER PRIMARY KEY AUTOINCREMENT,
  parent_id INTEGER NOT NULL DEFAULT 0,
  ancestors TEXT NOT NULL DEFAULT '',
  dept_name TEXT NOT NULL DEFAULT '',
  order_num INTEGER NOT NULL DEFAULT 0,
  leader TEXT,
  phone TEXT,
  email TEXT,
  status TEXT NOT NULL DEFAULT '0',
  del_flag TEXT NOT NULL DEFAULT '0',
  create_by TEXT NOT NULL DEFAULT '',
  create_time TEXT,
  update_by TEXT NOT NULL DEFAULT '',
  update_time TEXT
);

CREATE TABLE IF NOT EXISTS sys_user (
  user_id INTEGER PRIMARY KEY AUTOINCREMENT,
  dept_id INTEGER,
  login_name TEXT NOT NULL,
  user_name TEXT NOT NULL DEFAULT '',
  user_type TEXT NOT NULL DEFAULT '00',
  email TEXT NOT NULL DEFAULT '',
  phonenumber TEXT NOT NULL DEFAULT '',
  sex TEXT NOT NULL DEFAULT '0',
  avatar TEXT NOT NULL DEFAULT '',
  password TEXT NOT NULL DEFAULT '',
  salt TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL DEFAULT '',
  auth_salt TEXT NOT NULL DEFAULT '',
  auth_algorithm TEXT NOT NULL DEFAULT 'PBKDF2-SHA256',
  auth_iterations INTEGER NOT NULL DEFAULT 210000,
  status TEXT NOT NULL DEFAULT '0',
  del_flag TEXT NOT NULL DEFAULT '0',
  login_ip TEXT NOT NULL DEFAULT 'local',
  login_date TEXT,
  pwd_update_date TEXT,
  create_by TEXT NOT NULL DEFAULT '',
  create_time TEXT,
  update_by TEXT NOT NULL DEFAULT '',
  update_time TEXT,
  remark TEXT,
  FOREIGN KEY (dept_id) REFERENCES sys_dept(dept_id)
);

CREATE TABLE IF NOT EXISTS sys_post (
  post_id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_code TEXT NOT NULL,
  post_name TEXT NOT NULL,
  post_sort INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT '0',
  create_by TEXT NOT NULL DEFAULT '',
  create_time TEXT,
  update_by TEXT NOT NULL DEFAULT '',
  update_time TEXT,
  remark TEXT
);

CREATE TABLE IF NOT EXISTS sys_role (
  role_id INTEGER PRIMARY KEY AUTOINCREMENT,
  role_name TEXT NOT NULL,
  role_key TEXT NOT NULL,
  role_sort INTEGER NOT NULL DEFAULT 0,
  data_scope TEXT NOT NULL DEFAULT '1',
  status TEXT NOT NULL DEFAULT '0',
  del_flag TEXT NOT NULL DEFAULT '0',
  create_by TEXT NOT NULL DEFAULT '',
  create_time TEXT,
  update_by TEXT NOT NULL DEFAULT '',
  update_time TEXT,
  remark TEXT
);

CREATE TABLE IF NOT EXISTS sys_menu (
  menu_id INTEGER PRIMARY KEY AUTOINCREMENT,
  menu_name TEXT NOT NULL,
  parent_id INTEGER NOT NULL DEFAULT 0,
  order_num INTEGER NOT NULL DEFAULT 0,
  url TEXT NOT NULL DEFAULT '#',
  target TEXT NOT NULL DEFAULT '',
  menu_type TEXT NOT NULL DEFAULT '',
  visible TEXT NOT NULL DEFAULT '0',
  perms TEXT,
  icon TEXT,
  create_by TEXT NOT NULL DEFAULT '',
  create_time TEXT,
  update_by TEXT NOT NULL DEFAULT '',
  update_time TEXT,
  remark TEXT
);

CREATE TABLE IF NOT EXISTS sys_user_role (
  user_id INTEGER NOT NULL,
  role_id INTEGER NOT NULL,
  PRIMARY KEY (user_id, role_id),
  FOREIGN KEY (user_id) REFERENCES sys_user(user_id) ON DELETE CASCADE,
  FOREIGN KEY (role_id) REFERENCES sys_role(role_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS sys_role_menu (
  role_id INTEGER NOT NULL,
  menu_id INTEGER NOT NULL,
  PRIMARY KEY (role_id, menu_id),
  FOREIGN KEY (role_id) REFERENCES sys_role(role_id) ON DELETE CASCADE,
  FOREIGN KEY (menu_id) REFERENCES sys_menu(menu_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS sys_role_dept (
  role_id INTEGER NOT NULL,
  dept_id INTEGER NOT NULL,
  PRIMARY KEY (role_id, dept_id),
  FOREIGN KEY (role_id) REFERENCES sys_role(role_id) ON DELETE CASCADE,
  FOREIGN KEY (dept_id) REFERENCES sys_dept(dept_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS sys_user_post (
  user_id INTEGER NOT NULL,
  post_id INTEGER NOT NULL,
  PRIMARY KEY (user_id, post_id),
  FOREIGN KEY (user_id) REFERENCES sys_user(user_id) ON DELETE CASCADE,
  FOREIGN KEY (post_id) REFERENCES sys_post(post_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS sys_oper_log (
  oper_id INTEGER PRIMARY KEY AUTOINCREMENT,
  module TEXT NOT NULL DEFAULT '',
  business_type INTEGER NOT NULL DEFAULT 0,
  method TEXT NOT NULL DEFAULT '',
  request_method TEXT NOT NULL DEFAULT '',
  oper_name TEXT NOT NULL DEFAULT '',
  oper_url TEXT NOT NULL DEFAULT '',
  oper_ip TEXT NOT NULL DEFAULT 'local',
  oper_param TEXT NOT NULL DEFAULT '',
  oper_result TEXT,
  status INTEGER NOT NULL DEFAULT 0,
  error_msg TEXT NOT NULL DEFAULT '',
  oper_time TEXT,
  cost_time INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS sys_dict_type (
  dict_id INTEGER PRIMARY KEY AUTOINCREMENT,
  dict_name TEXT NOT NULL,
  dict_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT '0',
  create_by TEXT NOT NULL DEFAULT '',
  create_time TEXT,
  update_by TEXT NOT NULL DEFAULT '',
  update_time TEXT,
  remark TEXT
);

CREATE TABLE IF NOT EXISTS sys_dict_data (
  dict_code INTEGER PRIMARY KEY AUTOINCREMENT,
  dict_sort INTEGER NOT NULL DEFAULT 0,
  dict_label TEXT NOT NULL,
  dict_value TEXT NOT NULL,
  dict_type TEXT NOT NULL,
  css_class TEXT,
  list_class TEXT,
  is_default TEXT NOT NULL DEFAULT 'N',
  status TEXT NOT NULL DEFAULT '0',
  create_by TEXT NOT NULL DEFAULT '',
  create_time TEXT,
  update_by TEXT NOT NULL DEFAULT '',
  update_time TEXT,
  remark TEXT,
  FOREIGN KEY (dict_type) REFERENCES sys_dict_type(dict_type) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS sys_config (
  config_id INTEGER PRIMARY KEY AUTOINCREMENT,
  config_name TEXT NOT NULL,
  config_key TEXT NOT NULL,
  config_value TEXT NOT NULL DEFAULT '',
  config_type TEXT NOT NULL DEFAULT 'Y',
  create_by TEXT NOT NULL DEFAULT '',
  create_time TEXT,
  update_by TEXT NOT NULL DEFAULT '',
  update_time TEXT,
  remark TEXT
);

CREATE TABLE IF NOT EXISTS sys_logininfor (
  info_id INTEGER PRIMARY KEY AUTOINCREMENT,
  login_name TEXT NOT NULL DEFAULT '',
  ipaddr TEXT NOT NULL DEFAULT 'local',
  login_location TEXT NOT NULL DEFAULT 'local',
  browser TEXT NOT NULL DEFAULT '',
  os TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '0',
  msg TEXT NOT NULL DEFAULT '',
  login_time TEXT
);

CREATE TABLE IF NOT EXISTS sys_user_online (
  session_id TEXT PRIMARY KEY,
  login_name TEXT NOT NULL DEFAULT '',
  dept_name TEXT NOT NULL DEFAULT '',
  ipaddr TEXT NOT NULL DEFAULT 'local',
  login_location TEXT NOT NULL DEFAULT 'local',
  browser TEXT NOT NULL DEFAULT '',
  os TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '0',
  start_timestamp TEXT,
  last_access_time TEXT,
  expire_time INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS sys_job (
  job_id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_name TEXT NOT NULL,
  job_group TEXT NOT NULL DEFAULT 'DEFAULT',
  invoke_target TEXT NOT NULL,
  cron_expression TEXT NOT NULL DEFAULT '',
  misfire_policy TEXT NOT NULL DEFAULT '3',
  concurrent TEXT NOT NULL DEFAULT '1',
  status TEXT NOT NULL DEFAULT '1',
  create_by TEXT NOT NULL DEFAULT '',
  create_time TEXT,
  update_by TEXT NOT NULL DEFAULT '',
  update_time TEXT,
  remark TEXT
);

CREATE TABLE IF NOT EXISTS sys_job_log (
  job_log_id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_name TEXT NOT NULL,
  job_group TEXT NOT NULL DEFAULT 'DEFAULT',
  invoke_target TEXT NOT NULL,
  job_message TEXT,
  status TEXT NOT NULL DEFAULT '0',
  exception_info TEXT,
  start_time TEXT,
  end_time TEXT
);

CREATE TABLE IF NOT EXISTS sys_notice (
  notice_id INTEGER PRIMARY KEY AUTOINCREMENT,
  notice_title TEXT NOT NULL,
  notice_type TEXT NOT NULL DEFAULT '1',
  notice_content TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '0',
  create_by TEXT NOT NULL DEFAULT '',
  create_time TEXT,
  update_by TEXT NOT NULL DEFAULT '',
  update_time TEXT,
  remark TEXT
);

CREATE TABLE IF NOT EXISTS sys_notice_read (
  read_id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  notice_id INTEGER NOT NULL,
  read_time TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id, notice_id),
  FOREIGN KEY (user_id) REFERENCES sys_user(user_id) ON DELETE CASCADE,
  FOREIGN KEY (notice_id) REFERENCES sys_notice(notice_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS gen_table (
  table_id INTEGER PRIMARY KEY AUTOINCREMENT,
  table_name TEXT NOT NULL,
  table_comment TEXT NOT NULL DEFAULT '',
  sub_table_name TEXT,
  sub_table_fk_name TEXT,
  class_name TEXT NOT NULL DEFAULT '',
  tpl_category TEXT NOT NULL DEFAULT 'crud',
  package_name TEXT NOT NULL DEFAULT '',
  module_name TEXT NOT NULL DEFAULT '',
  business_name TEXT NOT NULL DEFAULT '',
  function_name TEXT NOT NULL DEFAULT '',
  function_author TEXT NOT NULL DEFAULT '',
  gen_type TEXT NOT NULL DEFAULT '0',
  gen_path TEXT NOT NULL DEFAULT '',
  options TEXT,
  create_by TEXT NOT NULL DEFAULT '',
  create_time TEXT,
  update_by TEXT NOT NULL DEFAULT '',
  update_time TEXT,
  remark TEXT
);

CREATE TABLE IF NOT EXISTS gen_table_column (
  column_id INTEGER PRIMARY KEY AUTOINCREMENT,
  table_id INTEGER NOT NULL,
  column_name TEXT NOT NULL,
  column_comment TEXT NOT NULL DEFAULT '',
  column_type TEXT NOT NULL DEFAULT '',
  java_type TEXT NOT NULL DEFAULT '',
  java_field TEXT NOT NULL DEFAULT '',
  is_pk TEXT NOT NULL DEFAULT '0',
  is_increment TEXT NOT NULL DEFAULT '0',
  is_required TEXT NOT NULL DEFAULT '0',
  is_insert TEXT NOT NULL DEFAULT '0',
  is_edit TEXT NOT NULL DEFAULT '0',
  is_list TEXT NOT NULL DEFAULT '0',
  is_query TEXT NOT NULL DEFAULT '0',
  query_type TEXT NOT NULL DEFAULT 'EQ',
  html_type TEXT NOT NULL DEFAULT 'input',
  dict_type TEXT NOT NULL DEFAULT '',
  sort INTEGER NOT NULL DEFAULT 0,
  create_by TEXT NOT NULL DEFAULT '',
  create_time TEXT,
  update_by TEXT NOT NULL DEFAULT '',
  update_time TEXT,
  remark TEXT,
  FOREIGN KEY (table_id) REFERENCES gen_table(table_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS app_attachment (
  attachment_id INTEGER PRIMARY KEY AUTOINCREMENT,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  sha256 TEXT NOT NULL,
  data BLOB NOT NULL,
  create_by TEXT NOT NULL DEFAULT '',
  create_time TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS app_audit (
  audit_id INTEGER PRIMARY KEY AUTOINCREMENT,
  module TEXT NOT NULL,
  action TEXT NOT NULL,
  operator TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  params_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT '0',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS app_session (
  session_id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL,
  user_id INTEGER NOT NULL,
  display_name TEXT NOT NULL DEFAULT '',
  permissions_version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  FOREIGN KEY (user_id) REFERENCES sys_user(user_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS app_form_definition (
  form_id INTEGER PRIMARY KEY AUTOINCREMENT,
  form_name TEXT NOT NULL,
  form_key TEXT NOT NULL,
  definition_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT '0',
  create_by TEXT NOT NULL DEFAULT '',
  create_time TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  update_time TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS uk_sys_user_login_name ON sys_user(login_name);
CREATE UNIQUE INDEX IF NOT EXISTS uk_sys_post_code ON sys_post(post_code);
CREATE UNIQUE INDEX IF NOT EXISTS uk_sys_role_key ON sys_role(role_key);
CREATE UNIQUE INDEX IF NOT EXISTS uk_sys_dict_type ON sys_dict_type(dict_type);
CREATE UNIQUE INDEX IF NOT EXISTS uk_sys_dict_type_value ON sys_dict_data(dict_type, dict_value);
CREATE UNIQUE INDEX IF NOT EXISTS uk_sys_config_key ON sys_config(config_key);
CREATE UNIQUE INDEX IF NOT EXISTS uk_app_form_key ON app_form_definition(form_key);
CREATE INDEX IF NOT EXISTS idx_sys_dept_parent ON sys_dept(parent_id, order_num);
CREATE INDEX IF NOT EXISTS idx_sys_user_dept ON sys_user(dept_id);
CREATE INDEX IF NOT EXISTS idx_sys_menu_parent ON sys_menu(parent_id, order_num, menu_id);
CREATE INDEX IF NOT EXISTS idx_sys_role_menu_menu ON sys_role_menu(menu_id);
CREATE INDEX IF NOT EXISTS idx_sys_user_role_role ON sys_user_role(role_id);
CREATE INDEX IF NOT EXISTS idx_sys_dict_data_options ON sys_dict_data(dict_type, status, dict_sort, dict_code);
CREATE INDEX IF NOT EXISTS idx_sys_notice_status ON sys_notice(status, create_time DESC);
CREATE INDEX IF NOT EXISTS idx_sys_oper_log_time ON sys_oper_log(oper_time DESC);
CREATE INDEX IF NOT EXISTS idx_sys_oper_log_status ON sys_oper_log(status);
CREATE INDEX IF NOT EXISTS idx_sys_logininfor_time ON sys_logininfor(login_time DESC);
CREATE INDEX IF NOT EXISTS idx_sys_job_status ON sys_job(status);
CREATE INDEX IF NOT EXISTS idx_sys_job_log_name ON sys_job_log(job_name, start_time DESC);
CREATE INDEX IF NOT EXISTS idx_sys_notice_read_notice ON sys_notice_read(notice_id);
CREATE INDEX IF NOT EXISTS idx_app_session_user ON app_session(user_id, expires_at);
CREATE INDEX IF NOT EXISTS idx_app_audit_created ON app_audit(created_at DESC);
