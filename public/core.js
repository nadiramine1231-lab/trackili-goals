// L'moteur dyal Trackili: 7sab dyal goals. Kaysta3mlouh l'app w les fonctions dyal Netlify.
import { strings } from './i18n.js';

export const YEAR = 2027;
export const YEAR_START = `${YEAR}-01-01`;
export const YEAR_END = `${YEAR}-12-31`;

/* ---------- Dates ('YYYY-MM-DD') ---------- */
const DAY = 86400000;
const ms = (d) => Date.parse(d + 'T00:00:00Z');
export const addDays = (d, n) => new Date(ms(d) + n * DAY).toISOString().slice(0, 10);
export const diff = (a, b) => Math.round((ms(b) - ms(a)) / DAY);
export const weekday = (d) => new Date(ms(d)).getUTCDay(); // 0 = Dimanche
export const weekStart = (d) => addDays(d, -((weekday(d) + 6) % 7)); // Tnin
export const minDate = (a, b) => (a < b ? a : b);
export const maxDate = (a, b) => (a > b ? a : b);

export function nowIn(tz, at = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: tz || undefined, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
    }).formatToParts(at).map((x) => [x.type, x.value]),
  );
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
}

// L serveur kaykhdem b décalage dyal téléphone (d9aye9 mn UTC), machi b tz dyalo.
export function nowAtOffset(min, at = new Date()) {
  const iso = new Date(at.getTime() + min * 60000).toISOString();
  return { date: iso.slice(0, 10), hour: Number(iso.slice(11, 13)) };
}

/* ---------- Goals ---------- */
const clamp = (x) => Math.min(1, Math.max(0, x));
export const emptyState = () => ({ v: 1, goals: [], reviews: [], settings: { hour: 8, lang: 'en' } });
export const live = (s) => s.goals.filter((g) => !g.del);
export const childrenOf = (s, id) => live(s).filter((g) => g.type === 'action' && g.parent === id);
export const isOnce = (g) => g.type === 'action' && !g.perWeek;
// Li kayt7esbou f l'pourcentage l kbir: les résultats + les actions li ma mrabtinch b résultat.
export const topGoals = (s) => {
  const ids = new Set(live(s).filter((g) => g.type === 'result').map((g) => g.id));
  return live(s).filter((g) => g.type === 'result' || !ids.has(g.parent));
};

export function valueAt(g, d) {
  let v = g.start, last = '';
  for (const e of g.entries || []) if (e.d <= d && e.d >= last) { v = e.v; last = e.d; }
  return v;
}
export const lastEntry = (g, d) => (g.entries || []).filter((e) => e.d <= d).map((e) => e.d).sort().pop() || null;
export const countDays = (g, from, to) => Object.keys(g.days || {}).filter((d) => d >= from && d <= to).length;
export const totalDays = (g) => Math.max(1, diff(g.from, g.deadline) + (g.type === 'action' ? 1 : 0));
export const planned = (g) => (isOnce(g) ? 1 : Math.max(1, Math.round((g.perWeek * totalDays(g)) / 7)));

export function progressAt(g, d) {
  if (g.type === 'result') return clamp((valueAt(g, d) - g.start) / (g.target - g.start));
  return clamp(countDays(g, '0000', d) / planned(g));
}
export function expectedAt(g, d) {
  if (isOnce(g)) return d > g.deadline ? 1 : 0;
  return clamp(diff(g.from, d) / totalDays(g));
}
// Résultat kayt-updata ghir nhar l7ed, donc kan9arnoh b nhar akhir update (7ta l 8 ayam).
export function refDate(g, d) {
  if (g.type !== 'result') return d;
  const last = lastEntry(g, d) || minDate(g.from, d);
  return diff(last, d) <= 8 ? last : d;
}
export function status(g, d) {
  const pct = progressAt(g, d);
  const exp = expectedAt(g, refDate(g, d));
  const days = Math.round((pct - exp) * totalDays(g)); // + sab9, - m3ettel
  let key = 'ok';
  if (pct >= 1) key = 'done';
  else if (isOnce(g)) key = d > g.deadline ? 'verylate' : 'ok';
  else if (days <= -21) key = 'verylate';
  else if (days <= -5) key = 'late';
  else if (days >= 5) key = 'ahead';
  return { pct, exp, days, key };
}
export function statusText(st, T) {
  if (st.key === 'done') return T.st.done;
  if (st.key === 'ok') return T.st.ok;
  if (st.key === 'ahead') return T.st.ahead(st.days);
  return st.days ? T.st.late(-st.days) : T.st.missed;
}

// Ayam mtab3in li dert fihom 3la l a9ell action. Lyoum ma kay9te3ch streak 7ta ysali.
export function dayStreak(s, d) {
  const days = new Set(live(s).flatMap((g) => (g.type === 'action' ? Object.keys(g.days || {}) : [])));
  let x = days.has(d) ? d : addDays(d, -1), n = 0;
  while (days.has(x)) { n++; x = addDays(x, -1); }
  return n;
}

const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
export const overallAt = (s, d) => mean(topGoals(s).map((g) => (d < g.from ? 0 : progressAt(g, d))));
export const planAt = (s, d) => mean(topGoals(s).map((g) => expectedAt(g, d)));
export function overall(s, d) {
  const st = topGoals(s).map((g) => status(g, d));
  const pct = mean(st.map((x) => x.pct)), exp = mean(st.map((x) => x.exp));
  const gap = Math.round((pct - exp) * 365);
  // plan = fin khassek tkoun lyoum bdebt (li kayban f l'app); gap kay7seb b akhir update
  return { pct, exp, plan: planAt(s, d), gap, key: pct >= 1 ? 'done' : gap <= -5 ? 'late' : gap >= 5 ? 'ahead' : 'ok' };
}

// Ch7al khassek f simana bach tosel f l wa9t.
export function neededPerWeek(g, d) {
  const weeks = Math.max(1, diff(d, g.deadline) + 1) / 7;
  const left = g.type === 'result' ? g.target - valueAt(g, d) : planned(g) - countDays(g, '0000', d);
  return weeks < 1 ? left : left / weeks;
}

export const activeOn = (g, d) => d >= g.from && d <= g.deadline;
export const doneThisWeek = (g, d) => countDays(g, weekStart(d), addDays(weekStart(d), 6));
// Actions dyal lyoum: habits li mazal ma kmlou l3adad dyal simana, wla li tdarou lyoum, w "merra we7da".
export function todayActions(s, d) {
  return live(s).filter((g) => g.type === 'action' && (
    isOnce(g)
      ? d >= g.from && (!countDays(g, '0000', d) || g.days[d])
      : activeOn(g, d) && (g.days?.[d] || doneThisWeek(g, d) < g.perWeek)
  ));
}
export const isDoneOn = (g, d) => (isOnce(g) ? countDays(g, '0000', '9999') > 0 : !!g.days?.[d]);

// L'khedma dyal simana: ch7al dert mn li khassek (0..1), null ila ma kan walo.
export function weekWork(s, monday) {
  let done = 0, plan = 0;
  for (const g of live(s)) {
    if (g.type !== 'action' || isOnce(g)) continue;
    const a = maxDate(g.from, monday), b = minDate(g.deadline, addDays(monday, 6));
    const days = diff(a, b) + 1;
    if (days <= 0) continue;
    const p = Math.max(1, Math.round((g.perWeek * days) / 7));
    plan += p;
    done += Math.min(p, countDays(g, monday, addDays(monday, 6)));
  }
  return plan ? { done, plan, pct: done / plan } : null;
}

// Ina simana n-updatiw: lyoum dimanche -> hadi. Sinon simana li fatet ila mazal ma t-updatat.
export function reviewWeek(s, d) {
  const cur = weekStart(d), prev = addDays(cur, -7);
  const has = (w) => s.reviews.some((r) => r.week === w);
  if (weekday(d) !== 0 && !has(prev) && live(s).some((g) => g.from <= addDays(prev, 6))) {
    return { week: prev, reviewed: false, early: false };
  }
  return { week: cur, reviewed: has(cur), early: weekday(d) !== 0 };
}

/* ---------- Sync: kanjem3o 2 appareils, li tbeddel lekher howa li kayb9a ---------- */
export function merge(a, b) {
  if (!b) return a;
  const pick = (x, y, key) => {
    const m = new Map();
    for (const it of [...(x || []), ...(y || [])]) {
      const old = m.get(it[key]);
      if (!old || (it.u || 0) > (old.u || 0)) m.set(it[key], it);
    }
    return [...m.values()];
  };
  return {
    v: 1,
    goals: pick(a.goals, b.goals, 'id'),
    reviews: pick(a.reviews, b.reviews, 'week').sort((x, y) => (x.week < y.week ? -1 : 1)),
    settings: (b.settings?.u || 0) > (a.settings?.u || 0) ? b.settings : a.settings,
  };
}

/* ---------- Notifications ---------- */
const pc = (x) => `${Math.round(x * 100)}%`;
const quote = (t, n = 40) => (t.length > n ? t.slice(0, n - 1).trim() + '…' : t);
const turn = (arr, d) => arr[Math.abs(diff(YEAR_START, d)) % arr.length];

export function morningMessage(s, d) {
  const T = strings(s.settings?.lang), N = T.n, goals = live(s);
  const hello = N.hello(s.settings?.name || '');
  if (!goals.length) return { title: hello, body: N.empty(YEAR) };
  const o = overall(s, d);
  const title = o.key === 'done' ? N.done : turn(N[o.key], d)(pc(o.pct), pc(o.plan));
  const lines = [];
  const todo = todayActions(s, d).filter((g) => !isDoneOn(g, d));
  if (todo.length) lines.push(N.today(`${todo.slice(0, 3).map((g) => quote(g.title, 28)).join(', ')}${todo.length > 3 ? ` +${todo.length - 3}` : ''}`));
  const late = goals.map((g) => ({ g, st: status(g, d) })).filter((x) => x.st.key.includes('late')).sort((a, b) => a.st.days - b.st.days)[0];
  if (late) lines.push(`"${quote(late.g.title, 32)}": ${statusText(late.st, T).toLowerCase()}.`);
  const run = dayStreak(s, d);
  if (run >= 3 && todo.length) lines.push(N.streak(run));
  if (weekday(d) === 0) lines.push(N.sunday);
  else {
    const whys = goals.filter((g) => g.why && status(g, d).key !== 'done');
    if (whys.length) lines.push(N.why(quote(turn(whys, d).why, 60)));
  }
  if (!lines.length) lines.push(N.fine);
  return { title: `${hello} ${title}`, body: lines.join('\n') };
}

export function sundayMessage(s, d) {
  if (weekday(d) !== 0 || !live(s).length || s.reviews.some((r) => r.week === weekStart(d))) return null;
  const N = strings(s.settings?.lang).n, name = s.settings?.name;
  return { title: name ? `${name}: ${N.sunT.charAt(0).toLowerCase()}${N.sunT.slice(1)}` : N.sunT, body: N.sunB, url: '/#sunday' };
}

// Ch7al mn action tdarat f had nhar (l calendrier).
export const actionsOn = (s, d) => live(s).filter((g) => g.type === 'action' && g.days?.[d]).length;
