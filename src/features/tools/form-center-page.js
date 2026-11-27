import { createDataTable } from '../../ui/table.js';
import { pageHeading } from '../shared/page-kit.js';

export async function formCenterPage({ client, navigate }) {
  const page = document.createElement('div');
  page.className = 'page-stack';
  page.append(pageHeading('表单中心', '选择已发布表单进行填写'));
  const table = createDataTable({
    title: '可填写表单',
    client,
    queryId: 'form.publishedList',
    pageSize: 20,
    columns: [
      { key: 'form_name', label: '表单名称' },
      { key: 'form_key', label: '表单标识' },
      { key: 'description', label: '说明' },
      { key: 'published_version', label: '版本' },
      { key: 'published_at', label: '发布时间' }
    ],
    filters: [{ key: 'keyword', label: '关键词', placeholder: '表单名称或标识' }],
    rowActions: [{
      key: 'fill',
      label: '填写',
      onClick: ({ row }) => navigate('tools/form-fill', { formKey: row.form_key })
    }]
  });
  page.append(table.element);
  return page;
}
