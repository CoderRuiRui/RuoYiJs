import { createDataTable, escapeHtml, simpleStatus } from '../../ui/table.js';
import { createForm, getFormValues } from '../../ui/form.js';
import { openModal, confirmDialog } from '../../ui/modal.js';
import { toast } from '../../ui/toast.js';
import { icon } from '../../ui/icons.js';
import { navigate, parseRoute } from '../../ui/router.js';
import { statusOptions, sexOptions, auditParams, runTransaction, pageHeading, createSimpleCrudPage } from '../shared/page-kit.js';

const dictTypePage = createSimpleCrudPage({
  title: '字典管理', entity: 'dictType', queryId: 'dictType.list', statementId: 'dictType', idKey: 'dict_id', titleKey: 'dict_name',
  addPermission: 'system:dict:add', editPermission: 'system:dict:edit', deletePermission: 'system:dict:remove',
  additionalRowActions: () => [{ key: 'data', label: '数据', onClick: ({ row }) => navigate('system/dict-data', { dictType: row.dict_type }) }],
  columns: [{ key: 'dict_id', label: '编号' }, { key: 'dict_name', label: '字典名称' }, { key: 'dict_type', label: '字典类型' }, { key: 'data_count', label: '数据项' }, { key: 'status', label: '状态', render: simpleStatus }],
  filters: [{ key: 'keyword', label: '关键词', placeholder: '字典名称或类型' }, { key: 'status', label: '状态', type: 'select', options: statusOptions }],
  fields: [{ name: 'dict_name', label: '字典名称', required: true }, { name: 'dict_type', label: '字典类型', required: true }, { name: 'status', label: '状态', type: 'select', value: '0', options: statusOptions }, { name: 'remark', label: '备注', type: 'textarea', wide: true }]
});
export { dictTypePage };
