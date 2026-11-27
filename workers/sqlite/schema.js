const META_SQL = `
  CREATE TABLE IF NOT EXISTS app_meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  INSERT OR IGNORE INTO app_meta(key, value) VALUES ('schema_version', '0');
  INSERT OR IGNORE INTO app_meta(key, value) VALUES ('seed_version', '0');
`;

function getMeta(db, key) {
  const row = db.selectObjects('SELECT value FROM app_meta WHERE key = ?', [key])[0];
  return Number(row?.value || 0);
}

function setMeta(db, key, value) {
  db.prepare('INSERT INTO app_meta(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .bind([key, String(value)])
    .stepFinalize();
}

function bytesToBase64(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export async function hashPassword(password, iterations = 210000) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    key,
    256
  );
  return {
    passwordHash: bytesToBase64(new Uint8Array(bits)),
    authSalt: bytesToBase64(salt),
    authAlgorithm: 'PBKDF2-SHA256',
    authIterations: iterations
  };
}

export async function verifyPassword(password, user) {
  if (!user?.password_hash || !user?.auth_salt) return false;
  const salt = Uint8Array.from(atob(user.auth_salt), (char) => char.charCodeAt(0));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: Number(user.auth_iterations) || 210000 },
    key,
    256
  );
  return bytesToBase64(new Uint8Array(bits)) === user.password_hash;
}

const requiredTables = [
  'app_meta', 'schema_migrations', 'sys_dept', 'sys_user', 'sys_post', 'sys_role', 'sys_menu',
  'sys_user_role', 'sys_role_menu', 'sys_role_dept', 'sys_user_post', 'sys_oper_log',
  'sys_dict_type', 'sys_dict_data', 'sys_config', 'sys_logininfor', 'sys_user_online',
  'sys_job', 'sys_job_log', 'sys_notice', 'sys_notice_read', 'gen_table', 'gen_table_column',
  'app_audit', 'app_session', 'app_form_definition', 'app_form_version', 'app_form_submission',
  'app_page_definition', 'app_metric_snapshot', 'app_alert_rule', 'app_alert_event', 'app_form_attachment'
];

export function validateSchema(db) {
  const tables = new Set(db.selectValues("SELECT name FROM sqlite_master WHERE type = 'table'"));
  const missing = requiredTables.filter((table) => !tables.has(table));
  if (missing.length) {
    const error = new Error(`数据库缺少表: ${missing.join(', ')}`);
    error.code = 'MIGRATION_FAILED';
    throw error;
  }
  const foreignKeyErrors = db.selectObjects('PRAGMA foreign_key_check');
  if (foreignKeyErrors.length) {
    const error = new Error('数据库外键校验失败');
    error.code = 'MIGRATION_FAILED';
    throw error;
  }
  return { valid: true, tableCount: tables.size };
}

export function migrate(db, migrationsList) {
  if (!Array.isArray(migrationsList)) throw new Error('缺少迁移列表');
  db.exec(META_SQL);
  const current = getMeta(db, 'schema_version');
  const latest = migrationsList.at(-1)?.version || 0;
  if (current > latest) {
    const error = new Error(`数据库 Schema 版本 ${current} 高于应用版本 ${latest}`);
    error.code = 'SCHEMA_TOO_NEW';
    throw error;
  }

  const recordedVersion = Number(db.selectValue('SELECT COALESCE(MAX(version), 0) FROM schema_migrations') || 0);
  if (recordedVersion !== current) {
    const error = new Error(`Schema 版本不一致: app_meta=${current}, schema_migrations=${recordedVersion}`);
    error.code = 'MIGRATION_FAILED';
    throw error;
  }
  const pending = migrationsList.filter((migration) => migration.version > current).sort((a, b) => a.version - b.version);
  if (!pending.length) {
    validateSchema(db);
    return { schemaVersion: current };
  }

  db.transaction('IMMEDIATE', () => {
    for (const migration of pending) {
      db.exec(migration.sql);
      db.prepare('INSERT INTO schema_migrations(version, name) VALUES (?, ?)')
        .bind([migration.version, migration.name])
        .stepFinalize();
      setMeta(db, 'schema_version', migration.version);
    }
  });

  validateSchema(db);
  return { schemaVersion: latest };
}

export async function seed(db, seedsList, { adminPassword = 'admin123', userPassword = 'admin123' } = {}) {
  if (!Array.isArray(seedsList)) throw new Error('缺少种子列表');
  const current = getMeta(db, 'seed_version');
  const latest = seedsList.at(-1)?.version || 0;
  if (current >= latest) return { seedVersion: current };

  const firstSeed = current === 0;
  const adminHash = firstSeed ? await hashPassword(adminPassword) : null;
  const userHash = firstSeed ? await hashPassword(userPassword) : null;

  db.transaction('IMMEDIATE', () => {
    for (const entry of seedsList.filter((item) => item.version > current).sort((a, b) => a.version - b.version)) {
      db.exec(entry.sql);
      setMeta(db, 'seed_version', entry.version);
    }

    if (firstSeed) {
      for (const [loginName, hash] of [['admin', adminHash], ['ry', userHash]]) {
        db.prepare(`
          UPDATE sys_user
          SET password_hash = ?, auth_salt = ?, auth_algorithm = ?, auth_iterations = ?, password = '', salt = '', pwd_update_date = CURRENT_TIMESTAMP
          WHERE login_name = ?
        `).bind([hash.passwordHash, hash.authSalt, hash.authAlgorithm, hash.authIterations, loginName]).stepFinalize();
      }
    }
  });

  return { seedVersion: latest };
}

export function getSchemaVersion(db) {
  return getMeta(db, 'schema_version');
}

export function getSeedVersion(db) {
  return getMeta(db, 'seed_version');
}
