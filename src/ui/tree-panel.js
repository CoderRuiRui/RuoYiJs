function normalizeNodes(nodes, parent = null, depth = 0, map = new Map()) {
  const result = [];
  for (const raw of nodes || []) {
    const id = String(raw.id ?? raw.dept_id ?? raw.menu_id ?? raw.value ?? '');
    const label = String(raw.label ?? raw.dept_name ?? raw.menu_name ?? raw.name ?? id);
    const node = { ...raw, id, label, depth, parent, children: [] };
    map.set(id, node);
    node.children = normalizeNodes(raw.children || [], node, depth + 1, map).result;
    result.push(node);
  }
  return { result, map };
}

function collectIds(nodes, result = []) {
  for (const node of nodes) {
    result.push(node.id);
    collectIds(node.children, result);
  }
  return result;
}

function filterNodes(nodes, query) {
  if (!query) return nodes;
  const result = [];
  for (const node of nodes) {
    const children = filterNodes(node.children, query);
    if (node.label.toLowerCase().includes(query) || children.length) {
      result.push({ ...node, children });
    }
  }
  return result;
}

export function createTreePanel({
  nodes = [],
  mode = 'single',
  selectedId = '',
  checkedIds = [],
  expandLevel = 2,
  searchable = true,
  toolbar = true,
  onChange
} = {}) {
  const normalized = normalizeNodes(nodes);
  const state = {
    expanded: new Set(),
    checked: new Set(checkedIds.map(String)),
    selected: selectedId === '' || selectedId === null || selectedId === undefined ? '' : String(selectedId),
    query: ''
  };

  const root = document.createElement('div');
  root.className = `tree-panel tree-mode-${mode}`;
  const controls = document.createElement('div');
  controls.className = 'tree-controls';
  const list = document.createElement('ul');
  list.className = 'tree-list';

  const expandButton = document.createElement('button');
  expandButton.type = 'button';
  expandButton.className = 'tree-control';
  expandButton.textContent = '展开全部';
  const collapseButton = document.createElement('button');
  collapseButton.type = 'button';
  collapseButton.className = 'tree-control';
  collapseButton.textContent = '收起全部';
  const selectAllButton = document.createElement('button');
  selectAllButton.type = 'button';
  selectAllButton.className = 'tree-control';
  selectAllButton.textContent = '全选';
  const clearAllButton = document.createElement('button');
  clearAllButton.type = 'button';
  clearAllButton.className = 'tree-control';
  clearAllButton.textContent = '全不选';
  const search = document.createElement('input');
  search.type = 'search';
  search.placeholder = '搜索树节点';
  search.className = 'tree-search';

  if (toolbar) {
    controls.append(expandButton, collapseButton);
    if (mode === 'multiple') controls.append(selectAllButton, clearAllButton);
    if (searchable) controls.append(search);
    root.append(controls);
  }
  root.append(list);

  const initializeExpanded = (items, depth = 0) => {
    for (const node of items) {
      if (depth < expandLevel) state.expanded.add(node.id);
      initializeExpanded(node.children, depth + 1);
    }
  };
  initializeExpanded(normalized.result);

  function descendants(node) {
    return collectIds(node.children);
  }

  function updateAncestors(node) {
    let parent = node.parent;
    while (parent) {
      const childIds = descendants(parent);
      const checkedCount = childIds.filter((id) => state.checked.has(id)).length;
      const checkbox = list.querySelector(`input[data-tree-check="${CSS.escape(parent.id)}"]`);
      if (checkbox) {
        checkbox.checked = checkedCount === childIds.length && childIds.length > 0;
        checkbox.indeterminate = checkedCount > 0 && checkedCount < childIds.length;
      }
      parent = parent.parent;
    }
  }

  function setNodeChecked(node, checked) {
    const ids = [node.id, ...descendants(node)];
    for (const id of ids) {
      if (checked) state.checked.add(id);
      else state.checked.delete(id);
    }
    updateAncestors(node);
  }

  function renderNode(node, parent) {
    const item = document.createElement('li');
    item.className = 'tree-node';
    item.dataset.nodeId = node.id;
    const row = document.createElement('div');
    row.className = 'tree-row';
    const hasChildren = node.children.length > 0;
    const expanded = state.expanded.has(node.id) || Boolean(state.query);

    if (hasChildren) {
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'tree-toggle';
      toggle.setAttribute('aria-expanded', String(expanded));
      toggle.setAttribute('aria-label', `${expanded ? '收起' : '展开'}${node.label}`);
      toggle.innerHTML = '<i></i>';
      toggle.addEventListener('click', () => {
        if (state.expanded.has(node.id)) state.expanded.delete(node.id);
        else state.expanded.add(node.id);
        render();
      });
      row.append(toggle);
    } else {
      const spacer = document.createElement('span');
      spacer.className = 'tree-toggle-spacer';
      row.append(spacer);
    }

    if (mode === 'multiple') {
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.dataset.treeCheck = node.id;
      checkbox.checked = state.checked.has(node.id);
      checkbox.addEventListener('change', () => {
        setNodeChecked(node, checkbox.checked);
        render();
        onChange?.(getCheckedIds());
      });
      row.append(checkbox);
    }

    const label = document.createElement('button');
    label.type = 'button';
    label.className = 'tree-label';
    label.textContent = node.label;
    label.style.paddingLeft = `${Math.min(node.depth, 8) * 14}px`;
    if (mode === 'single') {
      label.classList.toggle('selected', state.selected === node.id);
      label.addEventListener('click', () => {
        state.selected = node.id;
        render();
        onChange?.(node);
      });
    } else if (mode === 'multiple') {
      label.addEventListener('click', () => {
        if (hasChildren) {
          if (state.expanded.has(node.id)) state.expanded.delete(node.id);
          else state.expanded.add(node.id);
          render();
        }
      });
    }
    row.append(label);
    item.append(row);

    if (hasChildren) {
      const children = document.createElement('ul');
      children.className = 'tree-children';
      children.hidden = !expanded;
      for (const child of node.children) children.append(renderNode(child, children));
      item.append(children);
    }
    return item;
  }

  function render() {
    const query = state.query.trim().toLowerCase();
    const visible = filterNodes(normalized.result, query);
    list.replaceChildren();
    for (const node of visible) list.append(renderNode(node, list));
    for (const node of normalized.map.values()) updateAncestors(node);
  }

  function expandAll() {
    for (const id of normalized.map.keys()) state.expanded.add(id);
    render();
  }

  function collapseAll() {
    state.expanded.clear();
    render();
  }

  function getCheckedIds() {
    return [...state.checked];
  }

  function setCheckedIds(ids) {
    state.checked = new Set(ids.map(String));
    render();
  }

  function getSelectedId() {
    return state.selected;
  }

  function clearSelection() {
    state.selected = '';
    render();
  }

  expandButton.addEventListener('click', expandAll);
  collapseButton.addEventListener('click', collapseAll);
  selectAllButton.addEventListener('click', () => {
    state.checked = new Set(normalized.map.keys());
    render();
    onChange?.(getCheckedIds());
  });
  clearAllButton.addEventListener('click', () => {
    state.checked.clear();
    render();
    onChange?.(getCheckedIds());
  });
  search.addEventListener('input', () => {
    state.query = search.value;
    render();
  });

  render();
  return { element: root, expandAll, collapseAll, getCheckedIds, setCheckedIds, getSelectedId, clearSelection, refresh: render };
}
