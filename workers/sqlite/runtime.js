import { migrate, seed, getSchemaVersion, getSeedVersion, hashPassword, verifyPassword } from './schema.js';
import { runRegisteredQuery } from './query-registry.js';
import { runRegisteredStatement } from './tx-registry.js';
import { login, logout, validateSession } from './repositories/auth.js';
import { normalizeError } from './errors.js';
import { assertSqlAllowed } from './sql-console.js';
import { nextCronRun } from '../../src/features/tools/cron.js';

const DB_FILENAME = '/admin.sqlite';
const SQLITE_HEADER = 'SQLite format 3\0';
const sensitiveKeys = new Set(['password', 'password_hash', 'token', 'token_hash', 'auth_salt', 'session', 'session_id']);

function configure(db, storage = 'opfs') {
  db.exec('PRAGMA foreign_keys = ON');
  db.exec(`PRAGMA busy_timeout = ${storage === 'server-file' ? 5000 : 3000}`);
  db.exec(`PRAGMA journal_mode = ${storage === 'server-file' ? 'WAL' : 'DELETE'}`);
  db.exec('PRAGMA synchronous = NORMAL');
}

function assertHeader(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 16) throw new Error('数据库文件为空或过短');
  const header = new TextDecoder().decode(bytes.slice(0, 16));
  if (header !== SQLITE_HEADER) {
    const error = new Error('不是有效的 SQLite 数据库文件');
    error.code = 'INVALID_DB_FILE';
    throw error;
  }
}

function resolveLastInsert(value, lastInsertRowId) {
  if (value === '$lastInsertRowId') return lastInsertRowId;
  if (Array.isArray(value)) return value.map((item) => resolveLastInsert(item, lastInsertRowId));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, resolveLastInsert(item, lastInsertRowId)]));
  }
  return value;
}

function sanitizeAudit(value) {
  if (Array.isArray(value)) return value.map(sanitizeAudit);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value)
    .filter(([key]) => !sensitiveKeys.has(key.toLowerCase()))
    .map(([key, item]) => [key, sanitizeAudit(item)]));
}

export class DatabaseRuntime {
  constructor(sqlite3, { postMessage, db = null, storage = 'opfs' } = {}) {
    this.sqlite3 = sqlite3;
    this.postMessage = postMessage || ((message) => self.postMessage(message));
    this.storage = storage;
    this.pool = null;
    this.db = db;
    this.ready = false;
    this.inTransaction = false;
    this.revision = 0;
    this.queueLength = 0;
    this.cancelImport = false;
    this.lastSchedulerRunAt = null;
    this.lastSchedulerResult = null;
    this.onChanged = null;
  }

  postStatus(stage, progress, message = '') {
    this.postMessage({ type: 'app.status', payload: { stage, progress, message } });
  }

  postEvent(type, payload) {
    this.postMessage({ type, payload });
  }

  async initialize({ migrations, seeds, adminPassword } = {}) {
    this.migrations = migrations;
    this.seeds = seeds;
    this.adminPassword = adminPassword;
    if (this.db) {
      this.postStatus('open', 0.2, '打开服务端 SQLite 数据库');
      configure(this.db, this.storage);
    } else {
      this.postStatus('vfs', 0.05, '安装 OPFS SAHPool VFS');
      this.pool = await this.sqlite3.installOpfsSAHPoolVfs({
        directory: 'ruoyi-admin',
        preserveOnInitFailure: true
      });
      this.postStatus('open', 0.2, '打开 /admin.sqlite');
      this.db = new this.pool.OpfsSAHPoolDb(DB_FILENAME);
      configure(this.db, this.storage);
    }

    this.postStatus('migrate', 0.35, '执行 Schema 迁移');
    const migrated = migrate(this.db, migrations);

    this.postStatus('seed', 0.6, '写入幂等种子数据');
    const seeded = await seed(this.db, seeds, { adminPassword });

    this.postStatus('verify', 0.85, '执行 quick_check');
    const quickCheck = this.db.selectValues('PRAGMA quick_check');
    if (quickCheck.length !== 1 || quickCheck[0] !== 'ok') throw new Error(`数据库校验失败: ${quickCheck.join(', ')}`);

    this.ready = true;
    this.postStatus('ready', 1, '数据库已就绪');
    return { schemaVersion: migrated.schemaVersion, seedVersion: seeded.seedVersion, revision: this.revision };
  }

  assertReady() {
    if (!this.ready || !this.db?.isOpen()) throw new Error('数据库尚未就绪');
  }

  async resolveContext(token) {
    const session = await validateSession(this.db, token);
    if (!session.valid) {
      const error = new Error('会话无效或已过期');
      error.code = 'AUTH_REQUIRED';
      throw error;
    }
    const user = this.db.selectObjects('SELECT * FROM sys_user WHERE user_id = ?', [session.user.userId])[0];
    const roles = this.db.selectObjects(`
      SELECT r.role_id, r.role_key, r.data_scope, r.status
      FROM sys_user_role ur JOIN sys_role r ON r.role_id = ur.role_id
      WHERE ur.user_id = ? AND r.status = '0' AND r.del_flag = '0'
    `, [session.user.userId]);
    return {
      token,
      tokenHash: session.tokenHash,
      userId: session.user.userId,
      loginName: session.user.loginName,
      userName: session.user.userName,
      operator: session.user.userName || session.user.loginName,
      deptId: Number(user?.dept_id) || 0,
      permissionsVersion: session.permissionsVersion,
      roles
    };
  }

  async query(queryId, params = {}, token) {
    this.assertReady();
    const context = await this.resolveContext(token);
    return runRegisteredQuery(this.db, queryId, params, context);
  }

  async transact(payload = {}, token) {
    this.assertReady();
    if (this.inTransaction) throw new Error('已有事务正在执行');
    const context = await this.resolveContext(token);
    const statements = [];
    for (const statement of payload.statements || []) {
      if (statement.statementId === 'user.changePassword') {
        const user = this.db.selectObjects('SELECT * FROM sys_user WHERE user_id = ?', [context.userId])[0];
        if (!user || !(await verifyPassword(statement.params?.oldPassword || '', user))) throw new Error('原密码错误');
        const hash = await hashPassword(statement.params?.newPassword || '');
        statements.push({ ...statement, params: { userId: context.userId, tokenHash: context.tokenHash, ...hash } });
      } else if (statement.statementId === 'user.resetPassword') {
        const hash = await hashPassword(statement.params?.newPassword || 'admin123');
        statements.push({ ...statement, params: { userId: Number(statement.params?.userId), ...hash } });
      } else if (statement.statementId === 'user.save' && !Number(statement.params?.userId)) {
        const { password = 'admin123', ...params } = statement.params || {};
        const hash = await hashPassword(password);
        statements.push({ ...statement, params: { ...params, ...hash } });
      } else {
        statements.push(statement);
      }
    }
    this.inTransaction = true;
    let lastInsertRowId = null;
    let changes = 0;
    const statementResults = [];
    const statementIds = statements.map((statement) => statement.statementId);
    try {
      this.db.transaction('IMMEDIATE', () => {
        for (const statement of statements) {
          const statementResult = runRegisteredStatement(this.db, statement.statementId, {
            ...(statement.params || {}),
            operator: context.operator,
            context
          });
          statementResults.push(statementResult);
          changes += Number(this.db.changes() || 0);
          lastInsertRowId = Number(this.db.selectValue('SELECT last_insert_rowid()') || 0) || lastInsertRowId;
        }
        if (payload.audit) {
          runRegisteredStatement(this.db, 'audit.record', { ...payload.audit, operator: context.operator, params: sanitizeAudit(payload.audit.params || {}) });
        } else if (statementIds.length && !statementIds.includes('audit.record')) {
          const [inferredModule, inferredAction] = statementIds[0].split('.');
          runRegisteredStatement(this.db, 'audit.record', {
            module: payload.entity || inferredModule || 'system',
            action: payload.operation || inferredAction || 'update',
            operator: context.operator,
            params: sanitizeAudit({ statementIds }),
            summary: payload.entity || statementIds.join(',')
          });
        }
      });
    } finally {
      this.inTransaction = false;
    }

    const results = [];
    for (const refresh of payload.refresh || []) {
      const params = resolveLastInsert(refresh.params || {}, lastInsertRowId);
      results.push({ queryId: refresh.queryId, data: await this.query(refresh.queryId, params, token) });
    }
    this.revision += 1;
    const change = { revision: this.revision, operation: payload.operation || 'tx.execute', entity: payload.entity || 'unknown', at: new Date().toISOString() };
    this.onChanged?.(change);
    if (statementIds.includes('role.auth')) this.postEvent('permission.changed', change);
    if (statementIds.includes('menu.save') || statementIds.includes('menu.delete')) {
      this.db.prepare('UPDATE app_session SET permissions_version = permissions_version + 1').stepFinalize();
      this.postEvent('permission.changed', change);
    }
    if (statementIds.includes('online.revoke')) {
      const sessionId = payload.statements.find((statement) => statement.statementId === 'online.revoke')?.params?.sessionId;
      this.postEvent('session.revoked', { sessionId, at: change.at });
    }
    return { changes, lastInsertRowId, statementResults, results, revision: this.revision };
  }

  async authLogin(params) {
    this.assertReady();
    return login(this.db, params);
  }

  async authLogout(params) {
    this.assertReady();
    return logout(this.db, params.token);
  }

  async authValidate(params) {
    this.assertReady();
    return validateSession(this.db, params.token);
  }

  async heartbeat(token) {
    this.assertReady();
    const context = await this.resolveContext(token);
    const now = new Date().toISOString();
    this.db.transaction('IMMEDIATE', () => {
      this.db.prepare('UPDATE app_session SET last_seen_at = ? WHERE token_hash = ?')
        .bind([now, context.tokenHash]).stepFinalize();
      this.db.prepare("UPDATE sys_user_online SET status = '0', last_access_time = ?, expire_time = ? WHERE session_id = ?")
        .bind([now, Date.now() + 12 * 60 * 60 * 1000, context.tokenHash]).stepFinalize();
    });
    return { alive: true, at: now };
  }

  async markOffline(token) {
    this.assertReady();
    const context = await this.resolveContext(token);
    this.db.transaction('IMMEDIATE', () => {
      this.db.prepare('UPDATE sys_user_online SET status = ?, last_access_time = ? WHERE session_id = ?')
        .bind(['1', new Date().toISOString(), context.tokenHash]).stepFinalize();
    });
    return { offline: true };
  }

  async runSql(params, token) {
    this.assertReady();
    if (this.storage === 'server-file') {
      if (!this.runServerSql) throw new Error('服务端 SQL 执行器未配置');
      return this.runServerSql(params, token);
    }
    await this.resolveContext(token);
    const sql = String(params.sql || '').trim();
    if (!sql) throw new Error('SQL 不能为空');
    const mode = params.mode === 'write' ? 'write' : 'read';
    assertSqlAllowed(sql, mode);
    const firstKeyword = sql.split(/\s+/, 1)[0].toUpperCase();
    const readOnly = ['SELECT', 'WITH', 'EXPLAIN', 'PRAGMA'].includes(firstKeyword);
    const startedAt = performance.now();
    const maxMs = Math.max(50, Math.min(30000, Number(params.maxMs) || 5000));
    const deadline = startedAt + maxMs;
    const rawBind = params.params || [];
    const bind = Array.isArray(rawBind)
      ? rawBind
      : Object.fromEntries(Object.entries(rawBind).map(([key, value]) => [`:${key.replace(/^[:@$]/, '')}`, value]));
    const execute = () => this.db.exec({ sql, bind, rowMode: 'object', returnValue: 'resultRows' });
    this.sqlite3.capi.sqlite3_progress_handler(this.db.pointer, 1000, () => performance.now() > deadline ? 1 : 0, 0);
    let rows;
    try {
      rows = mode === 'write' && !readOnly
        ? this.db.transaction('IMMEDIATE', execute)
        : execute();
    } catch (error) {
      if (/interrupted/i.test(error.message)) throw new Error(`SQL 执行超时（${maxMs}ms）`);
      throw error;
    } finally {
      this.sqlite3.capi.sqlite3_progress_handler(this.db.pointer, 0, 0, 0);
    }
    const changes = Number(this.db.changes() || 0);
    const maxRows = Math.max(1, Math.min(5000, Number(params.maxRows) || 500));
    const truncated = rows.length > maxRows;
    rows = rows.slice(0, maxRows);
    const context = await this.resolveContext(token);
    runRegisteredStatement(this.db, 'audit.record', {
      module: 'sql-console',
      action: mode,
      operator: context.operator,
      params: { keyword: firstKeyword, rowCount: rows.length, truncated },
      summary: `SQL ${mode} ${firstKeyword}`
    });
    return { columns: rows[0] ? Object.keys(rows[0]) : [], rows, changes, durationMs: performance.now() - startedAt, truncated };
  }

  async exportDatabase(token, { audit = true } = {}) {
    this.assertReady();
    if (this.inTransaction) throw new Error('事务中不能导出');
    if (Number(this.db.openStatementCount() || 0) !== 0) throw new Error('存在未关闭语句，不能导出');
    const context = audit ? await this.resolveContext(token) : null;
    this.postEvent('db.export.progress', { stage: 'start', progress: 0 });
    const bytes = this.storage === 'server-file'
      ? await this.exportServerDatabase()
      : this.pool.exportFile(DB_FILENAME);
    assertHeader(bytes);
    if (context) {
      this.db.transaction('IMMEDIATE', () => runRegisteredStatement(this.db, 'audit.record', {
        module: 'database', action: 'export', operator: context.operator,
        params: { size: bytes.length, schemaVersion: getSchemaVersion(this.db) },
        summary: '导出 admin.sqlite'
      }));
    }
    this.postEvent('db.export.progress', { stage: 'done', progress: 1, size: bytes.length });
    return bytes;
  }

  async importDatabase(bytes, token) {
    try {
      this.assertReady();
      assertHeader(bytes);
      if (this.storage === 'server-file') {
        if (!this.importServerDatabase) throw new Error('服务端数据库导入器未配置');
        return this.importServerDatabase(bytes, token);
      }
      if (this.inTransaction) throw new Error('事务中不能导入');
      this.postEvent('db.import.progress', { stage: 'backup', progress: 0.1 });
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (this.cancelImport) {
        const error = new Error('导入已取消');
        error.code = 'CANCELLED';
        throw error;
      }
      const backup = await this.exportDatabase(token, { audit: false });
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (this.cancelImport) {
        const error = new Error('导入已取消');
        error.code = 'CANCELLED';
        throw error;
      }
      try {
        this.postEvent('db.import.progress', { stage: 'close', progress: 0.25 });
        this.db.close();
        await this.pool.importDb(DB_FILENAME, bytes);
        this.postEvent('db.import.progress', { stage: 'reopen', progress: 0.5 });
        this.db = new this.pool.OpfsSAHPoolDb(DB_FILENAME);
        configure(this.db);
        const migrated = migrate(this.db, this.migrations);
        const seeded = await seed(this.db, this.seeds, { adminPassword: this.adminPassword });
        this.postEvent('db.import.progress', { stage: 'verify', progress: 0.8 });
        const quickCheck = this.db.selectValues('PRAGMA quick_check');
        if (quickCheck.length !== 1 || quickCheck[0] !== 'ok') throw new Error('导入后的数据库校验失败');
        this.revision += 1;
        try {
          const context = await this.resolveContext(token);
          this.db.transaction('IMMEDIATE', () => runRegisteredStatement(this.db, 'audit.record', {
            module: 'database', action: 'import', operator: context.operator,
            params: { schemaVersion: migrated.schemaVersion, seedVersion: seeded.seedVersion },
            summary: '导入 admin.sqlite'
          }));
        } catch {
          // 导入后会话可能已变化，审计失败不阻塞已完成的数据库恢复。
        }
        this.postEvent('db.import.progress', { stage: 'done', progress: 1 });
        this.onChanged?.({ revision: this.revision, operation: 'db.import', entity: 'database', at: new Date().toISOString() });
        return { schemaVersion: migrated.schemaVersion, seedVersion: seeded.seedVersion };
      } catch (error) {
        try {
          this.db?.close();
          await this.pool.importDb(DB_FILENAME, backup);
          this.db = new this.pool.OpfsSAHPoolDb(DB_FILENAME);
          configure(this.db);
          migrate(this.db, this.migrations);
          await seed(this.db, this.seeds, { adminPassword: this.adminPassword });
          this.postEvent('db.import.progress', { stage: 'restored', progress: 1 });
        } catch (restoreError) {
          throw new Error(`导入失败且恢复失败: ${restoreError.message}`);
        }
        throw error;
      }
    } finally {
      this.cancelImport = false;
    }
  }

  async recordFailure(type, payload, error) {
    if (!['tx.execute', 'sql.console.run'].includes(type)) return;
    try {
      const context = await this.resolveContext(payload.token);
      runRegisteredStatement(this.db, 'audit.record', {
        module: type === 'sql.console.run' ? 'sql-console' : payload.entity || 'system',
        action: type,
        operator: context.operator,
        params: sanitizeAudit({ operation: payload.operation || type }),
        status: '1',
        summary: error?.message || '操作失败'
      });
      const job = payload.statements?.find((statement) => statement.statementId === 'job.run');
      if (job) {
        this.db.prepare(`INSERT INTO sys_job_log(job_name, job_group, invoke_target, job_message, status, exception_info, start_time, end_time)
          VALUES (?, 'DEFAULT', ?, ?, '1', ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`)
          .bind([job.params?.jobName || '本地任务', job.params?.invokeTarget || '', '执行失败', error?.message || '未知错误']).stepFinalize();
      }
    } catch {
      // 审计失败不能覆盖原始错误。
    }
  }

  schedulerTick() {
    this.assertReady();
    const now = new Date();
    const jobs = this.db.selectObjects("SELECT * FROM sys_job WHERE status = '0' ORDER BY job_id");
    let ran = 0;
    for (const job of jobs) {
      const nextRun = job.next_run_at ? new Date(job.next_run_at) : null;
      if (nextRun && now < nextRun) continue;
      try {
        const result = runRegisteredStatement(this.db, 'job.run', {
          jobName: job.job_name,
          invokeTarget: job.invoke_target,
          operator: 'scheduler'
        });
        const next = job.cron_expression ? nextCronRun(job.cron_expression, now) : new Date(now.getTime() + 60000);
        this.db.prepare(`UPDATE sys_job SET next_run_at = ?, last_run_at = ?, last_status = '0', last_message = ? WHERE job_id = ?`)
          .bind([next?.toISOString() || null, now.toISOString(), result.message || '执行成功', job.job_id]).stepFinalize();
        ran += 1;
      } catch (error) {
        this.db.prepare(`UPDATE sys_job SET last_run_at = ?, last_status = '1', last_message = ? WHERE job_id = ?`)
          .bind([now.toISOString(), error.message, job.job_id]).stepFinalize();
        this.db.prepare(`INSERT INTO sys_job_log(job_name, job_group, invoke_target, job_message, status, exception_info, start_time, end_time)
          VALUES (?, ?, ?, ?, '1', ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`)
          .bind([job.job_name, job.job_group, job.invoke_target, '执行失败', error.message]).stepFinalize();
      }
    }
    this.lastSchedulerRunAt = now.toISOString();
    this.lastSchedulerResult = { ran, at: this.lastSchedulerRunAt };
    return this.lastSchedulerResult;
  }

  sampleMetrics({ storageUsage = 0, queueLength = 0 } = {}) {
    this.assertReady();
    const count = (table, where = '') => Number(this.db.selectValue(`SELECT COUNT(*) FROM ${table} ${where}`) || 0);
    const pageCount = Number(this.db.selectValue('PRAGMA page_count') || 0);
    const pageSize = Number(this.db.selectValue('PRAGMA page_size') || 0);
    const snapshot = {
      users: count('sys_user', "WHERE del_flag = '0'"),
      roles: count('sys_role', "WHERE del_flag = '0'"),
      notices: count('sys_notice', "WHERE status = '0'"),
      online: count('sys_user_online', "WHERE status = '0' AND expire_time > " + Date.now()),
      operations: count('sys_oper_log'),
      tables: Number(this.db.selectValue("SELECT COUNT(*) FROM sqlite_master WHERE type = 'table'") || 0),
      dbBytes: pageCount * pageSize,
      storageUsage: Number(storageUsage) || 0,
      queueLength: Number(queueLength) || 0
    };
    this.db.prepare(`INSERT INTO app_metric_snapshot(users, roles, notices, online, operations, tables, db_bytes, storage_usage, queue_length)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind([snapshot.users, snapshot.roles, snapshot.notices, snapshot.online, snapshot.operations, snapshot.tables, snapshot.dbBytes, snapshot.storageUsage, snapshot.queueLength]).stepFinalize();
    this.db.prepare("DELETE FROM app_metric_snapshot WHERE captured_at < datetime('now', '-7 days')").stepFinalize();
    return { ...snapshot, capturedAt: new Date().toISOString() };
  }

  evaluateAlerts() {
    this.assertReady();
    const snapshot = this.db.selectObjects('SELECT * FROM app_metric_snapshot ORDER BY snapshot_id DESC LIMIT 1')[0];
    if (!snapshot) return [];
    const rules = this.db.selectObjects('SELECT * FROM app_alert_rule WHERE enabled = 1 ORDER BY rule_id');
    const events = [];
    const now = new Date();
    for (const rule of rules) {
      const value = Number(snapshot[rule.metric] || 0);
      const threshold = Number(rule.threshold);
      const matched = rule.operator === '>' ? value > threshold
        : rule.operator === '>=' ? value >= threshold
          : rule.operator === '<' ? value < threshold
            : rule.operator === '<=' ? value <= threshold
              : rule.operator === '==' ? value === threshold
                : value !== threshold;
      let conditionSince = rule.condition_since ? new Date(rule.condition_since) : null;
      if (matched && !conditionSince) {
        conditionSince = now;
        this.db.prepare('UPDATE app_alert_rule SET condition_since = ?, last_value = ? WHERE rule_id = ?')
          .bind([now.toISOString(), value, rule.rule_id]).stepFinalize();
      }
      if (!matched) {
        if (rule.last_status === 'alert') {
          const message = `${rule.rule_name} 已恢复：${rule.metric}=${value}`;
          this.db.prepare(`INSERT INTO app_alert_event(rule_id, metric, value, threshold, status, message) VALUES (?, ?, ?, ?, 'recovered', ?)`)
            .bind([rule.rule_id, rule.metric, value, threshold, message]).stepFinalize();
          events.push({ ruleId: rule.rule_id, status: 'recovered', message });
        }
        this.db.prepare("UPDATE app_alert_rule SET condition_since = NULL, last_status = 'ok', last_value = ? WHERE rule_id = ?")
          .bind([value, rule.rule_id]).stepFinalize();
        continue;
      }
      const elapsed = conditionSince ? now.getTime() - conditionSince.getTime() : 0;
      if (elapsed >= Number(rule.duration_seconds || 0) * 1000 && rule.last_status !== 'alert') {
        const message = `${rule.rule_name} 触发：${rule.metric}=${value} ${rule.operator} ${threshold}`;
        this.db.prepare(`INSERT INTO app_alert_event(rule_id, metric, value, threshold, status, message) VALUES (?, ?, ?, ?, 'alert', ?)`)
          .bind([rule.rule_id, rule.metric, value, threshold, message]).stepFinalize();
        this.db.prepare("UPDATE app_alert_rule SET last_status = 'alert', last_value = ? WHERE rule_id = ?")
          .bind([value, rule.rule_id]).stepFinalize();
        events.push({ ruleId: rule.rule_id, status: 'alert', message });
      }
    }
    return events;
  }

  status() {
    return {
      vfs: this.storage === 'server-file' ? 'server-file' : 'opfs-sahpool',
      filename: DB_FILENAME,
      schemaVersion: this.db ? getSchemaVersion(this.db) : 0,
      seedVersion: this.db ? getSeedVersion(this.db) : 0,
      inTransaction: this.inTransaction,
      openStatements: this.db ? Number(this.db.openStatementCount() || 0) : 0,
      queueLength: this.queueLength,
      ready: this.ready
    };
  }

  close() {
    if (this.db?.isOpen()) this.db.close();
    this.ready = false;
    return { closed: true };
  }
}

export { DB_FILENAME, SQLITE_HEADER, normalizeError };
