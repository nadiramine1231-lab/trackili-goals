// L'moteur dyal Trackili: 7sab dyal goals. Kaysta3mlouh l'app w les fonctions dyal Netlify.
import { strings, dayLabel } from './i18n.js';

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

// Wa9t: 'HH:MM' <-> d9aye9 mn nos lil
export const toMin = (t) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(t || '') ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) : null);
export const hhmm = (m) => { const x = ((m % 1440) + 1440) % 1440; return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; };

export function nowIn(tz, at = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: tz || undefined, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(at).map((x) => [x.type, x.value]),
  );
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour), min: Number(p.hour) * 60 + Number(p.minute) };
}

// L serveur kaykhdem b décalage dyal téléphone (d9aye9 mn UTC), machi b tz dyalo.
export function nowAtOffset(min, at = new Date()) {
  const iso = new Date(at.getTime() + min * 60000).toISOString();
  return { date: iso.slice(0, 10), hour: Number(iso.slice(11, 13)), min: toMin(iso.slice(11, 16)) };
}

/* ---------- Goals ---------- */
const clamp = (x) => Math.min(1, Math.max(0, x));
export const emptyState = () => ({ v: 1, goals: [], reviews: [], settings: { hour: 8, lang: 'en' } });
export const live = (s) => s.goals.filter((g) => !g.del);
export const childrenOf = (s, id) => live(s).filter((g) => g.type === 'action' && g.parent === id);
// 'week' | 'month' | 'once'. Actions l9dam ma 3ndhomch `freq`: perWeek kaykfi.
export const freqOf = (g) => (g.perWeek ? 'week' : g.freq === 'month' ? 'month' : 'once');
export const isOnce = (g) => g.type === 'action' && freqOf(g) === 'once';
export const isMonthly = (g) => g.type === 'action' && freqOf(g) === 'month';
export const isWeekly = (g) => g.type === 'action' && freqOf(g) === 'week';
// Mazal ma bdat: hiya wla l goal dyalha
export const upcoming = (s, g, d) => d < g.from || !!(g.parent && live(s).some((p) => p.id === g.parent && d < p.from));
// Goal privé, 7ta les actions dyalo. Kan9elbo f kolchi (7ta li tmes7o) bach ma ytleffch walo.
export const isPrivate = (s, g) => !!(g.priv || (g.parent && s.goals.some((p) => p.id === g.parent && p.priv)));
export const publicOnly = (s) => ({ ...s, goals: s.goals.filter((g) => !isPrivate(s, g)) });
// Li kayt7esbou f l'pourcentage l kbir: les résultats + les actions li ma mrabtinch b résultat.
export const topGoals = (s) => {
  const ids = new Set(live(s).filter((g) => g.type === 'result').map((g) => g.id));
  return live(s).filter((g) => g.type === 'result' || !ids.has(g.parent));
};
export const startedGoals = (s, d) => topGoals(s).filter((g) => g.from <= d);
export const soonGoals = (s, d) => topGoals(s).filter((g) => g.from > d).sort((a, b) => (a.from < b.from ? -1 : 1));

export function valueAt(g, d) {
  let v = g.start, last = '';
  for (const e of g.entries || []) if (e.d <= d && e.d >= last) { v = e.v; last = e.d; }
  return v;
}
export const lastEntry = (g, d) => (g.entries || []).filter((e) => e.d <= d).map((e) => e.d).sort().pop() || null;
export const countDays = (g, from, to) => Object.keys(g.days || {}).filter((d) => d >= from && d <= to).length;
export const totalDays = (g) => Math.max(1, diff(g.from, g.deadline) + (g.type === 'action' ? 1 : 0));
// wd = ayam m7eddin (0 = l7ed). Bla wd: ay nhar, 7ta ykmel perWeek. Mlli kayn wd, perWeek = ch7al mn nhar fih.
export const fixedDays = (g) => !!g.wd?.length;
// Ch7al khassha tdar bin a w b (dakhlin)
export function plannedIn(g, a, b) {
  const from = maxDate(g.from, a), to = minDate(g.deadline, b), days = diff(from, to) + 1;
  if (days <= 0) return 0;
  if (!fixedDays(g)) return Math.max(1, Math.round((g.perWeek * days) / 7));
  let n = Math.floor(days / 7) * g.wd.length;
  for (let i = days - (days % 7); i < days; i++) if (g.wd.includes(weekday(addDays(from, i)))) n++;
  return n;
}
// Kola chher: nhar `dom`, w ila chher 9sir (Febrayer) akhir nhar fih.
export function dueIn(g, month) {
  const last = addDays(`${addDays(`${month}-01`, 32).slice(0, 7)}-01`, -1);
  return minDate(`${month}-${String(g.dom || 1).padStart(2, '0')}`, last);
}
export function monthlyDues(g) {
  const out = [];
  for (let m = g.from.slice(0, 7); m <= g.deadline.slice(0, 7); m = addDays(`${m}-01`, 32).slice(0, 7)) {
    const d = dueIn(g, m);
    if (d >= g.from && d <= g.deadline) out.push(d);
  }
  return out;
}
const monthDays = (g, d) => Object.keys(g.days || {}).filter((x) => x.startsWith(d.slice(0, 7)));
// Ch7al tdarat 7ta l d. Kola chher: merra f chher safi.
export const doneCount = (g, d) => (isMonthly(g) ? new Set(Object.keys(g.days || {}).filter((x) => x <= d).map((x) => x.slice(0, 7))).size : countDays(g, '0000', d));
export const planned = (g) => (isMonthly(g) ? Math.max(1, monthlyDues(g).length) : isOnce(g) ? 1 : Math.max(1, plannedIn(g, g.from, g.deadline)));

export function progressAt(g, d) {
  if (g.type === 'result') return clamp((valueAt(g, d) - g.start) / (g.target - g.start));
  return clamp(doneCount(g, d) / planned(g));
}
export function expectedAt(g, d) {
  if (isOnce(g)) return d > g.deadline ? 1 : 0;
  if (isMonthly(g)) return clamp(monthlyDues(g).filter((x) => x < d).length / planned(g));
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
  if (d < g.from) return { pct, exp: 0, days: 0, key: 'soon' };
  const exp = expectedAt(g, refDate(g, d));
  let days = Math.round((pct - exp) * totalDays(g)); // + sab9, - m3ettel
  // Kola chher: t2khira = ch7al daz mn awel mow3id li fatek
  if (isMonthly(g)) days = Math.min(0, -diff(monthlyDues(g)[doneCount(g, d)] || d, d));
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
  if (st.key === 'soon') return T.st.soon;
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
// `now` = lyoum: goals li mazal ma bdaw ma kayt7esbouch, 7ta f l points l9dam dyal l chart
export const overallAt = (s, d, now = d) => mean(startedGoals(s, now).map((g) => (d < g.from ? 0 : progressAt(g, d))));
export const planAt = (s, d, now = d) => mean(startedGoals(s, now).map((g) => expectedAt(g, d)));
export function overall(s, d) {
  const st = startedGoals(s, d).map((g) => status(g, d));
  const pct = mean(st.map((x) => x.pct)), exp = mean(st.map((x) => x.exp));
  const gap = Math.round((pct - exp) * 365);
  // plan = fin khassek tkoun lyoum bdebt (li kayban f l'app); gap kay7seb b akhir update
  return { pct, exp, plan: planAt(s, d), gap, key: pct >= 1 ? 'done' : gap <= -5 ? 'late' : gap >= 5 ? 'ahead' : 'ok' };
}

// Ch7al khassek f simana bach tosel f l wa9t.
export function neededPerWeek(g, d) {
  const weeks = Math.max(1, diff(d, g.deadline) + 1) / 7;
  const left = g.type === 'result' ? g.target - valueAt(g, d) : planned(g) - doneCount(g, d);
  return weeks < 1 ? left : left / weeks;
}

export const activeOn = (g, d) => d >= g.from && d <= g.deadline;
export const doneThisWeek = (g, d) => countDays(g, weekStart(d), addDays(weekStart(d), 6));
// Actions dyal lyoum: habits li mazal ma kmlou l3adad dyal simana, wla li tdarou lyoum, w "merra we7da".
// Kola chher: mn nharha 7ta l akhir chher, ila mazal ma tdarat.
export function todayActions(s, d) {
  return live(s).filter((g) => g.type === 'action' && !upcoming(s, g, d) && (
    isMonthly(g)
      ? g.days?.[d] || (d <= g.deadline && monthlyDues(g).some((x) => x <= d && x.startsWith(d.slice(0, 7))) && !monthDays(g, d).length)
    : isOnce(g)
      ? d >= g.from && (!countDays(g, '0000', d) || g.days[d])
      : activeOn(g, d) && (g.days?.[d] || (fixedDays(g) ? g.wd.includes(weekday(d)) : doneThisWeek(g, d) < g.perWeek))
  ));
}
export const isDoneOn = (g, d) => (isOnce(g) ? countDays(g, '0000', '9999') > 0 : isMonthly(g) ? monthDays(g, d).length > 0 : !!g.days?.[d]);
export function toggle(g, d) {
  const was = isDoneOn(g, d);
  g.days = { ...g.days };
  if (!was) g.days[d] = 1;
  else for (const x of isOnce(g) ? Object.keys(g.days) : isMonthly(g) ? monthDays(g, d) : [d]) delete g.days[x];
  return !was;
}
// Nhar s3ib: ghir l actions l mohimmin (7ta l 3), ila kaynin
export const MAX_ESS = 3;
export const essentials = (s) => live(s).filter((g) => g.type === 'action' && g.ess);
export const minDayOn = (s, d) => s.settings?.minDay === d && essentials(s).length > 0;
export const myActions = (s, d) => todayActions(s, d).filter((g) => g.ess || !minDayOn(s, d));

/* ---------- L fya9 ---------- */
// wake = { from, to, step, start }: `from` f simana lwla (start = tnin), mn b3d `step` d9i9a kola simana 7ta l `to`.
export const newWake = (from, to, step, d) => ({ from, to, step, start: [5, 6, 0].includes(weekday(d)) ? addDays(weekStart(d), 7) : weekStart(d) });
export function wakeAt(s, d) {
  const w = s.settings?.wake, a = toMin(w?.from), b = toMin(w?.to);
  if (a === null || b === null) return null;
  const early = (a - b + 1440) % 1440, dir = early > 720 ? 1 : -1, all = early > 720 ? 1440 - early : early;
  const weeks = Math.max(0, Math.floor(diff(w.start, d) / 7));
  return (a + dir * Math.min(all, weeks * w.step) + 1440) % 1440;
}
export const SLEEP = 480;
export const bedAt = (s, d) => { const w = wakeAt(s, d); return w === null ? null : (w - SLEEP + 1440) % 1440; };
// Awel simana li ghadi tfi9 fiha f l wa9t li bghiti
export function wakeReached(s) {
  const w = s.settings.wake, early = (toMin(w.from) - toMin(w.to) + 1440) % 1440;
  return addDays(w.start, 7 * Math.ceil(Math.min(early, 1440 - early) / w.step));
}

/* ---------- Nhari ---------- */
// Wa9t dyal action f nhar d (d9aye9), null ila ma 3ndhach. "Merra we7da" kaykhdem wa9tha ghir f akhir nhar.
// Kola chher: f nharha. rel = d9aye9 mn b3d l fya9 (y9der yfout nos lil: 1500 = 01:00 dyal ghedda).
export function startOn(s, g, d) {
  if ((isOnce(g) && d !== g.deadline) || (isMonthly(g) && d !== dueIn(g, d.slice(0, 7)))) return null;
  if (g.rel === undefined) return toMin(g.time);
  const w = wakeAt(s, d);
  return w === null ? null : w + g.rel;
}
const SOON = 30; // action bla moudda kat3tabar "daba" 30 d9i9a
// Lyoum mertteb b l wa9t. state: done | now | next (wa7da safi) | later | past
export function myDay(s, d, now) {
  const all = myActions(s, d).map((g) => ({ g, at: startOn(s, g, d), done: isDoneOn(g, d) }));
  const timed = all.filter((x) => x.at !== null).sort((a, b) => a.at - b.at || (a.g.id < b.g.id ? -1 : 1));
  for (const x of timed) {
    x.end = x.g.dur ? x.at + x.g.dur : null;
    x.state = x.done ? 'done' : x.at > now ? 'later' : now < (x.end ?? x.at + SOON) ? 'now' : 'past';
  }
  const next = timed.find((x) => x.state === 'later');
  if (next && !timed.some((x) => x.state === 'now')) next.state = 'next';
  return { timed, any: all.filter((x) => x.at === null), passed: timed.filter((x) => x.at <= now).length };
}
// Action merbota b l fya9 li dakhla f action b wa9t tabet, f `n` ayam li jayin. Kola jouj merra we7da.
export function clashes(s, d, n = 7) {
  const out = [], seen = new Set();
  for (let i = 0; i < n; i++) {
    const x = addDays(d, i), list = todayActions(s, x).map((g) => ({ g, at: startOn(s, g, x) })).filter((y) => y.at !== null);
    for (const a of list) for (const b of list) {
      if (a.g.rel === undefined || b.g.rel !== undefined || seen.has(a.g.id + b.g.id)) continue;
      const a2 = a.at + (a.g.dur || SOON), b2 = b.at + (b.g.dur || SOON);
      if ([0, 1440].some((k) => a.at < b2 + k && b.at + k < a2)) { seen.add(a.g.id + b.g.id); out.push({ rel: a.g, fixed: b.g, d: x, at: b.at }); }
    }
  }
  return out;
}
// Sa3at sokat: 22:00 -> 07:00 kaydouz 3la nos lil
export function isQuiet(quiet, min) {
  const a = toMin(quiet?.from), b = toMin(quiet?.to), m = ((min % 1440) + 1440) % 1440;
  if (a === null || b === null || a === b) return false;
  return a < b ? m >= a && m < b : m >= a || m < b;
}
// Reminders dyal nhar d: ghir li ma tdaratch, che3la, w machi f sa3at sokat
export function remindersOn(s, d) {
  return myActions(s, d).filter((g) => g.remind !== false && !isDoneOn(g, d))
    .map((g) => ({ g, d, at: startOn(s, g, d) })).filter((x) => x.at !== null && !isQuiet(s.settings?.quiet, x.at));
}
// Li wsel wa9thom f akhir `back` d9i9a (7ta li b9aw mn lbare7 mn b3d nos lil)
export function dueReminders(s, { date, min }, back = 30) {
  const hit = (d, shift) => remindersOn(s, d).filter((x) => min + shift - x.at >= 0 && min + shift - x.at < back);
  return [...hit(addDays(date, -1), 1440), ...hit(date, 0)];
}
export function reminderMessage(s, { g, at }) {
  const N = strings(s.settings?.lang).n;
  return { title: isPrivate(s, g) ? `🔔 ${N.privT}` : named(s, g, 60), body: `🕒 ${N.at(hhmm(at), g.dur ? hhmm(at + g.dur) : '')}`, url: '/#day', tag: `action-${g.id}` };
}

// L'khedma dyal simana: ch7al dert mn li khassek (0..1), null ila ma kan walo.
export function weekWork(s, monday) {
  let done = 0, plan = 0;
  for (const g of live(s)) {
    if (!isWeekly(g)) continue;
    const p = plannedIn(g, monday, addDays(monday, 6));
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
// Emoji l kola 7aja: mn l klam dyal l'action (EN, FR, Darija), sinon mn l'icon dyal l goal
const WORDS = [
  ['🚭', 'smok|cigar|fumer|garro|tabac|kmi'], ['📵', 'phone|telephone|tilifoun|instagram|tiktok|scroll'], ['🕌', 'pray|prayer|priere|sala[ht]\\b|sla\\b|fajr|fjer|mosque|jame3'], ['📿', 'quran|coran|dikr|adkar|dhikr'],
  ['🚶', 'walk|march|tmcha|tmecha|mchi\\b'], ['🏃', 'run\\b|running|courir|course a|footing|jogging|jri\\b'], ['🧘', 'stretch|etire|yoga|medit'], ['🏊', 'swim|nager|natation|piscine|3oum'], ['⚽', 'foot|koura|soccer'], ['🚴', 'bike|velo|cycling|bisklit'], ['💪', 'gym|workout|sport|muscul|training|entrain|exerci|riyada'],
  ['💧', 'water|eau\\b|lma\\b|drink|boire|chreb'], ['☕', 'coffee|cafe|9ahwa|9ehwa'], ['🥗', 'sugar|sucre|sokar|sokkar|diet|regime|salad|legume|khodra'], ['🍽️', 'eat|meal|lunch|dinner|breakfast|manger|repas|dejeuner|diner\\b|ftour|ghda\\b|3cha\\b|makla|cook|cuisin'],
  ['😴', 'sleep|dormir|coucher|n3as|n3ess'], ['⏰', 'wake|reveil|fi9|fya9'], ['📖', 'read|book|lire|livre|lecture|9ra\\b|9raya|ktab|page'], ['🗣️', 'english|anglais|french|francais|langu|word|mots\\b|speak|parler|hder|logha|ngli[sz]'], ['🎓', 'study|learn|cours\\b|course|etudi|appren|revis|exam|t3ellem|formation'],
  ['🧾', 'expense|depense|budget|facture|masrouf'], ['💰', 'save|money|epargn|argent|economis|flous|dh\\b|invest|debt|dette|kridi|sarf'], ['📣', 'ads?\\b|pubs?\\b|publi|post|market|content|contenu|video'], ['📞', 'call|appel|client|customer|contact|3iyet|3eyyet|ttasel|follow up'], ['💼', 'work|travail|project|projet|business|offer|offre|sales|vente|khdem|khedma'],
  ['👨‍👩‍👧', 'famil|parent|mother|father|mere\\b|pere\\b|kids|enfant|3a2ila|walidi|mama\\b|baba\\b'], ['✍️', 'write|journal|ecrire|kteb'], ['🧹', 'clean|menage|ranger|tidy|jme3'], ['💊', 'medic|vitamin|dwa\\b|doctor|docteur|tbib'],
].map(([e, w]) => [e, new RegExp(`(?<![a-z0-9])(?:kan|n)?(?:${w})`)]);
const ICON_EMOJI = {
  target: '🎯', 'piggy-bank': '💰', banknote: '💵', 'trending-up': '📈', briefcase: '💼', users: '🤝', dumbbell: '💪', scale: '⚖️', 'heart-pulse': '❤️', footprints: '👟', bike: '🚴', apple: '🍎', droplet: '💧', 'cigarette-off': '🚭', 'moon-star': '🕌', moon: '🌙',
  'book-open': '📖', 'graduation-cap': '🎓', languages: '🗣️', code: '💻', lightbulb: '💡', heart: '❤️', baby: '👶', house: '🏠', car: '🚗', plane: '✈️', camera: '📷', music: '🎵', palette: '🎨', smartphone: '📱', trophy: '🏆', star: '⭐',
};
export function emojiOf(s, g) {
  if (isPrivate(s, g)) return '🔔'; // privé: 7ta l emoji ma kayfde7
  if (/\p{Extended_Pictographic}/u.test(g.title)) return ''; // 3ndha emoji dyalha
  const t = g.title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), hit = g.type === 'action' && WORDS.find(([, w]) => w.test(t));
  return hit ? hit[0] : ICON_EMOJI[(g.type === 'result' ? g : s.goals.find((p) => p.id === g.parent))?.icon] || '🎯';
}
const named = (s, g, n) => `${emojiOf(s, g)} ${quote(g.title, n)}`.trim();
const quote = (t, n = 40) => (t.length > n ? t.slice(0, n - 1).trim() + '…' : t);
const turn = (arr, d) => arr[Math.abs(diff(YEAR_START, d)) % arr.length];

export function morningMessage(s, d) {
  const T = strings(s.settings?.lang), N = T.n, goals = live(s);
  const hello = `☀️ ${N.hello(s.settings?.name || '')}`;
  if (!goals.length) return { title: hello, body: `🎯 ${N.empty(YEAR)}`, tag: 'morning' };
  const soon = goals.every((g) => upcoming(s, g, d)) && goals.map((g) => g.from).sort()[0];
  if (soon) return { title: hello, body: `📅 ${N.soon(dayLabel(soon, T))}`, tag: 'morning' };
  const o = overall(s, d), open = goals.filter((g) => !isPrivate(s, g) && !upcoming(s, g, d)); // smiyat li n9dro nbeyno
  const title = o.key === 'done' ? N.done : turn(N[o.key], d)(pc(o.pct), pc(o.plan));
  const lines = [];
  const todo = myActions(s, d).filter((g) => !isDoneOn(g, d)), names = todo.filter((g) => !isPrivate(s, g)).slice(0, 3);
  if (names.length) lines.push(N.today(`${names.map((g) => named(s, g, 28)).join(', ')}${todo.length > names.length ? ` +${todo.length - names.length}` : ''}`));
  else if (todo.length) lines.push(`✅ ${N.todayN(todo.length)}`);
  const late = open.map((g) => ({ g, st: status(g, d) })).filter((x) => x.st.key.includes('late')).sort((a, b) => a.st.days - b.st.days)[0];
  if (late) lines.push(`⏳ "${quote(late.g.title, 32)}": ${statusText(late.st, T).toLowerCase()}.`);
  const run = dayStreak(s, d);
  if (run >= 3 && todo.length) lines.push(`🔥 ${N.streak(run)}`);
  if (weekday(d) === 0) lines.push(`📊 ${N.sunday}`);
  else {
    const whys = open.filter((g) => g.why && status(g, d).key !== 'done');
    if (whys.length) lines.push(`💙 ${N.why(quote(turn(whys, d).why, 60))}`);
  }
  if (!lines.length) lines.push(`👌 ${N.fine}`);
  return { title: `${hello} ${title}`, body: lines.join('\n'), tag: 'morning' };
}

export function sundayMessage(s, d) {
  if (weekday(d) !== 0 || !live(s).some((g) => !upcoming(s, g, d)) || s.reviews.some((r) => r.week === weekStart(d))) return null;
  const N = strings(s.settings?.lang).n, name = s.settings?.name;
  return { title: `📊 ${name ? `${name}: ${N.sunT.charAt(0).toLowerCase()}${N.sunT.slice(1)}` : N.sunT}`, body: `✍️ ${N.sunB}`, url: '/#sunday', tag: 'sunday' };
}

// Ch7al mn action tdarat f had nhar (l calendrier).
export const actionsOn = (s, d) => live(s).filter((g) => g.type === 'action' && g.days?.[d]).length;
