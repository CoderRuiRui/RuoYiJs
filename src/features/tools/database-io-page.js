import { confirmDialog } from '../../ui/modal.js';
import { toast } from '../../ui/toast.js';
import { icon } from '../../ui/icons.js';
import { pageHeading } from '../shared/page-kit.js';
import { hasPermission } from '../../ui/permission.js';

export async function databaseIoPage({ client }) {
  const page = document.createElement('div');
  page.className = 'page-stack';
  page.append(pageHeading('数据库导入导出', '逻辑库 /admin.sqlite；导出文件可用于独立 SQLite 工具打开'));
  const panel = document.createElement('section');
  panel.className = 'panel io-panel';
  panel.innerHTML = `<div class="io-card"><h2>导出备份</h2><p>Worker 检查无事务、无打开语句后导出真实 SQLite 文件。</p><button class="button primary" data-export>${icon('database')}导出 admin.sqlite</button></div><div class="io-card"><h2>导入恢复</h2><p>导入前校验 16 字节文件头；失败时自动恢复当前数据库。</p><label class="button ghost file-button">选择 SQLite 文件<input type="file" accept=".sqlite,.db" data-import hidden></label></div><div class="io-progress" data-progress hidden><div><span data-stage>准备中</span><strong data-percent>0%</strong><button class="button ghost" data-cancel hidden>取消导入</button></div><div class="boot-progress"><span></span></div></div>`;
  const progress = panel.querySelector('[data-progress]');
  const stage = panel.querySelector('[data-stage]');
  const percent = panel.querySelector('[data-percent]');
  const bar = progress.querySelector('.boot-progress span');
  const cancelButton = progress.querySelector('[data-cancel]');
  client.onProgress = (type, payload) => {
    if (type !== 'db.import.progress' && type !== 'db.export.progress') return;
    progress.hidden = false;
    stage.textContent = `${type.includes('import') ? '导入' : '导出'}：${payload.stage}`;
    percent.textContent = `${Math.round(payload.progress * 100)}%`;
    bar.style.width = `${payload.progress * 100}%`;
    cancelButton.hidden = type !== 'db.import.progress' || !['backup', 'cancelling'].includes(payload.stage);
  };
  cancelButton.addEventListener('click', () => client.cancelImport());

  panel.querySelector('[data-export]').hidden = !hasPermission('tools:db:export');
  panel.querySelector('[data-import]').closest('label').hidden = !hasPermission('tools:db:import');
  panel.querySelector('[data-export]').addEventListener('click', async () => {
    try {
      const bytes = await client.exportDatabase();
      const blob = new Blob([bytes], { type: 'application/x-sqlite3' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'admin.sqlite';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast('数据库已导出', 'success');
    } catch (error) { toast(error.message, 'error', 5000); }
  });
  panel.querySelector('[data-import]').addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!(await confirmDialog(`确定导入 ${file.name}？当前数据库会先自动备份。`, { title: '导入确认', confirmText: '导入' }))) return;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (new TextDecoder().decode(bytes.slice(0, 16)) !== 'SQLite format 3\0') throw new Error('文件头不是 SQLite format 3');
      await client.importDatabase(bytes, file.name);
      toast('导入成功，请重新登录', 'success');
      setTimeout(() => location.reload(), 800);
    } catch (error) { toast(error.message, 'error', 6000); }
  });
  page._cleanup = () => { client.onProgress = null; };
  page.append(panel);
  return page;
}
