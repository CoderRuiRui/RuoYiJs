import { createDataTable } from '../../ui/table.js';
import { confirmDialog } from '../../ui/modal.js';
import { auditParams, runTransaction, pageHeading } from '../shared/page-kit.js';

export async function onlinePage({ client }) {
  const shared = client.mode === 'shared';
  const table = createDataTable({
    title: '在线用户',
    client,
    queryId: shared ? null : 'online.list',
    queryExecutor: shared ? async () => client.presenceList() : undefined,
    pageSize: 20,
    columns: shared
      ? [
          { key: 'login_name', label: '账号' },
          { key: 'user_name', label: '昵称' },
          { key: 'current_route', label: '当前页面' },
          { key: 'browser', label: '浏览器' },
          { key: 'os', label: '系统' },
          { key: 'last_seen_text', label: '最后心跳' },
          { key: 'client_id', label: '标签页' }
        ]
      : [
          { key: 'login_name', label: '账号' },
          { key: 'dept_name', label: '部门' },
          { key: 'ipaddr', label: 'IP' },
          { key: 'start_timestamp', label: '登录时间' },
          { key: 'last_access_time', label: '最后访问' }
        ],
    rowActions: [{
      key: 'revoke',
      label: '强制下线',
      danger: true,
      permission: 'audit:online:revoke',
      onClick: async ({ row }) => {
        const sessionId = row.token_hash || row.session_id;
        if (!(await confirmDialog(`确定强制下线 ${row.login_name}？`, { confirmText: '下线' }))) return;
        await runTransaction(client, {
          statements: [{ statementId: 'online.revoke', params: { sessionId } }],
          audit: auditParams('online', 'revoke', { sessionId })
        });
        table.refresh();
      }
    }]
  });
  const previous = client.onPresenceChanged;
  client.onPresenceChanged = () => table.refresh();
  table.element._cleanup = () => { client.onPresenceChanged = previous; };
  const page = document.createElement('div');
  page.className = 'page-stack';
  page.append(pageHeading('在线用户', shared ? '显示当前浏览器内所有已登录标签页' : '显示本地数据库在线会话'), table.element);
  page._cleanup = () => table.element._cleanup?.();
  return page;
}
