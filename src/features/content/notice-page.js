import { createDataTable, escapeHtml, simpleStatus } from '../../ui/table.js';
import { createForm, getFormValues } from '../../ui/form.js';
import { openModal, confirmDialog } from '../../ui/modal.js';
import { toast } from '../../ui/toast.js';
import { icon } from '../../ui/icons.js';
import { navigate, parseRoute } from '../../ui/router.js';
import { sanitizeRichText } from '../../ui/rich-text.js';
import { statusOptions, sexOptions, auditParams, runTransaction, pageHeading, createSimpleCrudPage } from '../shared/page-kit.js';

const noticePage = createSimpleCrudPage({
  title: '通知公告', entity: 'notice', queryId: 'notice.list', statementId: 'notice', idKey: 'notice_id', titleKey: 'notice_title',
  addPermission: 'content:notice:add', editPermission: 'content:notice:edit', deletePermission: 'content:notice:remove',
  additionalRowActions: (client, user) => [
    { key: 'view', label: '查看', onClick: async ({ row }) => {
      await client.transact({ operation: 'notice.read', entity: 'notice', statements: [{ statementId: 'notice.read', params: { userId: user.userId, noticeId: row.notice_id } }], audit: { module: 'notice', action: 'read', params: { noticeId: row.notice_id } } });
      const notice = await client.query('notice.detail', { noticeId: row.notice_id });
      const content = document.createElement('div');
      content.className = 'notice-content';
      content.innerHTML = sanitizeRichText(notice.notice_content || '');
      openModal({ title: notice.notice_title, content, submitText: '关闭', width: 680 });
    }},
    { key: 'readers', label: '已读用户', onClick: async ({ row }) => {
      const result = await client.query('notice.readUsers', { noticeId: row.notice_id });
      const content = document.createElement('div');
      content.innerHTML = result.rows.length
        ? `<ul class="reader-list">${result.rows.map((reader) => `<li>${escapeHtml(reader.user_name || reader.login_name)}<span>${escapeHtml(reader.read_time)}</span></li>`).join('')}</ul>`
        : '<p class="boot-detail">暂无已读用户</p>';
      openModal({ title: `已读用户 · ${row.notice_title}`, content, submitText: '关闭', width: 560 });
    }}
  ],
  columns: [{ key: 'notice_id', label: '编号' }, { key: 'notice_title', label: '标题' }, { key: 'notice_type', label: '类型' }, { key: 'status', label: '状态', render: simpleStatus }, { key: 'read_count', label: '已读人数' }, { key: 'create_time', label: '创建时间' }],
  filters: [{ key: 'noticeTitle', label: '标题', placeholder: '公告标题' }, { key: 'noticeType', label: '类型', type: 'select', options: [{ value: '1', label: '通知' }, { value: '2', label: '公告' }] }, { key: 'status', label: '状态', type: 'select', options: statusOptions }],
  fields: [{ name: 'notice_title', label: '公告标题', required: true }, { name: 'notice_type', label: '公告类型', type: 'select', value: '2', options: [{ value: '1', label: '通知' }, { value: '2', label: '公告' }] }, { name: 'status', label: '状态', type: 'select', value: '0', options: statusOptions }, { name: 'notice_content', label: '公告内容', type: 'rich-text', wide: true, required: true }, { name: 'remark', label: '备注', type: 'textarea', wide: true }]
});
export { noticePage };
