const KEY = 'sannha-session';
const TAB = 'sannha-tab';
const validHint = hint => /^tab-[a-f0-9]{32}$/.test(hint);

export function withRefreshLock(hint, refresh) {
  const locks = globalThis.navigator?.locks;
  return locks && validHint(hint) ? locks.request('sannha-refresh-' + hint, refresh) : refresh();
}

// The tab hint selects a cookie. Only the HttpOnly cookie can authorize a refresh.
export function createSessionStore(browser = () => sessionStorage) {
  let current = null;
  function persist(hint) {
    try {
      if (validHint(hint) || hint === 'demo') browser().setItem(TAB, hint);
      else browser().removeItem(TAB);
    } catch { /* With storage disabled, login lasts until the page closes. */ }
  }
  function save(session) {
    current = session;
    persist(session?.mode === 'demo' ? 'demo' : session?.tabHint);
  }
  async function restore(request, demo) {
    let hint;
    try {
      browser().removeItem(KEY); // Discard credentials from previous versions.
      hint = browser().getItem(TAB);
    } catch { return; }
    if (demo) {
      if (hint === 'demo') save({ ...demo, mode: 'demo' });
      return;
    }
    if (!validHint(hint)) return persist(null);
    try {
      const next = await withRefreshLock(hint, () => request('/auth/refresh', {
        method: 'POST', headers: { 'X-Refresh-Session': hint },
      }));
      if (!next?.accessToken || !next.sessionId || next.tabHint !== hint) return save(null);
      save({ ...next, mode: 'live' });
    } catch (error) {
      if (error.status === 401 || error.status === 403) save(null);
      else throw error;
    }
  }
  return {
    restore, save, current: () => current,
    getItem: key => key === KEY ? JSON.stringify(current) : null,
    setItem: (key, value) => { if (key === KEY) save(JSON.parse(value)); },
    removeItem: key => { if (key === KEY) save(null); },
  };
}

export const sessionMemory = createSessionStore();
