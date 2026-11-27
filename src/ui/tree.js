export function flattenTree(nodes, depth = 0, result = []) {
  for (const node of nodes || []) {
    result.push({ ...node, depth });
    flattenTree(node.children, depth + 1, result);
  }
  return result;
}

export function createTreeSelect({ nodes, value = '', name = '', placeholder = '请选择' }) {
  const select = document.createElement('select');
  select.name = name;
  const empty = document.createElement('option');
  empty.value = '';
  empty.textContent = placeholder;
  select.append(empty);
  for (const node of flattenTree(nodes)) {
    const option = document.createElement('option');
    option.value = String(node.id ?? node.dept_id ?? node.menu_id);
    option.textContent = `${'　'.repeat(node.depth)}${node.label ?? node.dept_name ?? node.menu_name}`;
    option.selected = String(value) === option.value;
    select.append(option);
  }
  return select;
}

export function createTreeTable({ nodes, columns, renderActions }) {
  const table = document.createElement('table');
  table.innerHTML = `<thead><tr>${columns.map((column) => `<th>${column.label}</th>`).join('')}${renderActions ? '<th>操作</th>' : ''}</tr></thead>`;
  const tbody = document.createElement('tbody');
  const appendRows = (items, depth = 0) => {
    for (const node of items || []) {
      const tr = document.createElement('tr');
      tr.innerHTML = columns.map((column) => `<td>${'　'.repeat(depth)}${column.render ? column.render(node) : node[column.key] ?? ''}</td>`).join('') + (renderActions ? `<td>${renderActions(node)}</td>` : '');
      tbody.append(tr);
      appendRows(node.children, depth + 1);
    }
  };
  appendRows(nodes);
  table.append(tbody);
  return table;
}
