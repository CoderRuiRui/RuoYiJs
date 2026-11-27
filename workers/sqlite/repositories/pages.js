import { page } from './common.js';

function normalizePageKey(value) {
  const key = String(value || '').trim();
  if (!/^[A-Za-z0-9_/-]+$/.test(key)) throw new Error('页面 key 只能包含字母、数字、斜线、下划线和横线');
  return key;
}

function parseDefinition(value) {
  try { return JSON.parse(value || '{}'); }
  catch { throw new Error('页面定义 JSON 格式错误'); }
}

export function pageList(db, params = {}) {
  return page(db,
    'SELECT * FROM app_page_definition ORDER BY page_id DESC',
    'SELECT COUNT(*) FROM app_page_definition',
    [],
    params
  );
}

export function pageDetail(db, params = {}) {
  const row = db.selectObjects('SELECT * FROM app_page_definition WHERE page_key = ?', [normalizePageKey(params.pageKey)])[0] || null;
  if (!row) return null;
  return { ...row, definition: parseDefinition(row.definition_json) };
}

export function pageResolve(db, params = {}) {
  const row = db.selectObjects("SELECT * FROM app_page_definition WHERE page_key = ? AND status = '0'", [normalizePageKey(params.pageKey)])[0] || null;
  if (!row) return null;
  return { ...row, definition: parseDefinition(row.definition_json) };
}

export function pageSave(db, params = {}) {
  const id = Number(params.page_id) || 0;
  const key = normalizePageKey(params.page_key);
  const title = String(params.title || '').trim();
  const type = String(params.page_type || 'crud');
  if (!title) throw new Error('页面标题不能为空');
  if (!['crud', 'form'].includes(type)) throw new Error('不支持的页面类型');
  const definition = parseDefinition(params.definition_json);
  const definitionJson = JSON.stringify(definition);
  const permission = String(params.permission || '');
  const status = String(params.status || '0');
  if (id) {
    db.prepare(`UPDATE app_page_definition SET page_key = ?, title = ?, page_type = ?, definition_json = ?, permission = ?, status = ?, update_time = CURRENT_TIMESTAMP WHERE page_id = ?`)
      .bind([key, title, type, definitionJson, permission, status, id]).stepFinalize();
    return { id };
  }
  db.prepare(`INSERT INTO app_page_definition(page_key, title, page_type, definition_json, permission, status, create_by) VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .bind([key, title, type, definitionJson, permission, status, params.create_by || 'admin']).stepFinalize();
  return { id: Number(db.selectValue('SELECT last_insert_rowid()') || 0) };
}

export function pageDelete(db, params = {}) {
  db.prepare('DELETE FROM app_page_definition WHERE page_id = ?').bind([Number(params.page_id)]).stepFinalize();
  return { id: Number(params.page_id) };
}
