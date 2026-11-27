import { createDataTable, escapeHtml } from '../../ui/table.js';
import { openModal, confirmDialog } from '../../ui/modal.js';
import { toast } from '../../ui/toast.js';
import { icon } from '../../ui/icons.js';
import { statusOptions, auditParams } from '../shared/page-kit.js';

function downloadCsv(filename, rows) {
  const escape = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;
  const headers = ['info_id', 'login_name', 'ipaddr', 'status', 'msg', 'login_time'];
  const content = [headers.join(','), ...rows.map((row) => headers.map((key) => escape(row[key])).join(','))].join('\n');
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function loginLogPage({ client }) {
  let table;
  table = createDataTable({
    title: '登录日志', client, queryId: 'loginLog.list',
    columns: [{ key: 'info_id', label: '编号' }, { key: 'login_name', label: '账号' }, { key: 'ipaddr', label: 'IP' }, { key: 'status', label: '状态', render: (row) => row.status === '0' ? '<span class="status-tag success">成功</span>' : '<span class="status-tag danger">失败</span>' }, { key: 'msg', label: '消息' }, { key: 'login_time', label: '时间' }],
    filters: [{ key: 'loginName', label: '账号', placeholder: '登录账号' }, { key: 'status', label: '状态', type: 'select', options: statusOptions }],
    actions: [
      { label: '导出', icon: 'database', permission: 'audit:loginlog:list', onClick: async () => {
        const result = await client.query('loginLog.list', { page: 1, pageSize: 100 });
        downloadCsv('login-log.csv', result.rows);
        toast('登录日志已导出', 'success');
      }},
      { label: '清空', icon: 'trash', permission: 'audit:loginlog:clear', onClick: async () => {
        if (!(await confirmDialog('确定清空全部登录日志？', { confirmText: '清空' }))) return;
        await client.transact({ operation: 'loginLog.clear', entity: 'loginLog', statements: [{ statementId: 'loginLog.clear' }], refresh: [{ queryId: 'loginLog.list', params: {} }], audit: auditParams('loginLog', 'clear') });
        table.refresh();
      }}
    ],
    rowActions: [{ key: 'detail', label: '详情', onClick: async ({ row }) => {
      const detail = await client.query('loginLog.detail', { infoId: row.info_id });
      const content = document.createElement('div');
      content.className = 'log-detail';
      content.innerHTML = `<dl><dt>账号</dt><dd>${escapeHtml(detail.login_name)}</dd><dt>IP</dt><dd>${escapeHtml(detail.ipaddr)}</dd><dt>浏览器</dt><dd>${escapeHtml(detail.browser)}</dd><dt>系统</dt><dd>${escapeHtml(detail.os)}</dd><dt>消息</dt><dd>${escapeHtml(detail.msg)}</dd><dt>时间</dt><dd>${escapeHtml(detail.login_time)}</dd></dl>`;
      openModal({ title: `登录日志 #${detail.info_id}`, content, submitText: '关闭', width: 560 });
    }}]
  });
  return table.element;
}
