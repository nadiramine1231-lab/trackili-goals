import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { useStore } from '../netlify/lib/server.mjs';
import login from '../netlify/functions/login.mjs';
import sync from '../netlify/functions/sync.mjs';
import { memoryStore } from './memory-store.mjs';

let mem;
beforeEach(() => { mem = memoryStore(); useStore(() => mem); });
const post = async (body, ip = '1.1.1.1') => { const r = await login(new Request('http://x/api/login', { method: 'POST', body: JSON.stringify(body) }), { ip }); return { status: r.status, ...(await r.json()) }; };
const admin = { user: 'admin', pass: 'admin' };

process.env.ADMIN_PASSWORD = 'admin';
process.env.ADMIN_NAME = 'NADIR';

test('login nichan, w l awel appareil kayb9a b goals dyalo', async () => {
  const code = '11111111-2222-3333-4444-555555555555';
  assert.deepEqual(await post({ ...admin, code }), { status: 200, code, name: 'NADIR' });
  assert.equal((await post({ user: 'Admin ', pass: 'admin', code: code.replace('1', '9') })).code, code);
  assert.equal((await post({ user: 'nadir', pass: 'admin' })).status, 401);
  assert.equal((await post({ ...admin, newPass: 'short' })).error, 'weak');
});

test('bla ADMIN_PASSWORD 7ta wa7ed ma kaydkhel', async () => {
  delete process.env.ADMIN_PASSWORD;
  assert.equal((await post(admin)).status, 503);
  assert.equal((await post({ user: 'admin', pass: '' })).status, 503);
  process.env.ADMIN_PASSWORD = 'admin';
});

test('mot de passe kaytbeddel w l code kayb9a, w ma kaytsejjelch b l wadi7', async () => {
  const code = '11111111-2222-3333-4444-555555555555';
  assert.equal((await post({ ...admin, newPass: 'goals-2027!', code })).code, code);
  assert.equal((await post({ user: 'admin', pass: 'wrong', newPass: 'another-pass' })).status, 401);
  assert.equal((await post({ user: 'admin', pass: 'goals-2027!', newPass: 'another-pass' })).code, code);
  assert.equal((await post(admin)).status, 401);
  assert.ok(!JSON.stringify(await mem.get('user/admin')).includes('another-pass'));
});

test('8 dyal lghaltat kayblokiw', async () => {
  for (let i = 0; i < 8; i++) assert.equal((await post({ user: 'admin', pass: `x${i}` })).status, 401);
  assert.equal((await post(admin)).status, 429);
  assert.equal((await post(admin, '2.2.2.2')).status, 200);
});

test('sync: bla code walo, w kola code b data dyalo', async () => {
  const call = async (method, code, body) => { const r = await sync(new Request('http://x/api/sync', { method, headers: code ? { 'x-trackili-code': code } : {}, body: body && JSON.stringify(body) })); return { status: r.status, ...(await r.json()) }; };
  const a = '11111111-2222-3333-4444-555555555555', b = '99999999-2222-3333-4444-555555555555';
  assert.equal((await call('GET')).status, 401);
  await call('PUT', a, { goals: [{ id: 1 }], reviews: [] });
  assert.equal((await call('GET', a)).state.goals.length, 1);
  assert.equal((await call('GET', b)).state, null);
});
