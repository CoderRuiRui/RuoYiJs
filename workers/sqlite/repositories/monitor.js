import { page, sortMaps, sortTree } from './common.js';

export function monitorSqlite(db) {
  const pageCount = Number(db.selectValue('PRAGMA page_count') || 0);
  const pageSize = Number(db.selectValue('PRAGMA page_size') || 0);
  return {
    pageCount,
    pageSize,
    logicalBytes: pageCount * pageSize,
    freePages: Number(db.selectValue('PRAGMA freelist_count') || 0),
    tableCount: Number(db.selectValue("SELECT COUNT(*) FROM sqlite_master WHERE type = 'table'") || 0),
    indexCount: Number(db.selectValue("SELECT COUNT(*) FROM sqlite_master WHERE type = 'index'") || 0),
    schemaVersion: Number(db.selectValue("SELECT value FROM app_meta WHERE key = 'schema_version'") || 0),
    openStatements: Number(db.openStatementCount() || 0)
  };
}

export async function monitorStorage() {
  if (!navigator.storage?.estimate) return { supported: false };
  const estimate = await navigator.storage.estimate();
  return { supported: true, usage: estimate.usage || 0, quota: estimate.quota || 0 };
}

export function metricHistory(db, params = {}) {
  const hours = Math.max(1, Math.min(168, Number(params.hours) || 24));
  const rows = db.selectObjects(`SELECT * FROM app_metric_snapshot
    WHERE captured_at >= datetime('now', ?) ORDER BY captured_at ASC`, [`-${hours} hours`]);
  return { rows, total: rows.length, hours };
}

export function metricLatest(db) {
  return db.selectObjects('SELECT * FROM app_metric_snapshot ORDER BY snapshot_id DESC LIMIT 1')[0] || null;
}
