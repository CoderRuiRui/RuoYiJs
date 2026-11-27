import { beforeAll, describe, expect, it } from 'vitest';
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { migrate, seed } from '../../../workers/sqlite/schema.js';
import { migrations } from '../../../workers/sqlite/migrations/index.js';
import { seeds } from '../../../workers/sqlite/seeds/index.js';
import {
  formSave,
  formPublish,
  formUnpublish,
  formRestoreVersion,
  formDelete,
  formSubmit,
  formPublished,
  formVersionList,
  formSubmissionList,
  formSubmissionDetail,
  formAttachmentList,
  formAttachmentData
} from '../../../workers/sqlite/repositories/forms.js';

let sqlite3;
let db;
const admin = { userId: 1, loginName: 'admin', userName: '管理员', operator: '管理员' };
const ry = { userId: 2, loginName: 'ry', userName: '测试员', operator: '测试员' };

beforeAll(async () => {
  sqlite3 = await sqlite3InitModule();
  db = new sqlite3.oo1.DB(':memory:');
  migrate(db, migrations);
  await seed(db, seeds);
});

describe('form production repository', () => {
  it('saves versions, publishes, submits and lists records', () => {
    const definition = { fields: [{ name: 'title', label: '标题', type: 'text', required: true }] };
    const first = formSave(db, { form_name: '生产表单', form_key: 'production.form', description: '测试', definition_json: JSON.stringify(definition), settings_json: '{}', context: admin, operator: '管理员' });
    expect(first.version).toBe(1);
    const second = formSave(db, { form_id: first.id, form_name: '生产表单', form_key: 'production.form', definition_json: JSON.stringify(definition), context: admin, operator: '管理员' });
    expect(second.version).toBe(2);
    expect(formVersionList(db, { formId: first.id, page: 1, pageSize: 10 }, admin).total).toBe(2);
    formPublish(db, { form_id: first.id, context: admin, operator: '管理员' });
    expect(formPublished(db, { formKey: 'production.form' }, ry).published_version).toBe(2);
    const submitted = formSubmit(db, { form_key: 'production.form', payload: { title: 'hello' }, context: ry });
    expect(submitted.submissionId).toBeGreaterThan(0);
    expect(() => formSubmit(db, { form_key: 'production.form', payload: { title: '' }, context: ry })).toThrow('必填');
    const list = formSubmissionList(db, { page: 1, pageSize: 10 }, admin);
    expect(list.total).toBe(1);
    expect(formSubmissionDetail(db, { submissionId: submitted.submissionId }, admin).payload).toEqual({ title: 'hello' });
  });

  it('enforces permissions and preserves submissions after soft delete', () => {
    expect(() => formSave(db, { form_name: '越权表单', form_key: 'ry.form', definition_json: '{"fields":[]}', context: ry })).toThrow('无权');
    const row = db.selectObjects("SELECT form_id FROM app_form_definition WHERE form_key = 'production.form'")[0];
    formDelete(db, { form_id: row.form_id, context: admin, operator: '管理员' });
    expect(db.selectValue('SELECT del_flag FROM app_form_definition WHERE form_id = ?', [row.form_id])).toBe('2');
    expect(formSubmissionList(db, { page: 1, pageSize: 10 }, admin).total).toBe(1);
    expect(formPublished(db, { formKey: 'production.form' }, ry)).toBeNull();
  });

  it('restores an old version as a new draft', () => {
    const definition = { fields: [{ name: 'title', label: '标题', type: 'text' }] };
    const saved = formSave(db, { form_name: '版本表单', form_key: 'version.form', definition_json: JSON.stringify(definition), context: admin, operator: '管理员' });
    formSave(db, { form_id: saved.id, form_name: '版本表单', form_key: 'version.form', definition_json: JSON.stringify(definition), context: admin, operator: '管理员' });
    const versions = formVersionList(db, { formId: saved.id, page: 1, pageSize: 10 }, admin).rows;
    const restored = formRestoreVersion(db, { form_id: saved.id, version_id: versions.at(-1).version_id, context: admin, operator: '管理员' });
    expect(restored.version).toBe(3);
    expect(db.selectValue('SELECT status FROM app_form_definition WHERE form_id = ?', [saved.id])).toBe('1');
  });

  it('supports conditional fields, physical table insert and non-image attachments', () => {
    const definition = { fields: [
      { name: 'category', label: '分类', type: 'select', required: true, options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }] },
      { name: 'detail', label: '详情', type: 'text', required: true, visibleIf: { field: 'category', operator: 'eq', value: 'a' } },
      { name: 'title', label: '标题', type: 'text', required: true },
      { name: 'content', label: '内容', type: 'textarea', required: true },
      { name: 'file', label: '附件', type: 'file', required: true }
    ] };
    const settings = { submitText: '提交', successMessage: '成功', columns: 1, targetTable: 'sys_notice', submitMode: 'insert', fieldMapping: { title: 'notice_title', content: 'notice_content' }, keyMapping: {} };
    const saved = formSave(db, { form_name: '高级表单', form_key: 'advanced.form', definition_json: JSON.stringify(definition), settings_json: JSON.stringify(settings), context: admin, operator: '管理员' });
    formPublish(db, { form_id: saved.id, context: admin, operator: '管理员' });
    expect(() => formSubmit(db, { form_key: 'advanced.form', payload: { category: 'a', title: 'x', content: 'y', file: 1 }, context: admin })).toThrow('必填');
    const bytes = new TextEncoder().encode('attachment');
    const submitted = formSubmit(db, { form_key: 'advanced.form', payload: { category: 'b', title: '高级公告', content: '内容', file: { fileName: 'test.txt', mimeType: 'text/plain', size: bytes.length, bytes, sha256: 'hash' } }, context: admin });
    const attachments = formAttachmentList(db, { submissionId: submitted.submissionId }, admin);
    expect(attachments.rows).toHaveLength(1);
    expect(new TextDecoder().decode(formAttachmentData(db, { attachmentId: attachments.rows[0].attachment_id }, admin).data)).toBe('attachment');
    expect(db.selectValue("SELECT COUNT(*) FROM sys_notice WHERE notice_title = '高级公告'")).toBe(1);
    expect(() => formSubmit(db, { form_key: 'advanced.form', payload: { category: 'b', title: '图片', content: 'x', file: { fileName: 'x.png', mimeType: 'image/png', size: 1, bytes: new Uint8Array([1]), sha256: '' } }, context: admin })).toThrow('不支持图片');
  });
});
