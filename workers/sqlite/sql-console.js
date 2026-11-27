const readKeywords = new Set(['SELECT', 'WITH', 'EXPLAIN', 'PRAGMA']);
const writeKeywords = new Set(['INSERT', 'UPDATE', 'DELETE']);

export function classifySql(sql) {
  const keyword = String(sql || '').trim().split(/\s+/, 1)[0]?.toUpperCase() || '';
  if (readKeywords.has(keyword)) return 'read';
  return 'write';
}

export function requiresConfirmation(sql) {
  return classifySql(sql) === 'write';
}

function splitSqlStatements(sql) {
  const statements = [];
  let current = '';
  let quote = '';
  let lineComment = false;
  let blockComment = false;
  for (let index = 0; index < sql.length; index += 1) {
    const char = sql[index];
    const next = sql[index + 1];
    if (lineComment) {
      current += char;
      if (char === '\n') lineComment = false;
      continue;
    }
    if (blockComment) {
      current += char;
      if (char === '*' && next === '/') { current += '/'; index += 1; blockComment = false; }
      continue;
    }
    if (quote) {
      current += char;
      if (char === quote) {
        if (next === quote) { current += next; index += 1; }
        else quote = '';
      }
      continue;
    }
    if (char === '-' && next === '-') { current += '--'; index += 1; lineComment = true; continue; }
    if (char === '/' && next === '*') { current += '/*'; index += 1; blockComment = true; continue; }
    if (char === "'" || char === '"' || char === '`' || char === '[') { quote = char === '[' ? ']' : char; current += char; continue; }
    if (char === ';') { if (current.trim()) statements.push(current.trim()); current = ''; continue; }
    current += char;
  }
  if (current.trim()) statements.push(current.trim());
  return statements;
}

export function assertSqlAllowed(sql, mode = 'read') {
  const statements = splitSqlStatements(String(sql || ''));
  if (!statements.length) throw new Error('SQL 不能为空');
  for (const statement of statements) {
    const keyword = statement.split(/\s+/, 1)[0].toUpperCase();
    if (keyword === 'PRAGMA' && /^PRAGMA\s+[\w.]+\s*=/i.test(statement)) {
      throw new Error('PRAGMA 写入已禁用');
    }
    if (mode === 'read' && keyword === 'WITH' && /\b(INSERT|UPDATE|DELETE|REPLACE)\b/i.test(statement)) {
      throw new Error('只读模式不允许 WITH 中的写操作');
    }
    if (mode === 'write') {
      if (!readKeywords.has(keyword) && !writeKeywords.has(keyword)) {
        throw new Error(`高风险语句已禁用: ${keyword || 'UNKNOWN'}`);
      }
    } else if (!readKeywords.has(keyword)) {
      throw new Error('只读模式只能执行 SELECT、WITH、EXPLAIN 或 PRAGMA');
    }
  }
  return true;
}
