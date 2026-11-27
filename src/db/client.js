import { MessageType, createRequest, isErrorResponse } from './protocol.js';
import { HttpTransport } from './http-transport.js';

const wait = (duration = 0) => new Promise((resolve) => setTimeout(resolve, duration));

export class MockDbClient {
  constructor() {
    this.ready = false;
    this.pending = new Map();
  }

  async init() {
    await wait(120);
    this.ready = true;
    return { schemaVersion: 0, seedVersion: 0, mock: true };
  }

  async query(queryId, params = {}) {
    await wait(30);
    return { queryId, rows: [], total: 0, page: Math.max(1, Number(params.page) || 1), pageSize: Number(params.pageSize) || 20 };
  }

  async transact(payload = {}) {
    await wait(30);
    return { changes: 0, lastInsertRowId: null, results: [], operation: payload.operation || 'tx.execute' };
  }

  async status() {
    return { vfs: 'mock', filename: '/admin.sqlite', schemaVersion: 0, seedVersion: 0, inTransaction: false, openStatements: 0, ready: this.ready };
  }

  request(type, payload) {
    if (!this.ready) return Promise.reject(new Error('NOT_READY'));
    const request = createRequest(type, payload);
    return new Promise((resolve) => {
      this.pending.set(request.id, resolve);
      queueMicrotask(() => {
        const resolveRequest = this.pending.get(request.id);
        if (!resolveRequest) return;
        this.pending.delete(request.id);
        resolveRequest({ id: request.id, type: MessageType.RESULT, payload: { operation: type, data: { ok: true } } });
      });
    });
  }

  close() {
    this.ready = false;
    this.pending.clear();
  }
}

const tokenRequestTypes = new Set([
  MessageType.QUERY_RUN,
  MessageType.TX_EXECUTE,
  MessageType.SQL_CONSOLE_RUN,
  MessageType.DB_EXPORT,
  MessageType.DB_IMPORT,
  MessageType.DB_STATUS,
  MessageType.SESSION_HEARTBEAT,
  MessageType.SESSION_OFFLINE
]);

export class DbClient {
  constructor({ onStatus, onReady, onChanged, onSessionRevoked, onPermissionChanged, onProgress, onPresenceChanged, onAlert, onMetrics, getToken, serverMode = false, baseURL = '' } = {}) {
    this.worker = null;
    this.port = null;
    this.transport = null;
    this.leaderWorker = null;
    this.clientId = crypto.randomUUID();
    this.mode = null;
    this.serverMode = serverMode;
    this.baseURL = baseURL;
    this.pending = new Map();
    this.ready = false;
    this.onStatus = onStatus;
    this.onReady = onReady;
    this.onChanged = onChanged;
    this.onSessionRevoked = onSessionRevoked;
    this.onPermissionChanged = onPermissionChanged;
    this.onProgress = onProgress;
    this.onPresenceChanged = onPresenceChanged;
    this.onAlert = onAlert;
    this.onMetrics = onMetrics;
    this.onSchedulerStatus = null;
    this.getToken = getToken || (() => sessionStorage.getItem('ruoyi.token'));
  }

  async init() {
    if (this.transport) return this.status();
    const handleMessage = ({ data }) => {
      if (data.type === MessageType.APP_STATUS) {
        this.onStatus?.(data.payload);
        return;
      }
      if (data.type === MessageType.APP_READY) {
        this.ready = true;
        this.onReady?.(data.payload);
        return;
      }
      if (data.type === MessageType.DB_CHANGED) {
        this.onChanged?.(data.payload);
        return;
      }
      if (data.type === 'db.imported') {
        this.onChanged?.({ operation: 'db.import', entity: 'database', at: data.payload?.at });
        return;
      }
      if (data.type === MessageType.SESSION_REVOKED) {
        this.onSessionRevoked?.(data.payload);
        return;
      }
      if (data.type === MessageType.PERMISSION_CHANGED) {
        this.onPermissionChanged?.(data.payload);
        return;
      }
      if (data.type === 'db.leader.required') {
        this.becomeDbLeader();
        return;
      }
      if (data.type === 'db.leader.changed') {
        if (data.payload?.leaderClientId !== this.clientId && this.leaderWorker) {
          this.leaderWorker.terminate();
          this.leaderWorker = null;
        }
        return;
      }
      if (data.type === MessageType.PRESENCE_CHANGED) {
        this.onPresenceChanged?.(data.payload);
        return;
      }
      if (data.type === MessageType.SCHEDULER_STATUS) {
        this.onSchedulerStatus?.(data.payload);
        return;
      }
      if (data.type === MessageType.METRICS_SAMPLED) {
        this.onMetrics?.(data.payload);
        return;
      }
      if (data.type === MessageType.ALERT_TRIGGERED) {
        this.onAlert?.(data.payload);
        return;
      }
      if (data.type === MessageType.DB_IMPORT_PROGRESS || data.type === MessageType.DB_EXPORT_PROGRESS) {
        this.onProgress?.(data.type, data.payload);
        return;
      }
      const pending = this.pending.get(data.id);
      if (!pending) return;
      this.pending.delete(data.id);
      if (isErrorResponse(data)) {
        const error = new Error(data.payload?.message || '数据库操作失败');
        error.code = data.payload?.code || 'INTERNAL';
        error.operation = data.payload?.operation;
        pending.reject(error);
      } else {
        pending.resolve(data.payload?.data);
      }
    };
    const handleError = (event) => {
      for (const pending of this.pending.values()) pending.reject(new Error(event.message || 'Worker 运行失败'));
      this.pending.clear();
    };
    if (this.serverMode) {
      this.mode = 'server';
      this.transport = new HttpTransport({
        baseURL: this.baseURL,
        getToken: this.getToken,
        onMessage: handleMessage,
        onError: handleError
      });
      this.transport.onmessage = handleMessage;
      this.transport.start();
      const status = await this.request(MessageType.APP_INIT);
      this.ready = true;
      this.onReady?.(status);
      return status;
    }
    if (typeof SharedWorker !== 'undefined') {
      this.mode = 'shared';
      this.worker = new SharedWorker(new URL('../../workers/shared-db.worker.js', import.meta.url), { type: 'module' });
      this.port = this.worker.port;
      this.port.onmessage = handleMessage;
      this.port.onmessageerror = handleError;
      this.transport = this.port;
      this.port.start();
      this.port.postMessage({ type: 'db.client.hello', payload: { clientId: this.clientId } });
    } else {
      this.mode = 'dedicated';
      this.worker = new Worker(new URL('../../workers/db.worker.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = handleMessage;
      this.transport = this.worker;
    }
    this.worker.onerror = handleError;
    const status = await this.request(MessageType.APP_INIT);
    this.ready = true;
    this.onReady?.(status);
    return status;
  }

  becomeDbLeader() {
    if (this.mode !== 'shared' || this.leaderWorker) return;
    const worker = new Worker(new URL('../../workers/db.worker.js', import.meta.url), { type: 'module' });
    const channel = new MessageChannel();
    this.leaderWorker = worker;
    worker.postMessage({ type: 'db.port.connect', port: channel.port1 }, [channel.port1]);
    this.transport.postMessage({ type: 'db.leader.register', payload: { clientId: this.clientId, port: channel.port2 } }, [channel.port2]);
  }

  releaseLeadership() {
    if (this.mode !== 'shared' || !this.leaderWorker) return;
    this.transport.postMessage({ type: 'db.leader.release', payload: { clientId: this.clientId } });
    this.leaderWorker.terminate();
    this.leaderWorker = null;
  }

  request(type, payload = {}) {
    if (!this.transport) return Promise.reject(new Error('Worker 尚未创建'));
    if (!this.ready && type !== MessageType.APP_INIT) return Promise.reject(new Error('NOT_READY'));
    const requestPayload = tokenRequestTypes.has(type)
      ? { ...payload, token: payload.token || this.getToken() }
      : payload;
    const request = createRequest(type, requestPayload);
    return new Promise((resolve, reject) => {
      this.pending.set(request.id, { resolve, reject });
      this.transport.postMessage(request);
    });
  }

  query(queryId, params = {}) {
    return this.request(MessageType.QUERY_RUN, { queryId, params });
  }

  transact(payload) {
    return this.request(MessageType.TX_EXECUTE, payload);
  }

  login(payload) {
    return this.request(MessageType.AUTH_LOGIN, payload);
  }

  logout(token) {
    return this.request(MessageType.AUTH_LOGOUT, { token });
  }

  validateSession(token) {
    return this.request(MessageType.AUTH_SESSION_VALIDATE, { token });
  }

  runSql(payload) {
    return this.request(MessageType.SQL_CONSOLE_RUN, payload);
  }

  heartbeat() {
    return this.request(MessageType.SESSION_HEARTBEAT);
  }

  markOffline() {
    if (!this.transport) return;
    this.transport.postMessage({ type: MessageType.SESSION_OFFLINE, payload: { token: this.getToken() } });
  }

  presenceHello(payload = {}) {
    this.transport?.postMessage({ type: MessageType.PRESENCE_HELLO, payload });
  }

  presenceHeartbeat(payload = {}) {
    this.transport?.postMessage({ type: MessageType.PRESENCE_HEARTBEAT, payload });
  }

  presenceRoute(route) {
    this.transport?.postMessage({ type: MessageType.PRESENCE_ROUTE, payload: { route } });
  }

  presenceBye() {
    this.transport?.postMessage({ type: MessageType.PRESENCE_BYE, payload: {} });
  }

  presenceList() {
    return this.request(MessageType.PRESENCE_LIST);
  }

  schedulerStatus() {
    return this.request('scheduler.status');
  }

  pauseScheduler() {
    this.transport?.postMessage({ type: 'scheduler.pause', payload: {} });
  }

  resumeScheduler() {
    this.transport?.postMessage({ type: 'scheduler.resume', payload: {} });
  }

  sampleMetricsNow() {
    return this.request('metrics.sampleNow');
  }

  exportDatabase() {
    return this.request(MessageType.DB_EXPORT);
  }

  importDatabase(bytes, fileName = 'admin.sqlite') {
    return this.request(MessageType.DB_IMPORT, { bytes, fileName });
  }

  cancelImport() {
    this.transport?.postMessage({ type: MessageType.DB_IMPORT_CANCEL });
  }

  status() {
    return this.request(MessageType.DB_STATUS);
  }

  close() {
    this.ready = false;
    this.pending.clear();
    this.leaderWorker?.terminate();
    this.leaderWorker = null;
    if (this.mode === 'server') this.transport?.close();
    else if (this.mode === 'shared') this.port?.close();
    else this.worker?.terminate();
    this.worker = null;
    this.port = null;
    this.transport = null;
  }
}

export function createMockClient() {
  return new MockDbClient();
}
