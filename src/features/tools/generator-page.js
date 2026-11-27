import { toast } from '../../ui/toast.js';
import { icon } from '../../ui/icons.js';
import { createForm, getFormValues } from '../../ui/form.js';
import { openModal } from '../../ui/modal.js';
import { pageHeading } from '../shared/page-kit.js';
import { hasPermission } from '../../ui/permission.js';
import { generate } from './generator-core.js';

const FILE_TABS = [
  { key: 'pageJs', label: '页面 JS', match: (path) => path.endsWith('-page.js') },
  { key: 'pageCss', label: '页面 CSS', match: (path) => path.endsWith('-page.css') },
  { key: 'sql', label: 'SQL', match: (path) => path.startsWith('sql/') },
  { key: 'readme', label: 'README', match: (path) => path === 'README.md' },
  { key: 'manifest', label: 'Manifest', match: (path) => path === 'manifest.json' },
  { key: 'registry', label: '注册片段', match: (path) => path === 'registry-snippet.js' }
];

export async function generatorPage({ client }) {
  const [data, configResult] = await Promise.all([
    client.query('gen.tables', { includeSystem: false }),
    client.query('gen.configs')
  ]);
  let tables = data.rows;
  let configs = configResult.rows;
  let current = null;
  let activeFile = 'pageJs';
  const page = document.createElement('div');
  page.className = 'page-stack';
  page.append(pageHeading('代码生成器', '根据 SQLite 表结构生成可运行的静态 HTML/JS/CSS/参数化 SQL 模块'));
  const panel = document.createElement('section');
  panel.className = 'panel';
  panel.innerHTML = `<div class="generator-layout"><aside class="generator-sidebar"><details class="generator-table-picker" open><summary>选择数据表</summary><input class="table-search" data-table-search placeholder="搜索数据表"><label class="system-table-toggle"><input type="checkbox" data-system-tables>显示系统表</label><div class="table-list" data-table-list></div></details></aside><div class="generator-output"><div class="generator-actions"><select data-table-select><option value="">选择数据表</option></select><button class="button ghost" data-config hidden>保存配置</button><button class="button ghost" data-copy hidden>复制代码</button><button class="button ghost" data-install hidden>安装到应用</button><button class="button primary" data-download hidden>${icon('database')}下载 ZIP</button></div><div class="generator-summary" data-summary></div><div class="generator-tabs" data-tabs></div><pre class="code-preview">选择左侧数据表查看生成文件</pre></div></div>`;
  const searchInput = panel.querySelector('[data-table-search]');
  const systemToggle = panel.querySelector('[data-system-tables]');
  const tableList = panel.querySelector('[data-table-list]');
  const select = panel.querySelector('[data-table-select]');
  const preview = panel.querySelector('.code-preview');
  const summary = panel.querySelector('[data-summary]');
  const tabs = panel.querySelector('[data-tabs]');
  const configButton = panel.querySelector('[data-config]');
  const copyButton = panel.querySelector('[data-copy]');
  const installButton = panel.querySelector('[data-install]');
  const downloadButton = panel.querySelector('[data-download]');
  if (window.matchMedia('(max-width: 1023px)').matches) panel.querySelector('.generator-table-picker').open = false;

  function configFor(table) {
    const row = configs.find((item) => item.table_name === table);
    if (!row) return {};
    let options = {};
    try { options = JSON.parse(row.options || '{}'); }
    catch { options = {}; }
    return { ...row, ...options, options };
  }

  function fileContent(key) {
    if (!current) return '';
    const tab = FILE_TABS.find((item) => item.key === key);
    const path = Object.keys(current.files).find(tab.match);
    return path ? current.files[path] : '';
  }

  function renderTabs() {
    tabs.replaceChildren();
    for (const tab of FILE_TABS) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `generator-tab ${activeFile === tab.key ? 'active' : ''}`;
      button.textContent = tab.label;
      button.addEventListener('click', () => {
        activeFile = tab.key;
        renderTabs();
        preview.textContent = fileContent(activeFile);
      });
      tabs.append(button);
    }
  }

  function renderTableList() {
    const keyword = searchInput.value.trim().toLowerCase();
    tableList.replaceChildren();
    for (const row of tables.filter((item) => item.table_name.toLowerCase().includes(keyword))) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.table = row.table_name;
      button.textContent = row.table_name;
      button.addEventListener('click', () => {
        select.value = row.table_name;
        if (window.matchMedia('(max-width: 1023px)').matches) panel.querySelector('.generator-table-picker').open = false;
        loadTable(row.table_name);
      });
      tableList.append(button);
    }
    select.innerHTML = '<option value="">选择数据表</option>';
    for (const row of tables) {
      const option = document.createElement('option');
      option.value = row.table_name;
      option.textContent = row.table_name;
      select.append(option);
    }
    if (current) select.value = current.table;
  }

  async function loadTable(table) {
    if (!table) return;
    try {
      const result = await client.query('gen.columns', { tableName: table });
      const config = configFor(table);
      current = { table, columns: result.rows, ...generate(table, result.rows, config) };
      activeFile = 'pageJs';
      summary.textContent = `${table} · ${result.rows.length} 列 · 主键 ${current.meta.primaryKeys.join(', ') || '无'} · ${current.meta.fileCount} 个文件 · ${current.meta.fullCrud ? '完整 CRUD' : '列表/新增'}`;
      renderTabs();
      preview.textContent = fileContent(activeFile);
      configButton.hidden = !hasPermission('tools:gen:generate');
      copyButton.hidden = !hasPermission('tools:gen:generate');
      installButton.hidden = !hasPermission('tools:gen:generate');
      downloadButton.hidden = !hasPermission('tools:gen:generate');
    } catch (error) { toast(error.message, 'error', 5000); }
  }

  searchInput.addEventListener('input', renderTableList);
  systemToggle.addEventListener('change', async () => {
    const result = await client.query('gen.tables', { includeSystem: systemToggle.checked });
    tables = result.rows;
    renderTableList();
  });
  select.addEventListener('change', () => loadTable(select.value));

  configButton.addEventListener('click', () => {
    if (!current) { toast('请先选择数据表', 'error'); return; }
    const existing = configFor(current.table);
    const form = createForm({
      values: existing,
      fields: [
        { name: 'table_comment', label: '表说明' },
        { name: 'business_name', label: '业务名', required: true },
        { name: 'function_name', label: '功能名' },
        { name: 'class_name', label: '类名' },
        { name: 'module_name', label: '模块名' },
        { name: 'route_key', label: '路由 key' },
        { name: 'menu_name', label: '菜单名称' },
        { name: 'permission', label: '权限 key' },
        { name: 'page_title', label: '页面标题' },
        { name: 'module_dir', label: '模块目录' },
        { name: 'options', label: '高级选项 JSON', type: 'textarea', rows: 5, value: JSON.stringify(existing.options || {}, null, 2) }
      ]
    });
    openModal({ title: `生成配置 · ${current.table}`, content: form, width: 760, onSubmit: async () => {
      const values = getFormValues(form);
      const routeKey = values.route_key || `generated/${values.business_name}`;
      const permission = values.permission || `generated:${values.business_name}:list`;
      const pageTitle = values.page_title || values.function_name || current.table;
      const menuName = values.menu_name || pageTitle;
      const moduleDir = values.module_dir || `src/features/generated/${values.business_name}`;
      let extra = {};
      try { extra = JSON.parse(values.options || '{}'); }
      catch { throw new Error('高级选项必须是合法 JSON'); }
      const options = { ...extra, route_key: routeKey, permission, page_title: pageTitle, menu_name: menuName, module_dir: moduleDir };
      const result = await client.transact({
        statements: [{
          statementId: 'gen.configSave',
          params: {
            table_name: current.table,
            table_comment: values.table_comment,
            class_name: values.class_name,
            module_name: values.module_name,
            business_name: values.business_name,
            function_name: values.function_name,
            options
          }
        }],
        refresh: [{ queryId: 'gen.configs', params: {} }],
        audit: { module: 'generator', action: 'config-save', params: { table: current.table } }
      });
      configs = result.results[0].data.rows;
      toast('生成配置已保存', 'success');
      await loadTable(current.table);
    }});
  });

  copyButton.addEventListener('click', async () => {
    if (!current) return;
    try {
      await navigator.clipboard.writeText(fileContent(activeFile));
      toast('代码已复制', 'success');
    } catch { toast('复制失败，请手动选择代码', 'error'); }
  });

  installButton.addEventListener('click', async () => {
    if (!current) { toast('请先选择数据表', 'error'); return; }
    installButton.disabled = true;
    try {
      const config = configFor(current.table);
      const businessName = current.meta.businessName;
      const options = {
        ...(config.options || {}),
        route_key: config.route_key || `generated/${businessName}`,
        permission: config.permission || `generated:${businessName}:list`,
        page_title: config.page_title || config.function_name || current.table,
        menu_name: config.menu_name || config.page_title || current.table
      };
      const result = await client.transact({
        statements: [{ statementId: 'gen.install', params: { table_name: current.table, business_name: businessName, options } }],
        audit: { module: 'generator', action: 'install', params: { table: current.table } }
      });
      const installed = result.statementResults[0];
      toast(`已安装到应用：${installed.pageKey}`, 'success');
      location.hash = `#/${installed.pageKey}`;
    } catch (error) { toast(error.message, 'error', 5000); }
    finally { installButton.disabled = false; }
  });

  downloadButton.addEventListener('click', async () => {
    if (!current) { toast('请先选择数据表', 'error'); return; }
    downloadButton.disabled = true;
    try {
      const { zipSync, strToU8 } = await import('fflate');
      const root = `${current.meta.businessName}-crud/`;
      const entries = {};
      for (const [path, content] of Object.entries(current.files)) entries[root + path] = strToU8(content);
      const bytes = zipSync(entries);
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/zip' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `${current.meta.businessName}-crud.zip`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast('ZIP 已下载', 'success');
    } catch (error) { toast(error.message, 'error', 5000); }
    finally { downloadButton.disabled = false; }
  });

  renderTableList();
  page.append(panel);
  return page;
}
