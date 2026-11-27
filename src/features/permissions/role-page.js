import { createDataTable, escapeHtml, simpleStatus } from '../../ui/table.js';
import { createForm, getFormValues } from '../../ui/form.js';
import { openModal, confirmDialog } from '../../ui/modal.js';
import { toast } from '../../ui/toast.js';
import { icon } from '../../ui/icons.js';
import { navigate, parseRoute } from '../../ui/router.js';
import { createTreePanel } from '../../ui/tree-panel.js';
import { statusOptions, sexOptions, auditParams, runTransaction, pageHeading, createSimpleCrudPage } from '../shared/page-kit.js';

async function openRoleAuth(client, row, user, refresh) {
  const [role, menus, depts] = await Promise.all([
    client.query('role.detail', { roleId: row.role_id }),
    client.query('menu.tree'),
    client.query('dept.tree')
  ]);
  const content = document.createElement('div');
  content.className = 'tree-auth-grid';
  content.innerHTML = '<section><h3>菜单权限</h3><div data-menu-tree></div></section><section><h3>自定义部门</h3><div data-dept-tree></div></section>';
  const menuTree = createTreePanel({ nodes: menus.rows, mode: 'multiple', checkedIds: role.menuIds, expandLevel: 2 });
  const deptTree = createTreePanel({ nodes: depts.rows, mode: 'multiple', checkedIds: role.deptIds, expandLevel: 2 });
  content.querySelector('[data-menu-tree]').append(menuTree.element);
  content.querySelector('[data-dept-tree]').append(deptTree.element);
  openModal({ title: `授权 · ${role.role_name}`, content, width: 920, onSubmit: async () => {
    const menuIds = menuTree.getCheckedIds().map(Number);
    const deptIds = deptTree.getCheckedIds().map(Number);
    await runTransaction(client, {
      operation: 'role.auth', entity: 'role',
      statements: [{ statementId: 'role.auth', params: { roleId: row.role_id, menuIds, deptIds, operator: user.userName || 'admin' } }],
      refresh: [{ queryId: 'role.list', params: {} }],
      audit: auditParams('role', 'auth', { roleId: row.role_id, menuIds, deptIds })
    });
    refresh();
  }});
}

const rolePage = createSimpleCrudPage({
  title: '角色管理', entity: 'role', queryId: 'role.list', statementId: 'role', idKey: 'role_id', titleKey: 'role_name',
  addPermission: 'system:role:add', editPermission: 'system:role:edit', deletePermission: 'system:role:remove',
  additionalRowActions: (client, user, refresh) => [{ key: 'auth', label: '授权', permission: 'system:role:auth', onClick: ({ row }) => openRoleAuth(client, row, user, refresh) }],
  columns: [
    { key: 'role_id', label: '编号' }, { key: 'role_name', label: '角色名称' }, { key: 'role_key', label: '权限字符' },
    { key: 'role_sort', label: '排序' }, { key: 'data_scope', label: '数据范围', render: (row) => ({ '1': '全部', '2': '自定部门', '3': '本部门', '4': '本部门及以下', '5': '仅本人' }[row.data_scope] || row.data_scope) },
    { key: 'status', label: '状态', render: simpleStatus }
  ],
  filters: [{ key: 'keyword', label: '关键词', placeholder: '角色名称或权限字符' }, { key: 'status', label: '状态', type: 'select', options: statusOptions }],
  fields: [
    { name: 'role_name', label: '角色名称', required: true },
    { name: 'role_key', label: '权限字符', required: true },
    { name: 'role_sort', label: '排序', type: 'number', value: 0 },
    { name: 'data_scope', label: '数据范围', type: 'select', value: '1', options: ['全部', '自定部门', '本部门', '本部门及以下', '仅本人'].map((label, index) => ({ value: String(index + 1), label })) },
    { name: 'status', label: '状态', type: 'select', value: '0', options: statusOptions },
    { name: 'remark', label: '备注', type: 'textarea', wide: true }
  ]
});
export { rolePage };
