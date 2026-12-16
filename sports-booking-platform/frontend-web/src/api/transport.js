export function createRequest({ base = '/api/v1', fetcher = (...args) => fetch(...args), storage = () => sessionStorage, expire = () => window.dispatchEvent(new Event('sannha-session-expired')) } = {}) {
  return async (path, options = {}) => {
    let session = null;
    try { session = JSON.parse(storage().getItem('sannha-session') || 'null'); } catch { /* Invalid stored sessions are treated as signed out. */ }
    const { timeoutMs = 15000, ...fetchOptions } = options;
    let response;
    try {
      response = await fetcher(`${base.replace(/\/$/, '')}${path}`, {
        ...fetchOptions,
        signal: fetchOptions.signal || AbortSignal.timeout(timeoutMs),
        headers: { 'Content-Type': 'application/json', ...(session?.mode === 'live' && session?.accessToken ? { Authorization: `Bearer ${session.accessToken}` } : {}), ...fetchOptions.headers },
      });
    } catch (cause) {
      if (fetchOptions.signal?.aborted) throw cause;
      throw new Error('Chưa nhận được phản hồi từ máy chủ. Hãy kiểm tra trạng thái trước khi thử lại.');
    }
    if (response.status === 401) { storage().removeItem('sannha-session'); expire(); }
    const payload = await response.json().catch(() => null);
    if (!response.ok) throw new Error(payload?.message || `Yêu cầu chưa thành công (${response.status}).`);
    if (!payload || !Object.hasOwn(payload, 'status')) throw new Error('Máy chủ trả về dữ liệu không hợp lệ. Vui lòng thử lại.');
    return payload.data ?? null;
  };
}
