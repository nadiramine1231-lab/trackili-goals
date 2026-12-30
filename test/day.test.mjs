import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../public/core.js';
import * as G from '../public/game.js';
import { STR } from '../public/i18n.js';
import { useStore, usePush, sha } from '../netlify/lib/server.mjs';
import sync from '../netlify/functions/sync.mjs';
import reminders, { run, config } from '../netlify/functions/reminders.mjs';
import { memoryStore } from './memory-store.mjs';

// 2027-03-01 = Tnin
const act = (id, x = {}) => ({ id, type: 'action', title: id, perWeek: 7, from: '2027-01-01', deadline: '2027-12-31', days: {}, u: 1, ...x });
const st = (goals, settings = {}) => ({ v: 1, goals, reviews: [], settings });
const at = (h) => C.toMin(h);

test('wa9t: 9raya w ktaba', () => {
  assert.equal(C.toMin('00:00'), 0);
  assert.equal(C.toMin('23:59'), 1439);
  for (const x of ['24:00', '7:00', '12:60', '', null, undefined, 'abc']) assert.equal(C.toMin(x), null, String(x));
  assert.equal(C.hhmm(1450), '00:10');
  assert.equal(C.hhmm(-30), '23:30');
});

test('ayam m7eddin: ghir f nharhom, w l3adad s7i7', () => {
  const g = act('gym', { wd: [2, 5], perWeek: 2 }), on = (d) => C.todayActions(st([g]), d).length;
  assert.deepEqual(['2027-03-01', '2027-03-02', '2027-03-03', '2027-03-04', '2027-03-05'].map(on), [0, 1, 0, 0, 1]);
  assert.equal(C.plannedIn(g, '2027-03-01', '2027-03-07'), 2);
  assert.equal(C.plannedIn(g, '2027-03-03', '2027-03-04'), 0);
  // 7sab b lmerra = 7sab nhar b nhar
  for (const [a, b] of [['2027-01-01', '2027-12-31'], ['2027-02-10', '2027-04-03'], ['2027-03-02', '2027-03-02']]) {
    let n = 0;
    for (let d = a; d <= b; d = C.addDays(d, 1)) if ([2, 5].includes(C.weekday(d))) n++;
    assert.equal(C.plannedIn(g, a, b), n, a);
  }
  g.days = { '2027-03-02': 1 };
  assert.equal(on('2027-03-05'), 1, 'jem3a kayb9a 7ta ila tdar tlat');
  g.days['2027-03-05'] = 1;
  assert.equal(G.weekStreak(g, '2027-03-07'), 1);
});

test('actions l9dam: nefs lkhedma dyal 9bel', () => {
  const g = act('old', { perWeek: 3, days: { '2027-03-01': 1, '2027-03-02': 1 } }), s = st([g]);
  assert.equal(C.todayActions(s, '2027-03-03').length, 1);
  g.days['2027-03-03'] = 1;
  assert.equal(C.todayActions(s, '2027-03-04').length, 0);
  assert.equal(C.planned(g), Math.round((3 * 365) / 7));
  assert.deepEqual(C.weekWork(s, '2027-03-01'), { done: 3, plan: 3, pct: 1 });
  assert.deepEqual(C.myDay(s, '2027-03-08', 600).any.map((x) => x.g.id), ['old']);
  assert.deepEqual(C.remindersOn(s, '2027-03-08'), []);
});

test('nhari: tertib, daba, li jaya, li fatet', () => {
  const s = st([act('c', { time: '18:00', dur: 60 }), act('a', { time: '07:00' }), act('b', { time: '09:00', dur: 30, days: { '2027-03-01': 1 } }), act('z')]);
  const see = (t) => { const r = C.myDay(s, '2027-03-01', at(t)); return [r.timed.map((x) => x.g.id + ':' + x.state).join(' '), r.passed, r.any.length]; };
  assert.deepEqual(see('06:00'), ['a:next b:done c:later', 0, 1]);
  assert.deepEqual(see('07:29'), ['a:now b:done c:later', 1, 1]);
  assert.deepEqual(see('12:00'), ['a:past b:done c:next', 2, 1]);
  assert.deepEqual(see('18:59'), ['a:past b:done c:now', 3, 1]);
  assert.deepEqual(see('19:00'), ['a:past b:done c:past', 3, 1]);
});

test('merra we7da: l wa9t dyal akhir nhar safi', () => {
  const g = act('x', { perWeek: 0, time: '10:00', deadline: '2027-03-05' });
  assert.equal(C.startOn(st([g]), g, '2027-03-04'), null);
  assert.equal(C.startOn(st([g]), g, '2027-03-05'), 600);
});

test('sa3at sokat, 7ta 3la nos lil', () => {
  const q = { from: '22:00', to: '07:00' };
  assert.deepEqual(['21:59', '22:00', '00:00', '06:59', '07:00'].map((t) => C.isQuiet(q, at(t))), [false, true, true, true, false]);
  assert.deepEqual(['12:59', '13:00', '15:00'].map((t) => C.isQuiet({ from: '13:00', to: '15:00' }, at(t))), [false, true, false]);
  for (const x of [null, undefined, { from: '', to: '07:00' }, { from: '08:00', to: '08:00' }]) assert.equal(C.isQuiet(x, 0), false);
});

test('reminders: wa9thom, tick, che3la/mtfiya, w nos lil', () => {
  const s = st([act('late', { time: '23:50' }), act('on', { time: '18:00' }), act('off', { time: '18:00', remind: false }), act('done', { time: '18:00', days: { '2027-03-01': 1 } })]);
  const due = (date, t) => C.dueReminders(s, { date, min: at(t) }).map((x) => `${x.d} ${x.g.id}`);
  assert.deepEqual(due('2027-03-01', '17:59'), []);
  assert.deepEqual(due('2027-03-01', '18:00'), ['2027-03-01 on']);
  assert.deepEqual(due('2027-03-01', '18:29'), ['2027-03-01 on']);
  assert.deepEqual(due('2027-03-01', '18:30'), []);
  assert.deepEqual(due('2027-03-02', '00:05'), ['2027-03-01 late']);
  s.settings.quiet = { from: '23:00', to: '06:00' };
  assert.deepEqual(due('2027-03-02', '00:05'), []);
});

test('nowAtOffset: nhar w d9aye9 f kola décalage', () => {
  const t = new Date('2027-03-01T23:30:00Z');
  assert.deepEqual(C.nowAtOffset(60, t), { date: '2027-03-02', hour: 0, min: 30 });
  assert.deepEqual(C.nowAtOffset(-300, t), { date: '2027-03-01', hour: 18, min: 1110 });
  assert.deepEqual(C.nowAtOffset(330, t), { date: '2027-03-02', hour: 5, min: 300 });
  assert.equal(C.nowIn('Asia/Kolkata', t).min, 300);
});

/* ---------- Serveur ---------- */
const code = '11111111-2222-3333-4444-555555555555', user = sha(code);
let mem, sent;
beforeEach(() => { mem = memoryStore(); useStore(() => mem); sent = []; usePush(async (sub, body, o) => { sent.push({ to: sub.endpoint, ttl: o.TTL, ...JSON.parse(body) }); }); });
const sub = (id, x = {}) => mem.setJSON(`sub/${id}`, { user, sub: { endpoint: id }, offset: 60, hour: 8, ...x });

test('serveur: merra we7da l kola appareil, b tag dyal l action', async () => {
  await mem.setJSON(`state/${user}`, st([act('gym', { time: '18:00', dur: 45 }), act('read', { time: '18:00' })], { lang: 'fr' }));
  await sub('phone'); await sub('tokyo', { offset: 540 });
  await run(new Date('2027-03-01T16:55:00Z'));
  assert.equal(sent.length, 0);
  await Promise.all([run(new Date('2027-03-01T17:00:10Z')), run(new Date('2027-03-01T17:00:11Z'))]);
  await run(new Date('2027-03-01T17:05:00Z'));
  assert.deepEqual(sent.map((m) => [m.to, m.title, m.tag, m.url, m.ttl]).sort(), [['phone', '💪 gym', 'action-gym', '/#day', 1800], ['phone', '📖 read', 'action-read', '/#day', 1800]]);
  assert.match(sent.find((m) => m.title === '💪 gym').body, /18:00 à 18:45/);
  await run(new Date('2027-03-02T17:00:00Z'));
  assert.equal(sent.length, 4, 'nhar jdid');
});

test('serveur: action m-tickya ma katfekkerch, w wa9t jdid = reminder jdid', async () => {
  const g = act('gym', { time: '18:00' });
  await mem.setJSON(`state/${user}`, st([g])); await sub('phone');
  await run(new Date('2027-03-01T17:00:00Z'));
  g.time = '18:10'; await mem.setJSON(`state/${user}`, st([g]));
  await run(new Date('2027-03-01T17:10:00Z'));
  assert.equal(sent.length, 2);
  g.days = { '2027-03-02': 1 }; await mem.setJSON(`state/${user}`, st([g]));
  await run(new Date('2027-03-02T17:10:00Z'));
  assert.equal(sent.length, 2);
});

test('serveur: message dyal sba7 merra we7da, 7ta m3a l version l9dima', async () => {
  await mem.setJSON(`state/${user}`, st([act('x')])); await sub('phone');
  for (const m of ['00', '05', '55']) await run(new Date(`2027-03-01T07:${m}:00Z`));
  assert.deepEqual(sent.map((m) => m.tag), ['morning']);
  await sub('old', { lastMorning: '2027-03-01' });
  await run(new Date('2027-03-01T08:00:00Z'));
  assert.equal(sent.length, 1);
});

test('serveur: mochkil m2a9et kayt3awed, abonnement mat kaytmse7', async () => {
  await mem.setJSON(`state/${user}`, st([act('gym', { time: '18:00' })])); await sub('phone');
  usePush(async () => { throw Object.assign(new Error('x'), { statusCode: 500 }); });
  await run(new Date('2027-03-01T17:00:00Z'));
  usePush(async () => { sent.push(1); });
  await run(new Date('2027-03-01T17:05:00Z'));
  assert.equal(sent.length, 1);
  usePush(async () => { throw Object.assign(new Error('x'), { statusCode: 410 }); });
  await run(new Date('2027-03-02T17:00:00Z'));
  assert.equal(await mem.get('sub/phone'), null);
  await run(new Date('2027-03-08T03:00:00Z'));
  assert.equal((await mem.list({ prefix: 'sent/' })).blobs.length, 0);
  assert.equal(typeof reminders, 'function');
  assert.match(config.schedule, /^\*\/5 /);
});

test('sync: copie wa7da dyal data l9dima, w champs jdad kaydouzou', async () => {
  const put = (s) => sync(new Request('http://x/api/sync', { method: 'PUT', headers: { 'x-trackili-code': code }, body: JSON.stringify(s) }));
  const old = st([act('old')]);
  await mem.setJSON(`state/${user}`, old);
  await put(st([act('old', { time: '18:00', wd: [1], u: 2 })]));
  await put(st([]));
  assert.deepEqual(await mem.get(`backup/2.2/${user}`), old);
  const a = st([act('g', { time: '18:00', u: 5 })]), b = st([act('g', { u: 3 })]);
  assert.equal(C.merge(a, b).goals[0].time, '18:00');
  assert.equal(C.merge(b, a).goals[0].time, '18:00');
});

test('reminder f kola logha', () => {
  for (const lang of Object.keys(STR)) {
    const m = C.reminderMessage(st([], { lang }), { g: act('Gym', { dur: 45 }), at: 1425 });
    assert.match(m.body, /23:45.*00:30/); assert.equal(m.tag, 'action-Gym');
  }
});

test('emoji: mn l klam b 3 d loghat, sinon mn l icon, w la 7aja zayda', () => {
  const s = st([{ id: 'r', type: 'result', title: 'x', icon: 'plane' }]), e = (title, x) => C.emojiOf(s, act('a', { title, ...x }));
  const list = { 'Workout 45 min': '💪', 'No sugar': '🥗', 'Drink 2 L of water': '💧', "Boire de l'eau": '💧', 'Lire 20 pages': '📖', 'Save 235 DH': '💰', 'Put 100 DH aside': '💰', 'Ndir riyada': '💪', 'Prière du matin': '🕌', 'Sla f jame3': '🕌', 'Phone off at 23:00': '📵', 'Call my parents': '📞', 'A day without smoking': '🚭', 'Learn 10 words': '🗣️', 'Run': '🏃', 'Écrire mes dépenses': '🧾', 'Beaucoup de calme': '🎯' };
  for (const [t, x] of Object.entries(list)) assert.equal(e(t), x, t);
  assert.equal(e('Zzz', { parent: 'r' }), '✈️');
  assert.equal(e('🏋️ Gym'), '');
  assert.equal(e('Gym', { priv: true }), '🔔');
});
