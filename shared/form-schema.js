export const FIELD_TYPES = Object.freeze([
  'text',
  'textarea',
  'number',
  'email',
  'tel',
  'date',
  'datetime-local',
  'select',
  'multi-select',
  'radio',
  'checkbox',
  'file'
]);

const FIELD_TYPE_SET = new Set(FIELD_TYPES);
const FIELD_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_FIELDS = 100;
const MAX_DEFINITION_BYTES = 128 * 1024;
const MAX_SUBMISSION_BYTES = 256 * 1024;

export const DEFAULT_FORM_SETTINGS = Object.freeze({
  submitText: '提交',
  successMessage: '提交成功',
  columns: 1
});

function byteSize(value) {
  return new TextEncoder().encode(JSON.stringify(value || {})).length;
}

function parseInput(input) {
  if (typeof input === 'string') {
    try { return JSON.parse(input); }
    catch { throw new Error('表单 JSON 格式错误'); }
  }
  return input || {};
}

function normalizeOptions(value, type) {
  if (!['select', 'multi-select', 'radio'].includes(type)) return undefined;
  if (!Array.isArray(value)) throw new Error('下拉选项必须是数组');
  const seen = new Set();
  return value.map((item, index) => {
    const option = item && typeof item === 'object' ? item : {};
    const optionValue = String(option.value ?? '').trim();
    const label = String(option.label ?? optionValue).trim();
    if (!optionValue) throw new Error(`第 ${index + 1} 个选项缺少 value`);
    if (seen.has(optionValue)) throw new Error(`选项 value 重复：${optionValue}`);
    seen.add(optionValue);
    return { value: optionValue, label: label || optionValue };
  });
}

function normalizeField(input, index) {
  const field = input && typeof input === 'object' ? input : {};
  const type = String(field.type || 'text');
  if (!FIELD_TYPE_SET.has(type)) throw new Error(`字段 ${index + 1} 类型不支持：${type}`);
  const name = String(field.name || '').trim();
  const label = String(field.label || name).trim();
  if (!name) throw new Error(`字段 ${index + 1} 缺少 name`);
  if (!FIELD_NAME.test(name)) throw new Error(`字段名不合法：${name}`);
  if (!label) throw new Error(`字段 ${name} 缺少 label`);
  const normalized = {
    name,
    label,
    type,
    required: Boolean(field.required),
    placeholder: String(field.placeholder || ''),
    helpText: String(field.helpText || ''),
    width: Number(field.width) === 2 ? 2 : 1
  };
  for (const key of ['min', 'max']) {
    if (field[key] !== '' && field[key] !== undefined && field[key] !== null) normalized[key] = Number(field[key]);
  }
  for (const key of ['minLength', 'maxLength']) {
    if (field[key] !== '' && field[key] !== undefined && field[key] !== null) normalized[key] = Number(field[key]);
  }
  if (field.pattern !== undefined && field.pattern !== '') normalized.pattern = String(field.pattern);
  if (field.defaultValue !== undefined) normalized.defaultValue = field.defaultValue;
  if (field.visibleIf && typeof field.visibleIf === 'object') normalized.visibleIf = { ...field.visibleIf };
  const options = normalizeOptions(field.options, type);
  if (options) normalized.options = options;
  return normalized;
}

export function createEmptyDefinition() {
  return { fields: [] };
}

export function normalizeDefinition(input) {
  const parsed = parseInput(input);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('表单定义必须是对象');
  const fields = Array.isArray(parsed.fields) ? parsed.fields : [];
  if (fields.length > MAX_FIELDS) throw new Error(`表单字段不能超过 ${MAX_FIELDS} 个`);
  const definition = { fields: fields.map(normalizeField) };
  if (byteSize(definition) > MAX_DEFINITION_BYTES) throw new Error('表单定义 JSON 过大');
  return definition;
}

export function validateDefinition(input, { requireFields = false } = {}) {
  const definition = normalizeDefinition(input);
  const names = new Set();
  for (const field of definition.fields) {
    if (names.has(field.name)) throw new Error(`字段名重复：${field.name}`);
    names.add(field.name);
    if (['select', 'multi-select', 'radio'].includes(field.type) && !field.options?.length) {
      throw new Error(`字段 ${field.label} 至少需要一个选项`);
    }
    if (normalizedNumber(field.min) !== null && normalizedNumber(field.max) !== null && field.min > field.max) {
      throw new Error(`字段 ${field.label} 的 min 不能大于 max`);
    }
    if (field.minLength !== undefined && field.maxLength !== undefined && field.minLength > field.maxLength) {
      throw new Error(`字段 ${field.label} 的最小长度不能大于最大长度`);
    }
    if (field.pattern) {
      try { new RegExp(field.pattern); }
      catch { throw new Error(`字段 ${field.label} 的正则表达式无效`); }
    }
  }
  if (requireFields && !definition.fields.length) throw new Error('至少添加一个字段后才能发布');
  return definition;
}

export function normalizeSettings(input) {
  const parsed = parseInput(input);
  const settings = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  const mapping = settings.fieldMapping && typeof settings.fieldMapping === 'object' ? settings.fieldMapping : {};
  const keyMapping = settings.keyMapping && typeof settings.keyMapping === 'object' ? settings.keyMapping : {};
  return {
    submitText: String(settings.submitText || DEFAULT_FORM_SETTINGS.submitText).slice(0, 40),
    successMessage: String(settings.successMessage || DEFAULT_FORM_SETTINGS.successMessage).slice(0, 200),
    columns: Number(settings.columns) === 2 ? 2 : 1,
    targetTable: settings.targetTable ? String(settings.targetTable) : null,
    submitMode: ['json', 'insert', 'update'].includes(settings.submitMode) ? settings.submitMode : 'json',
    fieldMapping: mapping,
    keyMapping: keyMapping
  };
}

function normalizedNumber(value) {
  if (value === '' || value === undefined || value === null) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function requiredError(label) {
  throw new Error(`${label}为必填项`);
}

function normalizeText(value, field) {
  const text = String(value ?? '').trim();
  if (field.required && !text) requiredError(field.label);
  if (!text) return undefined;
  if (field.minLength !== undefined && text.length < field.minLength) throw new Error(`${field.label}长度不能少于 ${field.minLength}`);
  if (field.maxLength !== undefined && text.length > field.maxLength) throw new Error(`${field.label}长度不能超过 ${field.maxLength}`);
  if (field.pattern && !new RegExp(field.pattern).test(text)) throw new Error(`${field.label}格式不正确`);
  if (field.type === 'email' && !EMAIL.test(text)) throw new Error(`${field.label}邮箱格式不正确`);
  if (['date', 'datetime-local'].includes(field.type) && Number.isNaN(Date.parse(text))) throw new Error(`${field.label}日期格式不正确`);
  return text;
}

export function isFieldVisible(field, values = {}) {
  if (!field?.visibleIf) return true;
  const rule = field.visibleIf;
  const actual = values?.[rule.field];
  const expected = rule.value;
  switch (rule.operator) {
    case '!=': return String(actual ?? '') !== String(expected ?? '');
    case 'in': return Array.isArray(expected) ? expected.map(String).includes(String(actual ?? '')) : String(expected).split(',').includes(String(actual ?? ''));
    case 'not_in': return Array.isArray(expected) ? !expected.map(String).includes(String(actual ?? '')) : !String(expected).split(',').includes(String(actual ?? ''));
    default: return String(actual ?? '') === String(expected ?? '');
  }
}

export function validateSubmission(definitionInput, payload) {
  const definition = validateDefinition(definitionInput);
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('提交数据必须是对象');
  if (byteSize(payload) > MAX_SUBMISSION_BYTES) throw new Error('提交数据超过 256KB');
  const allowed = new Set(definition.fields.map((field) => field.name));
  for (const key of Object.keys(payload)) {
    if (!allowed.has(key)) throw new Error(`提交包含未知字段：${key}`);
  }
  const result = {};
  for (const field of definition.fields) {
    if (!isFieldVisible(field, payload)) continue;
    const raw = payload[field.name];
    if (field.type === 'file') {
      if (field.required && (raw === undefined || raw === null || raw === '')) requiredError(field.label);
      result[field.name] = raw ?? null;
      continue;
    }
    if (field.type === 'checkbox') {
      const checked = raw === true || raw === 'true' || raw === 1 || raw === '1';
      if (field.required && !checked) requiredError(field.label);
      result[field.name] = checked;
      continue;
    }
    if (field.type === 'multi-select') {
      const values = Array.isArray(raw) ? raw.map(String) : raw === undefined || raw === '' ? [] : [String(raw)];
      if (field.required && !values.length) requiredError(field.label);
      const options = new Set(field.options.map((option) => option.value));
      if (values.some((value) => !options.has(value))) throw new Error(`${field.label}包含无效选项`);
      result[field.name] = [...new Set(values)];
      continue;
    }
    if (['select', 'radio'].includes(field.type)) {
      const value = String(raw ?? '').trim();
      if (field.required && !value) requiredError(field.label);
      if (value && !field.options.some((option) => option.value === value)) throw new Error(`${field.label}包含无效选项`);
      result[field.name] = value;
      continue;
    }
    if (field.type === 'number') {
      const value = normalizedNumber(raw);
      if (value === null) {
        if (field.required) requiredError(field.label);
        result[field.name] = null;
        continue;
      }
      if (field.min !== undefined && value < field.min) throw new Error(`${field.label}不能小于 ${field.min}`);
      if (field.max !== undefined && value > field.max) throw new Error(`${field.label}不能大于 ${field.max}`);
      result[field.name] = value;
      continue;
    }
    const value = normalizeText(raw, field);
    result[field.name] = value ?? '';
  }
  return result;
}

export function normalizeSubmission(definition, payload) {
  return validateSubmission(definition, payload);
}
