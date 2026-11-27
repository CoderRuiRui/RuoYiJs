import { assertIdentifier, normalizeColumns, primaryKeys, mapFieldType, pascalCase, camelCase, quoteIdentifier, safeJson } from '../../../shared/generator-utils.js';

function jsDefault(column) {
  const value = column.defaultValue;
  if (value === null || value === undefined || value === '') return undefined;
  const text = String(value).trim();
  if (/^NULL$/i.test(text)) return null;
  const quoted = text.match(/^'(.*)'$/s);
  if (quoted) return quoted[1].replaceAll("''", "'");
  if (/^-?\d+(\.\d+)?$/.test(text)) return Number(text);
  return undefined;
}

function normalizeModuleDir(value, business) {
  const dir = String(value || `src/features/generated/${business}`).replaceAll('\\', '/').replace(/^\.\//, '').replace(/\/$/, '');
  if (!dir.startsWith('src/') || dir.split('/').includes('..')) throw new Error('模块目录必须位于 src/ 下');
  return dir;
}

function relativeImport(fromFile, toFile) {
  const fromParts = fromFile.split('/').slice(0, -1);
  const toParts = toFile.split('/');
  let index = 0;
  while (index < fromParts.length && index < toParts.length && fromParts[index] === toParts[index]) index += 1;
  const parts = [...fromParts.slice(index).map(() => '..'), ...toParts.slice(index)];
  const relative = parts.join('/');
  return relative.startsWith('.') ? relative : `./${relative}`;
}

function generatedPage(table, columns, config) {
  const business = assertIdentifier(config.business_name, '业务名');
  const name = camelCase(business);
  const functionName = `render${pascalCase(business)}Page`;
  const routeKey = String(config.route_key || `generated/${camelCase(business)}`);
  const permission = String(config.permission || `generated:${camelCase(business)}:list`);
  const title = String(config.page_title || config.function_name || table);
  const moduleDir = normalizeModuleDir(config.module_dir, business);
  const pagePath = `${moduleDir}/${name}-page.js`;
  const keys = primaryKeys(columns);
  const autoPk = keys.length === 1 && columns.find((column) => column.name === keys[0])?.type.includes('INT');
  const insertColumns = autoPk ? columns.filter((column) => column.name !== keys[0]) : columns;
  const editableColumns = columns.filter((column) => !autoPk || column.name !== keys[0]);
  const filterColumns = columns.filter((column) => !keys.includes(column.name) && !mapFieldType(column).includes('number')).slice(0, 3);
  const displayColumns = columns.slice(0, 6);
  const fields = editableColumns.map((column) => {
    const field = {
      name: column.name,
      label: column.name,
      type: mapFieldType(column),
      required: Boolean(column.notnull)
    };
    const value = jsDefault(column);
    if (value !== undefined) field.value = value;
    return field;
  });
  const columnMeta = columns.map((column) => ({ name: column.name, type: mapFieldType(column), notnull: Boolean(column.notnull) }));
  const filterMeta = filterColumns.map((column, index) => ({ key: `filter_${index}`, column: column.name }));
  const canWrite = insertColumns.length > 0;
  const canCrud = keys.length > 0;

  return `import { createDataTable, escapeHtml } from '${relativeImport(pagePath, 'src/ui/table.js')}';
import { createForm, getFormValues } from '${relativeImport(pagePath, 'src/ui/form.js')}';
import { openModal, confirmDialog } from '${relativeImport(pagePath, 'src/ui/modal.js')}';
import { toast } from '${relativeImport(pagePath, 'src/ui/toast.js')}';
import { pageHeading } from '${relativeImport(pagePath, 'src/features/shared/page-kit.js')}';
import './${camelCase(business)}-page.css';

const TABLE = ${safeJson(table)};
const PK = ${safeJson(keys)};
const COLUMNS = ${safeJson(columns.map((column) => column.name))};
const FILTERS = ${safeJson(filterMeta)};
const COLUMN_META = ${safeJson(columnMeta)};
const AUTO_PK = ${autoPk ? 'true' : 'false'};
const CAN_CRUD = ${canCrud ? 'true' : 'false'};
const CAN_WRITE = ${canWrite ? 'true' : 'false'};
const PAGE_TITLE = ${safeJson(title)};
const ROUTE_KEY = ${safeJson(routeKey)};
const PERMISSION = ${safeJson(permission)};

function q(name) {
  return '"' + String(name).replaceAll('"', '""') + '"';
}

function normalizeValue(value, column) {
  if (column.type === 'checkbox') return value ? 1 : 0;
  if (value === '' && !column.notnull) return null;
  return value;
}

function whereParts(values) {
  const clauses = [];
  const binds = [];
  for (const filter of FILTERS) {
    const value = String(values[filter.key] || '').trim();
    if (!value) continue;
    clauses.push(q(filter.column) + ' LIKE ?');
    binds.push('%' + value + '%');
  }
  return { sql: clauses.length ? ' WHERE ' + clauses.join(' AND ') : '', binds };
}

function orderSql() {
  if (!PK.length) return ' ORDER BY rowid DESC';
  return ' ORDER BY ' + PK.map(q).join(', ') + ' DESC';
}

function keyWhere(row) {
  return PK.map((key) => q(key) + ' = ?').join(' AND ');
}

export async function ${functionName}({ client }) {
  const page = document.createElement('div');
  page.className = 'page-stack generated-page';
  page.append(pageHeading(escapeHtml(PAGE_TITLE), '自动生成的静态 CRUD 模块 · ' + escapeHtml(TABLE)));
  if (!CAN_CRUD) {
    const notice = document.createElement('section');
    notice.className = 'panel error-panel';
    const heading = document.createElement('h2');
    heading.textContent = '当前表没有主键';
    const text = document.createElement('p');
    text.textContent = '已降级为列表和新增；编辑、删除需要主键支持。';
    notice.append(heading, text);
    page.append(notice);
  }

  let table;
  async function queryExecutor(params) {
    const pageNo = Math.max(1, Number(params.page) || 1);
    const pageSize = Math.max(1, Number(params.pageSize) || 20);
    const where = whereParts(params);
    const count = await client.runSql({
      sql: 'SELECT COUNT(*) AS total FROM ' + q(TABLE) + where.sql,
      mode: 'read',
      params: where.binds
    });
    const result = await client.runSql({
      sql: 'SELECT ' + COLUMNS.map(q).join(', ') + ' FROM ' + q(TABLE) + where.sql + orderSql() + ' LIMIT ? OFFSET ?',
      mode: 'read',
      params: [...where.binds, pageSize, (pageNo - 1) * pageSize]
    });
    return { rows: result.rows, total: Number(count.rows[0]?.total || 0), page: pageNo, pageSize };
  }

  async function openEditor(row = null) {
    const form = createForm({
      values: row || {},
      columns: 2,
      fields: ${safeJson(fields)}
    });
    openModal({
      title: (row ? '编辑' : '新增') + PAGE_TITLE,
      content: form,
      width: 720,
      onSubmit: async () => {
        const data = getFormValues(form);
        if (row && CAN_CRUD) {
          const updateColumns = COLUMNS.filter((name) => !PK.includes(name));
          if (!updateColumns.length) throw new Error('没有可更新字段');
          const values = updateColumns.map((name) => normalizeValue(data[name], COLUMN_META.find((column) => column.name === name)));
          await client.runSql({
            sql: 'UPDATE ' + q(TABLE) + ' SET ' + updateColumns.map((name) => q(name) + ' = ?').join(', ') + ' WHERE ' + keyWhere(row),
            mode: 'write',
            params: [...values, ...PK.map((name) => row[name])]
          });
        } else {
          const names = AUTO_PK ? COLUMNS.filter((name) => name !== PK[0]) : COLUMNS;
          if (!names.length) throw new Error('没有可插入字段');
          const values = names.map((name) => normalizeValue(data[name], COLUMN_META.find((column) => column.name === name)));
          await client.runSql({
            sql: 'INSERT INTO ' + q(TABLE) + ' (' + names.map(q).join(', ') + ') VALUES (' + names.map(() => '?').join(', ') + ')',
            mode: 'write',
            params: values
          });
        }
        toast('保存成功', 'success');
        table.refresh();
      }
    });
  }

  async function remove(row) {
    if (!(await confirmDialog('确定删除这条记录？'))) return;
    await client.runSql({
      sql: 'DELETE FROM ' + q(TABLE) + ' WHERE ' + keyWhere(row),
      mode: 'write',
      params: PK.map((name) => row[name])
    });
    toast('删除成功', 'success');
    table.refresh();
  }

  table = createDataTable({
    title: PAGE_TITLE,
    client,
    queryExecutor,
    pageSize: 20,
    columns: ${safeJson(displayColumns.map((column) => ({ key: column.name, label: column.name })))},
    filters: ${safeJson(filterColumns.map((column, index) => ({ key: `filter_${index}`, label: column.name, placeholder: column.name })))},
    actions: CAN_WRITE ? [{ label: '新增', icon: 'plus', primary: true, onClick: () => openEditor() }] : [],
    rowActions: CAN_CRUD ? [
      { key: 'edit', label: '编辑', onClick: ({ row }) => openEditor(row) },
      { key: 'delete', label: '删除', danger: true, onClick: ({ row }) => remove(row) }
    ] : []
  });
  page.append(table.element);
  return page;
}
`;
}

function generatedCss(business) {
  const name = camelCase(business);
  return `.${name}-page { display: grid; gap: 12px; }
.${name}-page .table-wrap { overflow-x: auto; }
`;
}

function generatedSql(table, columns) {
  const keys = primaryKeys(columns);
  const names = columns.map((column) => quoteIdentifier(column.name));
  const where = keys.length ? ' WHERE ' + keys.map((key) => `${quoteIdentifier(key)} = ?`).join(' AND ') : '';
  const updateNames = columns.filter((column) => !keys.includes(column.name)).map((column) => quoteIdentifier(column.name));
  return `-- ${table}
SELECT ${names.join(', ')}
FROM ${quoteIdentifier(table)}
ORDER BY ${keys.length ? keys.map(quoteIdentifier).join(', ') : 'rowid'} DESC
LIMIT ? OFFSET ?;

SELECT ${names.join(', ')}
FROM ${quoteIdentifier(table)}${where}
LIMIT 1;

INSERT INTO ${quoteIdentifier(table)} (${names.join(', ')})
VALUES (${names.map(() => '?').join(', ')});

UPDATE ${quoteIdentifier(table)}
SET ${updateNames.map((name) => `${name} = ?`).join(', ')}${where};

DELETE FROM ${quoteIdentifier(table)}${where};
`;
}

function generatedReadme(table, business, config, keys) {
  const route = config.route_key || `generated/${camelCase(business)}`;
  const permission = config.permission || `generated:${camelCase(business)}:list`;
  return `# ${table} CRUD 模块

本模块由 RuoYi 静态代码生成器生成，直接使用 window.__ruoyi.client.runSql 和参数化 SQL。

## 安装

1. 将 pages/${camelCase(business)}-page.js 和 pages/${camelCase(business)}-page.css 复制到 ${normalizeModuleDir(config.module_dir, business)}/。
2. 打开 src/features/registry.js，加入 registry-snippet.js 中的导入和路由。
3. 如需侧栏入口，在菜单管理中新增路由 #/${route}，权限 ${permission}。
4. 运行 npm run check。

## 路由

- route: ${route}
- permission: ${permission}
- primary keys: ${keys.length ? keys.join(', ') : 'none'}

## 说明

- 列表、筛选、分页、新增、编辑、删除均由生成页面完成。
- 所有值使用 ? 参数绑定。
- 表名和列名在生成时经过标识符校验。
- 没有主键时只生成列表和新增。
`;
}

function registrySnippet(business, config) {
  const name = camelCase(business);
  const functionName = `render${pascalCase(business)}Page`;
  const route = config.route_key || `generated/${name}`;
  const moduleDir = normalizeModuleDir(config.module_dir, business);
  const importPath = relativeImport('src/features/registry.js', `${moduleDir}/${name}-page.js`);
  return `import { ${functionName} } from '${importPath}';

// 加入 pageRegistry
'${route}': ${functionName}

// 加入 routePermissions
'${route}': '${config.permission || `generated:${name}:list`}'

// 加入 routeTitles
'${route}': '${config.page_title || config.function_name || business}'
`;
}

export function generate(table, columnsInput, config = {}) {
  const tableName = assertIdentifier(table, '表名');
  const columns = normalizeColumns(columnsInput);
  const business = assertIdentifier(config.business_name || tableName.replace(/^sys_/, '').replace(/^app_/, ''), '业务名');
  const keys = primaryKeys(columns);
  const name = camelCase(business);
  const js = generatedPage(tableName, columns, { ...config, business_name: business });
  const css = generatedCss(business);
  const sql = generatedSql(tableName, columns);
  const readme = generatedReadme(tableName, business, config, keys);
  const registry = registrySnippet(business, config);
  const manifest = JSON.stringify({
    generator: 'ruoyi-static-admin',
    generatedAt: new Date().toISOString(),
    table: tableName,
    businessName: business,
    routeKey: config.route_key || `generated/${name}`,
    permission: config.permission || `generated:${name}:list`,
    moduleDir: normalizeModuleDir(config.module_dir, business),
    primaryKeys: keys,
    fullCrud: keys.length > 0,
    files: [
      'manifest.json',
      'README.md',
      'registry-snippet.js',
      `pages/${name}-page.js`,
      `pages/${name}-page.css`,
      `sql/${name}-crud.sql`
    ]
  }, null, 2);
  const files = {
    'manifest.json': manifest,
    'README.md': readme,
    'registry-snippet.js': registry,
    [`pages/${name}-page.js`]: js,
    [`pages/${name}-page.css`]: css,
    [`sql/${name}-crud.sql`]: sql
  };
  return {
    files,
    html: `<section class="panel"><h2>${tableName}</h2><div id="${name}-table"></div></section>`,
    js,
    css,
    sql,
    readme,
    registry,
    manifest,
    meta: { table: tableName, businessName: business, primaryKeys: keys, fullCrud: keys.length > 0, fileCount: Object.keys(files).length }
  };
}
