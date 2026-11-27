import { renderCrudPage } from './crud-runtime.js';
import { formRuntimePage } from '../tools/form-runtime-page.js';

export async function dynamicPage(context) {
  const definition = context.definition || {};
  if (definition.page_type === 'form' || definition.type === 'form') {
    return formRuntimePage({ ...context, params: { formKey: definition.formKey || definition.form_key } });
  }
  return renderCrudPage({ client: context.client, definition });
}
