import { pageHeading } from '../shared/page-kit.js';
import { createSparkline } from '../../ui/sparkline.js';
import { toast } from '../../ui/toast.js';

export async function monitorPage({ client }) {
  const [sqlite, storage, worker] = await Promise.all([
    client.query('monitor.sqlite'),
    client.query('monitor.storage'),
    client.status()
  ]);
  const page = document.createElement('div');
  page.className = 'page-stack';
  page.append(pageHeading('系统监控', '真实浏览器、SQLite 与历史指标'));
  const toolbar = document.createElement('div');
  toolbar.className = 'panel monitor-toolbar';
  toolbar.innerHTML = '<strong>历史趋势</strong><select data-range><option value="1">最近 1 小时</option><option value="24" selected>最近 24 小时</option><option value="168">最近 7 天</option></select>';
  const cards = document.createElement('div');
  cards.className = 'metric-grid';
  const metrics = [
    ['逻辑库大小', `${(sqlite.logicalBytes / 1024).toFixed(1)} KB`], ['页数', sqlite.pageCount], ['页大小', sqlite.pageSize],
    ['表数量', sqlite.tableCount], ['索引数量', sqlite.indexCount], ['打开语句', sqlite.openStatements],
    ['存储占用', storage.supported ? `${(storage.usage / 1024).toFixed(1)} KB` : '不支持'], ['存储配额', storage.supported ? `${(storage.quota / 1024 / 1024).toFixed(0)} MB` : '不支持'],
    ['Worker 队列', worker.queueLength], ['浏览器平台', navigator.platform], ['逻辑 CPU', navigator.hardwareConcurrency || '未知'], ['OPFS', Boolean(navigator.storage?.getDirectory) ? '支持' : '不支持']
  ];
  cards.innerHTML = metrics.map(([label, value]) => `<article class="metric-card"><div><span>${label}</span><strong>${escapeText(value)}</strong></div></article>`).join('');
  const trendPanel = document.createElement('section');
  trendPanel.className = 'panel trend-panel';
  const trendGrid = document.createElement('div');
  trendGrid.className = 'trend-grid';
  trendPanel.append(trendGrid);
  const range = toolbar.querySelector('[data-range]');
  async function renderTrends() {
    const history = await client.query('metric.history', { hours: Number(range.value) || 24 });
    trendGrid.replaceChildren();
    for (const [label, key, color] of [['数据库大小', 'db_bytes', '#0969da'], ['存储占用', 'storage_usage', '#15803d'], ['在线会话', 'online', '#7e22ce'], ['Worker 队列', 'queue_length', '#b45309']]) {
      const card = document.createElement('article');
      card.className = 'trend-card';
      const title = document.createElement('span');
      title.textContent = label;
      card.append(title, createSparkline({ values: history.rows.map((row) => row[key]), color }));
      trendGrid.append(card);
    }
  }
  range.addEventListener('change', () => renderTrends().catch((error) => toast(error.message, 'error', 5000)));
  await renderTrends();
  const panel = document.createElement('section');
  panel.className = 'panel';
  panel.style.padding = '20px';
  panel.innerHTML = `<h2>运行时信息</h2><dl class="runtime-list"><dt>VFS</dt><dd>${worker.vfs}</dd><dt>逻辑库</dt><dd>${worker.filename}</dd><dt>Schema</dt><dd>${worker.schemaVersion}</dd><dt>Seed</dt><dd>${worker.seedVersion}</dd><dt>User Agent</dt><dd>${escapeText(navigator.userAgent)}</dd></dl>`;
  page.append(cards, toolbar, trendPanel, panel);
  return page;
}

function escapeText(value) {
  return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}
