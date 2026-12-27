import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { strict as assert } from 'node:assert';
import { existsSync } from 'node:fs';
import { addDays, today } from '../src/api/domain.js';
import { venues } from '../src/api/venues.js';

const storage = new Map();
globalThis.localStorage = globalThis.sessionStorage = {
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: key => storage.delete(key),
};
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
try {
  const { default: App, AuthModal } = await server.ssrLoadModule('/src/App.jsx');
  const { AppContext } = await server.ssrLoadModule('/src/context.jsx');
  const { answerQuestion } = await server.ssrLoadModule('/src/api/support.js');
  const { isDemo, enrichFacility } = await server.ssrLoadModule('/src/api/client.js');
  const { CourtCard } = await server.ssrLoadModule('/src/components/ui.jsx');
  if (isDemo) throw new Error('Default frontend must connect to the live API. Use npm run dev:demo for sample data.');
  const signup = await answerQuestion('tôi muốn đăng kí chủ sân', null, {});
  const renderAuth = (registerOwner = false) => renderToString(
    createElement(AppContext.Provider, { value: {} }, createElement(AuthModal, { registerOwner })));
  assert.match(renderAuth(signup.action.type === 'registerOwner'), /<option[^>]*value="FACILITY_MANAGER"[^>]*selected/);
  assert.ok(!renderAuth().includes('name="role"'));
  console.log('Render OK owner registration and default login');
  for (const venue of venues) {
    const facility = enrichFacility({ ...venue, id: venue.liveId }, []);
    assert.equal(facility.image, venue.image);
    assert.ok(existsSync(new URL('../public' + venue.image, import.meta.url)));
  }
  const day = today();
  const tomorrow = addDays(day, 1);
  const renderCard = (date, slots) => renderToString(createElement(MemoryRouter, null,
    createElement(CourtCard, { facility: { ...venues[0], slots }, date })));
  const closed = renderCard(day, []);
  assert.ok(closed.includes('href="/san/ky-hoa"') && !closed.includes('demo-1'));
  assert.ok(closed.includes('href="/san/ky-hoa?ngay=' + tomorrow + '"'));
  assert.ok(closed.includes('Lịch ngày mai') && closed.includes('?ngay=' + tomorrow));
  assert.ok(!renderCard(day, [{ status: 'AVAILABLE' }]).includes('?ngay=' + tomorrow));
  assert.ok(!renderCard(tomorrow, []).includes('Lịch ngày mai'));
  console.log('Render OK venue images and schedule links');
  for (const path of ['/', '/tim-san', '/lich-dat', '/dong-doi', '/yeu-thich', '/san/ky-hoa', '/san/demo-1', '/quan-ly', '/tai-khoan', '/check-in?token=QR-test']) {
    const html = renderToString(createElement(MemoryRouter, { initialEntries: [path] }, createElement(App)));
    if (!html.includes('main-content')) throw new Error(`Missing application shell at ${path}`);
    if (path === '/' || path === '/tim-san') {
      assert.match(html, /<select[^>]*name="area"[^>]*>.*?<option[^>]*>Dĩ An<\/option>/s);
    }
    if (!html.includes('Hỏi trợ lý Sân Nhà')) throw new Error(`Missing visitor assistant at ${path}`);
    console.log(`Render OK ${path}`);
  }
  for (const role of ['PLAYER', 'FACILITY_MANAGER', 'ADMIN']) {
    const { sessionMemory } = await server.ssrLoadModule('/src/api/session.js');
    sessionMemory.setItem('sannha-session', JSON.stringify({ userId: 'render-user', fullName: 'Test User', role, mode: 'live', accessToken: 'render-only' }));
    for (const path of ['/lich-dat', '/quan-ly', '/tai-khoan', '/check-in', '/check-in?token=QR-test',
      '/admin','/admin/tai-khoan','/admin/cum-san','/admin/uu-dai','/admin/doi-soat','/admin/rut-tien','/admin/bao-cao',
      '/chu-san','/chu-san/dat-san','/chu-san/lich-san','/chu-san/uu-dai','/chu-san/doanh-thu','/chu-san/vi']) {
      const html = renderToString(createElement(MemoryRouter, { initialEntries: [path] }, createElement(App)));
      if (!html.includes('main-content')) throw new Error(`Missing authenticated application at ${role} ${path}`);
      const admin = path.startsWith('/admin') && role === 'ADMIN';
      const owner = path.startsWith('/chu-san') && role === 'FACILITY_MANAGER';
      assert.equal(html.includes('class="admin-desk desk"'), admin, role+' '+path);
      assert.equal(html.includes('class="desk owner-desk"'), owner, role+' '+path);
      if (admin || owner) {
        assert.ok(!html.includes('site-header') && !html.includes('site-footer'));
        assert.ok(!html.includes(admin ? 'Ví chủ sân' : 'Duyệt rút tiền'));
      } else if (path.startsWith('/admin') || path.startsWith('/chu-san')) {
        assert.ok(html.includes('không có quyền truy cập'));
      }
      console.log(`Render OK ${role} ${path}`);
    }
  }
} finally { await server.close(); }
