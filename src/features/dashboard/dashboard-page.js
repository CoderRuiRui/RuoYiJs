import { icon } from '../../ui/icons.js';
import { createSparkline } from '../../ui/sparkline.js';
import { pageHeading } from '../shared/page-kit.js';

export async function dashboardPage({ client }) {
  const [data, history] = await Promise.all([
    client.query('dashboard.summary'),
    client.query('metric.history', { hours: 24 })
  ]);
  const page = document.createElement('div');
  page.className = 'page-stack';
  page.append(pageHeading('工作台', '所有数字来自当前 SQLite 数据库'));
  const cards = document.createElement('div');
  cards.className = 'metric-grid';
  const metrics = [
    ['用户数量', data.users, 'user'],
    ['角色数量', data.roles, 'role'],
    ['有效公告', data.notices, 'notice'],
    ['在线会话', data.online, 'online'],
    ['操作日志', data.operations, 'log'],
    ['数据表', data.tables, 'database']
  ];
  cards.innerHTML = metrics.map(([label, value, iconName]) => `
    <article class="metric-card"><div class="metric-icon">${icon(iconName, 22)}</div><div><span>${label}</span><strong>${value}</strong></div></article>`).join('');
  const trends = document.createElement('section');
  trends.className = 'panel trend-panel';
  trends.innerHTML = '<h2>最近 24 小时趋势</h2>';
  const trendGrid = document.createElement('div');
  trendGrid.className = 'trend-grid';
  for (const [label, key, color] of [['用户数量', 'users', '#0969da'], ['操作日志', 'operations', '#7e22ce'], ['数据库大小', 'db_bytes', '#15803d']]) {
    const card = document.createElement('article');
    card.className = 'trend-card';
    const title = document.createElement('span');
    title.textContent = label;
    card.append(title, createSparkline({ values: history.rows.map((row) => row[key]), color }));
    trendGrid.append(card);
  }
  trends.append(trendGrid);
  page.append(cards, trends);
  return page;
}
