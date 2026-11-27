import { describe, expect, it } from 'vitest';
import { validateDefinition, validateSubmission, normalizeSettings, isFieldVisible } from '../../shared/form-schema.js';

const definition = {
  fields: [
    { name: 'title', label: '标题', type: 'text', required: true, minLength: 2, maxLength: 20 },
    { name: 'amount', label: '金额', type: 'number', min: 0, max: 100 },
    { name: 'category', label: '分类', type: 'select', required: true, options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }] },
    { name: 'tags', label: '标签', type: 'multi-select', options: [{ value: 'x', label: 'X' }, { value: 'y', label: 'Y' }] },
    { name: 'agree', label: '同意', type: 'checkbox', required: true }
  ]
};

describe('form schema', () => {
  it('accepts and normalizes a valid definition', () => {
    const normalized = validateDefinition(definition);
    expect(normalized.fields).toHaveLength(5);
    expect(normalized.fields[0]).toMatchObject({ name: 'title', required: true, width: 1 });
    expect(normalizeSettings({ columns: 2, submitText: '发送' })).toEqual({ columns: 2, submitText: '发送', successMessage: '提交成功', targetTable: null, submitMode: 'json', fieldMapping: {}, keyMapping: {} });
  });

  it('rejects duplicate names, invalid keys and invalid options', () => {
    expect(() => validateDefinition({ fields: [{ name: 'same', label: 'A', type: 'text' }, { name: 'same', label: 'B', type: 'text' }] })).toThrow('重复');
    expect(() => validateDefinition({ fields: [{ name: 'bad-name', label: 'A', type: 'text' }] })).toThrow('不合法');
    expect(() => validateDefinition({ fields: [{ name: 'kind', label: '类型', type: 'select', options: [] }] })).toThrow('至少');
    expect(() => validateDefinition({ fields: [{ name: 'kind', label: '类型', type: 'radio', options: [{ value: 'a', label: 'A' }, { value: 'a', label: 'B' }] }] })).toThrow('重复');
  });

  it('evaluates conditional visibility on the server', () => {
    const conditional = { fields: [
      { name: 'category', label: '分类', type: 'select', options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }] },
      { name: 'detail', label: '详情', type: 'text', required: true, visibleIf: { field: 'category', operator: 'eq', value: 'a' } }
    ] };
    expect(isFieldVisible(conditional.fields[1], { category: 'a' })).toBe(true);
    expect(isFieldVisible(conditional.fields[1], { category: 'b' })).toBe(false);
    expect(validateSubmission(conditional, { category: 'b' })).toEqual({ category: 'b' });
    expect(() => validateSubmission(conditional, { category: 'a' })).toThrow('必填');
  });

  it('accepts file metadata but keeps image rejection in the repository boundary', () => {
    const withFile = { fields: [{ name: 'file', label: '附件', type: 'file', required: true }] };
    expect(validateSubmission(withFile, { file: 12 })).toEqual({ file: 12 });
    expect(() => validateSubmission(withFile, {})).toThrow('必填');
  });

  it('validates and normalizes submissions on the server', () => {
    expect(validateSubmission(definition, { title: ' hello ', amount: '12.5', category: 'a', tags: ['x', 'x'], agree: true })).toEqual({
      title: 'hello', amount: 12.5, category: 'a', tags: ['x'], agree: true
    });
    expect(() => validateSubmission(definition, { title: '', amount: 1, category: 'a', agree: true })).toThrow('必填');
    expect(() => validateSubmission(definition, { title: 'ok', amount: 101, category: 'a', agree: true })).toThrow('不能大于');
    expect(() => validateSubmission(definition, { title: 'ok', amount: 1, category: 'c', agree: true })).toThrow('无效选项');
    expect(() => validateSubmission(definition, { title: 'ok', amount: 1, category: 'a', agree: false })).toThrow('必填');
    expect(() => validateSubmission(definition, { title: 'ok', amount: 1, category: 'a', agree: true, unknown: 'x' })).toThrow('未知字段');
  });
});
