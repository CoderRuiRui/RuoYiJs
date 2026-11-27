import { MessageType, ErrorCode, PROTOCOL_VERSION } from '../../src/db/protocol.js';

const sharedRequests = [
  'db.client.hello',
  'db.client.ready',
  'db.leader.register',
  'db.leader.release',
  'db.leader.required',
  'db.leader.changed',
  'db.ping',
  'presence.hello',
  'presence.heartbeat',
  'presence.route',
  'presence.bye',
  'presence.list',
  'presence.changed',
  'scheduler.status',
  'scheduler.pause',
  'scheduler.resume',
  'scheduler.tick',
  'metrics.sample',
  'metrics.sampleNow',
  'metrics.sampled',
  'alerts.evaluate',
  'alert.triggered'
];

const sharedEvents = [
  'db.imported',
  'presence.changed',
  'scheduler.status',
  'metrics.sampled',
  'alert.triggered'
];

const coreEvents = [
  'app.status',
  'app.ready',
  'db.changed',
  'session.revoked',
  'permission.changed',
  'db.import.progress',
  'db.export.progress',
  'result',
  'error'
];

export function buildProtocolManifest(queryIds = [], statementIds = []) {
  const queries = [...new Set(queryIds)].sort();
  const statements = [...new Set(statementIds)].sort();
  return {
    meta: {
      version: PROTOCOL_VERSION,
      queryCount: queries.length,
      statementCount: statements.length,
      sharedMessageCount: sharedRequests.length + sharedEvents.length,
      source: 'protocol.js + query-registry.js + tx-registry.js + shared-db.worker.js'
    },
    coreRequests: Object.values(MessageType).filter((type) => !['result', 'error', ...coreEvents].includes(type)).sort(),
    sharedRequests: [...sharedRequests].sort(),
    queries,
    statements,
    events: [...new Set([...coreEvents, ...sharedEvents])].sort(),
    errorCodes: Object.values(ErrorCode).sort()
  };
}
