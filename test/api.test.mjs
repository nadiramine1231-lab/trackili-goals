import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { useStore, sha } from '../netlify/lib/server.mjs';
import login from '../netlify/functions/login.mjs';
import adminFn from '../netlify/functions/admin.mjs';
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
  assert.deepEqual(await post({ ...admin, code }), { status: 200, code, name: 'NADIR', user: 'admin' });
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

test('register: kola wa7ed b compte dyalo', async () => {
  const code = '11111111-2222-3333-4444-555555555555', reg = (x, ip) => post({ action: 'register', user: 'Sara.1', pass: 'sara-2027!', name: ' Sara ', ...x }, ip);
  await post({ ...admin, code });
  const a = await reg({ code });
  assert.equal(a.status, 200);
  assert.deepEqual([a.name, a.user], ['Sara', 'sara.1']);
  assert.notEqual(a.code, code, 'l code dyal admin ma kaytchedch');
  assert.equal((await post({ user: 'SARA.1', pass: 'sara-2027!' })).code, a.code);
  assert.equal((await post({ user: 'sara.1', pass: 'admin' })).status, 401);
  assert.equal((await reg({ pass: 'okhra-2027!' })).error, 'taken');
  assert.equal((await reg({ user: 'admin' })).error, 'taken');
  for (const user of ['ab', 'a b c', '../admin', 'x'.repeat(21), '']) assert.equal((await reg({ user })).error, 'user', user);
  assert.equal((await reg({ user: 'omar', pass: 'short' })).error, 'weak');
  const phone = '22222222-2222-3333-4444-555555555555';
  assert.equal((await reg({ user: 'omar', code: phone })).code, phone);
  assert.notEqual((await reg({ user: 'lina', code: phone })).code, phone);
  assert.equal((await post({ user: 'omar', pass: 'sara-2027!', newPass: 'omar-jdid-1' })).code, phone);
  assert.equal((await post({ user: 'omar', pass: 'omar-jdid-1' })).name, 'Sara');
  assert.ok(!JSON.stringify(await mem.get('user/omar')).includes('omar-jdid'));
});

test('10 comptes f sa3a l kola IP', async () => {
  for (let i = 0; i < 10; i++) assert.equal((await post({ action: 'register', user: `user${i}`, pass: 'mot-de-passe' })).status, 200);
  assert.equal((await post({ action: 'register', user: 'user10', pass: 'mot-de-passe' })).status, 429);
  assert.equal((await post(admin)).status, 200);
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

test('dashboard dyal admin: ghir admin, w bla mot de passe wla code dyal nass', async () => {
  const see = async (code) => { const r = await adminFn(new Request('http://x/api/admin?d=2027-07-01', { headers: { 'x-trackili-code': code } })); return { status: r.status, ...(await r.json()) }; };
  const none = '11111111-2222-3333-4444-555555555555';
  assert.equal((await see(none)).status, 403, 'bla compte admin');
  const boss = (await post(admin)).code, sara = await post({ action: 'register', user: 'sara', pass: 'sara-2027!', name: 'Sara' }), omar = await post({ action: 'register', user: 'omar', pass: 'omar-2027!', name: 'Omar' });
  assert.equal((await see(sara.code)).status, 403);
  await mem.setJSON(`state/${sha(sara.code)}`, { v: 1, reviews: [], settings: { name: 'Sara B' }, goals: [{ id: 'g', type: 'result', title: 'Read', why: 'ser dyali', start: 0, target: 10, from: '2027-01-01', deadline: '2027-12-31', entries: [{ d: '2027-06-01', v: 5 }], u: 5 }] });
  await mem.setJSON(`state/${sha(omar.code)}`, { goals: [null], reviews: [] });
  const { people } = await see(boss);
  assert.deepEqual(people.map((p) => [p.user, p.name, p.st.pct]), [['sara', 'Sara B', 0.5], ['omar', 'Omar', 0]]);
  assert.equal(people[0].goals[0].title, 'Read');
  const raw = JSON.stringify(people);
  for (const x of [sara.code, 'ser dyali', 'hash', 'salt']) assert.ok(!raw.includes(x), x);
});
