import { escapeHtml } from '../../ui/table.js';
import { pageHeading } from '../shared/page-kit.js';

export async function dataDictionaryPage({ client }) {
  const [data, protocol] = await Promise.all([
    client.query('dataDictionary.tables'),
    client.query('dataDictionary.protocol')
  ]);
  const page = document.createElement('div');
  page.className = 'page-stack';
  page.append(pageHeading('数据字典', '表、列、索引、行数与 Worker 协议来自真实 SQLite/注册表'));
  const panel = document.createElement('section');
  panel.className = 'panel';
  panel.innerHTML = data.rows.map((table) => `<details class="dict-details"><summary>${escapeHtml(table.table)} <span>${table.columns.length} 列 · ${table.rowCount} 行 · ${table.indexes.length} 索引</span></summary><div class="table-wrap"><table><thead><tr><th>列名</th><th>类型</th><th>非空</th><th>主键</th><th>默认值</th></tr></thead><tbody>${table.columns.map((column) => `<tr><td>${escapeHtml(column.name)}</td><td>${escapeHtml(column.type)}</td><td>${column.notNull ? '是' : '否'}</td><td>${column.primaryKey ? '是' : '否'}</td><td>${escapeHtml(column.defaultValue ?? '')}</td></tr>`).join('')}</tbody></table></div><div class="index-list"><strong>索引</strong>${table.indexes.length ? table.indexes.map((index) => `<span>${escapeHtml(index.name)}${index.unique ? ' UNIQUE' : ''}: ${index.columns.map(escapeHtml).join(', ')}</span>`).join('') : '<span>无</span>'}</div></details>`).join('');
  const protocolPanel = document.createElement('section');
  protocolPanel.className = 'panel';
  protocolPanel.style.padding = '20px';
  const meta = protocol.meta || {};
  protocolPanel.innerHTML = `<h2>Worker 协议</h2><p class="panel-subtitle">v${escapeHtml(meta.version)} · ${meta.queryCount} 个 query · ${meta.statementCount} 个 statement · ${meta.sharedMessageCount} 个共享消息</p>`;
  for (const [group, values] of Object.entries(protocol)) {
    if (group === 'meta' || !Array.isArray(values)) continue;
    const heading = document.createElement('h3');
    heading.textContent = group;
    const list = document.createElement('div');
    list.className = 'protocol-list';
    for (const value of values) {
      const code = document.createElement('code');
      code.textContent = value;
      list.append(code);
    }
    protocolPanel.append(heading, list);
  }
  page.append(panel, protocolPanel);
  return page;
}
