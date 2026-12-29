import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSessionStore } from './session.js';

const auth = { tabHint: 'tab-' + 'a'.repeat(32), sessionId: 'secret-id', accessToken: 'private', mode: 'live' };
function setup() {
  const map = new Map();
  const store = () => createSessionStore(() => ({
    getItem: key => map.get(key), setItem: (key, value) => map.set(key, value), removeItem: key => map.delete(key),
  }));
  store().save(auth);
  return { map, store };
}

test('reload uses only a tab hint and discards legacy browser credentials', async () => {
  const { map, store } = setup();
  assert.deepEqual([...map], [['sannha-tab', auth.tabHint]]);
  map.set('sannha-session', JSON.stringify(auth));
  const fresh = store();
  await fresh.restore(async (url, init) => {
    assert.equal(url, '/auth/refresh');
    assert.equal(init.headers['X-Refresh-Session'], auth.tabHint);
    return auth;
  });
  assert.deepEqual(fresh.current(), auth);
  assert.deepEqual([...map], [['sannha-tab', auth.tabHint]]);
  fresh.save(null);
  assert.equal(map.size, 0);
});

test('a rejected cookie or a response for another tab clears the hint', async () => {
  for (const refresh of [async () => { throw { status: 401 }; }, async () => ({ ...auth, tabHint: 'wrong' })]) {
    const { map, store } = setup();
    const fresh = store();
    await fresh.restore(refresh);
    assert.equal(fresh.current(), null);
    assert.equal(map.size, 0);
  }
});

test('transient refresh failure keeps the hint for retry without restoring credentials', async () => {
  const { map, store } = setup();
  const fresh = store();
  await assert.rejects(fresh.restore(async () => { throw new Error('offline'); }), /offline/);
  assert.equal(map.get('sannha-tab'), auth.tabHint);
  assert.equal(fresh.current(), null);
});
