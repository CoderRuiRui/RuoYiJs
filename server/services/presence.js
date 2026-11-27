export function createPresenceService(runtime, eventHub) {
  function update(token, payload = {}, full = false) {
    const context = runtime.resolveContext(token);
    return context.then((session) => {
      const now = new Date().toISOString();
      runtime.db.transaction('IMMEDIATE', () => {
        if (full) {
          runtime.db.prepare(`INSERT INTO sys_user_online(session_id, login_name, dept_name, ipaddr, browser, os, status, start_timestamp, last_access_time, expire_time, client_id, current_route)
            VALUES (?, ?, ?, 'local', ?, ?, '0', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, ?, ?, ?)
            ON CONFLICT(session_id) DO UPDATE SET browser=excluded.browser, os=excluded.os, status='0', last_access_time=excluded.last_access_time, expire_time=excluded.expire_time, client_id=excluded.client_id, current_route=excluded.current_route`)
            .bind([session.tokenHash, session.loginName, runtime.db.selectValue('SELECT dept_name FROM sys_dept WHERE dept_id = ?', [session.deptId]) || '', payload.browser || '', payload.os || '', Date.now() + 12 * 60 * 60 * 1000, payload.clientId || '', payload.current_route || payload.route || '']).stepFinalize();
        } else {
          runtime.db.prepare("UPDATE sys_user_online SET last_access_time = ?, expire_time = ?, current_route = COALESCE(?, current_route) WHERE session_id = ?")
            .bind([now, Date.now() + 12 * 60 * 60 * 1000, payload.current_route || payload.route || null, session.tokenHash]).stepFinalize();
        }
      });
      eventHub.publish('presence.changed', { count: runtime.db.selectValue("SELECT COUNT(*) FROM sys_user_online WHERE status = '0'") });
      return { alive: true, at: now };
    });
  }

  return {
    hello: (token, payload) => update(token, payload, true),
    heartbeat: (token, payload) => update(token, payload, false),
    route: (token, payload) => update(token, payload, false),
    bye: async (token) => runtime.markOffline(token),
    list: async (token) => {
      await runtime.resolveContext(token);
      return { rows: runtime.db.selectObjects("SELECT * FROM sys_user_online WHERE status = '0' ORDER BY last_access_time DESC") };
    }
  };
}
