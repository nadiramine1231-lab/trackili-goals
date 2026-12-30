import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import * as C from '../public/core.js';
import * as G from '../public/game.js';
import { STR } from '../public/i18n.js';
import { ICONS } from '../public/icons.js';

const result = (x = {}) => ({ id: 'r', type: 'result', title: 'Save', start: 0, target: 1000, unit: 'DH', from: '2027-01-01', deadline: '2027-12-31', entries: [], ...x });
const action = (x = {}) => ({ id: 'a', type: 'action', title: 'Run', parent: 'r', perWeek: 3, from: '2027-01-01', deadline: '2027-12-31', days: {}, ...x });
const st = (goals, settings = {}) => ({ v: 1, goals, reviews: [], settings });

test('kola logha fiha nefs les textes', () => {
  const same = (a, b, path) => {
    assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort(), path);
    for (const k in a) {
      assert.equal(typeof a[k], typeof b[k], path + k);
      if (Array.isArray(a[k])) assert.equal(a[k].length, b[k].length, path + k);
      else if (typeof a[k] === 'object') same(a[k], b[k], `${path}${k}.`);
    }
  };
  same(STR.en, STR.fr, 'fr:');
  same(STR.en, STR.ary, 'ary:');
});

test('les plans wajdin s7a7', () => {
  for (const T of Object.values(STR)) for (const [title, unit, start, target, icon, area, acts] of T.ideas) {
    assert.ok(title && unit && start !== target && ICONS[icon] && G.AREAS[area] && acts.length, title);
  }
});

test('progression, b ziyada w b no9san', () => {
  assert.equal(C.progressAt(result({ entries: [{ d: '2027-02-01', v: 250 }] }), '2027-03-01'), 0.25);
  assert.equal(C.progressAt(result({ start: 85, target: 75, entries: [{ d: '2027-02-01', v: 80 }] }), '2027-03-01'), 0.5);
});

test('streaks, forecast w étapes', () => {
  const days = Object.fromEntries(['2027-03-01', '2027-03-02', '2027-03-03'].map((d) => [d, 1]));
  const s = st([result(), action({ days })]);
  assert.equal(C.dayStreak(s, '2027-03-03'), 3);
  assert.equal(C.dayStreak(s, '2027-03-04'), 3, 'lyoum mazal ma salach');
  assert.equal(C.dayStreak(s, '2027-03-05'), 0);
  assert.equal(G.weekStreak(s.goals[1], '2027-03-07'), 1);
  const g = result({ entries: [{ d: '2027-04-01', v: 500 }] });
  assert.equal(G.forecast(g, '2027-04-02').at, '2027-06-30');
  assert.deepEqual(G.milestones(g, '2027-04-02').map((m) => m.date), ['2027-04-01', '2027-04-01', null, null]);
});

test('notifications b smiya, f kola logha', () => {
  const goals = [result(), action()];
  for (const lang of Object.keys(STR)) {
    assert.match(C.morningMessage(st(goals, { lang, name: 'NADIR' }), '2027-05-05').title, /NADIR/);
    assert.match(C.morningMessage(st([], { lang, name: 'NADIR' }), '2027-05-05').title, /NADIR/);
    assert.match(C.sundayMessage(st(goals, { lang, name: 'NADIR' }), '2027-05-09').title, /NADIR/);
    assert.doesNotMatch(C.morningMessage(st(goals, { lang }), '2027-05-05').title, /undefined|  /);
  }
});

test('kola fichier dyal l app kayn f service worker (offline)', () => {
  const sw = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  for (const f of readdirSync(new URL('../public', import.meta.url)).filter((x) => x.endsWith('.js') && x !== 'sw.js')) assert.ok(sw.includes(`'/${f}'`), f);
  for (const [, f] of sw.matchAll(/'(\/[^']+\.(?:js|css|png|webmanifest))'/g)) assert.ok(existsSync(new URL(`../public${f}`, import.meta.url)), f);
});

test('t7lil dyal goal: sor3a, tri9, score, coach', () => {
  const g = result({ entries: [{ d: '2027-03-01', v: 100 }, { d: '2027-03-29', v: 140 }] }), d = '2027-03-29', s = st([g, action({ days: { '2027-03-29': 1 } })]);
  assert.equal(G.pace(g, d).now, 10);
  assert.ok(G.pace(g, d).need > 20);
  assert.equal(G.road(g, d).length, 12);
  assert.equal(G.road(g, d)[11].plan, 1);
  assert.equal(G.road(g, d)[3].you, null);
  const h = G.health(s, g, d);
  assert.ok(h.score > 0 && h.score < 100 && h.parts.update === 1);
  assert.deepEqual(G.coach(s, g, d).map((x) => x[0]), ['cFaster', 'cWeak', 'cWeek']);
  // Goal jdid: walo score, walo sor3a, walakin l coach w tri9 kaynin
  const n = result({ from: '2026-12-30' }), day = '2026-12-30';
  assert.equal(G.health(st([n]), n, day).score, null);
  assert.equal(G.pace(n, day).now, null);
  assert.deepEqual(G.coach(st([n]), n, day), [['cNoAction']]);
  assert.equal(G.road(n, day).length, 13);
  // Li na9es (wzen): sor3a salba, score kaytla3
  const w = result({ start: 85, target: 75, entries: [{ d: '2027-03-28', v: 80 }] });
  assert.ok(G.pace(w, d).now < 0 && G.health(st([w]), w, d).parts.plan === 1);
});

test("bundle dyal l'app Android fih kola fichier li kaytleb l'app", async () => {
  await import('../scripts/bundle.mjs');
  const root = new URL('../public/', import.meta.url), { id, files, html } = JSON.parse(readFileSync(new URL('bundle.json', root), 'utf8'));
  assert.match(id, /^[0-9a-f]{16}$/);
  assert.equal(html, readFileSync(new URL('index.html', root), 'utf8'));
  const text = [html, ...Object.keys(files).filter((f) => /\/[a-z0-9]+\.(js|css)$/.test(f)).map((f) => readFileSync(new URL(`.${f}`, root), 'utf8'))].join('\n');
  for (const [, f] of text.matchAll(/["'(](\/(?:fonts|icons|vendor)\/[\w.-]+)/g)) assert.ok(files[f], f);
  assert.ok(!/fonts\.g(oogleapis|static)/.test(text), 'bla Google Fonts');
});
