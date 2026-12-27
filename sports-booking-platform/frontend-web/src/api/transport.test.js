import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequest} from './transport.js';

const session = {mode:'live',userId:'member',sessionId:'session',accessToken:'old'};
const ok = data => Response.json({status:200,data});
const denied = () => Response.json({message:'Phiên đã hết hạn'},{status:401});
function client(fetcher) {
  let value = JSON.stringify(session);
  const store = {getItem:() => value,setItem:(key,v) => {value=v;}, removeItem:() => {value=null;}};
  let expired = 0;
  const request = createRequest({fetcher,storage:()=>store,expire:()=>expired++});
  return {request,store,expired:()=>expired};
}
test('concurrent 401s share one refresh and replay each original call once',async () => {
  let refresh = 0, retries = 0;
  const c = client(async (url,init) => {
    if (url.endsWith('/refresh')) {
      refresh++;
      assert.equal(init.credentials,'include');
      assert.equal(init.headers['X-Refresh-Session'],'session');
      assert.equal(init.headers.Authorization,undefined);
      return ok({...session,accessToken:'new'});
    }
    if (init.headers.Authorization === 'Bearer old') return denied();
    assert.equal(init.headers.Authorization,'Bearer new');
    assert.equal(init.body,'{}');
    retries++;
    return ok('yes');
  });
  await Promise.all(Array.from({length:4},()=>c.request('/bookings',{method:'POST',body:'{}'})));
  assert.deepEqual([refresh,retries,c.expired()],[1,4,0]);
  assert.equal(JSON.parse(c.store.getItem()).accessToken,'new');
});
test('rejected refresh signs out once and never loops',async () => {
  let n = 0;
  const c = client(async () => {n++;return denied();});
  await assert.rejects(c.request('/users/me'),/hết hạn/);
  assert.equal(n,2);
  assert.equal(c.expired(),1);
  assert.equal(c.store.getItem(),null);
});
test('a delayed refresh cannot resurrect a signed out session',async () => {
  const c = client(async url => {
    if (!url.endsWith('/refresh')) return denied();
    c.store.removeItem();
    return ok({...session,accessToken:'new'});
  });
  await assert.rejects(c.request('/users/me'),/thay đổi/);
  assert.equal(c.store.getItem(),null);
});
test('rate limited login and temporary gateway failure preserve sessions',async () => {
  const c = client(async url => url.endsWith('login') ? Response.json({message:'Thử lại sau 60 giây'},{status:429}) :
    url.endsWith('refresh') ? Response.json({message:'Tạm ngưng'},{status:503}) : denied());
  await assert.rejects(c.request('/auth/login'),/60 giây/);
  await assert.rejects(c.request('/users/me'),/Tạm ngưng/);
  assert.equal(c.expired(),0);
  assert.equal(JSON.parse(c.store.getItem()).accessToken,'old');
});
