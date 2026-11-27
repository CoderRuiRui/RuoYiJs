import { DatabaseSync } from 'node:sqlite';

function bindParams(statement, params) {
  if (params == null) return [];
  if (Array.isArray(params)) return params;
  if (params instanceof Uint8Array) return [params];
  if (typeof params === 'object') {
    statement.setAllowBareNamedParameters(true);
    return [params];
  }
  return [params];
}

export class NodeSqliteAdapter {
  constructor(filename) {
    this.filename = filename;
    this.db = new DatabaseSync(filename);
    this.lastChanges = 0;
    this.lastInsertRowId = null;
    this.opened = true;
  }

  exec(input) {
    if (typeof input === 'string') {
      this.db.exec(input);
      return;
    }
    const statement = this.db.prepare(input.sql);
    if (input.returnValue === 'resultRows' || input.rowMode === 'object') {
      return statement.all(...bindParams(statement, input.bind || []));
    }
    const result = statement.run(...bindParams(statement, input.bind || []));
    this.lastChanges = Number(result.changes || 0);
    this.lastInsertRowId = result.lastInsertRowid == null ? null : Number(result.lastInsertRowid);
    return result;
  }

  prepare(sql) {
    const statement = this.db.prepare(sql);
    let params = [];
    const wrapper = {
      bind: (next) => { params = next; return wrapper; },
      stepFinalize: () => {
        const result = statement.run(...bindParams(statement, params));
        this.lastChanges = Number(result.changes || 0);
        this.lastInsertRowid = null;
        this.lastInsertRowId = result.lastInsertRowid == null ? null : Number(result.lastInsertRowid);
        return result;
      },
      step: () => {
        const result = statement.run(...bindParams(statement, params));
        this.lastChanges = Number(result.changes || 0);
        this.lastInsertRowId = result.lastInsertRowid == null ? null : Number(result.lastInsertRowid);
        return true;
      },
      get: (...args) => statement.get(...args),
      all: (...args) => statement.all(...args),
      finalize: () => {}
    };
    return wrapper;
  }

  selectObjects(sql, params = []) {
    const statement = this.db.prepare(sql);
    return statement.all(...bindParams(statement, params));
  }

  selectValues(sql, params = []) {
    const statement = this.db.prepare(sql);
    return statement.all(...bindParams(statement, params)).map((row) => Object.values(row)[0]);
  }

  selectValue(sql, params = []) {
    const statement = this.db.prepare(sql);
    const row = statement.get(...bindParams(statement, params));
    return row ? Object.values(row)[0] : undefined;
  }

  transaction(mode, callback) {
    this.db.exec(`BEGIN ${mode || 'IMMEDIATE'}`);
    try {
      const result = callback();
      this.db.exec('COMMIT');
      return result;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  changes() { return this.lastChanges; }
  openStatementCount() { return 0; }
  isOpen() { return this.opened; }

  close() {
    if (!this.opened) return;
    this.db.close();
    this.opened = false;
  }
}
