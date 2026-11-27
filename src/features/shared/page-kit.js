import { createDataTable, escapeHtml } from '../../ui/table.js';
import { createForm, getFormValues } from '../../ui/form.js';
import { openModal, confirmDialog } from '../../ui/modal.js';
import { toast } from '../../ui/toast.js';

const statusOptions = [
  { value: '0', label: '正常' },
  { value: '1', label: '停用' }
];

const sexOptions = [
  { value: '0', label: '男' },
  { value: '1', label: '女' },
  { value: '2', label: '未知' }
];

const auditParams = (module, action, params = {}) => ({ module, action, operator: 'admin', params, summary: `${module} ${action}` });

async function runTransaction(client, payload) {
  try {
    const result = await client.transact(payload);
    toast('保存成功', 'success');
    return result;
  } catch (error) {
    toast(error.message, 'error', 5000);
    throw error;
  }
}

function pageHeading(title, description = '', content = null) {
  const header = document.createElement('div');
  header.className = 'page-heading';
  header.innerHTML = `<div><h1>${title}</h1><p>${description}</p></div>`;
  if (content) header.append(content);
  return header;
}

function createSimpleCrudPage(config) {
  return async ({ client, user }) => {
    let table;
    const options = { ...config.options };
    for (const [key, loader] of Object.entries(config.optionLoaders || {})) options[key] = await loader(client);

    async function openEditor(row = null) {
      let values = row || {};
      if (row && config.detailQueryId) values = await client.query(config.detailQueryId, { [config.idKey]: row[config.idKey] }) || row;
      const fields = config.fields.map((field) => ({ ...field, options: field.optionKey ? options[field.optionKey] : field.options }));
      const form = createForm({ fields, values, columns: config.formColumns || 2 });
      openModal({
        title: `${row ? '编辑' : '新增'}${config.title}`,
        content: form,
        onSubmit: async () => {
          const data = getFormValues(form);
          await runTransaction(client, {
            operation: `${config.statementId}.save`,
            entity: config.entity,
            statements: [{ statementId: `${config.statementId}.save`, params: { ...data, operator: user.userName || user.loginName || 'admin' } }],
            refresh: [{ queryId: config.queryId, params: {} }],
            audit: auditParams(config.entity, row ? 'update' : 'insert', data)
          });
          table.refresh();
        }
      });
    }

    async function remove(row) {
      if (!(await confirmDialog(`确定删除“${escapeHtml(row[config.titleKey || config.columns[0].key])}”吗？`, { title: '删除确认', confirmText: '删除' }))) return;
      await runTransaction(client, {
        operation: `${config.statementId}.delete`,
        entity: config.entity,
        statements: [{ statementId: config.deleteStatementId || `${config.statementId}.delete`, params: { [config.idKey]: row[config.idKey], operator: 'admin' } }],
        refresh: [{ queryId: config.queryId, params: {} }],
        audit: auditParams(config.entity, 'delete', { id: row[config.idKey] })
      });
      table.refresh();
    }

    table = createDataTable({
      title: config.title,
      client,
      queryId: config.queryId,
      columns: config.columns,
      filters: config.filters || [],
      actions: [{ label: '新增', icon: 'plus', primary: true, permission: config.addPermission, onClick: () => openEditor() }],
      rowActions: [
        { key: 'edit', label: '编辑', permission: config.editPermission, onClick: ({ row }) => openEditor(row) },
        { key: 'delete', label: '删除', danger: true, permission: config.deletePermission, onClick: ({ row }) => remove(row) },
        ...(config.additionalRowActions?.(client, user, () => table.refresh()) || [])
      ]
    });
    return table.element;
  };
}

export { statusOptions, sexOptions, auditParams, runTransaction, pageHeading, createSimpleCrudPage };
