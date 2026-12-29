export function securityHeaders(apiBase) {
  const api = /^https?:\/\//i.test(apiBase) ? ' ' + new URL(apiBase).origin : '';
  const policy = [
    "default-src 'self'", "script-src 'self'", "object-src 'none'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:", "frame-src https://www.google.com",
    "connect-src 'self'" + api, "base-uri 'none'", "form-action 'self'",
  ].join('; ');
  const headers = {
    'Content-Security-Policy': policy + "; frame-ancestors 'none'",
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Strict-Transport-Security': 'max-age=31536000',
  };
  return {
    headers,
    plugin: {
      name: 'static-security-headers',
      apply: 'build',
      transformIndexHtml() {
        // frame-ancestors is enforced only by HTTP headers.
        return [
          { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' },
          { tag: 'meta', attrs: { name: 'referrer', content: 'no-referrer' }, injectTo: 'head-prepend' },
        ];
      },
      generateBundle() {
        const lines = Object.entries(headers).map(([key, value]) => '  ' + key + ': ' + value);
        this.emitFile({ type: 'asset', fileName: '_headers', source: ['/*', ...lines, ''].join('\n') });
      },
    },
  };
}
