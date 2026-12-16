import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';

const storage = new Map();
globalThis.localStorage = globalThis.sessionStorage = {
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: key => storage.delete(key),
};
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
try {
  const { default: App } = await server.ssrLoadModule('/src/App.jsx');
  const { isDemo } = await server.ssrLoadModule('/src/api/client.js');
  if (isDemo) throw new Error('Default frontend must connect to the live API. Use npm run dev:demo for sample data.');
  for (const path of ['/', '/tim-san', '/lich-dat', '/dong-doi', '/yeu-thich', '/san/demo-1', '/quan-ly', '/tai-khoan', '/check-in?token=QR-test']) {
    const html = renderToString(createElement(MemoryRouter, { initialEntries: [path] }, createElement(App)));
    if (!html.includes('main-content')) throw new Error(`Missing application shell at ${path}`);
    if (!html.includes('Hỏi trợ lý Sân Nhà')) throw new Error(`Missing visitor assistant at ${path}`);
    console.log(`Render OK ${path}`);
  }
  for (const role of ['PLAYER', 'FACILITY_MANAGER', 'ADMIN']) {
    storage.set('sannha-session', JSON.stringify({ userId: 'render-user', fullName: 'Test User', role, mode: 'live', accessToken: 'render-only' }));
    for (const path of ['/lich-dat', '/quan-ly', '/tai-khoan', '/check-in', '/check-in?token=QR-test']) {
      const html = renderToString(createElement(MemoryRouter, { initialEntries: [path] }, createElement(App)));
      if (!html.includes('main-content')) throw new Error(`Missing authenticated application at ${role} ${path}`);
      console.log(`Render OK ${role} ${path}`);
    }
  }
} finally { await server.close(); }
