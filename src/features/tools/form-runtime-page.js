import { toast } from '../../ui/toast.js';
import { escapeHtml } from '../../ui/table.js';
import { pageHeading } from '../shared/page-kit.js';
import { createRuntimeForm, readRuntimeForm } from './form-runtime.js';

export async function formRuntimePage({ client, params = {}, navigate }) {
  const page = document.createElement('div');
  page.className = 'page-stack';
  const formKey = String(params.formKey || '');
  if (!formKey) {
    page.append(pageHeading('填写表单', '缺少表单标识'));
    page.insertAdjacentHTML('beforeend', '<section class="panel error-panel"><h2>无法打开表单</h2><p>链接中缺少 formKey。</p></section>');
    return page;
  }
  const definition = await client.query('form.published', { formKey });
  if (!definition) {
    page.append(pageHeading('填写表单', '表单未发布或不存在'));
    page.insertAdjacentHTML('beforeend', '<section class="panel error-panel"><h2>表单不可用</h2><p>该表单尚未发布、已下线或已被删除。</p></section>');
    return page;
  }

  page.append(pageHeading(escapeHtml(definition.form_name), escapeHtml(definition.description || `版本 ${definition.published_version}`)));
  const panel = document.createElement('section');
  panel.className = 'panel form-runtime-panel';
  const { form, settings, definition: normalizedDefinition } = createRuntimeForm({
    definition: definition.definition,
    settings: definition.settings
  });
  const actions = document.createElement('div');
  actions.className = 'form-runtime-actions';
  const submit = document.createElement('button');
  submit.className = 'button primary';
  submit.textContent = settings.submitText;
  const back = document.createElement('button');
  back.className = 'button ghost';
  back.textContent = '返回表单中心';
  back.addEventListener('click', () => navigate('tools/form-center'));
  actions.append(submit, back);
  panel.append(form, actions);
  page.append(panel);

  submit.addEventListener('click', async () => {
    submit.disabled = true;
    try {
      const payload = readRuntimeForm(form, normalizedDefinition);
      for (const field of normalizedDefinition.fields.filter((item) => item.type === 'file')) {
        const file = payload[field.name];
        if (!(file instanceof File)) continue;
        const bytes = new Uint8Array(await file.arrayBuffer());
        const digest = await crypto.subtle.digest('SHA-256', bytes);
        const sha256 = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
        payload[field.name] = { fileName: file.name, mimeType: file.type, size: file.size, bytes: Array.from(bytes), sha256 };
      }
      const result = await client.transact({
        operation: 'form.submit',
        entity: 'form',
        statements: [{ statementId: 'form.submit', params: { form_key: formKey, payload } }],
        audit: { module: 'form', action: 'submit', params: { formKey } }
      });
      const success = document.createElement('section');
      success.className = 'panel form-success';
      const title = document.createElement('h2');
      title.textContent = settings.successMessage || '提交成功';
      const detail = document.createElement('p');
      detail.textContent = `提交编号：${result.submissionId}`;
      const again = document.createElement('button');
      again.className = 'button primary';
      again.textContent = '再次填写';
      again.addEventListener('click', () => location.reload());
      const center = document.createElement('button');
      center.className = 'button ghost';
      center.textContent = '返回表单中心';
      center.addEventListener('click', () => navigate('tools/form-center'));
      const successActions = document.createElement('div');
      successActions.className = 'form-runtime-actions';
      successActions.append(again, center);
      success.append(title, detail, successActions);
      page.replaceChildren(success);
    } catch (error) {
      toast(error.message, 'error', 5000);
      submit.disabled = false;
    }
  });

  return page;
}
