const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function assertIdentifier(value, label = '标识符') {
  const name = String(value || '');
  if (!IDENTIFIER.test(name)) throw new Error(`${label}不合法：${name}`);
  return name;
}

export function quoteIdentifier(value) {
  return `"${assertIdentifier(value).replaceAll('"', '""')}"`;
}

export function normalizeColumns(input) {
  if (!Array.isArray(input) || !input.length) throw new Error('表没有可用列');
  const names = new Set();
  return input.map((column) => {
    const name = assertIdentifier(column.name, '列名');
    if (names.has(name)) throw new Error(`列名重复：${name}`);
    names.add(name);
    return {
      ...column,
      name,
      type: String(column.type || 'TEXT').toUpperCase(),
      pk: Number(column.pk) || 0,
      notnull: Number(column.notnull) || 0,
      defaultValue: column.dflt_value ?? column.defaultValue ?? null
    };
  });
}

export function primaryKeys(columns) {
  return columns.filter((column) => column.pk > 0).sort((a, b) => a.pk - b.pk).map((column) => column.name);
}

export function mapFieldType(column) {
  const type = String(column.type || '').toUpperCase();
  const name = column.name.toLowerCase();
  if (type.includes('BOOL')) return 'checkbox';
  if (type.includes('INT') || type.includes('REAL') || type.includes('NUM') || type.includes('DEC')) return 'number';
  if (type.includes('DATETIME') || type.includes('TIMESTAMP')) return 'datetime-local';
  if (type === 'DATE') return 'date';
  if (name.includes('email')) return 'email';
  if (name.includes('phone') || name.includes('mobile')) return 'tel';
  if (type.includes('TEXT') && !column.pk) return 'text';
  return 'text';
}

export function pascalCase(value) {
  return String(value || '')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('') || 'Generated';
}

export function camelCase(value) {
  const pascal = pascalCase(value);
  return pascal.charAt(0).toLowerCase() + pascal.slice(1);
}

export function safeJson(value) {
  return JSON.stringify(value ?? null);
}
