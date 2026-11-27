import { createDataTable } from '../../ui/table.js';
import { createForm, getFormValues } from '../../ui/form.js';
import { openModal, confirmDialog } from '../../ui/modal.js';
import { toast } from '../../ui/toast.js';
import { auditParams, runTransaction, pageHeading } from '../shared/page-kit.js';

const metricOptions = [
  { value: 'users', label: '用户数量' },
  { value: 'roles', label: '角色数量' },
  { value: 'notices', label: '有效公告' },
  { value: 'online', label: '在线会话' },
  { value: 'operations', label: '操作日志' },
  { value: 'tables', label: '数据表' },
  { value: 'db_bytes', label: '数据库字节' },
  { value: 'storage_usage', label: '存储占用' },
  { value: 'queue_length', label: 'Worker 队列' }
];

export async function alertCenterPage({ client }) {
  const page = document.createElement('div');
  page.className = 'page-stack';
  page.append(pageHeading('告警中心', '基于真实指标快照的阈值告警'));
  let ruleTable;
  let eventTable;

  function openEditor(row = null) {
    const form = createForm({
      values: row ? { ...row, compare_operator: row.operator } : { metric: 'operations', compare_operator: '>', threshold: 0, duration_seconds: 0, enabled: '1' },
      fields: [
        { name: 'rule_name', label: '规则名称', required: true },
        { name: 'metric', label: '指标', type: 'select', options: metricOptions },
        { name: 'compare_operator', label: '比较符', type: 'select', options: ['>', '>=', '<', '<=', '==', '!='].map((value) => ({ value, label: value })) },
        { name: 'threshold', label: '阈值', type: 'number', required: true },
        { name: 'duration_seconds', label: '持续时间（秒）', type: 'number', value: 0 },
        { name: 'enabled', label: '启用', type: 'select', options: [{ value: '1', label: '启用' }, { value: '0', label: '停用' }] }
      ]
    });
    openModal({ title: `${row ? '编辑' : '新增'}告警规则`, content: form, width: 640, onSubmit: async () => {
      const data = getFormValues(form);
      await runTransaction(client, {
        statements: [{ statementId: 'alert.ruleSave', params: { ...data, rule_id: row?.rule_id || 0 } }],
        audit: auditParams('alert', row ? 'update' : 'insert', data)
      });
      ruleTable.refresh();
    }});
  }

  ruleTable = createDataTable({
    title: '告警规则',
    client,
    queryId: 'alert.ruleList',
    pageSize: 20,
    columns: [
      { key: 'rule_name', label: '规则' },
      { key: 'metric', label: '指标' },
      { key: 'operator', label: '比较符' },
      { key: 'threshold', label: '阈值' },
      { key: 'duration_seconds', label: '持续秒数' },
      { key: 'enabled', label: '启用', render: (row) => row.enabled ? '是' : '否' },
      { key: 'last_status', label: '状态' }
    ],
    actions: [{ label: '新增规则', icon: 'plus', primary: true, onClick: () => openEditor() }],
    rowActions: [
      { key: 'edit', label: '编辑', onClick: ({ row }) => openEditor(row) },
      { key: 'delete', label: '删除', danger: true, onClick: async ({ row }) => {
        if (!(await confirmDialog(`确定删除规则 ${row.rule_name}？`))) return;
        await runTransaction(client, { statements: [{ statementId: 'alert.ruleDelete', params: { rule_id: row.rule_id } }], audit: auditParams('alert', 'delete', { id: row.rule_id }) });
        ruleTable.refresh();
        eventTable.refresh();
      }}
    ]
  });

  eventTable = createDataTable({
    title: '告警事件',
    client,
    queryId: 'alert.eventList',
    pageSize: 20,
    columns: [
      { key: 'rule_name', label: '规则' },
      { key: 'metric', label: '指标' },
      { key: 'value', label: '值' },
      { key: 'threshold', label: '阈值' },
      { key: 'status', label: '状态' },
      { key: 'message', label: '消息' },
      { key: 'create_time', label: '时间' }
    ],
    filters: [{ key: 'status', label: '状态', type: 'select', options: [{ value: 'alert', label: '告警' }, { value: 'recovered', label: '恢复' }] }],
    rowActions: [{ key: 'ack', label: '确认', onClick: async ({ row }) => {
      await runTransaction(client, { statements: [{ statementId: 'alert.eventAck', params: { event_id: row.event_id } }], audit: auditParams('alert', 'ack', { id: row.event_id }) });
      eventTable.refresh();
    }}]
  });

  page.append(ruleTable.element, eventTable.element);
  return page;
}
