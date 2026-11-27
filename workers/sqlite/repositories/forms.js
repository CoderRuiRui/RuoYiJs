import { page } from './common.js';
import { validateDefinition, normalizeSettings, validateSubmission } from '../../../shared/form-schema.js';
import { assertIdentifier, quoteIdentifier } from '../../../shared/generator-utils.js';

function hasPermission(db, context, permission) {
  if (!context?.userId) return false;
  const admin = Number(db.selectValue(`SELECT COUNT(*) FROM sys_user_role ur
    JOIN sys_role r ON r.role_id = ur.role_id
    WHERE ur.user_id = ? AND r.role_key = 'admin' AND r.status = '0' AND r.del_flag = '0'`, [context.userId]));
  if (admin) return true;
  return Number(db.selectValue(`SELECT COUNT(*) FROM sys_user_role ur
    JOIN sys_role_menu rm ON rm.role_id = ur.role_id
    JOIN sys_menu m ON m.menu_id = rm.menu_id
    WHERE ur.user_id = ? AND m.perms = ?`, [context.userId, permission])) > 0;
}

function assertPermission(db, context, permission) {
  if (!hasPermission(db, context, permission)) throw new Error('无权执行该表单操作');
}

function parseDefinition(row) {
  if (!row) return null;
  let definition = { fields: [] };
  let settings = {};
  try { definition = JSON.parse(row.definition_json || '{"fields":[]}'); }
  catch { definition = { fields: [] }; }
  try { settings = JSON.parse(row.settings_json || '{}'); }
  catch { settings = {}; }
  return { ...row, definition, settings };
}

function formKey(value) {
  const key = String(value || '').trim();
  if (!/^[A-Za-z0-9_.-]+$/.test(key)) throw new Error('表单 key 只能包含字母、数字、点、横线和下划线');
  return key;
}

function parseMapping(value, label) {
  if (!value) return {};
  const parsed = typeof value === 'string' ? JSON.parse(value) : value;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error(`${label}必须是对象`);
  return parsed;
}

function validateTarget(db, settings) {
  if (!settings.targetTable) {
    if (settings.submitMode !== 'json') throw new Error('绑定物理表时必须选择目标表');
    return null;
  }
  const table = assertIdentifier(settings.targetTable, '目标表');
  const columns = new Set(db.selectObjects(`PRAGMA table_info('${table}')`).map((column) => column.name));
  if (!columns.size) throw new Error('目标表不存在');
  for (const [field, column] of Object.entries(settings.fieldMapping || {})) {
    if (!columns.has(column)) throw new Error(`目标表不存在字段：${column}`);
  }
  for (const [field, column] of Object.entries(settings.keyMapping || {})) {
    if (!columns.has(column)) throw new Error(`目标表不存在主键字段：${column}`);
  }
  return { table, columns };
}

export function formList(db, params = {}, context = {}) {
  assertPermission(db, context, 'tools:form:list');
  const where = `FROM app_form_definition f WHERE f.del_flag = '0'
    AND (? = '' OR f.form_name LIKE ? OR f.form_key LIKE ?)
    AND (? = '' OR f.status = ?)`;
  const binds = [params.keyword || '', `%${params.keyword || ''}%`, `%${params.keyword || ''}%`, params.status || '', params.status || ''];
  return page(db,
    `SELECT f.*, (SELECT COUNT(*) FROM app_form_submission s WHERE s.form_id = f.form_id) AS submission_count ${where}
      ORDER BY f.form_id DESC`,
    `SELECT COUNT(*) ${where}`,
    binds,
    params
  );
}

export function formDetail(db, params = {}, context = {}) {
  assertPermission(db, context, 'tools:form:list');
  const row = db.selectObjects('SELECT * FROM app_form_definition WHERE form_id = ? AND del_flag = ?', [Number(params.formId), '0'])[0] || null;
  return parseDefinition(row);
}

export function formPublishedList(db, params = {}, context = {}) {
  assertPermission(db, context, 'tools:form:submit');
  const where = `FROM app_form_definition f WHERE f.del_flag = '0' AND f.status = '0' AND f.published_version IS NOT NULL
    AND (? = '' OR f.form_name LIKE ? OR f.form_key LIKE ?)`;
  const binds = [params.keyword || '', `%${params.keyword || ''}%`, `%${params.keyword || ''}%`];
  return page(db,
    `SELECT f.form_id, f.form_name, f.form_key, f.description, f.published_version, f.published_at, f.update_time ${where}
      ORDER BY f.published_at DESC, f.form_id DESC`,
    `SELECT COUNT(*) ${where}`,
    binds,
    params
  );
}

export function formPublished(db, params = {}, context = {}) {
  assertPermission(db, context, 'tools:form:submit');
  const key = formKey(params.formKey);
  const row = db.selectObjects(`SELECT * FROM app_form_definition
    WHERE form_key = ? AND del_flag = '0' AND status = '0' AND published_version IS NOT NULL`, [key])[0] || null;
  return parseDefinition(row);
}

export function formVersionList(db, params = {}, context = {}) {
  assertPermission(db, context, 'tools:form:build');
  return page(db,
    'SELECT * FROM app_form_version WHERE form_id = ? ORDER BY version_no DESC',
    'SELECT COUNT(*) FROM app_form_version WHERE form_id = ?',
    [Number(params.formId)],
    params
  );
}

function insertVersion(db, formId, versionNo, definitionJson, settingsJson, operator) {
  db.prepare(`INSERT INTO app_form_version(form_id, version_no, definition_json, settings_json, created_by)
    VALUES (?, ?, ?, ?, ?)`)
    .bind([formId, versionNo, definitionJson, settingsJson, operator]).stepFinalize();
}

export function formSave(db, params = {}) {
  assertPermission(db, params.context, 'tools:form:build');
  const id = Number(params.form_id) || 0;
  const name = String(params.form_name || '').trim();
  if (!name) throw new Error('表单名称不能为空');
  const key = formKey(params.form_key);
  const definition = validateDefinition(params.definition_json ?? params.definition);
  const baseSettings = normalizeSettings(params.settings_json ?? params.settings);
  const settings = {
    ...baseSettings,
    targetTable: params.target_table || baseSettings.targetTable,
    submitMode: params.submit_mode || baseSettings.submitMode,
    fieldMapping: params.field_mapping_json ? parseMapping(params.field_mapping_json, '字段映射') : baseSettings.fieldMapping,
    keyMapping: params.target_key_mapping_json ? parseMapping(params.target_key_mapping_json, '主键映射') : baseSettings.keyMapping
  };
  validateTarget(db, settings);
  const definitionJson = JSON.stringify(definition);
  const settingsJson = JSON.stringify(settings);
  const operator = params.operator || params.context?.operator || 'admin';
  let formId = id;
  let versionNo = 1;
  if (id) {
    const current = db.selectObjects('SELECT definition_version FROM app_form_definition WHERE form_id = ? AND del_flag = ?', [id, '0'])[0];
    if (!current) throw new Error('表单不存在');
    versionNo = Number(current.definition_version) + 1;
    db.prepare(`UPDATE app_form_definition
      SET form_name = ?, form_key = ?, description = ?, definition_json = ?, settings_json = ?,
          target_table = ?, field_mapping_json = ?, target_key_mapping_json = ?, submit_mode = ?,
          definition_version = ?, update_by = ?, update_time = CURRENT_TIMESTAMP
      WHERE form_id = ?`)
      .bind([name, key, String(params.description || ''), definitionJson, settingsJson, settings.targetTable, JSON.stringify(settings.fieldMapping), JSON.stringify(settings.keyMapping), settings.submitMode, versionNo, operator, id]).stepFinalize();
  } else {
    db.prepare(`INSERT INTO app_form_definition(form_name, form_key, description, definition_json, settings_json, target_table, field_mapping_json, target_key_mapping_json, submit_mode, definition_version, status, create_by, create_time)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, '1', ?, CURRENT_TIMESTAMP)`)
      .bind([name, key, String(params.description || ''), definitionJson, settingsJson, settings.targetTable, JSON.stringify(settings.fieldMapping), JSON.stringify(settings.keyMapping), settings.submitMode, operator]).stepFinalize();
    formId = Number(db.selectValue('SELECT last_insert_rowid()') || 0);
  }
  insertVersion(db, formId, versionNo, definitionJson, settingsJson, operator);
  return { id: formId, version: versionNo };
}

export function formPublish(db, params = {}) {
  assertPermission(db, params.context, 'tools:form:build');
  const id = Number(params.form_id);
  const row = db.selectObjects('SELECT * FROM app_form_definition WHERE form_id = ? AND del_flag = ?', [id, '0'])[0];
  if (!row) throw new Error('表单不存在');
  validateDefinition(row.definition_json, { requireFields: true });
  db.prepare(`UPDATE app_form_definition
    SET status = '0', published_version = definition_version, published_at = CURRENT_TIMESTAMP,
        update_by = ?, update_time = CURRENT_TIMESTAMP
    WHERE form_id = ?`)
    .bind([params.operator || params.context?.operator || 'admin', id]).stepFinalize();
  return { id, publishedVersion: row.definition_version };
}

export function formUnpublish(db, params = {}) {
  assertPermission(db, params.context, 'tools:form:build');
  const id = Number(params.form_id);
  db.prepare(`UPDATE app_form_definition
    SET status = '1', update_by = ?, update_time = CURRENT_TIMESTAMP
    WHERE form_id = ? AND del_flag = '0'`)
    .bind([params.operator || params.context?.operator || 'admin', id]).stepFinalize();
  return { id };
}

export function formRestoreVersion(db, params = {}) {
  assertPermission(db, params.context, 'tools:form:build');
  const formId = Number(params.form_id);
  const versionId = Number(params.version_id);
  const version = db.selectObjects('SELECT * FROM app_form_version WHERE version_id = ? AND form_id = ?', [versionId, formId])[0];
  if (!version) throw new Error('版本不存在');
  const definition = validateDefinition(version.definition_json);
  const settings = normalizeSettings(version.settings_json);
  const current = db.selectObjects('SELECT definition_version FROM app_form_definition WHERE form_id = ? AND del_flag = ?', [formId, '0'])[0];
  if (!current) throw new Error('表单不存在');
  const versionNo = Number(current.definition_version) + 1;
  const definitionJson = JSON.stringify(definition);
  const settingsJson = JSON.stringify(settings);
  const operator = params.operator || params.context?.operator || 'admin';
  db.prepare(`UPDATE app_form_definition
    SET definition_json = ?, settings_json = ?, target_table = ?, field_mapping_json = ?, target_key_mapping_json = ?, submit_mode = ?,
        definition_version = ?, status = '1', update_by = ?, update_time = CURRENT_TIMESTAMP
    WHERE form_id = ?`)
    .bind([definitionJson, settingsJson, settings.targetTable, JSON.stringify(settings.fieldMapping), JSON.stringify(settings.keyMapping), settings.submitMode, versionNo, operator, formId]).stepFinalize();
  insertVersion(db, formId, versionNo, definitionJson, settingsJson, operator);
  return { id: formId, version: versionNo };
}

export function formDelete(db, params = {}) {
  assertPermission(db, params.context, 'tools:form:build');
  const id = Number(params.form_id);
  db.prepare(`UPDATE app_form_definition
    SET del_flag = '2', status = '1', update_by = ?, update_time = CURRENT_TIMESTAMP
    WHERE form_id = ? AND del_flag = '0'`)
    .bind([params.operator || params.context?.operator || 'admin', id]).stepFinalize();
  return { id };
}

export function formSubmit(db, params = {}) {
  assertPermission(db, params.context, 'tools:form:submit');
  const key = params.form_key ? formKey(params.form_key) : '';
  const row = key
    ? db.selectObjects(`SELECT * FROM app_form_definition WHERE form_key = ? AND del_flag = '0' AND status = '0'`, [key])[0]
    : db.selectObjects(`SELECT * FROM app_form_definition WHERE form_id = ? AND del_flag = '0' AND status = '0'`, [Number(params.form_id)])[0];
  if (!row) throw new Error('表单未发布或不存在');
  const definition = validateDefinition(row.definition_json);
  const settings = normalizeSettings(row.settings_json);
  const payload = { ...(params.payload || {}) };
  const attachmentIds = [];
  for (const field of definition.fields.filter((item) => item.type === 'file')) {
    const raw = payload[field.name];
    if (!raw) continue;
    if (typeof raw === 'string' || typeof raw === 'number') continue;
    const bytes = raw.bytes instanceof Uint8Array ? raw.bytes : new Uint8Array(raw.bytes || []);
    if (!bytes.length) throw new Error(`${field.label}文件为空`);
    if (bytes.length > 5 * 1024 * 1024) throw new Error(`${field.label}不能超过 5MB`);
    const mime = String(raw.mimeType || raw.type || 'application/octet-stream');
    if (mime.startsWith('image/')) throw new Error(`${field.label}不支持图片上传`);
    db.prepare(`INSERT INTO app_form_attachment(form_id, field_name, file_name, mime_type, size_bytes, sha256, opfs_path, data)
      VALUES (?, ?, ?, ?, ?, ?, '', ?)`)
      .bind([row.form_id, field.name, String(raw.fileName || raw.name || 'attachment'), mime, bytes.length, String(raw.sha256 || ''), bytes]).stepFinalize();
    const attachmentId = Number(db.selectValue('SELECT last_insert_rowid()') || 0);
    attachmentIds.push(attachmentId);
    payload[field.name] = attachmentId;
  }
  const normalizedPayload = validateSubmission(definition, payload);
  let targetKey = {};
  if (settings.submitMode !== 'json') {
    const target = validateTarget(db, settings);
    const mappings = Object.entries(settings.fieldMapping || {});
    if (!mappings.length) throw new Error('物理表提交至少需要一个字段映射');
    if (settings.submitMode === 'insert') {
      db.prepare(`INSERT INTO ${quoteIdentifier(target.table)} (${mappings.map(([, column]) => quoteIdentifier(column)).join(', ')}) VALUES (${mappings.map(() => '?').join(', ')})`)
        .bind(mappings.map(([field]) => normalizedPayload[field] ?? null)).stepFinalize();
      const insertedId = Number(db.selectValue('SELECT last_insert_rowid()') || 0);
      const keyMappings = Object.entries(settings.keyMapping || {});
      if (keyMappings.length === 1) targetKey = { [keyMappings[0][0]]: insertedId };
    } else {
      const keyMappings = Object.entries(settings.keyMapping || {});
      if (!keyMappings.length) throw new Error('更新物理表时必须配置主键映射');
      const updateMappings = mappings.filter(([field]) => !keyMappings.some(([keyField]) => keyField === field));
      if (!updateMappings.length) throw new Error('没有可更新字段');
      db.prepare(`UPDATE ${quoteIdentifier(target.table)} SET ${updateMappings.map(([, column]) => `${quoteIdentifier(column)} = ?`).join(', ')} WHERE ${keyMappings.map(([, column]) => `${quoteIdentifier(column)} = ?`).join(' AND ')}`)
        .bind([...updateMappings.map(([field]) => normalizedPayload[field] ?? null), ...keyMappings.map(([field]) => normalizedPayload[field])]).stepFinalize();
      targetKey = Object.fromEntries(keyMappings.map(([field]) => [field, normalizedPayload[field]]));
    }
  }
  const submittedBy = Number(params.context?.userId) || 0;
  if (!submittedBy) throw new Error('缺少当前用户');
  db.prepare(`INSERT INTO app_form_submission(form_id, form_key, form_version, payload_json, submitted_by, submitted_name, target_key_json)
    VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .bind([row.form_id, row.form_key, row.published_version, JSON.stringify(normalizedPayload), submittedBy, params.context?.userName || params.context?.loginName || '', JSON.stringify(targetKey)]).stepFinalize();
  const submissionId = Number(db.selectValue('SELECT last_insert_rowid()') || 0);
  for (const attachmentId of attachmentIds) {
    db.prepare('UPDATE app_form_attachment SET submission_id = ? WHERE attachment_id = ?').bind([submissionId, attachmentId]).stepFinalize();
  }
  return { submissionId, targetKey };
}

export function formSubmissionList(db, params = {}, context = {}) {
  assertPermission(db, context, 'tools:form:submission');
  const where = `FROM app_form_submission s
    JOIN app_form_definition f ON f.form_id = s.form_id
    JOIN sys_user u ON u.user_id = s.submitted_by
    WHERE (? = 0 OR s.form_id = ?)
      AND (? = 0 OR s.submitted_by = ?)
      AND (? = '' OR s.create_time >= ?)
      AND (? = '' OR s.create_time <= ?)`;
  const binds = [
    Number(params.formId) || 0, Number(params.formId) || 0,
    Number(params.submittedBy) || 0, Number(params.submittedBy) || 0,
    params.startDate || '', params.startDate ? `${params.startDate} 00:00:00` : '',
    params.endDate || '', params.endDate ? `${params.endDate} 23:59:59` : ''
  ];
  return page(db,
    `SELECT s.submission_id, s.form_id, s.form_key, s.form_version, s.submitted_by, s.submitted_name, s.create_time,
      f.form_name, u.login_name ${where}
      ORDER BY s.create_time DESC, s.submission_id DESC`,
    `SELECT COUNT(*) ${where}`,
    binds,
    params
  );
}

export function formSubmissionDetail(db, params = {}, context = {}) {
  assertPermission(db, context, 'tools:form:submission');
  const row = db.selectObjects(`SELECT s.*, f.form_name, f.definition_json, u.login_name
    FROM app_form_submission s
    JOIN app_form_definition f ON f.form_id = s.form_id
    JOIN sys_user u ON u.user_id = s.submitted_by
    WHERE s.submission_id = ?`, [Number(params.submissionId)])[0] || null;
  if (!row) return null;
  let payload = {};
  try { payload = JSON.parse(row.payload_json || '{}'); }
  catch { payload = {}; }
  return { ...row, payload };
}

export function formAttachmentList(db, params = {}, context = {}) {
  assertPermission(db, context, 'tools:form:submission');
  return { rows: db.selectObjects(`SELECT attachment_id, submission_id, form_id, field_name, file_name, mime_type, size_bytes, sha256, create_time
    FROM app_form_attachment WHERE submission_id = ? ORDER BY attachment_id`, [Number(params.submissionId)]) };
}

export function formAttachmentData(db, params = {}, context = {}) {
  assertPermission(db, context, 'tools:form:submission');
  return db.selectObjects('SELECT file_name, mime_type, data FROM app_form_attachment WHERE attachment_id = ?', [Number(params.attachmentId)])[0] || null;
}
