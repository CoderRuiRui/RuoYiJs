import { createRichText } from './rich-text.js';
import { createTreePanel } from './tree-panel.js';
import { icon } from './icons.js';

export function createForm({ fields, values = {}, columns = 2 }) {
  const form = document.createElement('form');
  form.className = `form-grid columns-${columns}`;
  for (const field of fields) {
    const wrapper = document.createElement(['tree', 'rich-text', 'radio', 'password'].includes(field.type) ? 'div' : 'label');
    wrapper.className = `field ${field.wide || field.width === 2 ? 'field-wide' : ''}`;
    wrapper.dataset.fieldName = field.name;
    const label = document.createElement('span');
    label.textContent = field.label;
    wrapper.append(label);

    let input;
    const value = values[field.name] ?? field.value ?? '';
    if (field.type === 'tree') {
      const hidden = document.createElement('input');
      hidden.type = 'hidden';
      hidden.name = field.name;
      hidden.value = Array.isArray(value) ? value.join(',') : String(value ?? '');
      const tree = createTreePanel({
        nodes: field.nodes || [],
        mode: field.mode || 'single',
        selectedId: Array.isArray(value) ? '' : value,
        checkedIds: Array.isArray(value) ? value : [],
        expandLevel: field.expandLevel ?? 2,
        onChange: (next) => {
          hidden.value = Array.isArray(next) ? next.join(',') : next.id;
          hidden.dispatchEvent(new Event('change', { bubbles: true }));
        }
      });
      wrapper.append(label, tree.element, hidden);
      form.append(wrapper);
      continue;
    } else if (field.type === 'rich-text') {
      const richText = createRichText({ value, name: field.name });
      input = richText.element;
      wrapper.append(label, input);
      form.append(wrapper);
      continue;
    } else if (field.type === 'textarea') {
      input = document.createElement('textarea');
      input.rows = field.rows || 4;
      input.value = value;
    } else if (field.type === 'select' || field.type === 'multi-select') {
      input = document.createElement('select');
      input.multiple = field.type === 'multi-select';
      if (field.type === 'select') {
        const empty = document.createElement('option');
        empty.value = '';
        empty.textContent = field.placeholder || '请选择';
        input.append(empty);
      }
      for (const option of field.options || []) {
        const item = document.createElement('option');
        item.value = option.value;
        item.textContent = option.label;
        if (String(value) === String(option.value) || (Array.isArray(value) && value.map(String).includes(String(option.value)))) item.selected = true;
        input.append(item);
      }
    } else if (field.type === 'checkbox') {
      input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = Boolean(value);
    } else if (field.type === 'radio') {
      const group = document.createElement('div');
      group.className = 'radio-group';
      for (const option of field.options || []) {
        const item = document.createElement('label');
        item.className = 'radio-option';
        const radio = document.createElement('input');
        radio.type = 'radio';
        radio.name = field.name;
        radio.value = option.value;
        radio.checked = String(value) === String(option.value);
        const text = document.createElement('span');
        text.textContent = option.label;
        item.append(radio, text);
        group.append(item);
      }
      wrapper.append(group);
      if (field.helpText) {
        const help = document.createElement('small');
        help.className = 'field-help';
        help.textContent = field.helpText;
        wrapper.append(help);
      }
      form.append(wrapper);
      continue;
    } else if (field.type === 'file') {
      input = document.createElement('input');
      input.type = 'file';
      input.accept = field.accept || '.pdf,.doc,.docx,.xls,.xlsx,.txt,.csv,.zip';
    } else {
      input = document.createElement('input');
      input.type = field.type || 'text';
      input.value = value;
    }
    input.name = field.name;
    input.placeholder = field.placeholder || '';
    if (field.required) input.required = true;
    if (field.min !== undefined) input.min = field.min;
    if (field.max !== undefined) input.max = field.max;
    if (field.minLength !== undefined) input.minLength = field.minLength;
    if (field.maxLength !== undefined) input.maxLength = field.maxLength;
    if (field.pattern !== undefined) input.pattern = field.pattern;
    if (field.type === 'password') {
      const box = document.createElement('div');
      box.className = 'password-input';
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'password-toggle';
      toggle.setAttribute('aria-label', '显示密码');
      toggle.setAttribute('aria-pressed', 'false');
      toggle.innerHTML = icon('eye', 18);
      toggle.addEventListener('click', () => {
        const visible = input.type === 'password';
        input.type = visible ? 'text' : 'password';
        toggle.innerHTML = icon(visible ? 'eye-off' : 'eye', 18);
        toggle.setAttribute('aria-label', visible ? '隐藏密码' : '显示密码');
        toggle.setAttribute('aria-pressed', String(visible));
      });
      box.append(input, toggle);
      wrapper.append(box);
    } else {
      wrapper.append(input);
    }
    if (field.helpText) {
      const help = document.createElement('small');
      help.className = 'field-help';
      help.textContent = field.helpText;
      wrapper.append(help);
    }
    form.append(wrapper);
  }
  return form;
}

export function getFormValues(form) {
  const values = {};
  for (const input of form.elements) {
    if (!input.name) continue;
    if (input.type === 'checkbox') values[input.name] = input.checked;
    else if (input.type === 'file') values[input.name] = input.files?.[0] || null;
    else if (input.type === 'radio') {
      if (input.checked) values[input.name] = input.value;
    }
    else if (input.multiple) values[input.name] = [...input.selectedOptions].map((option) => option.value);
    else values[input.name] = input.value;
  }
  return values;
}
