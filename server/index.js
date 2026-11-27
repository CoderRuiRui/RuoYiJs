import { createApp } from './app.js';
import { config } from './config.js';
import { EventHub } from './services/events.js';
import { createPresenceService } from './services/presence.js';
import { createRpcHandler } from './services/rpc.js';
import { createScheduler } from './services/scheduler.js';
import { createServerRuntime } from './services/runtime.js';

const eventHub = new EventHub();
const runtime = await createServerRuntime((message) => {
  if (message?.type === 'app.status' || message?.type === 'app.ready') return;
  const target = message?.type === 'session.revoked' ? message.payload?.sessionId : '';
  eventHub.publish(message.type, message.payload, target);
});
const presence = createPresenceService(runtime, eventHub);
const scheduler = createScheduler(runtime, eventHub);
const rpc = createRpcHandler(runtime, { presence, scheduler });
const app = createApp(runtime, eventHub, { rpc, presence, scheduler });
const server = app.listen(config.port, config.host, () => {
  console.log(`RuoYiJs server listening on http://${config.host}:${config.port}`);
});

let stopping = false;
async function shutdown() {
  if (stopping) return;
  stopping = true;
  scheduler.stop();
  server.close();
  runtime.store.close();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
