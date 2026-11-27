import { hasPermission } from './permission.js';
import { escapeHtml } from './table.js';

function filterTree(nodes, query, expanded) {
  if (!query) return nodes;
  const result = [];
  for (const node of nodes) {
    const children = filterTree(node.children || [], query, expanded);
    const text = String(node.dept_name || node.menu_name || node.label || '').toLowerCase();
    if (text.includes(query) || children.length) {
      if (children.length) expanded.add(String(node.dept_id || node.menu_id));
      result.push({ ...node, children });
    }
  }
  return result;
}

export function createTreeTable({ nodes = [], columns = [], rowActions = [], actions = [], searchPlaceholder = '搜索' } = {}) {
  const expanded = new Set();
  const initialize = (items, depth = 0) => {
    for (const node of items) {
      if (depth < 2) expanded.add(String(node.dept_id || node.menu_id));
      initialize(node.children || [], depth + 1);
    }
  };
  initialize(nodes);

  const root = document.createElement('section');
  root.className = 'panel data-panel tree-table-panel';
  root.innerHTML = `<div class="tree-table-toolbar"><button class="button ghost" data-expand>展开全部</button><button class="button ghost" data-collapse>收起全部</button><input class="tree-search" type="search" placeholder="${escapeHtml(searchPlaceholder)}"><div class="panel-actions" data-actions></div></div><div class="table-wrap"><table class="tree-table"><thead></thead><tbody></tbody></table></div>`;
  const thead = root.querySelector('thead');
  const tbody = root.querySelector('tbody');
  const search = root.querySelector('.tree-search');
  const actionBox = root.querySelector('[data-actions]');
  const visibleActions = rowActions.filter((action) => !action.permission || hasPermission(action.permission));
  thead.innerHTML = `<tr>${columns.map((column) => `<th>${column.label}</th>`).join('')}${visibleActions.length ? '<th>操作</th>' : ''}</tr>`;

  for (const action of actions) {
    const button = document.createElement('button');
    button.className = `button ${action.primary ? 'primary' : 'ghost'}`;
    button.textContent = action.label;
    button.hidden = Boolean(action.permission && !hasPermission(action.permission));
    button.addEventListener('click', action.onClick);
    actionBox.append(button);
  }

  function buildRows(items, depth = 0) {
    const rows = [];
    const roots = [];
    for (const node of items) {
      const id = String(node.dept_id || node.menu_id);
      const hasChildren = Boolean(node.children?.length);
      const isExpanded = expanded.has(id) || Boolean(search.value.trim());
      const tr = document.createElement('tr');
      tr.dataset.nodeId = id;
      tr.dataset.parentId = String(node.parent_id || 0);
      columns.forEach((column, index) => {
        const td = document.createElement('td');
        if (index === 0) {
          const name = document.createElement('span');
          name.className = 'tree-name';
          if (hasChildren) {
            const toggle = document.createElement('button');
            toggle.type = 'button';
            toggle.className = 'tree-toggle';
            toggle.setAttribute('aria-expanded', String(isExpanded));
            toggle.setAttribute('aria-label', `${isExpanded ? '收起' : '展开'}${node.dept_name || node.menu_name || node.label || ''}`);
            toggle.innerHTML = '<i></i>';
            toggle.addEventListener('click', () => {
              if (expanded.has(id)) expanded.delete(id);
              else expanded.add(id);
              render();
            });
            name.append(toggle);
          } else {
            const spacer = document.createElement('span');
            spacer.className = 'tree-toggle-spacer';
            name.append(spacer);
          }
          const text = document.createElement('span');
          text.style.paddingLeft = `${Math.min(depth, 8) * 18}px`;
          if (column.render) text.innerHTML = column.render(node);
          else text.textContent = node[column.key] ?? '';
          name.append(text);
          td.append(name);
        } else if (column.render) td.innerHTML = column.render(node);
        else td.textContent = node[column.key] ?? '';
        tr.append(td);
      });
      if (visibleActions.length) {
        const td = document.createElement('td');
        td.className = 'row-actions';
        for (const action of visibleActions) {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = `text-button ${action.danger ? 'danger' : ''}`;
          button.textContent = action.label;
          button.addEventListener('click', () => action.onClick(node));
          td.append(button);
        }
        tr.append(td);
      }
      roots.push(tr);
      rows.push(tr);
      if (hasChildren) {
        const childResult = buildRows(node.children, depth + 1);
        for (const child of childResult.roots) child.hidden = !isExpanded;
        rows.push(...childResult.rows);
      }
    }
    return { rows, roots };
  }

  function render() {
    const result = buildRows(filterTree(nodes, search.value.trim().toLowerCase(), expanded));
    tbody.replaceChildren(...result.rows);
  }

  root.querySelector('[data-expand]').addEventListener('click', () => {
    const addAll = (items) => {
      for (const node of items) {
        expanded.add(String(node.dept_id || node.menu_id));
        addAll(node.children || []);
      }
    };
    addAll(nodes);
    render();
  });
  root.querySelector('[data-collapse]').addEventListener('click', () => {
    expanded.clear();
    render();
  });
  search.addEventListener('input', render);
  render();
  return root;
}
