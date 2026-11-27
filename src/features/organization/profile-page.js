import { createForm, getFormValues } from '../../ui/form.js';
import { openModal } from '../../ui/modal.js';
import { toast } from '../../ui/toast.js';
import { createAvatar } from '../../ui/avatar.js';
import { avatarCatalog, normalizeAvatarKey } from '../../../shared/avatar-catalog.js';
import { sexOptions } from '../shared/page-kit.js';

export async function profilePage({ client, user }) {
  const profile = await client.query('user.profile');
  const page = document.createElement('div');
  page.className = 'page-stack';
  page.innerHTML = `<div class="page-heading"><div><h1>个人中心</h1><p>维护当前登录用户的资料、密码和头像</p></div></div>`;
  const panel = document.createElement('section');
  panel.className = 'panel profile-panel';
  panel.innerHTML = `<div class="profile-avatar"><div class="avatar-preview" data-avatar></div><div class="avatar-choice"><span>选择头像</span><div class="avatar-picker" data-avatar-picker></div></div></div><div class="profile-form"></div>`;
  const form = createForm({
    values: profile,
    fields: [
      { name: 'login_name', label: '登录账号' },
      { name: 'user_name', label: '用户昵称', required: true },
      { name: 'email', label: '邮箱', type: 'email' },
      { name: 'phonenumber', label: '手机号' },
      { name: 'sex', label: '性别', type: 'select', options: sexOptions },
      { name: 'remark', label: '备注', type: 'textarea', wide: true }
    ]
  });
  form.querySelector('[name="login_name"]').readOnly = true;
  const actions = document.createElement('div');
  actions.className = 'profile-actions';
  actions.innerHTML = `<button class="button primary" data-save>保存资料</button><button class="button ghost" data-password>修改密码</button>`;
  panel.querySelector('.profile-form').append(form, actions);

  const avatarBox = panel.querySelector('[data-avatar]');
  const picker = panel.querySelector('[data-avatar-picker]');
  let selectedAvatar = normalizeAvatarKey(profile.avatar);
  const optionButtons = new Map();

  function renderPreview() {
    avatarBox.replaceChildren(createAvatar({ key: selectedAvatar, size: 96 }));
  }

  function syncPicker() {
    for (const [key, button] of optionButtons) {
      const selected = key === selectedAvatar;
      button.classList.toggle('selected', selected);
      button.setAttribute('aria-pressed', String(selected));
    }
  }

  for (const option of avatarCatalog) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'avatar-option';
    button.dataset.avatarKey = option.key;
    button.setAttribute('aria-label', `选择头像：${option.label}`);
    button.setAttribute('aria-pressed', 'false');
    button.append(createAvatar({ key: option.key, size: 40, label: false }));
    button.addEventListener('click', () => {
      selectedAvatar = option.key;
      renderPreview();
      syncPicker();
    });
    optionButtons.set(option.key, button);
    picker.append(button);
  }
  renderPreview();
  syncPicker();

  actions.querySelector('[data-save]').addEventListener('click', async () => {
    const data = getFormValues(form);
    try {
      await client.transact({
        operation: 'user.save', entity: 'user',
        statements: [
          { statementId: 'user.save', params: { ...data, userId: user.userId } },
          { statementId: 'user.avatarSelect', params: { avatar: selectedAvatar } }
        ],
        refresh: [{ queryId: 'user.profile', params: {} }],
        audit: { module: 'user', action: 'profile-update', params: { ...data, avatar: selectedAvatar } }
      });
      toast('个人资料已保存', 'success');
      location.reload();
    } catch (error) { toast(error.message, 'error', 5000); }
  });

  actions.querySelector('[data-password]').addEventListener('click', () => {
    const passwordForm = createForm({ fields: [
      { name: 'oldPassword', label: '原密码', type: 'password', required: true },
      { name: 'newPassword', label: '新密码', type: 'password', required: true, min: 6 },
      { name: 'confirmPassword', label: '确认密码', type: 'password', required: true, min: 6 }
    ], columns: 1 });
    openModal({ title: '修改密码', content: passwordForm, onSubmit: async () => {
      const data = getFormValues(passwordForm);
      if (data.newPassword !== data.confirmPassword) throw new Error('两次输入的新密码不一致');
      await client.transact({
        operation: 'user.changePassword', entity: 'user',
        statements: [{ statementId: 'user.changePassword', params: data }],
        audit: { module: 'user', action: 'change-password', params: {} }
      });
      toast('密码已修改，请重新登录', 'success');
      setTimeout(() => location.reload(), 600);
    }});
  });

  page.append(panel);
  return page;
}