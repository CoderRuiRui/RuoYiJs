import { icon } from './icons.js';
import { navigate, parseRoute, subscribeRouter, currentRoute } from './router.js';
import { pageRegistry, routeTitles, routePermissions } from '../features/registry.js';
import { setPermissionContext, hasPermission } from './permission.js';
import { createAvatar } from './avatar.js';
import { dynamicPage } from '../features/runtime/dynamic-page.js';

function flattenMenus(nodes, result = []) {
  for (const node of nodes) {
    if (node.menu_type === 'M' || node.menu_type === 'C') result.push(node);
    flattenMenus(node.children || [], result);
  }
  return result;
}

function routeFromMenu(menu) {
  return String(menu.url || '').replace(/^#\/?/, '');
}

function menuNode(menu, activeRoute, collapsedGroups) {
  const route = routeFromMenu(menu);
  const children = (menu.children || []).filter((child) => child.menu_type === 'M' || child.menu_type === 'C');
  const wrapper = document.createElement('div');
  wrapper.className = 'menu-group';
  if (menu.menu_type === 'M' && children.length) {
    const groupKey = String(menu.menu_id);
    const isCollapsed = collapsedGroups.has(groupKey);
    wrapper.classList.toggle('collapsed', isCollapsed);
    const title = document.createElement('button');
    title.type = 'button';
    title.className = 'menu-group-title';
    title.setAttribute('aria-expanded', String(!isCollapsed));
    title.innerHTML = `${icon(menu.icon || 'system', 17)}<span>${menu.menu_name}</span><i class="menu-chevron"></i>`;
    const childBox = document.createElement('div');
    childBox.className = 'menu-group-children';
    for (const child of children) childBox.append(menuNode(child, activeRoute, collapsedGroups));
    title.addEventListener('click', () => {
      const nextCollapsed = !wrapper.classList.contains('collapsed');
      wrapper.classList.toggle('collapsed', nextCollapsed);
      title.setAttribute('aria-expanded', String(!nextCollapsed));
      if (nextCollapsed) collapsedGroups.add(groupKey);
      else collapsedGroups.delete(groupKey);
      localStorage.setItem('ruoyi.menu.collapsed', JSON.stringify([...collapsedGroups]));
    });
    wrapper.append(title, childBox);
    return wrapper;
  }
  if (!route || route === '#') return wrapper;
  const button = document.createElement('button');
  button.className = `menu-item ${route === activeRoute ? 'active' : ''}`;
  button.innerHTML = `${icon(menu.icon || 'menu', 17)}<span>${menu.menu_name}</span>`;
  button.addEventListener('click', () => navigate(route));
  wrapper.append(button);
  for (const child of children) wrapper.append(menuNode(child, activeRoute, collapsedGroups));
  return wrapper;
}

export function renderShell({ client, user, menus, permissions, onLogout }) {
  setPermissionContext(permissions);
  const menuList = flattenMenus(menus.rows || []);
  const app = document.createElement('div');
  app.className = 'app-shell';
  app.innerHTML = `
    <div class="sidebar-backdrop" data-sidebar-backdrop></div>
    <aside class="sidebar" id="app-sidebar">
      <div class="sidebar-brand"><div class="brand-mark small"><img class="brand-icon" src="./favicon.svg" alt="" /></div><div><strong>RuoYiJs</strong></div><button class="icon-button sidebar-close" data-sidebar-close aria-label="关闭导航菜单">${icon('close')}</button></div>
      <nav class="sidebar-menu" aria-label="主菜单"></nav>
    </aside>
    <div class="app-main">
      <header class="topbar">
        <button class="icon-button mobile-menu-button" data-menu-toggle aria-controls="app-sidebar" aria-expanded="false" aria-label="打开导航菜单">${icon('menu')}</button>
        <div class="breadcrumb" data-breadcrumb></div>
        <div class="topbar-actions"><button class="button ghost" data-profile><span data-topbar-avatar></span><span>${user.userName || user.loginName || '个人中心'}</span></button><button class="icon-button" data-logout title="退出登录">${icon('logout')}</button></div>
      </header>
      <div class="tab-strip" data-tabs></div>
      <main class="page-host" data-page></main>
      <footer class="app-footer">Copyright © ${new Date().getFullYear()} 码工瑞瑞</footer>
    </div>`;
  const sidebar = app.querySelector('.sidebar');
  const sidebarBackdrop = app.querySelector('[data-sidebar-backdrop]');
  const sidebarMenu = app.querySelector('.sidebar-menu');
  const menuToggle = app.querySelector('[data-menu-toggle]');
  const sidebarClose = app.querySelector('[data-sidebar-close]');
  const appMain = app.querySelector('.app-main');
  const tabs = app.querySelector('[data-tabs]');
  const host = app.querySelector('[data-page]');
  const breadcrumb = app.querySelector('[data-breadcrumb]');
  const profileButton = app.querySelector('[data-profile]');
  const mobileQuery = window.matchMedia('(max-width: 1023px)');
  let drawerOpen = false;
  const topbarAvatar = createAvatar({ key: user.avatar, size: 24, label: false });
  profileButton.querySelector('[data-topbar-avatar]').replaceWith(topbarAvatar);
  profileButton.dataset.avatarKey = topbarAvatar.dataset.avatarKey;
  const openTabs = new Map();
  const collapsedGroups = new Set(JSON.parse(localStorage.getItem('ruoyi.menu.collapsed') || '[]'));

  function setSidebar(open, restoreFocus = true) {
    drawerOpen = Boolean(open && mobileQuery.matches);
    sidebar.classList.toggle('open', drawerOpen);
    sidebarBackdrop.classList.toggle('open', drawerOpen);
    menuToggle.setAttribute('aria-expanded', String(drawerOpen));
    menuToggle.setAttribute('aria-label', drawerOpen ? '关闭导航菜单' : '打开导航菜单');
    document.body.classList.toggle('drawer-open', drawerOpen);
    appMain.inert = drawerOpen;
    if (drawerOpen) sidebarClose.focus();
    else if (restoreFocus && mobileQuery.matches) menuToggle.focus();
  }

  function handleDrawerKey(event) {
    if (!drawerOpen) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      setSidebar(false);
      return;
    }
    if (event.key !== 'Tab') return;
    const focusable = [...sidebar.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')];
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
  }

  function renderMenu(activeRoute) {
    sidebarMenu.replaceChildren();
    for (const menu of menus.rows || []) sidebarMenu.append(menuNode(menu, activeRoute, collapsedGroups));
  }

  function renderTabs(activeRoute) {
    tabs.innerHTML = [...openTabs.entries()].map(([route, title]) => `<button class="tab ${route === activeRoute ? 'active' : ''}" data-tab="${route}"><span>${title}</span><i data-close-tab="${route}">×</i></button>`).join('');
    tabs.querySelector('.tab.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  async function openRoute(route, params = {}) {
    const normalized = route || 'dashboard';
    const staticPage = pageRegistry[normalized];
    let dynamicDefinition = null;
    if (!staticPage) {
      try { dynamicDefinition = await client.query('page.resolve', { pageKey: normalized }); }
      catch { dynamicDefinition = null; }
      if (!dynamicDefinition) {
        renderMenu(normalized);
        host.innerHTML = '<section class="panel error-panel"><h2>页面不存在</h2><p>该路由未注册，也不是已发布的动态页面。</p></section>';
        return;
      }
    }
    const requiredPermission = staticPage ? routePermissions[normalized] : dynamicDefinition.permission;
    renderMenu(normalized);
    if (requiredPermission && !hasPermission(requiredPermission)) {
      host.innerHTML = '<section class="panel error-panel"><h2>无权访问</h2><p>当前角色没有此页面的访问权限。</p></section>';
      return;
    }
    const title = staticPage ? (routeTitles[normalized] || normalized) : dynamicDefinition.title;
    openTabs.set(normalized, title);
    renderTabs(normalized);
    breadcrumb.innerHTML = `<span>首页</span><i>/</i><strong>${title}</strong>`;
    host._cleanup?.();
    host._cleanup = null;
    host.innerHTML = '<div class="page-loading">加载中…</div>';
    try {
      const page = staticPage
        ? await staticPage({ client, user, permissions, navigate, host, params })
        : await dynamicPage({ client, user, permissions, navigate, host, params, definition: dynamicDefinition.definition, page_type: dynamicDefinition.page_type });
      host.replaceChildren(page);
      host._cleanup = page._cleanup;
    } catch (error) {
      host.innerHTML = `<section class="panel error-panel"><h2>页面加载失败</h2><p class="error-text">${error.message}</p></section>`;
    }
  }

  tabs.addEventListener('click', (event) => {
    const close = event.target.closest('[data-close-tab]');
    if (close) {
      const route = close.dataset.closeTab;
      openTabs.delete(route);
      if (currentRoute() === route) navigate('dashboard');
      else renderTabs(currentRoute());
      return;
    }
    const tab = event.target.closest('[data-tab]');
    if (tab) navigate(tab.dataset.tab);
  });

  profileButton.addEventListener('click', () => navigate('system/profile'));

  app.querySelector('[data-logout]').addEventListener('click', async () => {
    try { await client.logout(sessionStorage.getItem('ruoyi.token')); } catch { /* ignore logout transport errors */ }
    onLogout();
  });

  menuToggle.addEventListener('click', () => setSidebar(!drawerOpen));
  sidebarClose.addEventListener('click', () => setSidebar(false));
  sidebarBackdrop.addEventListener('click', () => setSidebar(false));
  sidebarMenu.addEventListener('click', (event) => {
    if (event.target.closest('.menu-item')) setSidebar(false, false);
  });
  document.addEventListener('keydown', handleDrawerKey);
  const handleViewportChange = () => setSidebar(false, false);
  mobileQuery.addEventListener('change', handleViewportChange);

  const unsubscribe = subscribeRouter(({ route, params }) => {
    setSidebar(false, false);
    openRoute(route, params);
  });
  app._cleanup = () => {
    unsubscribe();
    document.removeEventListener('keydown', handleDrawerKey);
    mobileQuery.removeEventListener('change', handleViewportChange);
    setSidebar(false, false);
  };
  const initial = parseRoute().route;
  openRoute(initial);
  return app;
}
