import { createDataTable, escapeHtml } from '../../ui/table.js';
import { openModal, confirmDialog } from '../../ui/modal.js';
import { toast } from '../../ui/toast.js';
import { icon } from '../../ui/icons.js';
import { auditParams, runTransaction } from '../shared/page-kit.js';

function downloadCsv(filename, rows) {
  const escape = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;
  const headers = ['oper_id', 'module', 'business_type', 'oper_name', 'status', 'cost_time', 'oper_time', 'oper_param'];
  const content = [headers.join(','), ...rows.map((row) => headers.map((key) => escape(row[key])).join(','))].join('\n');
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function operLogPage({ client }) {
  let table;
  table = createDataTable({
    title: '操作日志', client, queryId: 'operLog.list',
    columns: [{ key: 'oper_id', label: '编号' }, { key: 'module', label: '模块' }, { key: 'business_type', label: '操作类型' }, { key: 'oper_name', label: '操作者' }, { key: 'status', label: '状态', render: (row) => row.status === 0 ? '<span class="status-tag success">成功</span>' : '<span class="status-tag danger">失败</span>' }, { key: 'cost_time', label: '耗时(ms)' }, { key: 'oper_time', label: '时间' }],
    filters: [{ key: 'module', label: '模块', placeholder: '模块名' }, { key: 'operName', label: '人员', placeholder: '操作者' }, { key: 'status', label: '状态', type: 'select', options: [{ value: '0', label: '成功' }, { value: '1', label: '失败' }] }],
    actions: [
      { label: '导出', icon: 'database', permission: 'audit:operlog:query', onClick: async () => {
        const result = await client.query('operLog.list', { page: 1, pageSize: 100 });
        downloadCsv('oper-log.csv', result.rows);
        toast('操作日志已导出', 'success');
      }},
      { label: '清空', icon: 'trash', permission: 'audit:operlog:clear', onClick: async () => {
        if (!(await confirmDialog('确定清空全部操作日志？', { confirmText: '清空' }))) return;
        await runTransaction(client, { operation: 'operLog.clear', entity: 'operLog', statements: [{ statementId: 'operLog.clear' }], audit: auditParams('operLog', 'clear') });
        table.refresh();
      }}
    ],
    rowActions: [{ key: 'detail', label: '详情', onClick: async ({ row }) => {
      const detail = await client.query('operLog.detail', { operId: row.oper_id });
      const content = document.createElement('div');
      content.className = 'log-detail';
      content.innerHTML = `<dl><dt>模块</dt><dd>${escapeHtml(detail.module)}</dd><dt>操作者</dt><dd>${escapeHtml(detail.oper_name)}</dd><dt>时间</dt><dd>${escapeHtml(detail.oper_time)}</dd><dt>参数摘要</dt><dd><pre>${escapeHtml(detail.oper_param)}</pre></dd><dt>结果</dt><dd><pre>${escapeHtml(detail.oper_result)}</pre></dd></dl>`;
      openModal({ title: `操作日志 #${detail.oper_id}`, content, submitText: '关闭', width: 680 });
    }}]
  });
  return table.element;
}
