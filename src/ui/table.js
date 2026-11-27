import { icon } from './icons.js';
import { hasPermission } from './permission.js';

export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function statusTag(value, yes = '正常', no = '停用') {
  const active = String(value) === '0';
  return `<span class="status-tag ${active ? 'success' : 'danger'}">${active ? yes : no}</span>`;
}

export function createDataTable({
  title,
  client,
  queryId,
  queryExecutor,
  columns = [],
  filters = [],
  actions = [],
  rowActions = [],
  queryParams = () => ({}),
  pageSize = 20,
  mobilePrimaryKey = columns[0]?.key,
  emptyText = '暂无数据'
}) {
  rowActions = rowActions.filter((action) => !action.permission || hasPermission(action.permission));
  const state = { page: 1, pageSize, values: {}, loading: false };
  const section = document.createElement('section');
  section.className = 'panel data-panel';
  section.innerHTML = `
    <header class="panel-header">
      <div><h2>${title}</h2><p class="panel-subtitle">分页、筛选与排序均由 SQLite 查询完成</p></div>
      <div class="panel-actions"><button class="button ghost" data-refresh>${icon('refresh')}刷新</button></div>
    </header>
    <div class="filter-bar"></div>
    <div class="table-wrap"><table><thead></thead><tbody></tbody></table></div>
    <footer class="table-footer"><span data-total></span><div class="pagination"></div></footer>`;
  const filterBar = section.querySelector('.filter-bar');
  const table = section.querySelector('table');
  const thead = table.querySelector('thead');
  const tbody = table.querySelector('tbody');
  const pagination = section.querySelector('.pagination');
  const totalLabel = section.querySelector('[data-total]');

  thead.innerHTML = `<tr>${columns.map((column) => `<th>${column.label}</th>`).join('')}${rowActions.length ? '<th class="actions-column">操作</th>' : ''}</tr>`;

  for (const action of actions) {
    const button = document.createElement('button');
    button.className = `button ${action.primary ? 'primary' : 'ghost'}`;
    button.innerHTML = `${action.icon ? icon(action.icon) : ''}${action.label}`;
    button.hidden = Boolean(action.permission && !hasPermission(action.permission));
    button.addEventListener('click', action.onClick);
    section.querySelector('.panel-actions').append(button);
  }

  let filterToggle = null;
  if (filters.length) {
    const form = document.createElement('form');
    form.className = 'filter-form';
    const inputs = [];
    for (const filter of filters) {
      const field = document.createElement('label');
      field.innerHTML = `<span>${filter.label}</span>`;
      const input = document.createElement(filter.type === 'select' ? 'select' : 'input');
      if (filter.type !== 'select') input.type = filter.type || 'text';
      input.placeholder = filter.placeholder || '';
      if (filter.type === 'select') {
        const empty = document.createElement('option');
        empty.value = '';
        empty.textContent = filter.placeholder || '全部';
        input.append(empty);
        for (const option of filter.options || []) {
          const item = document.createElement('option');
          item.value = option.value;
          item.textContent = option.label;
          input.append(item);
        }
      }
      input.addEventListener('input', () => {
        state.values[filter.key] = input.value;
        state.page = 1;
        updateFilterToggle();
      });
      input.addEventListener('change', () => {
        state.values[filter.key] = input.value;
        state.page = 1;
        updateFilterToggle();
        refresh();
      });
      inputs.push(input);
      field.append(input);
      form.append(field);
    }
    const search = document.createElement('button');
    search.className = 'button primary';
    search.type = 'submit';
    search.innerHTML = `${icon('search')}查询`;
    form.append(search);
    const clear = document.createElement('button');
    clear.className = 'button ghost';
    clear.type = 'button';
    clear.textContent = '清空';
    clear.addEventListener('click', () => {
      state.values = {};
      state.page = 1;
      inputs.forEach((input) => { input.value = ''; });
      updateFilterToggle();
      refresh();
    });
    form.append(clear);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      state.page = 1;
      updateFilterToggle();
      refresh();
    });
    filterBar.append(form);

    filterToggle = document.createElement('button');
    filterToggle.className = 'button ghost filter-toggle';
    filterToggle.type = 'button';
    filterToggle.dataset.filterToggle = '';
    filterToggle.setAttribute('aria-expanded', 'true');
    filterToggle.innerHTML = `${icon('search')}<span>筛选</span>`;
    filterToggle.addEventListener('click', () => {
      const collapsed = filterBar.classList.toggle('collapsed');
      filterToggle.setAttribute('aria-expanded', String(!collapsed));
    });
    section.querySelector('.panel-actions').prepend(filterToggle);
    if (window.matchMedia('(max-width: 767px)').matches) {
      filterBar.classList.add('collapsed');
      filterToggle.setAttribute('aria-expanded', 'false');
    }

    function updateFilterToggle() {
      if (!filterToggle) return;
      const count = Object.values(state.values).filter((value) => String(value ?? '').trim()).length;
      filterToggle.querySelector('span').textContent = count ? `筛选 · ${count}` : '筛选';
    }
  }

  function renderRows(rows) {
    if (!rows.length) {
      tbody.innerHTML = `<tr><td colspan="${columns.length + (rowActions.length ? 1 : 0)}" class="empty-state">${emptyText}</td></tr>`;
      return;
    }
    tbody.innerHTML = rows.map((row, index) => {
      const cells = columns.map((column) => `<td data-label="${escapeHtml(column.label)}"${column.key === mobilePrimaryKey ? ' class="mobile-primary"' : ''}>${column.render ? column.render(row) : escapeHtml(row[column.key])}</td>`).join('');
      const buttons = rowActions.map((action) => `<button class="text-button ${action.danger ? 'danger' : ''}" data-action="${action.key}" data-id="${escapeHtml(row[action.idKey || columns[0].key])}" data-row-index="${index}">${action.label}</button>`).join('');
      return `<tr>${cells}${rowActions.length ? `<td class="row-actions" data-label="操作">${buttons}</td>` : ''}</tr>`;
    }).join('');
  }

  function renderPagination(total) {
    const pages = Math.max(1, Math.ceil(total / state.pageSize));
    pagination.innerHTML = `
      <button class="page-button" data-page="prev" ${state.page <= 1 ? 'disabled' : ''}>上一页</button>
      <span>${state.page} / ${pages}</span>
      <button class="page-button" data-page="next" ${state.page >= pages ? 'disabled' : ''}>下一页</button>`;
    pagination.querySelectorAll('[data-page]').forEach((button) => button.addEventListener('click', () => {
      state.page += button.dataset.page === 'next' ? 1 : -1;
      refresh();
    }));
  }

  tbody.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const action = rowActions.find((item) => item.key === button.dataset.action);
    const row = state.currentRows?.[Number(button.dataset.rowIndex)];
    action?.onClick?.({ id: button.dataset.id, row });
  });

  async function refresh() {
    if (state.loading) return;
    state.loading = true;
    tbody.innerHTML = `<tr><td colspan="${columns.length + (rowActions.length ? 1 : 0)}" class="empty-state">加载中…</td></tr>`;
    try {
      const params = { page: state.page, pageSize: state.pageSize, ...state.values, ...queryParams() };
      const result = queryExecutor
        ? await queryExecutor(params)
        : await client.query(queryId, params);
      state.currentRows = result.rows || [];
      renderRows(result.rows || []);
      totalLabel.textContent = `共 ${result.total ?? 0} 条`;
      renderPagination(result.total ?? 0);
      for (const [index, tr] of [...tbody.querySelectorAll('tr')].entries()) tr._row = state.currentRows[index];
    } catch (error) {
      tbody.innerHTML = `<tr><td colspan="${columns.length + (rowActions.length ? 1 : 0)}" class="empty-state error-text">${escapeHtml(error.message)}</td></tr>`;
    } finally {
      state.loading = false;
    }
  }

  section.querySelector('[data-refresh]').addEventListener('click', refresh);
  refresh();
  return { element: section, refresh, state };
}

export function simpleStatus(value) {
  const status = value && typeof value === 'object' ? value.status : value;
  return statusTag(status);
}
