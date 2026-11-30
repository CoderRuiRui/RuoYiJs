import express from 'express';
import path from 'node:path';
import { config } from './config.js';
import { createRpcHandler } from './services/rpc.js';
import { sha256Hex } from '../workers/sqlite/repositories/auth.js';

function tokenFrom(req) {
  const header = String(req.headers.authorization || '');
  return header.startsWith('Bearer ') ? header.slice(7).trim() : '';
}

function encodeTypedArrays(value) {
  if (value instanceof Uint8Array) return { __ruoyiType: 'Uint8Array', base64: Buffer.from(value).toString('base64') };
  if (Array.isArray(value)) return value.map(encodeTypedArrays);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, encodeTypedArrays(item)]));
  return value;
}

function sendJson(res, value) {
  res.json(encodeTypedArrays(value));
}

async function sessionContext(runtime, req) {
  const token = tokenFrom(req);
  const session = await runtime.authValidate({ token });
  if (!session.valid) {
    const error = new Error('会话无效或已过期');
    error.code = 'AUTH_REQUIRED';
    throw error;
  }
  return { token, session };
}

export function createApp(runtime, eventHub, services) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: config.jsonLimit }));

  const attempts = new Map();
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      try {
        if (new URL(origin).host !== req.headers.host) {
          res.status(403).json({ code: 'ORIGIN_REJECTED', message: '不允许跨站请求' });
          return;
        }
      } catch {
        res.status(403).json({ code: 'ORIGIN_REJECTED', message: '无效请求来源' });
        return;
      }
    }
    next();
  });

  app.get('/api/health', (_req, res) => res.json({ ok: true, mode: 'server', schemaVersion: runtime.status().schemaVersion }));

  app.post('/api/rpc', async (req, res) => {
    const request = req.body || {};
    if (request.type === 'auth.login') {
      const key = req.ip;
      const now = Date.now();
      const record = attempts.get(key) || { count: 0, resetAt: now + 60000 };
      if (record.resetAt < now) { record.count = 0; record.resetAt = now + 60000; }
      record.count += 1;
      attempts.set(key, record);
      if (record.count > 20) {
        res.status(429).json({ id: request.id, type: 'error', payload: { code: 'RATE_LIMITED', message: '登录尝试过于频繁，请稍后再试', operation: request.type } });
        return;
      }
    }
    const response = await services.rpc(request, tokenFrom(req));
    sendJson(res, response);
  });

  app.get('/api/events', async (req, res) => {
    try {
      const token = tokenFrom(req);
      const after = Number(req.query.after || 0);
      const tokenHash = await sha256Hex(token || '');
      const queued = eventHub.list(tokenHash, after);
      if (queued.events.length) {
        sendJson(res, queued);
        return;
      }
      const session = await runtime.authValidate({ token });
      if (!session.valid) {
        res.status(401).json({ code: 'AUTH_REQUIRED', message: '会话无效或已过期' });
        return;
      }
      sendJson(res, eventHub.list(session.tokenHash, after));
    } catch (error) {
      res.status(error.code === 'AUTH_REQUIRED' ? 401 : 500).json({ code: error.code || 'INTERNAL', message: error.message });
    }
  });

  app.get('/api/database/export', async (req, res) => {
    try {
      const { token } = await sessionContext(runtime, req);
      const bytes = await runtime.exportDatabase(token);
      res.setHeader('Content-Type', 'application/x-sqlite3');
      res.setHeader('Content-Disposition', 'attachment; filename="admin.sqlite"');
      res.setHeader('Content-Length', bytes.length);
      res.send(Buffer.from(bytes));
    } catch (error) {
      res.status(error.code === 'AUTH_REQUIRED' ? 401 : 500).json({ code: error.code || 'INTERNAL', message: error.message });
    }
  });

  app.post('/api/database/import', express.raw({ type: 'application/x-sqlite3', limit: config.binaryLimit }), async (req, res) => {
    try {
      const { token } = await sessionContext(runtime, req);
      const bytes = new Uint8Array(req.body || []);
      const data = await runtime.importDatabase(bytes, token);
      sendJson(res, { id: null, type: 'result', payload: { operation: 'db.import', data } });
    } catch (error) {
      res.status(error.code === 'AUTH_REQUIRED' ? 401 : 400).json({ code: error.code || 'INTERNAL', message: error.message });
    }
  });

  app.get('/api/attachments/:id', async (req, res) => {
    try {
      const { token } = await sessionContext(runtime, req);
      const data = await runtime.query('form.attachmentData', { attachmentId: Number(req.params.id) }, token);
      if (!data?.data) { res.sendStatus(404); return; }
      res.setHeader('Content-Type', data.mime_type || 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(data.file_name || 'attachment')}`);
      res.send(Buffer.from(data.data));
    } catch (error) {
      res.status(error.code === 'AUTH_REQUIRED' ? 401 : 500).json({ code: error.code || 'INTERNAL', message: error.message });
    }
  });

  if (process.env.ENABLE_TEST_RESET === '1' && !config.production) {
    app.post('/api/test/reset', async (_req, res) => {
      services.scheduler.pause();
      eventHub.reset();
      await runtime.resetForTest();
      services.scheduler.resume();
      res.json({ ok: true });
    });
  }

  const dist = path.resolve('dist');
  app.use(express.static(dist, { index: false, maxAge: '1h', setHeaders: (res, file) => {
    if (file.includes(`${path.sep}assets${path.sep}`)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  } }));
  app.use((_req, res) => res.sendFile(path.join(dist, 'index.html')));

  app.use((error, _req, res, _next) => {
    res.status(error.status || 500).json({ code: error.code || 'INTERNAL', message: error.message });
  });
  return app;
}
