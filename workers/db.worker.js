import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import wasmUrl from '@sqlite.org/sqlite-wasm/sqlite3.wasm?url';
import { DatabaseRuntime, normalizeError } from './sqlite/runtime.js';
import { migrations } from './sqlite/migrations/index.js';
import { seeds } from './sqlite/seeds/index.js';

let runtime = null;
let queue = Promise.resolve();
let output = self;

function postMessage(message) {
  output.postMessage(message);
}

function postResult(id, operation, data) {
  postMessage({ id, type: 'result', payload: { operation, data } });
}

function postError(id, error, operation) {
  postMessage({ id, type: 'error', payload: normalizeError(error, operation) });
}

async function initialize() {
  const sqlite3 = await sqlite3InitModule({ locateFile: () => wasmUrl });
  runtime = new DatabaseRuntime(sqlite3, { postMessage });
  runtime.onChanged = (change) => postMessage({ type: 'db.changed', payload: change });
  const data = await runtime.initialize({ migrations, seeds });
  postMessage({ type: 'app.ready', payload: data });
  return data;
}

async function handleRequest(request) {
  const { id, type, payload = {} } = request;
  try {
    if (type === 'app.init') {
      const data = runtime ? runtime.status() : await initialize();
      postResult(id, type, data);
      return;
    }
    if (!runtime?.ready) {
      const error = new Error('数据库尚未就绪');
      error.code = 'NOT_READY';
      throw error;
    }

    switch (type) {
      case 'query.run':
        postResult(id, type, await runtime.query(payload.queryId, payload.params, payload.token));
        break;
      case 'tx.execute':
        postResult(id, type, await runtime.transact(payload, payload.token));
        break;
      case 'auth.login':
        postResult(id, type, await runtime.authLogin(payload));
        break;
      case 'auth.logout':
        postResult(id, type, await runtime.authLogout(payload));
        break;
      case 'auth.session.validate':
        postResult(id, type, await runtime.authValidate(payload));
        break;
      case 'session.heartbeat':
        postResult(id, type, await runtime.heartbeat(payload.token));
        break;
      case 'session.offline':
        postResult(id, type, await runtime.markOffline(payload.token));
        break;
      case 'sql.console.run':
        postResult(id, type, await runtime.runSql(payload, payload.token));
        break;
      case 'db.export':
        postResult(id, type, await runtime.exportDatabase(payload.token));
        break;
      case 'db.import':
        postResult(id, type, await runtime.importDatabase(payload.bytes, payload.token));
        break;
      case 'db.ping':
        postResult(id, type, { alive: true });
        break;
      case 'db.status':
        postResult(id, type, runtime.status());
        break;
      case 'scheduler.tick':
        postResult(id, type, runtime.schedulerTick());
        break;
      case 'metrics.sample':
        postResult(id, type, runtime.sampleMetrics(payload));
        break;
      case 'alerts.evaluate':
        postResult(id, type, runtime.evaluateAlerts());
        break;
      case 'db.close':
        postResult(id, type, runtime.close());
        break;
      default: {
        const error = new Error(`未知操作: ${type}`);
        error.code = 'UNKNOWN_OPERATION';
        throw error;
      }
    }
  } catch (error) {
    if (runtime?.ready) await runtime.recordFailure(type, payload, error);
    postError(id, error, type);
  }
}

function handleMessage(data) {
  if (!data || typeof data.type !== 'string') return;
  if (data.type === 'db.import.cancel') {
    if (runtime) runtime.cancelImport = true;
    postMessage({ type: 'db.import.progress', payload: { stage: 'cancelling', progress: 0.15 } });
    return;
  }
  if (runtime) runtime.queueLength += 1;
  queue = queue.then(() => handleRequest(data)).catch((error) => {
    if (data.id) postError(data.id, error, data.type);
  }).finally(() => {
    if (runtime) runtime.queueLength = Math.max(0, runtime.queueLength - 1);
  });
}

self.onmessage = ({ data }) => {
  if (data?.type === 'db.port.connect') {
    output = data.port;
    output.onmessage = ({ data: message }) => handleMessage(message);
    output.start();
    return;
  }
  handleMessage(data);
};
