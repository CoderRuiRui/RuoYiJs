import { createDataTable, escapeHtml, simpleStatus } from '../../ui/table.js';
import { createForm, getFormValues } from '../../ui/form.js';
import { openModal, confirmDialog } from '../../ui/modal.js';
import { toast } from '../../ui/toast.js';
import { icon } from '../../ui/icons.js';
import { navigate, parseRoute } from '../../ui/router.js';
import { statusOptions, sexOptions, auditParams, runTransaction, pageHeading, createSimpleCrudPage } from '../shared/page-kit.js';

export async function dictDataPage({ client, user }) {
  const { params } = parseRoute();
  const dictType = params.dictType || 'sys_user_sex';
  let table;
  async function openEditor(row = null) {
    const values = row || { dict_type: dictType, dict_sort: 0, status: '0', is_default: 'N' };
    const form = createForm({ values, fields: [
      { name: 'dict_label', label: '数据标签', required: true }, { name: 'dict_value', label: '数据键值', required: true },
      { name: 'dict_sort', label: '排序', type: 'number', value: 0 }, { name: 'list_class', label: '样式', value: 'primary' },
      { name: 'is_default', label: '默认', type: 'select', value: 'N', options: [{ value: 'Y', label: '是' }, { value: 'N', label: '否' }] },
      { name: 'status', label: '状态', type: 'select', value: '0', options: statusOptions }
    ]});
    openModal({ title: `${row ? '编辑' : '新增'}字典数据`, content: form, onSubmit: async () => {
      const data = getFormValues(form);
      await runTransaction(client, { operation: 'dictData.save', entity: 'dictData', statements: [{ statementId: 'dictData.save', params: { ...data, dict_type: dictType, dict_code: row?.dict_code || 0, operator: user.userName || 'admin' } }], refresh: [{ queryId: 'dictData.list', params: { dictType } }], audit: auditParams('dictData', row ? 'update' : 'insert', data) });
      table.refresh();
    }});
  }
  table = createDataTable({
    title: `字典数据 · ${dictType}`, client, queryId: 'dictData.list', queryParams: () => ({ dictType }),
    columns: [{ key: 'dict_code', label: '编码' }, { key: 'dict_label', label: '标签' }, { key: 'dict_value', label: '键值' }, { key: 'dict_sort', label: '排序' }, { key: 'status', label: '状态', render: simpleStatus }],
    filters: [{ key: 'keyword', label: '关键词', placeholder: '标签或键值' }],
    actions: [{ label: '新增', icon: 'plus', primary: true, permission: 'system:dict:add', onClick: () => openEditor() }],
    rowActions: [{ key: 'edit', label: '编辑', permission: 'system:dict:edit', onClick: ({ row }) => openEditor(row) }, { key: 'delete', label: '删除', danger: true, permission: 'system:dict:remove', onClick: async ({ row }) => {
      if (!(await confirmDialog('确定删除该字典数据？', { confirmText: '删除' }))) return;
      await runTransaction(client, { statements: [{ statementId: 'dictData.delete', params: { dict_code: row.dict_code } }], refresh: [{ queryId: 'dictData.list', params: { dictType } }], audit: auditParams('dictData', 'delete', { id: row.dict_code }) });
      table.refresh();
    }}]
  });
  const wrapper = document.createElement('div');
  wrapper.append(table.element);
  return wrapper;
}
