import { normalizeError } from '../../workers/sqlite/errors.js';

export function createRpcHandler(runtime, { presence, scheduler }) {
  return async function handleRpc(request, token = '') {
    const { id, type, payload = {} } = request;
    try {
      let data;
      switch (type) {
        case 'app.init': data = { ...runtime.status(), mode: 'server' }; break;
        case 'db.ping': data = { alive: true }; break;
        case 'db.status': data = runtime.status(); break;
        case 'auth.login': data = await runtime.authLogin(payload); break;
        case 'auth.logout': data = await runtime.authLogout(payload.token || token); break;
        case 'auth.session.validate': data = await runtime.authValidate({ token: payload.token || token }); break;
        case 'query.run': data = await runtime.query(payload.queryId, payload.params, token); break;
        case 'tx.execute': data = await runtime.transact(payload, token); break;
        case 'session.heartbeat': data = await runtime.heartbeat(token); break;
        case 'session.offline': data = await runtime.markOffline(token); break;
        case 'sql.console.run': data = await runtime.runSql(payload, token); break;
        case 'presence.hello': data = await presence.hello(token, payload); break;
        case 'presence.heartbeat': data = await presence.heartbeat(token, payload); break;
        case 'presence.route': data = await presence.route(token, payload); break;
        case 'presence.bye': data = await presence.bye(token); break;
        case 'presence.list': data = await presence.list(token); break;
        case 'scheduler.status': await runtime.resolveContext(token); data = scheduler.status(); break;
        case 'scheduler.pause': await runtime.resolveContext(token); data = scheduler.pause(); break;
        case 'scheduler.resume': await runtime.resolveContext(token); data = scheduler.resume(); break;
        case 'metrics.sampleNow': await runtime.resolveContext(token); data = await scheduler.sampleNow(); break;
        case 'db.import.cancel': runtime.cancelImport = true; data = { cancelling: true }; break;
        default: {
          const error = new Error(`未知操作: ${type}`);
          error.code = 'UNKNOWN_OPERATION';
          throw error;
        }
      }
      return { id, type: 'result', payload: { operation: type, data } };
    } catch (error) {
      return { id, type: 'error', payload: normalizeError(error, type) };
    }
  };
}
