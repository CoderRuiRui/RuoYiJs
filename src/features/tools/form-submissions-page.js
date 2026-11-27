import { createDataTable } from '../../ui/table.js';
import { openModal } from '../../ui/modal.js';
import { toast } from '../../ui/toast.js';
import { pageHeading } from '../shared/page-kit.js';

function csvCell(value) {
  const text = String(value ?? '');
  return `"${text.replaceAll('"', '""')}"`;
}

function displayValue(value) {
  if (Array.isArray(value)) return value.join('、');
  if (value === null || value === undefined || value === '') return '-';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

export async function formSubmissionsPage({ client }) {
  const forms = await client.query('form.list', { page: 1, pageSize: 100 });
  const page = document.createElement('div');
  page.className = 'page-stack';
  page.append(pageHeading('提交记录', '查看表单提交数据并导出 CSV'));

  async function showDetail(submissionId) {
    const detail = await client.query('form.submissionDetail', { submissionId });
    if (!detail) throw new Error('提交记录不存在');
    let definition = { fields: [] };
    try { definition = JSON.parse(detail.definition_json || '{"fields":[]}'); }
    catch { definition = { fields: [] }; }
    const content = document.createElement('div');
    content.className = 'submission-detail';
    const meta = document.createElement('dl');
    for (const [label, value] of [
      ['提交编号', detail.submission_id],
      ['表单', detail.form_name],
      ['提交人', detail.submitted_name || detail.login_name],
      ['表单版本', detail.form_version],
      ['提交时间', detail.create_time]
    ]) {
      const term = document.createElement('dt');
      term.textContent = label;
      const description = document.createElement('dd');
      description.textContent = String(value);
      meta.append(term, description);
    }
    const list = document.createElement('dl');
    for (const field of definition.fields || []) {
      const term = document.createElement('dt');
      term.textContent = field.label || field.name;
      const description = document.createElement('dd');
      description.textContent = displayValue(detail.payload?.[field.name]);
      list.append(term, description);
    }
    content.append(meta, list);
    const attachments = await client.query('form.attachmentList', { submissionId });
    if (attachments.rows.length) {
      const heading = document.createElement('h3');
      heading.textContent = '附件';
      const attachmentList = document.createElement('div');
      attachmentList.className = 'submission-attachments';
      for (const attachment of attachments.rows) {
        const button = document.createElement('button');
        button.className = 'button ghost';
        button.textContent = `${attachment.file_name} (${Math.ceil(attachment.size_bytes / 1024)} KB)`;
        button.addEventListener('click', async () => {
          const data = await client.query('form.attachmentData', { attachmentId: attachment.attachment_id });
          if (!data?.data) return;
          const url = URL.createObjectURL(new Blob([data.data], { type: data.mime_type }));
          const link = document.createElement('a');
          link.href = url;
          link.download = data.file_name;
          link.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        });
        attachmentList.append(button);
      }
      content.append(heading, attachmentList);
    }
    openModal({ title: '提交详情', content, submitText: '关闭', width: 680 });
  }

  const table = createDataTable({
    title: '表单提交',
    client,
    queryId: 'form.submissionList',
    pageSize: 20,
    columns: [
      { key: 'submission_id', label: '编号' },
      { key: 'form_name', label: '表单' },
      { key: 'submitted_name', label: '提交人' },
      { key: 'form_version', label: '版本' },
      { key: 'create_time', label: '提交时间' }
    ],
    filters: [
      { key: 'formId', label: '表单', type: 'select', options: forms.rows.map((form) => ({ value: String(form.form_id), label: form.form_name })) },
      { key: 'submittedBy', label: '提交人 ID', type: 'number' },
      { key: 'startDate', label: '开始日期', type: 'date' },
      { key: 'endDate', label: '结束日期', type: 'date' }
    ],
    rowActions: [{ key: 'detail', label: '详情', onClick: ({ row }) => showDetail(row.submission_id).catch((error) => toast(error.message, 'error', 5000)) }]
  });

  const exportButton = document.createElement('button');
  exportButton.className = 'button ghost';
  exportButton.textContent = '导出 CSV';
  exportButton.addEventListener('click', async () => {
    exportButton.disabled = true;
    try {
      const filters = { ...table.state.values };
      const rows = [];
      let pageNo = 1;
      while (true) {
        const result = await client.query('form.submissionList', { ...filters, page: pageNo, pageSize: 100 });
        rows.push(...result.rows);
        if (rows.length >= result.total || result.rows.length === 0) break;
        pageNo += 1;
      }
      let selectedFormId = Number(filters.formId) || 0;
      if (!selectedFormId && rows.length && rows.every((row) => Number(row.form_id) === Number(rows[0].form_id))) {
        selectedFormId = Number(rows[0].form_id);
      }
      let fields = [];
      if (selectedFormId) {
        const detail = await client.query('form.detail', { formId: selectedFormId });
        fields = detail?.definition?.fields || [];
      }
      const headers = ['提交编号', '表单', '提交人', '版本', '提交时间', ...(selectedFormId ? fields.map((field) => field.label || field.name) : ['提交内容 JSON'])];
      const lines = [headers.map(csvCell).join(',')];
      for (const row of rows) {
        const values = [row.submission_id, row.form_name, row.submitted_name || row.login_name, row.form_version, row.create_time];
        if (selectedFormId) {
          const detail = await client.query('form.submissionDetail', { submissionId: row.submission_id });
          for (const field of fields) values.push(displayValue(detail?.payload?.[field.name]));
        } else {
          const detail = await client.query('form.submissionDetail', { submissionId: row.submission_id });
          values.push(JSON.stringify(detail?.payload || {}));
        }
        lines.push(values.map(csvCell).join(','));
      }
      const blob = new Blob([`\uFEFF${lines.join('\n')}`], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'form-submissions.csv';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast('CSV 已导出', 'success');
    } catch (error) { toast(error.message, 'error', 5000); }
    finally { exportButton.disabled = false; }
  });
  table.element.querySelector('.panel-actions').append(exportButton);
  page.append(table.element);
  return page;
}
