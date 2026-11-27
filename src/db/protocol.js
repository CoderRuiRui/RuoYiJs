export const MessageType = Object.freeze({
  APP_INIT: 'app.init',
  APP_STATUS: 'app.status',
  APP_READY: 'app.ready',
  QUERY_RUN: 'query.run',
  TX_EXECUTE: 'tx.execute',
  SQL_CONSOLE_RUN: 'sql.console.run',
  DB_EXPORT: 'db.export',
  DB_IMPORT: 'db.import',
  DB_STATUS: 'db.status',
  DB_CLOSE: 'db.close',
  DB_CHANGED: 'db.changed',
  SESSION_REVOKED: 'session.revoked',
  PERMISSION_CHANGED: 'permission.changed',
  SESSION_HEARTBEAT: 'session.heartbeat',
  SESSION_OFFLINE: 'session.offline',
  DB_IMPORT_PROGRESS: 'db.import.progress',
  DB_IMPORT_CANCEL: 'db.import.cancel',
  DB_EXPORT_PROGRESS: 'db.export.progress',
  PRESENCE_HELLO: 'presence.hello',
  PRESENCE_HEARTBEAT: 'presence.heartbeat',
  PRESENCE_ROUTE: 'presence.route',
  PRESENCE_BYE: 'presence.bye',
  PRESENCE_LIST: 'presence.list',
  PRESENCE_CHANGED: 'presence.changed',
  SCHEDULER_STATUS: 'scheduler.status',
  METRICS_SAMPLED: 'metrics.sampled',
  ALERT_TRIGGERED: 'alert.triggered',
  AUTH_LOGIN: 'auth.login',
  AUTH_LOGOUT: 'auth.logout',
  AUTH_SESSION_VALIDATE: 'auth.session.validate',
  RESULT: 'result',
  ERROR: 'error'
});

export const ErrorCode = Object.freeze({
  NOT_READY: 'NOT_READY',
  LOCKED: 'LOCKED',
  BUSY: 'BUSY',
  CONSTRAINT: 'CONSTRAINT',
  TRANSACTION_ACTIVE: 'TRANSACTION_ACTIVE',
  INVALID_DB_FILE: 'INVALID_DB_FILE',
  SCHEMA_TOO_NEW: 'SCHEMA_TOO_NEW',
  MIGRATION_FAILED: 'MIGRATION_FAILED',
  QUOTA: 'QUOTA',
  INTERNAL: 'INTERNAL'
});

export const InitStage = Object.freeze({
  VFS: 'vfs',
  OPEN: 'open',
  MIGRATE: 'migrate',
  SEED: 'seed',
  VERIFY: 'verify',
  READY: 'ready',
  ERROR: 'error'
});

export const PROTOCOL_VERSION = 2;

let requestSequence = 0;

export function createRequest(type, payload = {}) {
  requestSequence += 1;
  return {
    id: `req-${Date.now().toString(36)}-${requestSequence.toString(36)}`,
    type,
    payload
  };
}

export function isErrorResponse(message) {
  return message?.type === MessageType.ERROR;
}

export function isResultResponse(message) {
  return message?.type === MessageType.RESULT;
}
