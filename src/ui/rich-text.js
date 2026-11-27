const allowedTags = new Set(['P', 'BR', 'STRONG', 'B', 'EM', 'I', 'U', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'A', 'H2', 'H3', 'PRE', 'CODE']);
const allowedAttrs = new Set(['href', 'title', 'target', 'rel']);

export function sanitizeRichText(html) {
  const parser = new DOMParser();
  const documentNode = parser.parseFromString(String(html || ''), 'text/html');
  const walk = (node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === Node.ELEMENT_NODE) {
        if (!allowedTags.has(child.tagName)) {
          child.replaceWith(...child.childNodes);
          continue;
        }
        for (const attr of [...child.attributes]) {
          if (!allowedAttrs.has(attr.name)) child.removeAttribute(attr.name);
        }
        if (child.tagName === 'A') {
          const href = child.getAttribute('href') || '';
          if (!/^https?:\/\//i.test(href)) child.removeAttribute('href');
          child.setAttribute('rel', 'noopener noreferrer');
        }
        walk(child);
      } else if (child.nodeType === Node.COMMENT_NODE) {
        child.remove();
      }
    }
  };
  walk(documentNode.body);
  return documentNode.body.innerHTML;
}

export function createRichText({ value = '', name = 'content' } = {}) {
  const wrapper = document.createElement('div');
  wrapper.className = 'rich-text';
  const toolbar = document.createElement('div');
  toolbar.className = 'rich-text-toolbar';
  const editor = document.createElement('div');
  editor.className = 'rich-text-editor';
  editor.contentEditable = 'true';
  editor.innerHTML = sanitizeRichText(value);
  const hidden = document.createElement('input');
  hidden.type = 'hidden';
  hidden.name = name;
  const sync = () => { hidden.value = sanitizeRichText(editor.innerHTML); };
  for (const [command, text] of [['bold', 'B'], ['italic', 'I'], ['insertUnorderedList', '• 列表'], ['formatBlock', '引用']]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = text;
    button.addEventListener('click', () => {
      editor.focus();
      document.execCommand(command, false, command === 'formatBlock' ? 'blockquote' : null);
      sync();
    });
    toolbar.append(button);
  }
  editor.addEventListener('input', sync);
  sync();
  wrapper.append(toolbar, editor, hidden);
  return { element: wrapper, getValue: () => sanitizeRichText(editor.innerHTML), setValue: (next) => { editor.innerHTML = sanitizeRichText(next); sync(); } };
}
