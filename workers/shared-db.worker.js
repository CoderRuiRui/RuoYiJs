const ports = new Map();
const presence = new Map();
const requestOwners = new Map();
const internalRequests = new Map();
const pendingRequests = [];
const retryableTypes = new Set(['app.init', 'query.run', 'auth.session.validate', 'db.status', 'db.ping']);
let dbPort = null;
let leaderClientId = '';
let sequence = 0;
let schedulerEnabled = true;
let lastSchedulerStatus = null;
let lastMetricStatus = null;
let schedulerRunning = false;
let metricRunning = false;

function send(port, message) {
  try { port.postMessage(message); }
  catch { ports.delete(port); }
}

function broadcast(message, except = null) {
  for (const port of ports.keys()) {
    if (port !== except) send(port, message);
  }
}

function nextId(prefix = 'svc') {
  sequence += 1;
  return `${prefix}-${Date.now().toString(36)}-${sequence.toString(36)}`;
}

function closeDbPort() {
  if (dbPort) {
    try { dbPort.close(); } catch {}
  }
  dbPort = null;
  leaderClientId = '';
  broadcast({ type: 'db.leader.changed', payload: { leaderClientId: '' } });
}

function presenceRows() {
  return [...presence.values()]
    .sort((a, b) => b.lastSeenAt - a.lastSeenAt)
    .map((item) => ({ ...item, last_seen_text: new Date(item.lastSeenAt).toLocaleString() }));
}

function updatePresence(port, payload = {}) {
  const current = presence.get(port) || { client_id: ports.get(port) };
  presence.set(port, {
    ...current,
    ...payload,
    client_id: ports.get(port),
    lastSeenAt: Date.now()
  });
  broadcast({ type: 'presence.changed', payload: { count: presence.size } });
}

function removePresence(port) {
  if (presence.delete(port)) broadcast({ type: 'presence.changed', payload: { count: presence.size } });
}

function failover() {
  const inflight = [...requestOwners.entries()];
  requestOwners.clear();
  closeDbPort();
  for (const [, entry] of inflight) {
    clearTimeout(entry.timer);
    if (retryableTypes.has(entry.data.type)) pendingRequests.unshift({ port: entry.port, data: entry.data });
    else if (ports.has(entry.port)) send(entry.port, { id: entry.data.id, type: 'error', payload: { code: 'BUSY', message: '数据库 Leader 已切换，请重试', operation: entry.data.type } });
  }
  broadcast({ type: 'db.leader.required', payload: {} });
}

function flushPending() {
  if (!dbPort) return;
  while (pendingRequests.length) {
    const { port, data } = pendingRequests.shift();
    forward(port, data);
  }
}

function forward(port, data) {
  if (!dbPort) {
    pendingRequests.push({ port, data });
    if (ports.has(port)) send(port, { type: 'db.leader.required', payload: {} });
    return;
  }
  if (data.id) {
    const entry = { port, data, timer: null };
    requestOwners.set(data.id, entry);
    entry.timer = setTimeout(() => {
      if (requestOwners.get(data.id) === entry) failover();
    }, 8000);
  }
  try { dbPort.postMessage(data); }
  catch {
    if (data.id) {
      const entry = requestOwners.get(data.id);
      if (entry) clearTimeout(entry.timer);
      requestOwners.delete(data.id);
    }
    failover();
  }
}

function registerLeader(clientId, port) {
  if (!port) return;
  if (dbPort && leaderClientId === clientId) return;
  if (dbPort) closeDbPort();
  dbPort = port;
  leaderClientId = clientId;
  dbPort.onmessage = ({ data }) => {
    if (!data) return;
    if (data.id && requestOwners.has(data.id)) {
      const entry = requestOwners.get(data.id);
      requestOwners.delete(data.id);
      clearTimeout(entry.timer);
      if (ports.has(entry.port)) send(entry.port, data);
      return;
    }
    if (data.id && internalRequests.has(data.id)) {
      const pending = internalRequests.get(data.id);
      internalRequests.delete(data.id);
      if (data.type === 'error') pending.reject(new Error(data.payload?.message || '数据库操作失败'));
      else pending.resolve(data.payload?.data);
      return;
    }
    broadcast(data);
  };
  dbPort.onmessageerror = () => {
    if (dbPort === port) failover();
  };
  dbPort.onclose = () => {
    if (dbPort === port) failover();
  };
  dbPort.start();
  broadcast({ type: 'db.leader.changed', payload: { leaderClientId } });
  dbRequest('app.init').then(() => {
    flushPending();
    setTimeout(sampleMetrics, 1000);
  }).catch(() => failover());
}

function dbRequest(type, payload = {}) {
  if (!dbPort) return Promise.reject(new Error('数据库 Leader 尚未就绪'));
  const id = nextId();
  return new Promise((resolve, reject) => {
    internalRequests.set(id, { resolve, reject });
    try { dbPort.postMessage({ id, type, payload }); }
    catch (error) {
      internalRequests.delete(id);
      reject(error);
    }
  });
}

self.onconnect = (event) => {
  const port = event.ports[0];
  if (!port) return;
  const clientId = `client-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  ports.set(port, clientId);
  send(port, { type: 'db.client.ready', payload: { clientId } });
  port.onmessage = ({ data }) => {
    if (!data || typeof data.type !== 'string') return;
    if (data.type === 'db.client.hello') {
      ports.set(port, String(data.payload?.clientId || clientId));
      return;
    }
    if (data.type === 'db.leader.register') {
      registerLeader(String(data.payload?.clientId || ports.get(port)), data.payload?.port);
      return;
    }
    if (data.type === 'db.leader.release') {
      if (leaderClientId === String(data.payload?.clientId || ports.get(port))) failover();
      return;
    }
    if (data.type === 'presence.hello' || data.type === 'presence.heartbeat') {
      updatePresence(port, data.payload || {});
      return;
    }
    if (data.type === 'presence.route') {
      updatePresence(port, { current_route: String(data.payload?.route || '') });
      return;
    }
    if (data.type === 'presence.bye') {
      removePresence(port);
      return;
    }
    if (data.type === 'presence.list') {
      send(port, { id: data.id, type: 'result', payload: { operation: 'presence.list', data: { rows: presenceRows() } } });
      return;
    }
    if (data.type === 'scheduler.status') {
      send(port, { id: data.id, type: 'result', payload: { operation: 'scheduler.status', data: { enabled: schedulerEnabled, lastRun: lastSchedulerStatus } } });
      return;
    }
    if (data.type === 'scheduler.pause' || data.type === 'scheduler.resume') {
      schedulerEnabled = data.type === 'scheduler.resume';
      broadcast({ type: 'scheduler.status', payload: { enabled: schedulerEnabled, lastRun: lastSchedulerStatus } });
      return;
    }
    if (data.type === 'metrics.sampleNow') {
      sampleMetrics().then(() => send(port, { id: data.id, type: 'result', payload: { operation: 'metrics.sampleNow', data: { ok: true } } }));
      return;
    }
    if (data.type === 'db.import.cancel') {
      if (dbPort) dbPort.postMessage({ type: 'db.import.cancel' });
      send(port, { type: 'db.import.progress', payload: { stage: 'cancelling', progress: 0.15 } });
      return;
    }
    forward(port, data);
  };
  port.onmessageerror = () => {
    removePresence(port);
    ports.delete(port);
  };
  port.onclose = () => {
    const id = ports.get(port);
    removePresence(port);
    ports.delete(port);
    if (leaderClientId === id) failover();
  };
  port.start();
};

self.dbRequest = dbRequest;
self.getLeaderClientId = () => leaderClientId;
self.getPortCount = () => ports.size;

async function runScheduler() {
  if (!schedulerEnabled || !dbPort || schedulerRunning) return;
  schedulerRunning = true;
  try {
    lastSchedulerStatus = await dbRequest('scheduler.tick');
    broadcast({ type: 'scheduler.status', payload: { enabled: schedulerEnabled, lastRun: lastSchedulerStatus } });
  } catch {}
  finally { schedulerRunning = false; }
}

async function sampleMetrics() {
  if (!dbPort || metricRunning) return;
  metricRunning = true;
  try {
    const estimate = await navigator.storage?.estimate?.();
    lastMetricStatus = await dbRequest('metrics.sample', { storageUsage: estimate?.usage || 0, queueLength: 0 });
    broadcast({ type: 'metrics.sampled', payload: lastMetricStatus });
    const events = await dbRequest('alerts.evaluate');
    if (events.length) broadcast({ type: 'alert.triggered', payload: { events } });
  } catch {}
  finally { metricRunning = false; }
}

setInterval(runScheduler, 5000);
setInterval(sampleMetrics, 30000);

setInterval(() => {
  const cutoff = Date.now() - 90000;
  let changed = false;
  for (const [port, item] of presence) {
    if (item.lastSeenAt < cutoff) {
      presence.delete(port);
      changed = true;
    }
  }
  if (changed) broadcast({ type: 'presence.changed', payload: { count: presence.size } });
}, 15000);

setInterval(() => {
  if (!dbPort) return;
  const port = dbPort;
  const id = nextId('ping');
  internalRequests.set(id, { resolve: () => {}, reject: () => {} });
  try { port.postMessage({ id, type: 'db.ping', payload: {} }); }
  catch {
    internalRequests.delete(id);
    if (dbPort === port) failover();
    return;
  }
  setTimeout(() => {
    if (!internalRequests.has(id)) return;
    internalRequests.delete(id);
    if (dbPort === port) failover();
  }, 3000);
}, 5000);
