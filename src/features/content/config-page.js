import { createDataTable, escapeHtml, simpleStatus } from '../../ui/table.js';
import { createForm, getFormValues } from '../../ui/form.js';
import { openModal, confirmDialog } from '../../ui/modal.js';
import { toast } from '../../ui/toast.js';
import { icon } from '../../ui/icons.js';
import { navigate, parseRoute } from '../../ui/router.js';
import { statusOptions, sexOptions, auditParams, runTransaction, pageHeading, createSimpleCrudPage } from '../shared/page-kit.js';

const configPage = createSimpleCrudPage({
  title: '参数设置', entity: 'config', queryId: 'config.list', statementId: 'config', idKey: 'config_id', titleKey: 'config_name',
  addPermission: 'system:config:add', editPermission: 'system:config:edit', deletePermission: 'system:config:remove',
  columns: [{ key: 'config_id', label: '编号' }, { key: 'config_name', label: '参数名称' }, { key: 'config_key', label: '参数键名' }, { key: 'config_value', label: '参数值' }],
  filters: [{ key: 'keyword', label: '关键词', placeholder: '参数名称或键名' }],
  fields: [{ name: 'config_name', label: '参数名称', required: true }, { name: 'config_key', label: '参数键名', required: true }, { name: 'config_value', label: '参数值', required: true }, { name: 'config_type', label: '是否内置', type: 'select', value: 'Y', options: [{ value: 'Y', label: '是' }, { value: 'N', label: '否' }] }, { name: 'remark', label: '备注', type: 'textarea', wide: true }]
});
export { configPage };
