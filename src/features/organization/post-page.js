import { createDataTable, escapeHtml, simpleStatus } from '../../ui/table.js';
import { createForm, getFormValues } from '../../ui/form.js';
import { openModal, confirmDialog } from '../../ui/modal.js';
import { toast } from '../../ui/toast.js';
import { icon } from '../../ui/icons.js';
import { navigate, parseRoute } from '../../ui/router.js';
import { statusOptions, sexOptions, auditParams, runTransaction, pageHeading, createSimpleCrudPage } from '../shared/page-kit.js';

const postPage = createSimpleCrudPage({
  title: '岗位管理', entity: 'post', queryId: 'post.list', statementId: 'post', idKey: 'post_id', titleKey: 'post_name',
  addPermission: 'system:post:add', editPermission: 'system:post:edit', deletePermission: 'system:post:remove',
  columns: [{ key: 'post_id', label: '编号' }, { key: 'post_code', label: '岗位编码' }, { key: 'post_name', label: '岗位名称' }, { key: 'post_sort', label: '排序' }, { key: 'status', label: '状态', render: simpleStatus }],
  filters: [{ key: 'keyword', label: '关键词', placeholder: '岗位名称或编码' }, { key: 'status', label: '状态', type: 'select', options: statusOptions }],
  fields: [{ name: 'post_code', label: '岗位编码', required: true }, { name: 'post_name', label: '岗位名称', required: true }, { name: 'post_sort', label: '排序', type: 'number', value: 0 }, { name: 'status', label: '状态', type: 'select', value: '0', options: statusOptions }, { name: 'remark', label: '备注', type: 'textarea', wide: true }]
});
export { postPage };
