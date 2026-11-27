import { createForm, getFormValues } from '../../ui/form.js';
import { openModal, confirmDialog } from '../../ui/modal.js';
import { toast } from '../../ui/toast.js';
import { icon } from '../../ui/icons.js';
import { hasPermission } from '../../ui/permission.js';
import { pageHeading } from '../shared/page-kit.js';
import { FIELD_TYPES, DEFAULT_FORM_SETTINGS, validateDefinition, normalizeSettings } from '../../../shared/form-schema.js';
import { createRuntimeForm } from './form-runtime.js';

const fieldLabels = { text: '单行文本', textarea: '多行文本', number: '数字', email: '邮箱', tel: '电话', date: '日期', 'datetime-local': '日期时间', select: '下拉选择', 'multi-select': '多选', radio: '单选', checkbox: '复选框', file: '附件' };
const palette = FIELD_TYPES.map((type) => ({ type, label: fieldLabels[type] || type }));

function defaultField(type, index) {
  return {
    name: `field_${index + 1}`,
    label: palette.find((item) => item.type === type)?.label || type,
    type,
    required: false,
    placeholder: '',
    helpText: '',
    width: 1,
    options: ['select', 'multi-select', 'radio'].includes(type) ? [{ value: '1', label: '选项一' }] : undefined
  };
}

export async function formBuilderPage({ client }) {
  const definitions = await client.query('form.list', { page: 1, pageSize: 100 });
  const page = document.createElement('div');
  page.className = 'page-stack';
  page.append(pageHeading('表单构建器', '设计、版本化、发布并运行预览'));
  const panel = document.createElement('section');
  panel.className = 'panel builder-panel';
  panel.innerHTML = `
    <div class="builder-toolbar">
      <input data-form-name placeholder="表单名称" value="新建表单">
      <input data-form-key placeholder="表单 key">
      <select data-load><option value="">加载已有表单</option></select>
      <button class="button ghost" data-history>版本历史</button>
      <button class="button ghost" data-import>导入 JSON</button>
      <button class="button ghost" data-export>导出 JSON</button>
      <button class="button ghost" data-preview>预览</button>
      <button class="button ghost" data-unpublish>取消发布</button>
      <button class="button danger" data-delete>删除</button>
      <button class="button primary" data-save>保存草稿</button>
      <button class="button primary" data-publish>发布</button>
    </div>
    <div class="builder-mobile-tabs" data-mobile-tabs><button type="button" data-pane="palette">字段</button><button type="button" class="active" data-pane="canvas">画布</button><button type="button" data-pane="properties">属性</button></div>
    <div class="builder-settings">
      <label><span>表单说明</span><input data-description placeholder="可选"></label>
      <label><span>提交按钮</span><input data-submit-text></label>
      <label><span>成功提示</span><input data-success-message></label>
      <label><span>布局列数</span><select data-columns><option value="1">1 列</option><option value="2">2 列</option></select></label>
      <label><span>目标表</span><input data-target-table placeholder="可选，如 sys_notice"></label>
      <label><span>提交模式</span><select data-submit-mode><option value="json">仅 JSON</option><option value="insert">插入物理表</option><option value="update">更新物理表</option></select></label>
      <label><span>字段映射 JSON</span><input data-field-mapping placeholder='{"title":"notice_title"}'></label>
      <label><span>主键映射 JSON</span><input data-key-mapping placeholder='{"id":"notice_id"}'></label>
    </div>
    <div class="builder-layout" data-mobile-pane="canvas">
      <aside class="builder-palette" data-palette></aside>
      <div class="builder-canvas" data-canvas></div>
      <aside class="builder-properties" data-properties></aside>
    </div>
    <details class="builder-json"><summary>JSON 配置</summary><pre data-json></pre></details>`;

  const nameInput = panel.querySelector('[data-form-name]');
  const keyInput = panel.querySelector('[data-form-key]');
  const descriptionInput = panel.querySelector('[data-description]');
  const submitTextInput = panel.querySelector('[data-submit-text]');
  const successMessageInput = panel.querySelector('[data-success-message]');
  const columnsInput = panel.querySelector('[data-columns]');
  const targetTableInput = panel.querySelector('[data-target-table]');
  const submitModeInput = panel.querySelector('[data-submit-mode]');
  const fieldMappingInput = panel.querySelector('[data-field-mapping]');
  const keyMappingInput = panel.querySelector('[data-key-mapping]');
  const loadSelect = panel.querySelector('[data-load]');
  const paletteBox = panel.querySelector('[data-palette]');
  const canvas = panel.querySelector('[data-canvas]');
  const properties = panel.querySelector('[data-properties]');
  const jsonBox = panel.querySelector('[data-json]');
  const builderLayout = panel.querySelector('.builder-layout');
  panel.querySelector('[data-mobile-tabs]').addEventListener('click', (event) => {
    const button = event.target.closest('[data-pane]');
    if (!button) return;
    builderLayout.dataset.mobilePane = button.dataset.pane;
    panel.querySelectorAll('[data-mobile-tabs] [data-pane]').forEach((item) => item.classList.toggle('active', item === button));
  });
  let fields = [];
  let selected = -1;
  let currentId = 0;
  let currentVersion = 0;
  let currentStatus = '1';

  function settings() {
    const base = normalizeSettings({
      submitText: submitTextInput.value,
      successMessage: successMessageInput.value,
      columns: columnsInput.value
    });
    return {
      ...base,
      targetTable: targetTableInput.value.trim() || null,
      submitMode: submitModeInput.value,
      fieldMapping: fieldMappingInput.value.trim() ? JSON.parse(fieldMappingInput.value) : {},
      keyMapping: keyMappingInput.value.trim() ? JSON.parse(keyMappingInput.value) : {}
    };
  }

  function definition(requireFields = false) {
    return validateDefinition({ fields }, { requireFields });
  }

  function syncJson() {
    jsonBox.textContent = JSON.stringify({ fields, settings: settings() }, null, 2);
  }

  function syncActions() {
    panel.querySelector('[data-save]').hidden = !hasPermission('tools:form:build');
    panel.querySelector('[data-publish]').hidden = !hasPermission('tools:form:build');
    panel.querySelector('[data-unpublish]').hidden = !hasPermission('tools:form:build') || currentStatus !== '0';
    panel.querySelector('[data-delete]').hidden = !hasPermission('tools:form:build') || !currentId;
    panel.querySelector('[data-history]').hidden = !hasPermission('tools:form:build') || !currentId;
  }

  function renderCanvas() {
    canvas.replaceChildren();
    if (!fields.length) {
      const empty = document.createElement('div');
      empty.className = 'builder-empty';
      empty.textContent = '从左侧拖拽组件到画布';
      canvas.append(empty);
    }
    fields.forEach((field, index) => {
      const item = document.createElement('div');
      item.className = `builder-field ${selected === index ? 'selected' : ''}`;
      item.dataset.index = String(index);
      item.draggable = true;
      const head = document.createElement('div');
      head.className = 'builder-field-head';
      const title = document.createElement('strong');
      title.textContent = field.label || field.name;
      const tools = document.createElement('div');
      tools.className = 'builder-field-tools';
      for (const [action, label] of [['up', '上移'], ['down', '下移'], ['copy', '复制'], ['remove', '删除']]) {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.fieldAction = action;
        button.textContent = label;
        tools.append(button);
      }
      head.append(title, tools);
      const meta = document.createElement('span');
      meta.textContent = `${field.name} · ${field.type}${field.required ? ' · 必填' : ''}`;
      item.append(head, meta);
      item.addEventListener('click', (event) => {
        const action = event.target.closest('[data-field-action]')?.dataset.fieldAction;
        if (action === 'remove') fields.splice(index, 1);
        else if (action === 'copy') fields.splice(index + 1, 0, { ...structuredClone(field), name: `${field.name}_copy` });
        else if (action === 'up' && index > 0) [fields[index - 1], fields[index]] = [fields[index], fields[index - 1]];
        else if (action === 'down' && index < fields.length - 1) [fields[index + 1], fields[index]] = [fields[index], fields[index + 1]];
        selected = Math.min(index, fields.length - 1);
        render();
        return;
      });
      item.addEventListener('dragstart', (event) => {
        event.dataTransfer.setData('application/x-form-index', String(index));
      });
      canvas.append(item);
    });
  }

  function renderOptionsEditor(field) {
    const box = document.createElement('div');
    box.className = 'builder-options';
    const title = document.createElement('strong');
    title.textContent = '选项';
    box.append(title);
    const list = document.createElement('div');
    list.className = 'builder-option-list';
    const options = Array.isArray(field.options) ? field.options : [];
    function addOption(option = { value: '', label: '' }) {
      field.options = [...(field.options || []), { value: String(option.value || ''), label: String(option.label || '') }];
      renderProperties();
      renderCanvas();
      syncJson();
    }
    if (!options.length) {
      const empty = document.createElement('span');
      empty.textContent = '暂无选项';
      list.append(empty);
    }
    options.forEach((option, index) => {
      const row = document.createElement('div');
      row.className = 'builder-option-row';
      const value = document.createElement('input');
      value.placeholder = 'value';
      value.value = option.value;
      const label = document.createElement('input');
      label.placeholder = 'label';
      label.value = option.label;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'text-button danger';
      remove.textContent = '删除';
      value.addEventListener('input', () => { option.value = value.value; renderCanvas(); syncJson(); });
      label.addEventListener('input', () => { option.label = label.value; renderCanvas(); syncJson(); });
      remove.addEventListener('click', () => { field.options.splice(index, 1); renderProperties(); renderCanvas(); syncJson(); });
      row.append(value, label, remove);
      list.append(row);
    });
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'button ghost';
    add.textContent = '添加选项';
    add.addEventListener('click', () => addOption());
    box.append(list, add);
    return box;
  }

  function renderProperties() {
    properties.replaceChildren();
    const field = fields[selected];
    if (!field) {
      properties.innerHTML = '<p class="boot-detail">选择画布中的字段配置属性</p>';
      return;
    }
    const form = createForm({
      values: field,
      columns: 1,
      fields: [
        { name: 'label', label: '字段标题', required: true },
        { name: 'name', label: '字段键名', required: true },
        { name: 'type', label: '字段类型', type: 'select', options: FIELD_TYPES.map((type) => ({ value: type, label: type })) },
        { name: 'placeholder', label: '占位提示' },
        { name: 'helpText', label: '帮助文本' },
        { name: 'defaultValue', label: '默认值' },
        { name: 'min', label: '最小值', type: 'number' },
        { name: 'max', label: '最大值', type: 'number' },
        { name: 'minLength', label: '最小长度', type: 'number' },
        { name: 'maxLength', label: '最大长度', type: 'number' },
        { name: 'pattern', label: '正则校验' },
        { name: 'visible_if_json', label: '显示条件 JSON', type: 'textarea', rows: 3, value: field.visibleIf ? JSON.stringify(field.visibleIf) : '', placeholder: '{"field":"category","operator":"eq","value":"a"}' },
        { name: 'required', label: '是否必填', type: 'checkbox' },
        { name: 'width', label: '宽度', type: 'select', options: [{ value: '1', label: '1 列' }, { value: '2', label: '2 列' }] }
      ]
    });
    form.addEventListener('input', () => {
      const previousType = field.type;
      const data = getFormValues(form);
      if (data.visible_if_json) {
        try { field.visibleIf = JSON.parse(data.visible_if_json); }
        catch { field.visibleIf = null; }
      } else {
        field.visibleIf = null;
      }
      delete data.visible_if_json;
      Object.assign(field, data);
      if (field.type !== previousType && ['select', 'multi-select', 'radio'].includes(field.type) && !field.options) {
        field.options = [{ value: '1', label: '选项一' }];
      }
      if (field.type !== previousType) renderProperties();
      else renderCanvas();
      syncJson();
    });
    form.addEventListener('change', () => {
      renderCanvas();
      syncJson();
    });
    properties.append(form);
    if (['select', 'multi-select', 'radio'].includes(field.type)) properties.append(renderOptionsEditor(field));
  }

  function render() {
    renderCanvas();
    renderProperties();
    syncJson();
    syncActions();
  }

  function addField(type) {
    if (!FIELD_TYPES.includes(type)) return;
    fields.push(defaultField(type, fields.length));
    selected = fields.length - 1;
    render();
  }

  for (const item of palette) {
    const button = document.createElement('button');
    button.type = 'button';
    button.draggable = true;
    button.dataset.type = item.type;
    button.textContent = item.label;
    paletteBox.append(button);
  }

  paletteBox.addEventListener('dragstart', (event) => event.dataTransfer.setData('text/plain', event.target.dataset.type));
  canvas.addEventListener('dragover', (event) => event.preventDefault());
  canvas.addEventListener('drop', (event) => {
    event.preventDefault();
    const source = event.dataTransfer.getData('application/x-form-index');
    if (source !== '') {
      const from = Number(source);
      const target = event.target.closest('.builder-field');
      const to = target ? Number(target.dataset.index) : fields.length - 1;
      if (Number.isInteger(from) && Number.isInteger(to) && from !== to) {
        const [moved] = fields.splice(from, 1);
        fields.splice(to, 0, moved);
        selected = to;
        render();
      }
      return;
    }
    addField(event.dataTransfer.getData('text/plain'));
  });

  function refreshLoadOptions(rows) {
    loadSelect.innerHTML = '<option value="">加载已有表单</option>';
    for (const form of rows) {
      const option = document.createElement('option');
      option.value = String(form.form_id);
      option.textContent = `${form.form_name} · v${form.definition_version}`;
      loadSelect.append(option);
    }
    if (currentId) loadSelect.value = String(currentId);
  }
  refreshLoadOptions(definitions.rows);

  async function reloadCurrent() {
    if (!currentId) return;
    const detail = await client.query('form.detail', { formId: currentId });
    nameInput.value = detail.form_name;
    keyInput.value = detail.form_key;
    descriptionInput.value = detail.description || '';
    fields = structuredClone(detail.definition?.fields || []);
    const loadedSettings = normalizeSettings(detail.settings);
    submitTextInput.value = loadedSettings.submitText;
    successMessageInput.value = loadedSettings.successMessage;
    columnsInput.value = String(loadedSettings.columns);
    targetTableInput.value = loadedSettings.targetTable || '';
    submitModeInput.value = loadedSettings.submitMode || 'json';
    fieldMappingInput.value = JSON.stringify(loadedSettings.fieldMapping || {});
    keyMappingInput.value = JSON.stringify(loadedSettings.keyMapping || {});
    currentVersion = detail.definition_version;
    currentStatus = detail.status;
    selected = -1;
    render();
  }

  loadSelect.addEventListener('change', async () => {
    if (!loadSelect.value) return;
    currentId = Number(loadSelect.value);
    await reloadCurrent();
  });

  async function saveDraft() {
    const normalized = definition();
    const normalizedSettings = settings();
    const result = await client.transact({
      operation: 'form.save',
      entity: 'form',
      statements: [{
        statementId: 'form.save',
        params: {
          form_id: currentId,
          form_name: nameInput.value,
          form_key: keyInput.value,
          description: descriptionInput.value,
          definition_json: JSON.stringify(normalized),
          settings_json: JSON.stringify(normalizedSettings),
          target_table: normalizedSettings.targetTable,
          submit_mode: normalizedSettings.submitMode,
          field_mapping_json: JSON.stringify(normalizedSettings.fieldMapping),
          target_key_mapping_json: JSON.stringify(normalizedSettings.keyMapping)
        }
      }],
      refresh: [{ queryId: 'form.list', params: { page: 1, pageSize: 100 } }],
      audit: { module: 'form', action: 'save', params: { formKey: keyInput.value } }
    });
    if (!currentId) currentId = Number(result.statementResults?.[0]?.id) || Number(result.lastInsertRowId) || 0;
    refreshLoadOptions(result.results[0]?.data?.rows || []);
    await reloadCurrent();
    toast(`表单草稿已保存，版本 v${currentVersion}`, 'success');
  }

  async function publish() {
    if (!currentId) await saveDraft();
    definition(true);
    await client.transact({
      operation: 'form.publish',
      entity: 'form',
      statements: [{ statementId: 'form.publish', params: { form_id: currentId } }],
      audit: { module: 'form', action: 'publish', params: { formId: currentId } }
    });
    await reloadCurrent();
    toast('表单已发布', 'success');
  }

  panel.querySelector('[data-save]').addEventListener('click', () => saveDraft().catch((error) => toast(error.message, 'error', 5000)));
  panel.querySelector('[data-publish]').addEventListener('click', () => publish().catch((error) => toast(error.message, 'error', 5000)));
  panel.querySelector('[data-unpublish]').addEventListener('click', async () => {
    if (!(await confirmDialog('确定取消发布该表单？'))) return;
    try {
      await client.transact({ statements: [{ statementId: 'form.unpublish', params: { form_id: currentId } }], audit: { module: 'form', action: 'unpublish', params: { formId: currentId } } });
      await reloadCurrent();
      toast('表单已下线', 'success');
    } catch (error) { toast(error.message, 'error', 5000); }
  });
  panel.querySelector('[data-delete]').addEventListener('click', async () => {
    if (!(await confirmDialog('确定删除该表单？提交记录会保留。'))) return;
    try {
      await client.transact({ statements: [{ statementId: 'form.delete', params: { form_id: currentId } }], audit: { module: 'form', action: 'delete', params: { formId: currentId } } });
      currentId = 0;
      currentVersion = 0;
      currentStatus = '1';
      fields = [];
      selected = -1;
      nameInput.value = '新建表单';
      keyInput.value = '';
      descriptionInput.value = '';
      submitTextInput.value = DEFAULT_FORM_SETTINGS.submitText;
      successMessageInput.value = DEFAULT_FORM_SETTINGS.successMessage;
      columnsInput.value = '1';
      refreshLoadOptions((await client.query('form.list', { page: 1, pageSize: 100 })).rows);
      render();
      toast('表单已删除', 'success');
    } catch (error) { toast(error.message, 'error', 5000); }
  });

  panel.querySelector('[data-history]').addEventListener('click', async () => {
    try {
      const result = await client.query('form.versionList', { formId: currentId, page: 1, pageSize: 100 });
      const content = document.createElement('div');
      content.className = 'form-version-list';
      for (const version of result.rows) {
        const row = document.createElement('div');
        row.className = 'form-version-item';
        const label = document.createElement('span');
        label.textContent = `v${version.version_no} · ${version.created_at} · ${version.created_by}`;
        const restore = document.createElement('button');
        restore.className = 'button ghost';
        restore.textContent = '恢复为新版本';
        restore.addEventListener('click', async () => {
          try {
            await client.transact({ statements: [{ statementId: 'form.restoreVersion', params: { form_id: currentId, version_id: version.version_id } }], audit: { module: 'form', action: 'restore-version', params: { formId: currentId, versionId: version.version_id } } });
            await reloadCurrent();
            toast('已恢复为新草稿版本', 'success');
          } catch (error) { toast(error.message, 'error', 5000); }
        });
        row.append(label, restore);
        content.append(row);
      }
      openModal({ title: '版本历史', content, submitText: '关闭', width: 680 });
    } catch (error) { toast(error.message, 'error', 5000); }
  });

  panel.querySelector('[data-preview]').addEventListener('click', () => {
    try {
      const normalized = definition(true);
      const runtime = createRuntimeForm({ definition: normalized, settings: settings() });
      openModal({ title: `预览 · ${nameInput.value}`, content: runtime.form, submitText: '关闭', width: 680 });
    } catch (error) { toast(error.message, 'error', 5000); }
  });

  panel.querySelector('[data-import]').addEventListener('click', () => {
    const textarea = document.createElement('textarea');
    textarea.rows = 12;
    textarea.placeholder = '粘贴表单 JSON';
    openModal({ title: '导入表单 JSON', content: textarea, submitText: '导入', width: 720, onSubmit: () => {
      const parsed = JSON.parse(textarea.value);
      const normalized = validateDefinition(parsed.fields ? parsed : { fields: parsed });
      const importedSettings = normalizeSettings(parsed.settings);
      fields = normalized.fields;
      submitTextInput.value = importedSettings.submitText;
      successMessageInput.value = importedSettings.successMessage;
      columnsInput.value = String(importedSettings.columns);
      currentId = 0;
      currentVersion = 0;
      currentStatus = '1';
      selected = -1;
      render();
    }});
  });

  panel.querySelector('[data-export]').addEventListener('click', () => {
    const payload = { form_name: nameInput.value, form_key: keyInput.value, description: descriptionInput.value, fields, settings: settings() };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${keyInput.value || 'form'}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  for (const input of [nameInput, keyInput, descriptionInput, submitTextInput, successMessageInput, columnsInput, targetTableInput, submitModeInput, fieldMappingInput, keyMappingInput]) {
    input.addEventListener('input', syncJson);
  }
  submitTextInput.value = DEFAULT_FORM_SETTINGS.submitText;
  successMessageInput.value = DEFAULT_FORM_SETTINGS.successMessage;
  render();
  page.append(panel);
  return page;
}

export { formBuilderPage as formPage };
