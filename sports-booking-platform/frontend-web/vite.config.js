import { defineConfig, loadEnv } from 'vite';
import { securityHeaders } from './security-headers.js';
import react from '@vitejs/plugin-react';
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const security = securityHeaders(env.VITE_API_BASE_URL);
  return { plugins: [react(), mode !== 'android' && security.plugin, mode === 'android' && {
      name: 'android-offline',
      transformIndexHtml(html) {
        return html.replace(/\s*<link [^>]*href="https:\/\/fonts\.[^>]*>/g, '');
      },
    }],
    build: { rollupOptions: { output: { manualChunks: { react: ['react','react-dom','react-router-dom'] } } } },
    server: { port: 5173,
    proxy: { '/api': { target: env.VITE_API_PROXY_TARGET || 'http://localhost:8080', changeOrigin: true } } }, preview: { port: 4173, headers: security.headers } };
});
