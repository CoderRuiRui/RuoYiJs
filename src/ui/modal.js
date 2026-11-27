import { icon } from './icons.js';

let root = null;
let inertState = [];
let previousFocus = null;
let activeKeyHandler = null;

function getRoot() {
  if (!root) {
    root = document.createElement('div');
    root.className = 'modal-root';
    document.body.append(root);
  }
  return root;
}

export function closeModal() {
  getRoot().replaceChildren();
  if (activeKeyHandler) document.removeEventListener('keydown', activeKeyHandler);
  activeKeyHandler = null;
  for (const [element, value] of inertState) element.inert = value;
  inertState = [];
  if (previousFocus?.isConnected) previousFocus.focus();
  previousFocus = null;
}

export function openModal({ title, content, submitText = '保存', onSubmit, width = 560 }) {
  closeModal();
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <section class="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title" style="max-width:${width}px">
      <header class="modal-header"><h2 id="modal-title">${title}</h2><button class="icon-button" data-close aria-label="关闭">${icon('close')}</button></header>
      <div class="modal-body"></div>
      <footer class="modal-footer"><button class="button ghost" data-close>取消</button><button class="button primary" data-submit>${submitText}</button></footer>
    </section>`;
  const body = overlay.querySelector('.modal-body');
  if (content instanceof HTMLElement) body.append(content);
  else body.innerHTML = content;
  getRoot().append(overlay);

  previousFocus = document.activeElement;
  for (const element of document.body.children) {
    if (element === root) continue;
    inertState.push([element, element.inert]);
    element.inert = true;
  }

  const submit = overlay.querySelector('[data-submit]');
  const close = () => closeModal();
  overlay.querySelectorAll('[data-close]').forEach((button) => button.addEventListener('click', close));
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) close();
  });
  activeKeyHandler = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== 'Tab') return;
    const focusable = [...overlay.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')];
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };
  document.addEventListener('keydown', activeKeyHandler);

  submit.addEventListener('click', async () => {
    submit.disabled = true;
    try {
      if (onSubmit) await onSubmit(body);
      close();
    } catch (error) {
      submit.disabled = false;
      throw error;
    }
  });
  setTimeout(() => (body.querySelector('input, select, textarea, button') || overlay.querySelector('[data-close]'))?.focus(), 0);
  return { overlay, body, close };
}

export function confirmDialog(message, { title = '确认操作', confirmText = '确认' } = {}) {
  return new Promise((resolve) => {
    const { close } = openModal({
      title,
      content: `<p class="confirm-message">${message}</p>`,
      submitText: confirmText,
      onSubmit: () => resolve(true)
    });
    const observer = new MutationObserver(() => {
      if (!getRoot().contains(close.overlay)) {
        observer.disconnect();
        resolve(false);
      }
    });
    observer.observe(getRoot(), { childList: true });
  });
}
