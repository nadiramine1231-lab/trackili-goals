// Points, levels, badges, streaks, forecast. Kolchi kayt7seb mn data dyal goals, ma kaytsejjel walo zayed.
import * as C from './core.js';

// Tertib mkhtar bach l'lwan li 7da b3diyathom ybanou mkhtalfin l kolchi
export const AREAS = { work: 'briefcase', fun: 'plane', faith: 'moon-star', money: 'piggy-bank', family: 'baby', health: 'heart-pulse', learning: 'book-open' };
// Loun l kola majal. Goal bla majal kayakhod loun 3la 7ssab l'icon dyalo.
export const COLORS = { health: '#0aac23', money: '#d28e05', work: '#338ced', learning: '#9887ef', faith: '#00a888', family: '#e24d8b', fun: '#e76624' };
const ICON_AREA = {
  health: 'dumbbell scale heart-pulse footprints bike apple droplet cigarette-off moon', money: 'piggy-bank banknote', work: 'briefcase users trending-up smartphone',
  learning: 'book-open graduation-cap languages code lightbulb', faith: 'moon-star', family: 'heart baby house', fun: 'car plane camera music palette trophy star',
};
export const colorOf = (g) => COLORS[g?.area] || COLORS[Object.keys(ICON_AREA).find((a) => ICON_AREA[a].split(' ').includes(g?.icon))] || COLORS.fun;
const actions = (s) => C.live(s).filter((g) => g.type === 'action');
const results = (s) => C.live(s).filter((g) => g.type === 'result');

export function bestDayStreak(s) {
  const days = [...new Set(actions(s).flatMap((g) => Object.keys(g.days || {})))].sort();
  let best = 0, run = 0, prev = '';
  for (const d of days) { run = prev && C.diff(prev, d) === 1 ? run + 1 : 1; best = Math.max(best, run); prev = d; }
  return best;
}
// Ch7al mn simana mtab3a kmmelti l3adad dyal had action. Simana dyal daba kat7seb ghir ila kmlat.
export function weekStreak(g, d) {
  if (!g.perWeek) return 0;
  const ok = (w) => {
    const end = C.addDays(w, 6), days = C.diff(C.maxDate(g.from, w), C.minDate(g.deadline, end)) + 1;
    return days > 0 && C.countDays(g, w, end) >= Math.max(1, Math.round((g.perWeek * days) / 7));
  };
  let w = C.weekStart(C.minDate(d, g.deadline)), n = 0;
  if (!ok(w)) w = C.addDays(w, -7);
  while (C.addDays(w, 6) >= g.from && ok(w)) { n++; w = C.addDays(w, -7); }
  return n;
}
export const minutes = (g) => Object.values(g.mins || {}).reduce((a, b) => a + b, 0);
export const quarter = (g, d) => Math.floor(C.progressAt(g, d) * 4 + 1e-9);
// L'awel nhar li wselti fih l 25, 50, 75, 100%
export const milestones = (g, d) => [1, 2, 3, 4].map((q) => ({
  pct: q / 4,
  date: quarter(g, d) >= q ? (g.entries || []).filter((e) => e.d <= d).map((e) => e.d).sort().find((x) => quarter(g, x) >= q) || null : null,
}));

function perfectWeeks(s, d) {
  const acts = actions(s).filter((g) => g.perWeek);
  if (!acts.length) return 0;
  let n = 0;
  for (let w = C.weekStart(acts.reduce((a, g) => C.minDate(a, g.from), d)); w <= d; w = C.addDays(w, 7)) if (C.weekWork(s, w)?.pct >= 1) n++;
  return n;
}

const levelStart = (l) => 50 * l * (l - 1);
export function game(s, d) {
  const ticks = actions(s).reduce((a, g) => a + C.countDays(g, '0000', d), 0);
  const mins = actions(s).reduce((a, g) => a + minutes(g), 0);
  const quarters = Object.fromEntries(results(s).map((g) => [g.id, quarter(g, d)]));
  const points = ticks * 10 + s.reviews.length * 30 + Object.values(quarters).reduce((a, b) => a + b, 0) * 100 + Math.floor(mins / 5);
  let level = 1;
  while (points >= levelStart(level + 1)) level++;
  const best = bestDayStreak(s), perfect = perfectWeeks(s, d), top = Math.max(0, ...Object.values(quarters));
  const badges = [
    ['first', 'star', ticks, 1], ['hundred', 'dumbbell', ticks, 100], ['ticks500', 'trending-up', ticks, 500],
    ['streak7', 'flame', best, 7], ['streak30', 'flame', best, 30], ['perfect1', 'target', perfect, 1], ['perfect4', 'target', perfect, 4],
    ['sunday4', 'book-open', s.reviews.length, 4], ['sunday12', 'graduation-cap', s.reviews.length, 12],
    ['focus10', 'timer', Math.floor(mins / 60), 10], ['half', 'footprints', top, 2], ['finish', 'trophy', top, 4],
  ].map(([key, icon, now, need]) => ({ key, icon, now: Math.min(now, need), need, on: now >= need }));
  return { points, level, from: levelStart(level), next: levelStart(level + 1), ticks, mins, best, streak: C.dayStreak(s, d), quarters, badges };
}

// B nefs sor3a: ina nhar ghadi tosel, wla fin ghadi tkoun nhar deadline. null ila mazal data 9lila.
export function forecast(g, d) {
  const last = g.type === 'result' && C.lastEntry(g, d);
  if (!last) return null;
  const pct = C.progressAt(g, last), days = C.diff(g.from, last);
  if (days < 14 || pct <= 0 || pct >= 1) return null;
  const at = C.addDays(g.from, Math.min(3650, Math.ceil(days / pct)));
  return { at, onTime: at <= g.deadline, end: Math.min(1, (pct * C.diff(g.from, g.deadline)) / days) };
}

// Ch7al dert mn li khassek f 4 simanat li fatou, l kola action
export function lastWeeks(s, d) {
  const cur = C.weekStart(d);
  return actions(s).filter((g) => g.perWeek).map((g) => {
    let done = 0, plan = 0;
    for (let i = 1; i <= 4; i++) {
      const w = C.addDays(cur, -7 * i);
      if (w < g.from || C.addDays(w, 6) > g.deadline) continue;
      plan += g.perWeek; done += Math.min(g.perWeek, C.countDays(g, w, C.addDays(w, 6)));
    }
    return { g, done, plan, pct: plan ? done / plan : 0 };
  }).filter((x) => x.plan).sort((a, b) => b.pct - a.pct);
}
export function byWeekday(s) {
  const out = Array(7).fill(0);
  for (const g of actions(s)) for (const d of Object.keys(g.days || {})) out[(C.weekday(d) + 6) % 7]++;
  return out;
}
export function byArea(s, d) {
  return Object.keys(AREAS).map((a) => {
    const list = results(s).filter((g) => g.area === a);
    return { area: a, n: list.length, pct: list.reduce((x, g) => x + C.progressAt(g, d), 0) / (list.length || 1) };
  }).filter((x) => x.n);
}
// Zerbat bach tzid l ra9m: 20 000 DH -> +200, +1000
export function quickSteps(g) {
  const r = Math.abs(g.target - g.start), sign = g.target > g.start ? 1 : -1;
  const nice = (x) => { const p = 10 ** Math.floor(Math.log10(x)); return [1, 2, 5, 10].find((k) => k * p >= x * 0.99) * p; };
  return (r <= 20 ? [0.5, 1] : r < 100 ? [1, 5] : [nice(r / 100), nice(r / 20)]).map((x) => x * sign);
}

/* ---------- T7lil dyal goal wa7ed ---------- */
const kids = (s, g) => (g.type === 'result' ? C.childrenOf(s, g.id) : [g]).filter((a) => a.perWeek);
// Sor3a f simana: ch7al kat9dem (akhir 28 yom) w ch7al khass. null ila mazal bekri 3la l7kem.
export function pace(g, d) {
  const from = C.maxDate(g.from, C.addDays(d, -28)), days = C.diff(from, d);
  const at = (x) => (g.type === 'result' ? (x <= g.from ? g.start : C.valueAt(g, x)) : C.countDays(g, '0000', x));
  return { need: C.progressAt(g, d) >= 1 ? 0 : C.neededPerWeek(g, d), now: days < 7 ? null : (at(d) - at(from)) / (days / 7) };
}
// Tri9 chher b chher: fin khassek tkoun f akhir kola chher, w fin kenti.
export function road(g, d) {
  const out = [];
  for (let m = g.from.slice(0, 7); m <= g.deadline.slice(0, 7) && out.length < 24; m = C.addDays(`${m}-01`, 32).slice(0, 7)) {
    const end = C.minDate(g.deadline, C.addDays(`${C.addDays(`${m}-01`, 32).slice(0, 7)}-01`, -1));
    out.push({ m, end, plan: C.expectedAt(g, end), you: `${m}-01` > d ? null : C.progressAt(g, C.minDate(end, d)), now: m === d.slice(0, 7) });
  }
  return out;
}
// Score 0..100: moyenne dyal 3 7wayej li n9dro n7sbou. null ila goal jdid.
export function health(s, g, d) {
  const parts = {}, plan = C.expectedAt(g, C.refDate(g, d)), age = C.diff(g.from, d);
  if (age >= 7 && plan > 0) parts.plan = Math.min(1, C.progressAt(g, d) / plan);
  const w = lastWeeks({ goals: kids(s, g), reviews: [] }, d), all = w.reduce((n, x) => n + x.plan, 0);
  if (all) parts.actions = w.reduce((n, x) => n + x.done, 0) / all;
  if (g.type === 'result' && age >= 8) parts.update = Math.max(0, Math.min(1, 1 - (C.diff(C.lastEntry(g, d) || g.from, d) - 8) / 22));
  const v = C.progressAt(g, d) >= 1 ? [1] : Object.values(parts);
  return { parts, score: v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) : null };
}
// Chno ydir daba, mn l mohim l li 9el. Kola wa7da: [smiya f i18n, ...valeurs]
export function coach(s, g, d) {
  if (C.progressAt(g, d) >= 1) return [['cDone']];
  if (d > g.deadline) return [['cPast']];
  const out = [], acts = kids(s, g), p = pace(g, d);
  if (g.type === 'result' && !C.childrenOf(s, g.id).length) out.push(['cNoAction']);
  const since = g.type === 'result' ? C.diff(C.lastEntry(g, d) || g.from, d) : 0;
  if (since > 8) out.push(['cUpdate', since]);
  const behind = C.status(g, d).key.includes('late'), dir = g.type === 'result' ? Math.sign(g.target - g.start) : 1;
  if (behind && p.now !== null) out.push(p.now * dir <= 0 ? ['cStill', p.need] : ['cFaster', p.now, p.need]);
  const weak = lastWeeks({ goals: acts, reviews: [] }, d).filter((x) => x.pct < 0.6).pop();
  if (weak) out.push(['cWeak', weak.g.title, weak.done, weak.plan]);
  const left = acts.map((a) => ({ a, n: C.activeOn(a, d) ? a.perWeek - C.doneThisWeek(a, d) : 0 })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n)[0];
  if (left) out.push(['cWeek', left.a.title, left.n]);
  return (out.length ? out : [['cGood']]).slice(0, 3);
}
