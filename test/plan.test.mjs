import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../public/core.js';
import { STR } from '../public/i18n.js';
import { useStore, usePush, sha } from '../netlify/lib/server.mjs';
import admin from '../netlify/functions/admin.mjs';
import { run } from '../netlify/functions/reminders.mjs';
import { memoryStore } from './memory-store.mjs';

// 2027-03-01 = Tnin
const act = (id, x = {}) => ({ id, type: 'action', title: id, perWeek: 7, from: '2027-01-01', deadline: '2027-12-31', days: {}, u: 1, ...x });
const res = (id, x = {}) => ({ id, type: 'result', title: id, start: 0, target: 100, unit: '', entries: [], from: '2027-01-01', deadline: '2027-12-31', u: 1, ...x });
const st = (goals, settings = {}) => ({ v: 1, goals, reviews: [], settings });
const month = (x = {}) => act('m', { perWeek: 0, freq: 'month', dom: 31, ...x });
const wake = (from, to, step, start = '2027-03-01') => ({ wake: { from, to, step, start } });
const at = (s, d) => C.hhmm(C.wakeAt(s, d));

test('l fya9: 12:00 -> 06:00 b sa3a f simana', () => {
  const s = st([], wake('12:00', '06:00', 60));
  assert.deepEqual(['2027-02-20', '2027-03-01', '2027-03-07', '2027-03-08', '2027-03-15', '2027-04-11', '2027-04-12', '2027-12-31'].map((d) => at(s, d)),
    ['12:00', '12:00', '12:00', '11:00', '10:00', '07:00', '06:00', '06:00']);
  assert.equal(C.hhmm(C.bedAt(s, '2027-03-08')), '03:00');
  assert.equal(C.hhmm(C.bedAt(s, '2027-12-31')), '22:00');
  assert.equal(C.wakeReached(s), '2027-04-12');
});

test('l fya9: step ma kay9semch, nos lil, w l ittijah lakhor', () => {
  assert.equal(at(st([], wake('07:00', '06:00', 45)), '2027-03-15'), '06:00');
  assert.deepEqual(['2027-03-08', '2027-03-15', '2027-03-22'].map((d) => at(st([], wake('01:00', '23:00', 60)), d)), ['00:00', '23:00', '23:00']);
  assert.equal(at(st([], wake('06:00', '08:00', 60)), '2027-03-08'), '07:00');
  assert.equal(at(st([], wake('06:00', '06:00', 60)), '2027-06-08'), '06:00');
  for (const w of [undefined, null, {}, { from: '', to: '06:00' }]) assert.equal(C.wakeAt(st([], { wake: w }), '2027-03-01'), null);
  assert.equal(C.newWake('12:00', '06:00', 60, '2027-03-03').start, '2027-03-01');
  assert.equal(C.newWake('12:00', '06:00', 60, '2027-03-07').start, '2027-03-08'); // l7ed: simana jaya hiya lwla
});

test('wa9t merbout b l fya9 kayt7errek, w kayfout nos lil', () => {
  const s = st([act('a', { rel: 60 }), act('late', { rel: 780 }), act('gym', { time: '18:00' })], wake('12:00', '06:00', 60));
  const day = (d) => Object.fromEntries(C.myDay(s, d, 0).timed.map((x) => [x.g.id, x.at]));
  assert.deepEqual(day('2027-03-01'), { a: 780, late: 1500, gym: 1080 });
  assert.deepEqual(day('2027-03-08'), { a: 720, late: 1440, gym: 1080 });
  // 01:00 dyal ghedda kat7seb 3la lbare7
  assert.deepEqual(C.dueReminders(s, { date: '2027-03-02', min: 65 }).map((x) => `${x.d} ${x.g.id}`), ['2027-03-01 late']);
  s.settings.wake = null;
  assert.equal(C.startOn(s, s.goals[0], '2027-03-01'), null);
  assert.equal(C.myDay(s, '2027-03-01', 0).any.length, 2);
});

test('tasadom: merbouta m3a tabta safi', () => {
  const g = [act('rel', { rel: 60, dur: 60 }), act('gym', { time: '12:30', dur: 60 }), act('far', { time: '18:00' }), act('rel2', { rel: 60 })];
  const s = st(g, wake('12:00', '06:00', 60));
  assert.deepEqual(C.clashes(s, '2027-03-01').map((c) => `${c.rel.id}+${c.fixed.id}`), ['rel+gym', 'rel2+gym']);
  assert.deepEqual(C.clashes(s, '2027-03-15'), []);
  g[1].time = '14:00';
  assert.deepEqual(C.clashes(s, '2027-03-01'), []); // lwe7da katsali mlli lokhra katbda
});

test('kola chher: Febrayer, w ma kat7esbch "merra we7da"', () => {
  const g = month(), s = st([g]), on = (d) => C.todayActions(s, d).length;
  assert.equal(C.isOnce(g), false);
  assert.equal(C.planned(g), 12);
  assert.deepEqual(C.monthlyDues(g).slice(0, 4), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
  assert.equal(C.dueIn(g, '2028-02'), '2028-02-29');
  assert.deepEqual(['2027-02-27', '2027-02-28', '2027-03-01'].map(on), [0, 1, 0]);
  g.dom = 5;
  assert.deepEqual(['2027-02-04', '2027-02-05', '2027-02-20', '2027-03-01'].map(on), [0, 1, 1, 0]);
  assert.equal(C.toggle(g, '2027-02-20'), true);
  assert.deepEqual(['2027-02-19', '2027-02-20', '2027-02-21', '2027-03-05'].map(on), [0, 1, 0, 1]);
  assert.equal(C.isDoneOn(g, '2027-03-05'), false);
  assert.equal(C.toggle(g, '2027-02-25'), false); // nefs chher: kaytmse7
  assert.deepEqual(g.days, {});
});

test('kola chher: l7sab w t2khira', () => {
  const g = month({ dom: 5 });
  assert.equal(C.status(g, '2027-01-05').key, 'ok');
  assert.equal(C.status(g, '2027-01-08').key, 'ok');
  assert.deepEqual([C.status(g, '2027-01-15').key, C.status(g, '2027-01-15').days], ['late', -10]);
  g.days = { '2027-01-03': 1, '2027-01-04': 1 };
  assert.equal(C.progressAt(g, '2027-01-15'), 1 / 12);
  assert.equal(C.status(g, '2027-01-15').key, 'ok');
  assert.equal(C.planned(month({ dom: 5, from: '2027-01-10', deadline: '2027-03-04' })), 1);
  assert.equal(C.weekWork(st([g]), '2027-01-04'), null);
  g.time = '09:00';
  assert.equal(C.startOn(st([g]), g, '2027-02-05'), 540);
  assert.equal(C.startOn(st([g]), g, '2027-02-06'), null);
});

test('merra we7da: tick w untick', () => {
  const g = act('x', { perWeek: 0 });
  C.toggle(g, '2027-02-01');
  assert.equal(C.isDoneOn(g, '2027-05-01'), true);
  C.toggle(g, '2027-05-01');
  assert.deepEqual(g.days, {});
});

test('lbedya mn b3d: barra mn lyoum, % w t2khira', () => {
  const a = res('a', { entries: [{ d: '2027-03-01', v: 50 }] }), s = st([a]);
  const before = C.overall(s, '2027-03-01');
  s.goals.push(res('b', { from: '2027-04-01' }), act('kid', { parent: 'b' }), act('solo', { from: '2027-03-02' }));
  assert.deepEqual(C.overall(s, '2027-03-01'), before);
  assert.equal(C.overallAt(s, '2027-03-01'), before.pct);
  assert.deepEqual(C.soonGoals(s, '2027-03-01').map((g) => g.id), ['solo', 'b']);
  assert.deepEqual(C.todayActions(s, '2027-03-01'), []);
  assert.deepEqual(C.status(s.goals[1], '2027-03-31'), { pct: 0, exp: 0, days: 0, key: 'soon' });
  assert.deepEqual(C.todayActions(s, '2027-03-02').map((g) => g.id), ['solo']);
  assert.deepEqual(C.todayActions(s, '2027-04-01').map((g) => g.id), ['kid', 'solo']);
  assert.equal(C.status(s.goals[1], '2027-04-01').key, 'ok');
  const only = st([res('b', { from: '2027-04-01' })], { lang: 'en' });
  assert.match(C.morningMessage(only, '2027-03-07').body, /1 Apr|Apr 1/);
  assert.equal(C.sundayMessage(only, '2027-03-07'), null);
});

test('nhar s3ib: ghir l mohimmin, w ghir f dak nhar', () => {
  const s = st([act('a', { ess: true, time: '10:00' }), act('b', { time: '10:00' })], { minDay: '2027-03-01' });
  assert.deepEqual(C.remindersOn(s, '2027-03-01').map((x) => x.g.id), ['a']);
  assert.equal(C.myDay(s, '2027-03-02', 0).timed.length, 2);
  s.goals[0].ess = false;
  assert.equal(C.myDay(s, '2027-03-01', 0).timed.length, 2);
});

/* ---------- Privé ---------- */
const secret = () => [res('SECRET goal', { priv: true, why: 'SECRET why', target: 10, entries: [{ d: '2027-02-01', v: 9 }] }), act('SECRET kid', { parent: 'SECRET goal', time: '18:00', days: { '2027-02-28': 1 } }), res('open')];

test('privé: 7ta notification ma fiha smiya, b kola logha', () => {
  for (const lang of Object.keys(STR)) {
    const s = st(secret(), { lang }), r = C.reminderMessage(s, { g: s.goals[1], at: 1080 });
    assert.doesNotMatch(JSON.stringify([r.title, r.body, ...['2027-03-01', '2027-03-02', '2027-03-07', '2027-11-01'].map((d) => C.morningMessage(s, d))]), /SECRET/);
    assert.match(r.body, /18:00/);
  }
});

let mem;
beforeEach(() => { mem = memoryStore(); useStore(() => mem); });
const code = '11111111-2222-3333-4444-555555555555', boss = '99999999-2222-3333-4444-555555555555';

test('privé: l admin w l push dyal serveur', async () => {
  await mem.setJSON('user/admin', { code: boss }); await mem.setJSON('user/sara', { code, name: 'Sara' });
  const ask = async () => (await (await admin(new Request('http://x/api/admin?d=2027-03-01', { headers: { 'x-trackili-code': boss } }))).json()).people[0];
  await mem.setJSON(`state/${sha(code)}`, st([res('open')]));
  const plain = await ask();
  await mem.setJSON(`state/${sha(code)}`, st(secret()));
  const p = await ask();
  assert.doesNotMatch(JSON.stringify(p), /SECRET/);
  assert.equal(p.hidden, 1);
  assert.deepEqual([p.st, p.goals, p.done, p.streak], [plain.st, plain.goals, plain.done, plain.streak]); // 7ta ra9m ma kayfde7
  const sent = [];
  usePush(async (sub, body) => { sent.push(body); });
  await mem.setJSON('sub/x', { user: sha(code), sub: { endpoint: 'x' }, offset: 0, hour: 8 });
  await run(new Date('2027-03-01T18:00:00Z')); await run(new Date('2027-03-02T08:00:00Z'));
  assert.equal(sent.length, 2);
  assert.doesNotMatch(sent.join(), /SECRET goal|SECRET why|"title":"SECRET/);
});
