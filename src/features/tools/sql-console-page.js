import { escapeHtml } from '../../ui/table.js';
import { confirmDialog } from '../../ui/modal.js';
import { icon } from '../../ui/icons.js';
import { pageHeading } from '../shared/page-kit.js';
import { hasPermission } from '../../ui/permission.js';

export async function sqlConsolePage({ client }) {
  const page = document.createElement('div');
  page.className = 'page-stack';
  page.append(pageHeading('SQL 控制台', '默认只读；支持参数绑定、执行计划和写事务'));
  const panel = document.createElement('section');
  panel.className = 'panel sql-panel';
  panel.innerHTML = `<div class="sql-toolbar"><label>模式 <select data-mode><option value="read">只读</option><option value="write">写模式</option></select></label><label>最大行数 <input type="number" min="1" max="5000" value="500" data-max-rows></label><label>超时(ms) <input type="number" min="50" max="30000" value="5000" data-max-ms></label><button class="button ghost" data-explain>${icon('search')}执行计划</button><button class="button primary" data-run>${icon('sql')}执行</button></div><textarea class="sql-editor" spellcheck="false">SELECT * FROM sys_user WHERE del_flag = '0' ORDER BY user_id;</textarea><label class="sql-params">绑定参数 JSON<textarea data-params placeholder="[] 或 {&quot;userId&quot;:1}">[]</textarea></label><div class="sql-result"></div>`;
  const editor = panel.querySelector('.sql-editor');
  const mode = panel.querySelector('[data-mode]');
  const maxRows = panel.querySelector('[data-max-rows]');
  const maxMs = panel.querySelector('[data-max-ms]');
  const paramsInput = panel.querySelector('[data-params]');
  const result = panel.querySelector('.sql-result');

  function readParams() {
    try { return JSON.parse(paramsInput.value || '[]'); }
    catch { throw new Error('参数必须是合法 JSON 数组或对象'); }
  }

  async function run(explain = false) {
    const selectedMode = mode.value;
    if (selectedMode === 'write' && !(await confirmDialog('写模式可能修改数据库，确定继续？', { title: '写操作确认', confirmText: '执行写操作' }))) return;
    try {
      const sql = explain ? `EXPLAIN QUERY PLAN ${editor.value}` : editor.value;
      const data = await client.runSql({ sql, mode: explain ? 'read' : selectedMode, params: readParams(), maxRows: Number(maxRows.value) || 500, maxMs: Number(maxMs.value) || 5000 });
      result.innerHTML = `<p class="sql-meta">影响 ${data.changes} 行，耗时 ${data.durationMs.toFixed(1)} ms${data.truncated ? '，结果已截断' : ''}</p><div class="table-wrap"><table><thead><tr>${data.columns.map((key) => `<th>${escapeHtml(key)}</th>`).join('')}</tr></thead><tbody>${data.rows.map((row) => `<tr>${data.columns.map((key) => `<td>${escapeHtml(row[key])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    } catch (error) {
      result.innerHTML = `<p class="error-text">${escapeHtml(error.message)}</p>`;
    }
  }

  panel.querySelector('[data-run]').hidden = !hasPermission('tools:sql:execute');
  panel.querySelector('[data-explain]').hidden = !hasPermission('tools:sql:execute');
  panel.querySelector('[data-run]').addEventListener('click', () => run(false));
  panel.querySelector('[data-explain]').addEventListener('click', () => run(true));
  page.append(panel);
  return page;
}
