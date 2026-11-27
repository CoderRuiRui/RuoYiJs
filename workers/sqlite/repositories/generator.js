import { page, sortMaps, sortTree } from './common.js';

export function generatorTables(db, params = {}) {
  const includeSystem = params.includeSystem === true || params.includeSystem === 'true' || params.includeSystem === '1';
  const where = includeSystem ? '' : " AND name NOT LIKE 'app\\_%' ESCAPE '\\' AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' AND name <> 'schema_migrations'";
  return { rows: db.selectObjects(`SELECT name AS table_name FROM sqlite_master WHERE type = 'table'${where} ORDER BY name`) };
}

export function generatorConfigs(db) {
  return { rows: db.selectObjects('SELECT * FROM gen_table ORDER BY table_id DESC') };
}

export function generatorConfigSave(db, params) {
  const tableName = String(params.table_name || '');
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(tableName)) throw new Error('非法表名');
  const businessName = String(params.business_name || '').trim();
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(businessName)) throw new Error('业务名不合法');
  const options = params.options && typeof params.options === 'object' ? params.options : {};
  if (options.route_key && !/^[A-Za-z0-9_/-]+$/.test(String(options.route_key))) throw new Error('路由 key 不合法');
  if (options.permission && !/^[A-Za-z0-9_:*.-]+$/.test(String(options.permission))) throw new Error('权限 key 不合法');
  const existing = db.selectObjects('SELECT table_id FROM gen_table WHERE table_name = ?', [tableName])[0];
  const values = [
    tableName,
    params.table_comment || '',
    params.class_name || '',
    params.module_name || '',
    businessName,
    params.function_name || '',
    JSON.stringify(params.options || {})
  ];
  if (existing) {
    db.prepare(`UPDATE gen_table SET table_comment = ?, class_name = ?, module_name = ?, business_name = ?, function_name = ?, options = ?, update_time = CURRENT_TIMESTAMP WHERE table_name = ?`)
      .bind([values[1], values[2], values[3], values[4], values[5], values[6], tableName]).stepFinalize();
    return { tableId: existing.table_id };
  }
  db.prepare(`INSERT INTO gen_table(table_name, table_comment, class_name, module_name, business_name, function_name, options, create_by, create_time)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'admin', CURRENT_TIMESTAMP)`)
    .bind(values).stepFinalize();
  return { tableId: Number(db.selectValue('SELECT last_insert_rowid()') || 0) };
}

export function generatorColumns(db, params = {}) {
  const table = String(params.tableName || '');
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(table)) throw new Error('非法表名');
  return { rows: db.selectObjects(`PRAGMA table_info('${table}')`) };
}

export function generatorInstall(db, params) {
  const tableName = String(params.table_name || '');
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(tableName)) throw new Error('非法表名');
  const businessName = String(params.business_name || '').trim();
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(businessName)) throw new Error('业务名不合法');
  const options = params.options && typeof params.options === 'object' ? params.options : {};
  const routeKey = String(options.route_key || `generated/${businessName}`).replace(/^\//, '');
  const permission = String(options.permission || `generated:${businessName}:list`);
  const title = String(options.page_title || options.function_name || tableName);
  const menuName = String(options.menu_name || title);
  const columns = db.selectObjects(`PRAGMA table_info('${tableName}')`);
  if (!columns.length) throw new Error('表不存在或没有列');
  const primaryKeys = columns.filter((column) => Number(column.pk) > 0).sort((a, b) => a.pk - b.pk).map((column) => column.name);
  const filterColumns = columns.filter((column) => !primaryKeys.includes(column.name) && /TEXT|CHAR|CLOB/i.test(column.type || '')).slice(0, 3).map((column) => column.name);
  const definition = { table: tableName, title, columns: columns.map((column) => column.name), primaryKeys, filters: filterColumns };
  const existingPage = db.selectObjects('SELECT page_id FROM app_page_definition WHERE page_key = ?', [routeKey])[0];
  if (existingPage) {
    db.prepare(`UPDATE app_page_definition SET title = ?, page_type = 'crud', definition_json = ?, permission = ?, status = '0', update_time = CURRENT_TIMESTAMP WHERE page_id = ?`)
      .bind([title, JSON.stringify(definition), permission, existingPage.page_id]).stepFinalize();
  } else {
    db.prepare(`INSERT INTO app_page_definition(page_key, title, page_type, definition_json, permission, status, create_by) VALUES (?, ?, 'crud', ?, ?, '0', 'admin')`)
      .bind([routeKey, title, JSON.stringify(definition), permission]).stepFinalize();
  }
  const menu = db.selectObjects('SELECT menu_id FROM sys_menu WHERE url = ?', [`#/${routeKey}`])[0];
  if (menu) {
    db.prepare("UPDATE sys_menu SET menu_name = ?, perms = ?, visible = '0', update_time = CURRENT_TIMESTAMP WHERE menu_id = ?")
      .bind([menuName, permission, menu.menu_id]).stepFinalize();
  } else {
    db.prepare(`INSERT INTO sys_menu(menu_name, parent_id, order_num, url, menu_type, visible, perms, icon, create_by, create_time)
      VALUES (?, 17, 8, ?, 'C', '0', ?, 'table', 'admin', CURRENT_TIMESTAMP)`)
      .bind([menuName, `#/${routeKey}`, permission]).stepFinalize();
  }
  const menuId = Number(db.selectValue('SELECT menu_id FROM sys_menu WHERE url = ?', [`#/${routeKey}`]) || 0);
  db.prepare('INSERT OR IGNORE INTO sys_role_menu(role_id, menu_id) SELECT 1, ? WHERE EXISTS (SELECT 1 FROM sys_role WHERE role_id = 1)').bind([menuId]).stepFinalize();
  return { pageKey: routeKey, menuId, permission, primaryKeys };
}

export function dataDictionary(db) {
  const tables = db.selectValues("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name");
  const result = [];
  for (const table of tables) {
    const columns = db.selectObjects(`PRAGMA table_info('${table}')`);
    const indexes = db.selectObjects(`PRAGMA index_list('${table}')`).map((index) => ({
      name: index.name,
      unique: index.unique,
      columns: db.selectValues(`PRAGMA index_info('${index.name}')`).map((row) => row.name)
    }));
    result.push({
      table,
      rowCount: Number(db.selectValue(`SELECT COUNT(*) FROM "${table}"`) || 0),
      columns: columns.map((column) => ({ name: column.name, type: column.type, notNull: column.notnull, primaryKey: column.pk, defaultValue: column.dflt_value })),
      indexes
    });
  }
  return { rows: result };
}

export function dataDictionaryProtocol() {
  return {
    requests: ['app.init', 'auth.login', 'auth.logout', 'auth.session.validate', 'session.heartbeat', 'query.run', 'tx.execute', 'sql.console.run', 'db.export', 'db.import', 'db.import.cancel', 'db.status', 'db.close'],
    events: ['app.status', 'app.ready', 'db.changed', 'session.revoked', 'permission.changed', 'db.import.progress', 'db.export.progress'],
    response: ['result', 'error']
  };
}
