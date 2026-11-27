import { createDataTable, simpleStatus } from '../../ui/table.js';
import { toast } from '../../ui/toast.js';
import { statusOptions, auditParams, runTransaction, pageHeading, createSimpleCrudPage } from '../shared/page-kit.js';
import { shouldRunJob } from './cron.js';

const jobCrudPage = createSimpleCrudPage({
  title: '本地任务', entity: 'job', queryId: 'job.list', statementId: 'job', idKey: 'job_id', titleKey: 'job_name',
  addPermission: 'tools:job:add', editPermission: 'tools:job:edit', deletePermission: 'tools:job:remove',
  additionalRowActions: (client, user, refresh) => [{ key: 'run', label: '执行', permission: 'tools:job:run', onClick: async ({ row }) => {
    await runTransaction(client, { operation: 'job.run', entity: 'job', statements: [{ statementId: 'job.run', params: { jobName: row.job_name, invokeTarget: row.invoke_target } }], audit: auditParams('job', 'run', { id: row.job_id }) });
    refresh();
  }}],
  columns: [{ key: 'job_id', label: '编号' }, { key: 'job_name', label: '任务名称' }, { key: 'invoke_target', label: '调用目标' }, { key: 'cron_expression', label: 'Cron' }, { key: 'status', label: '状态', render: simpleStatus }],
  filters: [{ key: 'keyword', label: '关键词', placeholder: '任务名称' }, { key: 'status', label: '状态', type: 'select', options: statusOptions }],
  fields: [
    { name: 'job_name', label: '任务名称', required: true },
    { name: 'job_group', label: '任务组', value: 'DEFAULT' },
    { name: 'invoke_target', label: '调用目标', type: 'select', required: true, options: [{ value: 'audit.cleanup', label: '清理过期审计' }, { value: 'db.check', label: '数据库完整性检查' }, { value: 'db.checkpoint', label: '数据库检查点' }] },
    { name: 'cron_expression', label: 'Cron 表达式', placeholder: '例如 */5 * * * *，留空每分钟' },
    { name: 'misfire_policy', label: '错过策略', type: 'select', value: '3', options: [{ value: '1', label: '立即' }, { value: '2', label: '跳过' }, { value: '3', label: '下次' }] },
    { name: 'concurrent', label: '允许并发', type: 'select', value: '1', options: [{ value: '0', label: '否' }, { value: '1', label: '是' }] },
    { name: 'status', label: '状态', type: 'select', value: '1', options: statusOptions },
    { name: 'remark', label: '备注', type: 'textarea', wide: true }
  ]
});

export async function jobPage(context) {
  const { client } = context;
  const crud = await jobCrudPage(context);
  const page = document.createElement('div');
  page.className = 'page-stack';
  page.append(pageHeading('本地任务', '仅在页面打开期间运行；关闭页面后自动暂停'));
  const logs = createDataTable({
    title: '执行日志', client, queryId: 'job.logList', pageSize: 10,
    columns: [{ key: 'job_log_id', label: '编号' }, { key: 'job_name', label: '任务' }, { key: 'invoke_target', label: '动作' }, { key: 'status', label: '状态', render: (row) => row.status === '0' ? '<span class="status-tag success">成功</span>' : '<span class="status-tag danger">失败</span>' }, { key: 'start_time', label: '开始时间' }, { key: 'end_time', label: '结束时间' }],
    filters: []
  });
  let running = false;
  const lastRuns = new Map();
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      const now = new Date();
      const result = await client.query('job.list', { page: 1, pageSize: 100 });
      for (const job of result.rows.filter((item) => item.status === '0')) {
        if (!lastRuns.has(job.job_id)) lastRuns.set(job.job_id, now);
        if (!shouldRunJob(job, now, lastRuns.get(job.job_id))) continue;
        await client.transact({ operation: 'job.run', entity: 'job', statements: [{ statementId: 'job.run', params: { jobName: job.job_name, invokeTarget: job.invoke_target } }], audit: auditParams('job', 'scheduled-run', { id: job.job_id }) });
        lastRuns.set(job.job_id, now);
      }
      logs.refresh();
    } catch (error) { toast(error.message, 'error', 5000); }
    finally { running = false; }
  }, 15000);
  const schedulerPanel = document.createElement('section');
  schedulerPanel.className = 'panel scheduler-panel';
  schedulerPanel.innerHTML = `<div><strong>后台调度器</strong><span data-scheduler-status>读取状态中…</span></div><div class="panel-actions"><button class="button ghost" data-scheduler-pause>暂停</button><button class="button ghost" data-scheduler-resume>恢复</button></div>`;
  async function refreshSchedulerStatus() {
    try {
      const status = await client.schedulerStatus();
      schedulerPanel.querySelector('[data-scheduler-status]').textContent = status.enabled
        ? `运行中${status.lastRun?.at ? ` · 最近 ${status.lastRun.at}` : ''}`
        : '已暂停';
    } catch { schedulerPanel.querySelector('[data-scheduler-status]').textContent = '不可用'; }
  }
  schedulerPanel.querySelector('[data-scheduler-pause]').addEventListener('click', () => { client.pauseScheduler(); refreshSchedulerStatus(); });
  schedulerPanel.querySelector('[data-scheduler-resume]').addEventListener('click', () => { client.resumeScheduler(); refreshSchedulerStatus(); });
  const previousSchedulerStatus = client.onSchedulerStatus;
  client.onSchedulerStatus = () => refreshSchedulerStatus();
  refreshSchedulerStatus();
  page._cleanup = () => {
    clearInterval(timer);
    client.onSchedulerStatus = previousSchedulerStatus;
  };
  page.append(schedulerPanel, crud, logs.element);
  return page;
}
