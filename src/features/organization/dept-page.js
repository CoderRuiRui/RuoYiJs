import { createForm, getFormValues } from '../../ui/form.js';
import { createTreeTable } from '../../ui/tree-table.js';
import { openModal, confirmDialog } from '../../ui/modal.js';
import { statusOptions, auditParams, runTransaction, pageHeading } from '../shared/page-kit.js';

function excludeNode(nodes, excludedId) {
  return (nodes || []).filter((node) => Number(node.dept_id) !== Number(excludedId)).map((node) => ({ ...node, children: excludeNode(node.children, excludedId) }));
}

export async function deptsPage({ client, user }) {
  const tree = await client.query('dept.tree');

  async function openEditor(row = null) {
    const values = row || { parent_id: 0, order_num: 0, status: '0' };
    const form = createForm({ values, fields: [
      { name: 'parent_id', label: '上级部门', type: 'tree', nodes: excludeNode(tree.rows, row?.dept_id), wide: true },
      { name: 'dept_name', label: '部门名称', required: true },
      { name: 'order_num', label: '排序', type: 'number', value: 0 },
      { name: 'leader', label: '负责人' },
      { name: 'phone', label: '联系电话' },
      { name: 'email', label: '邮箱', type: 'email' },
      { name: 'status', label: '状态', type: 'select', value: '0', options: statusOptions }
    ]});
    openModal({ title: `${row ? '编辑' : '新增'}部门`, content: form, width: 720, onSubmit: async () => {
      const data = getFormValues(form);
      await runTransaction(client, {
        operation: 'dept.save', entity: 'dept',
        statements: [{ statementId: 'dept.save', params: { ...data, deptId: row?.dept_id || 0, operator: user.userName || 'admin' } }],
        refresh: [{ queryId: 'dept.tree', params: {} }],
        audit: auditParams('dept', row ? 'update' : 'insert', data)
      });
      location.reload();
    }});
  }

  const table = createTreeTable({
    nodes: tree.rows,
    searchPlaceholder: '搜索部门',
    columns: [
      { key: 'dept_name', label: '部门名称' },
      { key: 'order_num', label: '排序' },
      { key: 'leader', label: '负责人' },
      { key: 'phone', label: '联系电话' },
      { key: 'status', label: '状态', render: (row) => row.status === '0' ? '<span class="status-tag success">正常</span>' : '<span class="status-tag danger">停用</span>' },
      { key: 'create_time', label: '创建时间' }
    ],
    actions: [{ label: '新增', primary: true, permission: 'system:dept:add', onClick: () => openEditor() }],
    rowActions: [
      { label: '编辑', permission: 'system:dept:edit', onClick: (row) => openEditor(row) },
      { label: '删除', danger: true, permission: 'system:dept:remove', onClick: async (row) => {
        if (!(await confirmDialog(`确定删除部门 ${row.dept_name}？`, { confirmText: '删除' }))) return;
        await runTransaction(client, {
          operation: 'dept.delete', entity: 'dept',
          statements: [{ statementId: 'dept.delete', params: { deptId: row.dept_id } }],
          refresh: [{ queryId: 'dept.tree', params: {} }],
          audit: auditParams('dept', 'delete', { id: row.dept_id })
        });
        location.reload();
      }}
    ]
  });
  const page = document.createElement('div');
  page.className = 'page-stack';
  page.append(pageHeading('部门管理', '树形结构支持单节点展开/收起和全部展开/收起'), table);
  return page;
}
