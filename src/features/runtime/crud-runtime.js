import { createDataTable, escapeHtml } from '../../ui/table.js';
import { createForm, getFormValues } from '../../ui/form.js';
import { openModal, confirmDialog } from '../../ui/modal.js';
import { toast } from '../../ui/toast.js';
import { pageHeading } from '../shared/page-kit.js';
import { assertIdentifier, quoteIdentifier, mapFieldType } from '../../../shared/generator-utils.js';

function normalizeColumns(input = []) {
  return input.map((item) => typeof item === 'string' ? { name: item, label: item } : { name: item.name, label: item.label || item.name });
}

function normalizeFields(input = [], columns = []) {
  if (Array.isArray(input) && input.length) return input;
  return columns.map((column) => ({ name: column.name, label: column.label, type: mapFieldType(column) }));
}

export function renderCrudPage({ client, definition = {} }) {
  const table = assertIdentifier(definition.table, '数据表');
  const columns = normalizeColumns(definition.columns);
  if (!columns.length) throw new Error('动态页面至少需要一列');
  const keys = (definition.primaryKeys || []).map(assertIdentifier);
  const fields = normalizeFields(definition.fields, columns);
  const filterColumns = (definition.filters || columns.slice(0, 3)).map(assertIdentifier);
  const title = String(definition.title || table);
  const page = document.createElement('div');
  page.className = 'page-stack';
  page.append(pageHeading(escapeHtml(title), `动态 CRUD 页面 · ${escapeHtml(table)}`));
  let tableComponent;

  function whereParts(values) {
    const clauses = [];
    const binds = [];
    for (const [index, column] of filterColumns.entries()) {
      const value = String(values[`filter_${index}`] || '').trim();
      if (!value) continue;
      clauses.push(`${quoteIdentifier(column)} LIKE ?`);
      binds.push(`%${value}%`);
    }
    return { sql: clauses.length ? ` WHERE ${clauses.join(' AND ')}` : '', binds };
  }

  async function queryExecutor(params) {
    const pageNo = Math.max(1, Number(params.page) || 1);
    const pageSize = Math.max(1, Number(params.pageSize) || 20);
    const where = whereParts(params);
    const count = await client.runSql({ sql: `SELECT COUNT(*) AS total FROM ${quoteIdentifier(table)}${where.sql}`, mode: 'read', params: where.binds });
    const order = keys.length ? keys.map(quoteIdentifier).join(', ') : 'rowid';
    const result = await client.runSql({
      sql: `SELECT ${columns.map((column) => quoteIdentifier(column.name)).join(', ')} FROM ${quoteIdentifier(table)}${where.sql} ORDER BY ${order} DESC LIMIT ? OFFSET ?`,
      mode: 'read',
      params: [...where.binds, pageSize, (pageNo - 1) * pageSize]
    });
    return { rows: result.rows, total: Number(count.rows[0]?.total || 0), page: pageNo, pageSize };
  }

  async function openEditor(row = null) {
    const form = createForm({ values: row || {}, columns: 2, fields });
    openModal({ title: `${row ? '编辑' : '新增'}${title}`, content: form, width: 720, onSubmit: async () => {
      const data = getFormValues(form);
      if (row && keys.length) {
        const updateColumns = columns.map((column) => column.name).filter((name) => !keys.includes(name));
        if (!updateColumns.length) throw new Error('没有可更新字段');
        await client.runSql({
          sql: `UPDATE ${quoteIdentifier(table)} SET ${updateColumns.map((name) => `${quoteIdentifier(name)} = ?`).join(', ')} WHERE ${keys.map((key) => `${quoteIdentifier(key)} = ?`).join(' AND ')}`,
          mode: 'write',
          params: [...updateColumns.map((name) => data[name]), ...keys.map((key) => row[key])]
        });
      } else {
        const names = columns.map((column) => column.name);
        await client.runSql({
          sql: `INSERT INTO ${quoteIdentifier(table)} (${names.map(quoteIdentifier).join(', ')}) VALUES (${names.map(() => '?').join(', ')})`,
          mode: 'write',
          params: names.map((name) => data[name])
        });
      }
      toast('保存成功', 'success');
      tableComponent.refresh();
    }});
  }

  async function remove(row) {
    if (!keys.length) return;
    if (!(await confirmDialog('确定删除这条记录？'))) return;
    await client.runSql({
      sql: `DELETE FROM ${quoteIdentifier(table)} WHERE ${keys.map((key) => `${quoteIdentifier(key)} = ?`).join(' AND ')}`,
      mode: 'write',
      params: keys.map((key) => row[key])
    });
    toast('删除成功', 'success');
    tableComponent.refresh();
  }

  tableComponent = createDataTable({
    title,
    client,
    queryExecutor,
    pageSize: 20,
    columns: columns.map((column) => ({ key: column.name, label: column.label })),
    filters: filterColumns.map((column, index) => ({ key: `filter_${index}`, label: column, placeholder: column })),
    actions: [{ label: '新增', icon: 'plus', primary: true, onClick: () => openEditor() }],
    rowActions: keys.length ? [
      { key: 'edit', label: '编辑', onClick: ({ row }) => openEditor(row) },
      { key: 'delete', label: '删除', danger: true, onClick: ({ row }) => remove(row) }
    ] : []
  });
  page.append(tableComponent.element);
  return page;
}
