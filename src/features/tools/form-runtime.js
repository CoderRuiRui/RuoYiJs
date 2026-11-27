import { createForm, getFormValues } from '../../ui/form.js';
import { normalizeDefinition, normalizeSettings, validateSubmission, isFieldVisible } from '../../../shared/form-schema.js';

export function createRuntimeForm({ definition, settings = {}, values = {} } = {}) {
  const normalizedDefinition = normalizeDefinition(definition);
  const normalizedSettings = normalizeSettings(settings);
  const defaults = {};
  for (const field of normalizedDefinition.fields) {
    if (field.defaultValue !== undefined) defaults[field.name] = field.defaultValue;
  }
  const form = createForm({
    fields: normalizedDefinition.fields,
    values: { ...defaults, ...values },
    columns: normalizedSettings.columns
  });
  const syncVisibility = () => {
    const current = getFormValues(form);
    for (const field of normalizedDefinition.fields) {
      const wrapper = form.querySelector(`[data-field-name="${field.name}"]`);
      if (wrapper) wrapper.hidden = !isFieldVisible(field, current);
    }
  };
  form.addEventListener('input', syncVisibility);
  form.addEventListener('change', syncVisibility);
  syncVisibility();
  return { form, definition: normalizedDefinition, settings: normalizedSettings };
}

export function readRuntimeForm(form, definition) {
  return validateSubmission(definition, getFormValues(form));
}
