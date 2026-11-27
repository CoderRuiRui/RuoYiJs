import { createDataTable, simpleStatus } from '../../ui/table.js';
import { createForm, getFormValues } from '../../ui/form.js';
import { createTreePanel } from '../../ui/tree-panel.js';
import { openModal, confirmDialog } from '../../ui/modal.js';
import { toast } from '../../ui/toast.js';
import { icon } from '../../ui/icons.js';
import { statusOptions, sexOptions, auditParams, runTransaction } from '../shared/page-kit.js';

export async function usersPage({ client, user }) {
  const [roles, posts, depts] = await Promise.all([
    client.query('role.options'), client.query('post.options'), client.query('dept.tree')
  ]);
  let table;
  let deptFilter = 0;
  async function openEditor(row = null) {
    const values = row ? await client.query('user.detail', { userId: row.user_id }) : { status: '0', sex: '0' };
    const form = createForm({
      values,
      fields: [
        { name: 'login_name', label: '登录账号', required: true }, { name: 'user_name', label: '用户昵称', required: true },
        ...(!row ? [{ name: 'password', label: '登录密码', type: 'password', required: true, min: 6, value: 'admin123' }] : []),
        { name: 'dept_id', label: '部门', type: 'tree', nodes: depts.rows, wide: true }, { name: 'phonenumber', label: '手机号' },
        { name: 'email', label: '邮箱', type: 'email' }, { name: 'sex', label: '性别', type: 'select', options: sexOptions },
        { name: 'status', label: '状态', type: 'select', options: statusOptions },
        { name: 'roleIds', label: '角色', type: 'multi-select', options: roles.rows.map((item) => ({ value: String(item.role_id), label: item.role_name })), wide: true },
        { name: 'postIds', label: '岗位', type: 'multi-select', options: posts.rows.map((item) => ({ value: String(item.post_id), label: item.post_name })), wide: true },
        { name: 'remark', label: '备注', type: 'textarea', wide: true }
      ]
    });
    openModal({ title: `${row ? '编辑' : '新增'}用户`, content: form, width: 680, onSubmit: async () => {
      const data = getFormValues(form);
      await runTransaction(client, {
        operation: 'user.save', entity: 'user',
        statements: [{ statementId: 'user.save', params: { ...data, userId: row?.user_id || 0 } }],
        refresh: [{ queryId: 'user.list', params: {} }], audit: auditParams('user', row ? 'update' : 'insert', data)
      });
      table.refresh();
    }});
  }

  async function resetPassword(row) {
    const form = createForm({ fields: [{ name: 'newPassword', label: '新密码', type: 'password', required: true, min: 6, value: 'admin123' }], columns: 1 });
    openModal({ title: `重置密码 · ${row.login_name}`, content: form, onSubmit: async () => {
      const data = getFormValues(form);
      await runTransaction(client, {
        operation: 'user.resetPassword', entity: 'user',
        statements: [{ statementId: 'user.resetPassword', params: { userId: row.user_id, newPassword: data.newPassword } }],
        refresh: [{ queryId: 'user.list', params: {} }], audit: auditParams('user', 'reset-password', { id: row.user_id })
      });
      table.refresh();
    }});
  }

  async function toggleStatus(row) {
    const next = row.status === '0' ? '1' : '0';
    await runTransaction(client, {
      operation: 'user.status', entity: 'user',
      statements: [{ statementId: 'user.status', params: { userId: row.user_id, status: next } }],
      refresh: [{ queryId: 'user.list', params: {} }], audit: auditParams('user', 'status', { id: row.user_id, status: next })
    });
    table.refresh();
  }

  table = createDataTable({
    title: '用户管理', client, queryId: 'user.list', queryParams: () => ({ deptId: deptFilter }), mobilePrimaryKey: 'login_name',
    columns: [{ key: 'user_id', label: '编号' }, { key: 'login_name', label: '登录账号' }, { key: 'user_name', label: '昵称' }, { key: 'dept_name', label: '部门' }, { key: 'phonenumber', label: '手机号' }, { key: 'status', label: '状态', render: simpleStatus }],
    filters: [{ key: 'loginName', label: '账号', placeholder: '登录账号' }, { key: 'userName', label: '昵称', placeholder: '用户昵称' }, { key: 'status', label: '状态', type: 'select', options: statusOptions }],
    actions: [{ label: '新增', icon: 'plus', primary: true, permission: 'system:user:add', onClick: () => openEditor() }],
    rowActions: [
      { key: 'edit', label: '编辑', permission: 'system:user:edit', onClick: ({ row }) => openEditor(row) },
      { key: 'reset', label: '重置密码', permission: 'system:user:resetPwd', onClick: ({ row }) => resetPassword(row) },
      { key: 'status', label: '启停', permission: 'system:user:edit', onClick: ({ row }) => toggleStatus(row) },
      { key: 'delete', label: '删除', danger: true, permission: 'system:user:remove', onClick: async ({ row }) => {
        if (!(await confirmDialog(`确定删除用户 ${row.login_name}？`, { confirmText: '删除' }))) return;
        await runTransaction(client, { operation: 'user.delete', entity: 'user', statements: [{ statementId: 'user.delete', params: { userId: row.user_id } }], refresh: [{ queryId: 'user.list', params: {} }], audit: auditParams('user', 'delete', { id: row.user_id }) });
        table.refresh();
      }}
    ]
  });

  const layout = document.createElement('div');
  layout.className = 'user-tree-layout';
  const aside = document.createElement('aside');
  aside.className = 'panel';
  aside.style.padding = '12px';
  aside.innerHTML = '<details class="dept-picker" open><summary><strong>组织机构</strong><span data-current-dept>全部</span></summary><div class="tree-table-toolbar"><button class="button ghost" data-all-depts>全部</button></div><div data-dept-tree></div></details>';
  const deptTree = createTreePanel({
    nodes: depts.rows,
    mode: 'single',
    expandLevel: 2,
    onChange: (node) => {
      deptFilter = Number(node.id) || 0;
      aside.querySelector('[data-current-dept]').textContent = node.label;
      table.refresh();
    }
  });
  aside.querySelector('[data-dept-tree]').append(deptTree.element);
  aside.querySelector('[data-all-depts]').addEventListener('click', () => {
    deptFilter = 0;
    aside.querySelector('[data-current-dept]').textContent = '全部';
    deptTree.clearSelection();
    table.refresh();
  });
  layout.append(aside, table.element);
  return layout;
}
