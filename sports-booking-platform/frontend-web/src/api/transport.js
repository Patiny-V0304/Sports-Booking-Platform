import { sessionMemory, withRefreshLock } from './session.js';

const KEY = 'sannha-session';

export function createRequest({
  base = '/api/v1',
  fetcher = (...args) => fetch(...args),
  storage = () => sessionMemory,
  expire = () => window.dispatchEvent(new Event('sannha-session-expired')),
} = {}) {
  const pending = new Map();
  const read = () => {
    try {
      const session = JSON.parse(storage().getItem(KEY) || 'null');
      return session?.mode === 'live' && session.accessToken ? session : null;
    } catch { return null; }
  };
  function clear(old) {
    if (read()?.accessToken !== old?.accessToken || !old) return;
    storage().removeItem(KEY);
    expire();
  }

  async function send(path, options, token) {
    const { timeoutMs = 15000, ...init } = options;
    try {
      return await fetcher(base.replace(/\/$/, '')+path, {
        ...init,
        credentials: path.startsWith('/auth/') ? 'include' : 'same-origin',
        signal: init.signal || AbortSignal.timeout(timeoutMs),
        headers: {
          'Content-Type': 'application/json',
          ...(token ? {Authorization:'Bearer '+token} : {}),
          ...init.headers,
        },
      });
    } catch (cause) {
      if (init.signal?.aborted) throw cause;
      throw new Error('Chưa nhận được phản hồi từ máy chủ. Hãy kiểm tra trạng thái trước khi thử lại.');
    }
  }

  async function data(response) {
    const payload = await response.json().catch(() => null);
    if (!response.ok) throw Object.assign(new Error(payload?.message || 'Yêu cầu chưa thành công ('+response.status+').'), {status:response.status});
    if (!payload || !Object.hasOwn(payload,'status')) throw new Error('Máy chủ trả về dữ liệu không hợp lệ. Vui lòng thử lại.');
    return payload.data ?? null;
  }

  async function renew(old) {
    const response = await send('/auth/refresh', {
      method:'POST', headers:{'X-Refresh-Session':old.sessionId},
    });
    if (response.status === 401) clear(old);
    const next = await data(response);
    if (!next?.accessToken || next.sessionId !== old.sessionId || next.userId !== old.userId) {
      clear(old);
      throw new Error('Phiên đăng nhập không hợp lệ.');
    }
    if (read()?.accessToken !== old.accessToken) throw new Error('Phiên đăng nhập đã thay đổi.');
    storage().setItem(KEY,JSON.stringify({...old,...next,mode:'live'}));
    return next.accessToken;
  }

  // All requests using the same expired token share one rotation.
  function tokenForRetry(session) {
    const current = read();
    if (session.sessionId !== current?.sessionId) throw new Error('Phiên đăng nhập đã thay đổi.');
    if (current.accessToken !== session.accessToken) return current.accessToken;
    if (!pending.has(session.sessionId)) {
      pending.set(session.sessionId, withRefreshLock(session.tabHint, () => renew(session)).finally(() => pending.delete(session.sessionId)));
    }
    return pending.get(session.sessionId);
  }

  return async (path, options = {}) => {
    const publicAuth = path.startsWith('/auth/') && !path.startsWith('/auth/logout');
    const session = publicAuth ? null : read();
    let response = await send(path,options,session?.accessToken);
    if (session && response.status === 401) {
      if (session.sessionId) {
        const token = await tokenForRetry(session);
        if (read()?.accessToken !== token) throw new Error('Phiên đăng nhập đã thay đổi.');
        response = await send(path,options,token);
        if (response.status === 401) clear({accessToken:token});
      } else clear(session);
    }
    return data(response);
  };
}
