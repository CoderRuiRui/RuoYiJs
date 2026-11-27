import { parentPort, workerData } from 'node:worker_threads';
import { DatabaseSync } from 'node:sqlite';

const { file, sql, params, mode, readOnly } = workerData;
const db = new DatabaseSync(file);
let changes = 0;

function bind(statement) {
  if (params == null) return [];
  if (Array.isArray(params)) return params;
  if (typeof params === 'object') {
    statement.setAllowBareNamedParameters(true);
    return [params];
  }
  return [params];
}

try {
  db.exec('PRAGMA foreign_keys = ON');
  db.exec('PRAGMA busy_timeout = 5000');
  const statement = db.prepare(sql);
  let rows = [];
  if (mode === 'write' && !readOnly) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = statement.run(...bind(statement));
      changes = Number(result.changes || 0);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  } else {
    rows = statement.all(...bind(statement));
  }
  parentPort.postMessage({ rows, changes });
} catch (error) {
  parentPort.postMessage({ error: error.message });
} finally {
  db.close();
}
