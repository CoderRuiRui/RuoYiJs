import { beforeAll, describe, expect, it } from 'vitest';
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { migrate } from '../../../workers/sqlite/schema.js';
import { migrations } from '../../../workers/sqlite/migrations/index.js';
import { alertRuleSave, alertRuleList, alertRuleDelete, alertEventList, alertEventAck } from '../../../workers/sqlite/repositories/alerts.js';

let sqlite3;
let db;

beforeAll(async () => {
  sqlite3 = await sqlite3InitModule();
  db = new sqlite3.oo1.DB(':memory:');
  migrate(db, migrations);
});

describe('alerts', () => {
  it('saves rules and lists events', () => {
    const saved = alertRuleSave(db, { rule_name: '操作日志阈值', metric: 'operations', compare_operator: '>', threshold: 10, duration_seconds: 0, enabled: true });
    expect(alertRuleList(db, { page: 1, pageSize: 10 }).total).toBe(1);
    db.prepare("INSERT INTO app_alert_event(rule_id, metric, value, threshold, status, message) VALUES (?, 'operations', 11, 10, 'alert', 'test')").bind([saved.id]).stepFinalize();
    expect(alertEventList(db, { page: 1, pageSize: 10 }).total).toBe(1);
    const event = alertEventList(db, { page: 1, pageSize: 10 }).rows[0];
    alertEventAck(db, { event_id: event.event_id });
    expect(db.selectValue('SELECT acknowledged FROM app_alert_event WHERE event_id = ?', [event.event_id])).toBe(1);
    alertRuleDelete(db, { rule_id: saved.id });
    expect(alertRuleList(db, { page: 1, pageSize: 10 }).total).toBe(0);
  });
});
