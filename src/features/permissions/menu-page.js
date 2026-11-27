import { createForm, getFormValues } from '../../ui/form.js';
import { createTreeTable } from '../../ui/tree-table.js';
import { openModal, confirmDialog } from '../../ui/modal.js';
import { auditParams, runTransaction, pageHeading } from '../shared/page-kit.js';

function excludeNode(nodes, excludedId) {
  return (nodes || []).filter((node) => Number(node.menu_id) !== Number(excludedId)).map((node) => ({ ...node, children: excludeNode(node.children, excludedId) }));
}

export async function menusPage({ client, user }) {
  const tree = await client.query('menu.tree');
  const pages = await client.query('page.list', { page: 1, pageSize: 100 });

  async function openEditor(row = null) {
    const values = row || { parent_id: 0, order_num: 0, menu_type: 'C', visible: '0' };
    const existingPage = pages.rows.find((item) => item.page_key === row?.url);
    const form = createForm({ values: { ...values, page_type: existingPage?.page_type || 'static', page_config_json: existingPage ? JSON.stringify(existingPage.definition || {}, null, 2) : '' }, fields: [
      { name: 'menu_name', label: '菜单名称', required: true },
      { name: 'parent_id', label: '上级菜单', type: 'tree', nodes: excludeNode(tree.rows, row?.menu_id), wide: true },
      { name: 'order_num', label: '排序', type: 'number', value: 0 },
      { name: 'url', label: '路由 URL', required: true },
      { name: 'menu_type', label: '菜单类型', type: 'select', value: 'C', options: [{ value: 'M', label: '目录' }, { value: 'C', label: '菜单' }, { value: 'F', label: '按钮' }] },
      { name: 'perms', label: '权限字符' },
      { name: 'icon', label: '图标' },
      { name: 'visible', label: '显示状态', type: 'select', value: '0', options: [{ value: '0', label: '显示' }, { value: '1', label: '隐藏' }] },
      { name: 'page_type', label: '页面类型', type: 'select', value: 'static', options: [{ value: 'static', label: '静态路由' }, { value: 'crud', label: '动态 CRUD' }, { value: 'form', label: '已发布表单' }] },
      { name: 'page_config_json', label: '动态页面配置 JSON', type: 'textarea', rows: 8, wide: true, placeholder: '{"table":"sys_post","title":"岗位管理","columns":["post_id","post_name"],"primaryKeys":["post_id"]}' }
    ]});
    openModal({ title: `${row ? '编辑' : '新增'}菜单`, content: form, width: 720, onSubmit: async () => {
      const data = getFormValues(form);
      const statements = [];
      if (data.page_type !== 'static') {
        let definition = {};
        try { definition = JSON.parse(data.page_config_json || '{}'); }
        catch { throw new Error('动态页面配置必须是合法 JSON'); }
        statements.push({ statementId: 'page.save', params: {
          page_id: existingPage?.page_id || 0,
          page_key: data.url,
          title: data.menu_name,
          page_type: data.page_type,
          definition_json: JSON.stringify(definition),
          permission: data.perms,
          status: '0'
        }});
      } else if (existingPage) {
        statements.push({ statementId: 'page.delete', params: { page_id: existingPage.page_id } });
      }
      statements.push({ statementId: 'menu.save', params: { ...data, menuId: row?.menu_id || 0, operator: user.userName || 'admin' } });
      await runTransaction(client, {
        operation: 'menu.save', entity: 'menu', statements,
        refresh: [{ queryId: 'menu.tree', params: {} }],
        audit: auditParams('menu', row ? 'update' : 'insert', data)
      });
      location.reload();
    }});
  }

  const table = createTreeTable({
    nodes: tree.rows,
    searchPlaceholder: '搜索菜单',
    columns: [
      { key: 'menu_name', label: '菜单名称' },
      { key: 'order_num', label: '排序' },
      { key: 'url', label: '路由' },
      { key: 'menu_type', label: '类型', render: (row) => ({ M: '目录', C: '菜单', F: '按钮' }[row.menu_type] || row.menu_type) },
      { key: 'visible', label: '可见', render: (row) => row.menu_type === 'F' ? '-' : row.visible === '0' ? '显示' : '隐藏' },
      { key: 'perms', label: '权限标识' }
    ],
    actions: [{ label: '新增', primary: true, permission: 'system:menu:add', onClick: () => openEditor() }],
    rowActions: [
      { label: '编辑', permission: 'system:menu:edit', onClick: (row) => openEditor(row) },
      { label: '删除', danger: true, permission: 'system:menu:remove', onClick: async (row) => {
        if (!(await confirmDialog(`确定删除菜单 ${row.menu_name}？`, { confirmText: '删除' }))) return;
        const linkedPage = pages.rows.find((item) => item.page_key === row.url);
        const statements = linkedPage ? [{ statementId: 'page.delete', params: { page_id: linkedPage.page_id } }] : [];
        statements.push({ statementId: 'menu.delete', params: { menuId: row.menu_id } });
        await runTransaction(client, {
          operation: 'menu.delete', entity: 'menu', statements,
          refresh: [{ queryId: 'menu.tree', params: {} }],
          audit: auditParams('menu', 'delete', { id: row.menu_id })
        });
        location.reload();
      }}
    ]
  });
  const page = document.createElement('div');
  page.className = 'page-stack';
  page.append(pageHeading('菜单管理', '树形结构支持单节点展开/收起和全部展开/收起'), table);
  return page;
}
