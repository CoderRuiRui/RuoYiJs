import './styles/base.css';
import './styles/admin.css';
import './styles/finance.css';
import './styles/responsive.css';
import { DbClient } from './db/client.js';
import { DbBroadcast } from './db/broadcast.js';
import { renderShell } from './ui/shell.js';
import { navigate, currentRoute } from './ui/router.js';
import { toast } from './ui/toast.js';

const root = document.querySelector('#app');
let client = null;
let broadcast = null;
let releaseLock = null;
let shell = null;
let currentSession = null;
let heartbeatTimer = null;

function stopHeartbeat() {
  if (heartbeatTimer) clearInterval(heartbeatTimer);
  heartbeatTimer = null;
}

function startHeartbeat() {
  stopHeartbeat();
  const beat = () => {
    client?.heartbeat?.().catch(() => {});
    client?.presenceHeartbeat({ current_route: currentRoute() });
  };
  beat();
  heartbeatTimer = setInterval(beat, 30000);
}

function handleSessionRevoked(payload) {
  if (payload?.sessionId && currentSession?.tokenHash && payload.sessionId !== currentSession.tokenHash) return;
  client?.presenceBye();
  sessionStorage.clear();
  stopHeartbeat();
  shell?._cleanup?.();
  shell = null;
  currentSession = null;
  renderLogin();
  toast('当前会话已被强制下线', 'error', 5000);
}

function handlePermissionChanged() {
  if (currentSession) enterApp(currentSession);
}

function renderBoot(message, progress = 0, detail = '专用 Worker · SQLite WASM · OPFS') {
  root.innerHTML = `<main class="boot-screen"><section class="boot-card"><div class="brand-mark"><img class="brand-icon" src="./favicon.svg" alt="" /></div><h1>RuoYiJs</h1><p class="boot-subtitle">${message}</p><div class="boot-progress"><span style="width:${progress}%"></span></div><p class="boot-detail">${detail}</p></section></main>`;
}

function renderBlocked() {
  root.innerHTML = `<main class="boot-screen"><section class="boot-card"><div class="brand-mark">!</div><h1>另一个窗口正在使用</h1><p class="boot-subtitle">本应用使用单实例锁保护 OPFS 数据库。</p><p class="boot-detail">请关闭其他 RuoYi 页面后刷新本页。</p></section></main>`;
}

async function acquireLock() {
  if (!navigator.locks) throw new Error('当前浏览器不支持 Web Locks');
  return new Promise((resolve) => {
    navigator.locks.request('ruoyi-static:admin.sqlite', { mode: 'exclusive', ifAvailable: true }, async (lock) => {
      if (!lock) {
        resolve(false);
        return;
      }
      resolve(true);
      await new Promise((done) => { releaseLock = done; });
    });
  });
}

function renderLogin() {
  root.innerHTML = `
    <main class="login-screen">
      <section class="login-shell">
        <aside class="login-aside">
          <div class="login-brand"><div class="brand-mark"><img class="brand-icon" src="./favicon.svg" alt="" /></div><strong>RuoYiJs</strong></div>
          <div class="login-specs">
            <span class="login-stack-label">TECH STACK</span>
            <dl>
              <div><dt>运行形态</dt><dd>${client?.mode === 'server' ? 'Node.js 服务端单体' : '纯静态 · 无后端'}</dd></div>
              <div><dt>数据存储</dt><dd>${client?.mode === 'server' ? '服务端 SQLite 文件' : 'SQLite WASM · OPFS'}</dd></div>
              <div><dt>并发模型</dt><dd>${client?.mode === 'server' ? 'HTTP API · 多用户共享' : 'SharedWorker 多标签共享'}</dd></div>
              <div><dt>构建工具</dt><dd>Vite · ES Modules</dd></div>
            </dl>
          </div>
          <div class="login-meta"><span>SQLite 3.54</span><span>Schema v10</span></div>
        </aside>
        <section class="login-panel">
          <form class="login-card" data-login>
            <div class="login-mobile-brand"><div class="brand-mark"><img class="brand-icon" src="./favicon.svg" alt="" /></div><strong>RuoYiJs</strong></div>
            <header class="login-head"><h2>欢迎回来</h2><p>登录管理后台</p></header>
            <label class="field"><span>登录账号</span><input name="loginName" value="admin" autocomplete="username" required></label>
            <label class="field"><span>登录密码</span><input name="password" type="password" value="admin123" autocomplete="current-password" required></label>
            <div class="login-error" data-error></div>
            <button class="button primary" type="submit" data-submit>登录</button>
            <div class="login-hint"><span>演示账号</span><code>admin / admin123</code></div>
          </form>
        </section>
      </section>
      <footer class="login-foot">Copyright © ${new Date().getFullYear()} 码工瑞瑞</footer>
    </main>`;
  const form = root.querySelector('[data-login]');
  const submit = form.querySelector('[data-submit]');
  const errorBox = form.querySelector('[data-error]');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    submit.disabled = true;
    errorBox.textContent = '';
    const data = new FormData(form);
    try {
      const session = await client.login({ loginName: data.get('loginName'), password: data.get('password') });
      sessionStorage.setItem('ruoyi.token', session.token);
      sessionStorage.setItem('ruoyi.user', JSON.stringify(session.user));
      await enterApp(session);
    } catch (error) {
      errorBox.textContent = error.message;
      submit.disabled = false;
    }
  });
}

async function enterApp(session) {
  const validated = session.tokenHash ? session : await client.validateSession(session.token);
  currentSession = { ...session, ...validated };
  const user = currentSession.user;
  const [menus, permission] = await Promise.all([
    client.query('menu.userTree', { userId: user.userId }),
    client.query('permission.current', { userId: user.userId, permissionsVersion: session.permissionsVersion })
  ]);
  window.__ruoyi.permissions = permission.permissions;
  client.presenceHello({
    user_id: user.userId,
    token_hash: currentSession.tokenHash,
    login_name: user.loginName,
    user_name: user.userName,
    current_route: currentRoute(),
    browser: navigator.userAgent,
    os: navigator.platform
  });
  shell?._cleanup?.();
  shell = renderShell({ client, user, menus, permissions: permission.permissions, onLogout: () => {
    client.presenceBye();
    sessionStorage.clear();
    stopHeartbeat();
    shell?._cleanup?.();
    shell = null;
    currentSession = null;
    renderLogin();
  }});
  root.replaceChildren(shell);
  startHeartbeat();
  if (!location.hash) navigate('dashboard');
}

async function detectServerMode() {
  try {
    const response = await fetch('/api/health', { cache: 'no-store' });
    if (!response.ok) return false;
    const data = await response.json();
    return data?.ok === true && data?.mode === 'server';
  } catch {
    return false;
  }
}

async function boot() {
  try {
    const serverMode = await detectServerMode();
    renderBoot(serverMode ? '连接服务端数据库' : '检查浏览器环境', 5, serverMode ? 'Node.js 服务端 · SQLite 文件' : '专用 Worker · SQLite WASM · OPFS');
    if (!serverMode) {
      if (!window.isSecureContext) throw new Error('需要 HTTPS 或 localhost 安全上下文');
      if (!navigator.storage?.getDirectory) throw new Error('当前浏览器不支持 OPFS');
      if (typeof SharedWorker === 'undefined') {
        renderBoot('获取单实例锁', 15);
        if (!(await acquireLock())) {
          renderBlocked();
          return;
        }
      } else {
        renderBoot('连接共享数据库 Worker', 15);
      }
      broadcast = new DbBroadcast((message) => {
        if (message?.type === 'session.revoked') handleSessionRevoked(message.payload);
        else if (message?.type === 'permission.changed') handlePermissionChanged();
        else if (message?.type === 'db.changed') toast('数据库已在其他上下文发生变化，请刷新当前页', 'info');
      });
    }
    renderBoot(serverMode ? '初始化服务端连接' : '初始化数据库 Worker', 25, serverMode ? 'HTTP API · 多用户共享' : '专用 Worker · SQLite WASM · OPFS');
    client = new DbClient({
      serverMode,
      onStatus: ({ message, progress }) => renderBoot(message || '初始化中', Math.round(progress * 100), serverMode ? 'HTTP API · 多用户共享' : '专用 Worker · SQLite WASM · OPFS'),
      onChanged: (change) => {
        if (change.operation === 'db.import') {
          setTimeout(() => location.reload(), 300);
          return;
        }
        if (client?.mode === 'dedicated') broadcast?.publish({ type: 'db.changed', payload: change });
      },
      onSessionRevoked: (payload) => {
        if (client?.mode === 'dedicated') broadcast?.publish({ type: 'session.revoked', payload });
        handleSessionRevoked(payload);
      },
      onPermissionChanged: (payload) => {
        if (client?.mode === 'dedicated') broadcast?.publish({ type: 'permission.changed', payload });
        handlePermissionChanged();
      },
      onAlert: (payload) => {
        for (const event of payload?.events || []) toast(event.message, event.status === 'alert' ? 'error' : 'success', 6000);
      }
    });
    const status = await client.init();
    window.__ruoyi = { client };
    renderBoot('数据库已就绪', 100, serverMode ? '服务端 SQLite · 共享数据' : '专用 Worker · SQLite WASM · OPFS');
    const token = sessionStorage.getItem('ruoyi.token');
    if (token) {
      const session = await client.validateSession(token);
      if (session.valid) await enterApp(session);
      else {
        sessionStorage.clear();
        renderLogin();
      }
    } else {
      renderLogin();
    }
    return status;
  } catch (error) {
    root.innerHTML = `<main class="boot-screen"><section class="boot-card"><div class="brand-mark">!</div><h1>无法启动应用</h1><p class="boot-subtitle">${error.message}</p><p class="boot-detail">请检查服务端状态，或使用 Chrome/Edge 通过 localhost/HTTPS 打开静态模式。</p></section></main>`;
  }
}

window.addEventListener('hashchange', () => client?.presenceRoute(currentRoute()));
window.addEventListener('pagehide', () => {
  stopHeartbeat();
  client?.markOffline();
  client?.presenceBye();
  client?.releaseLeadership();
  broadcast?.close();
  releaseLock?.();
});

boot();
