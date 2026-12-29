import * as C from './core.js';
import { lineChart, barChart, dayGrid } from './charts.js';
import { LANGS, strings, dayLabel as dayText } from './i18n.js';
import { markSVG } from './logo.js';
import { ICONS, iconSVG } from './icons.js';

const $ = (q, el = document) => el.querySelector(q);
const $$ = (q, el = document) => [...el.querySelectorAll(q)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (n) => Number(n).toLocaleString(T.locale, { maximumFractionDigits: 1 });
const dayLabel = (d) => dayText(d, T);
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const short = (n) => (Math.abs(n) >= 1000 ? `${num(n / 1000)}k` : num(n));
const pct = (x) => `${Math.round(x * 100)}%`;
// "20,000" b l'anglais = 20000, walakin "3,5" = 3.5 f kola logha
function parseNum(raw) {
  let t = String(raw).replace(/[\s\u202f\u00a0]/g, '');
  if (T.locale === 'en-US' && /^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) t = t.replace(/,/g, '');
  t = t.replace(',', '.');
  return t === '' || !Number.isFinite(Number(t)) ? null : Number(t);
}
const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
const offset = () => -new Date().getTimezoneOffset();
const today = () => C.nowIn(tz).date;
const unit = (g) => (g.unit ? ' ' + g.unit : '');

/* ---------- État ---------- */
const KEY = 'trackili.state', CODE = 'trackili.code', PUSH = 'trackili.push';
let state = load();
let T = strings(state.settings.lang);
let code = localStorage.getItem(CODE) || newCode();
let draft = {}, draftNote = '', summary = null, sheet = null, installEvt = null, scene = null, syncInfo = () => '';

function load() {
  try { const e = C.emptyState(), s = JSON.parse(localStorage.getItem(KEY)); return { ...e, ...s, settings: { ...e.settings, ...s?.settings } }; } catch { return C.emptyState(); }
}
function newCode() {
  const c = crypto.randomUUID();
  localStorage.setItem(CODE, c);
  return c;
}
function save() {
  localStorage.setItem(KEY, JSON.stringify(state));
  render();
  clearTimeout(save.t);
  save.t = setTimeout(sync, 900);
}
const goal = (id) => state.goals.find((g) => g.id === id && !g.del);
const touch = (g) => { g.u = Date.now(); };

async function api(path, opts = {}) {
  const r = await fetch(`/api/${path}`, { ...opts, headers: { 'content-type': 'application/json', 'x-trackili-code': code } });
  if (!r.ok || !r.headers.get('content-type')?.includes('json')) throw new Error(`HTTP ${r.status}`);
  return r.json();
}
async function sync() {
  try {
    const { state: remote } = await api('sync');
    const merged = C.merge(state, remote);
    const changed = JSON.stringify(merged) !== JSON.stringify(state);
    state = merged;
    localStorage.setItem(KEY, JSON.stringify(state));
    if (JSON.stringify(merged) !== JSON.stringify(remote)) await api('sync', { method: 'PUT', body: JSON.stringify(merged) });
    const at = new Date();
    syncInfo = () => T.syncOk(at.toLocaleTimeString(T.locale, { hour: '2-digit', minute: '2-digit' }));
    if (changed) render();
  } catch {
    const on = navigator.onLine;
    syncInfo = () => (on ? T.syncErr : T.syncOff);
  }
  const el = $('#sync-info');
  if (el) el.textContent = syncInfo();
}

function toast(t) {
  const el = $('#toast');
  el.textContent = t;
  el.classList.add('on');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove('on'), 2800);
}

/* ---------- Morceaux ---------- */
const chip = (st) => `<span class="chip ${st.key}">${C.statusText(st, T)}</span>`;
const trace = (p, e, key = '') => `<div class="trace ${key}" style="--p:${p};--e:${e}" role="img" aria-label="${pct(p)}. ${T.plan}: ${pct(e)}"><i class="node"></i><span class="rail"><span class="fill"></span><span class="exp"></span></span><svg class="arrow" viewBox="0 0 22 22"><path d="M3 19 18 4M7 4h11v11"/></svg></div>`;
const elbow = '<svg class="elbow" viewBox="0 0 34 40" aria-hidden="true"><path d="M5 -70V8L15 20H24"/><circle cx="28" cy="20" r="5"/></svg>';

function resultLine(g, d) {
  return `<b>${num(C.valueAt(g, d))}</b> / ${num(g.target)}${esc(unit(g))}`;
}
function actionLine(g, d) {
  if (C.isOnce(g)) return C.isDoneOn(g, d) ? T.doneOnce : T.onceBefore(dayLabel(g.deadline));
  return `<b>${C.doneThisWeek(g, d)}</b> / ${g.perWeek} ${T.thisWeek}`;
}

function actionRow(g, d) {
  const on = C.isDoneOn(g, d);
  return `<li class="task ${on ? 'on' : ''}">
    <button class="tick" data-act="tick" data-id="${g.id}" data-d="${d}" aria-pressed="${on}" aria-label="${esc(g.title)}"><i></i></button>
    <button class="task-body" data-act="open" data-id="${g.id}"><span class="t">${esc(g.title)}</span><span class="s">${actionLine(g, d)}</span></button>
  </li>`;
}

// Kola goal m3a les actions dyalo: [[goal wla null, actions]]
function groups(list) {
  const m = new Map();
  for (const a of list) { const r = goal(a.parent) || null; m.set(r, [...(m.get(r) || []), a]); }
  return [...m].sort((a, b) => !a[0] - !b[0]);
}

const goalIcon = (g) => (g.type === 'result' ? `<i class="g-ic">${iconSVG(g.icon)}</i>` : '');
const goalHead = (g, d) => {
  const st = C.status(g, d);
  return `<button class="goal-head" data-act="open" data-id="${g.id}">
      <span class="g-title">${goalIcon(g)}<span>${esc(g.title)}</span></span><span class="g-pct">${pct(st.pct)}</span>
      ${trace(st.pct, st.exp, st.key)}
      <span class="g-sub">${g.type === 'result' ? resultLine(g, d) : actionLine(g, d)}</span>${chip(st)}
    </button>`;
};

function goalCard(g, d) {
  const kids = C.childrenOf(state, g.id);
  return `<article class="card goal">${goalHead(g, d)}
    <div class="kids"><h3>${T.actions}</h3>${kids.length ? `<ul class="tasks">${kids.map((a) => actionRow(a, d)).join('')}</ul>` : `<p class="muted">${T.noActions}</p>`}
    <button class="link" data-act="new" data-type="action" data-parent="${g.id}">+ ${T.addAction}</button></div>
  </article>`;
}

/* ---------- Dashboard ---------- */
function heroText(d) {
  const goals = C.live(state), before = C.diff(d, C.YEAR_START);
  const count = before > 0 ? T.daysTo(before, C.YEAR) : d <= C.YEAR_END ? T.dayOf(1 - before) : T.yearOver(C.YEAR);
  if (!goals.length) {
    return `<p class="count">${count}</p><h1>${T.startTitle(C.YEAR)}</h1>
      <p class="lead">${T.startLead}</p>
      <button class="btn" data-act="new" data-type="result">${T.firstGoal}</button>`;
  }
  const o = C.overall(state, d);
  const say = { done: T.sayDone, ahead: T.sayAhead(pct(o.plan)), ok: T.sayOk, late: T.sayLate(pct(o.plan)) }[o.key];
  return `<p class="count">${count}</p><p class="big ${o.key}" aria-label="${pct(o.pct)}"><span id="big">${Math.round(o.pct * 100)}</span><sup>%</sup></p>
    <p class="lead">${say}</p>`;
}

// 12 simana dima: li fatou, w ila mazal ma kaynin kanzido li jayin.
function weekBars(d, from, work) {
  const cur = C.weekStart(d);
  let first = C.maxDate(C.weekStart(from), C.addDays(cur, -77));
  const n = innerWidth < 700 ? 8 : 12;
  if (C.diff(first, cur) / 7 >= n) first = C.addDays(cur, -7 * (n - 1));
  return Array.from({ length: n }, (_, i) => {
    const w = C.addDays(first, 7 * i), end = C.addDays(w, 6), r = w <= cur ? work(w, end) : null;
    return { week: w, label: dayLabel(w), done: r?.done || 0, plan: r?.plan || 0, now: w === cur, tip: r && `<b>${T.ofActions(r.done, r.plan)}</b><span>${dayLabel(w)} - ${dayLabel(end)}</span>` };
  });
}
const firstDay = () => C.live(state).reduce((a, g) => C.minDate(a, g.from), C.YEAR_START);
const dashWeeks = (d) => weekBars(d, C.live(state).filter((g) => g.type === 'action' && g.perWeek).reduce((a, g) => C.minDate(a, g.from), d), (w) => C.weekWork(state, w));
function gridMonths() {
  const out = [];
  for (let m = firstDay().slice(0, 7); m <= `${C.YEAR}-12`; m = C.addDays(`${m}-01`, 32).slice(0, 7)) out.push(m);
  return out;
}
const table = (head, rows) => (rows.length ? `<details><summary>${T.numbers}</summary><table><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</table></details>` : '');

function dashboard(d) {
  const goals = C.live(state);
  if (!goals.length) {
    return `<section class="block"><h2>${T.ideasTitle}</h2><p class="muted">${T.ideasSub}</p>
      <div class="ideas">${T.ideas.map((e, i) => `<button data-act="idea" data-i="${i}"><i class="g-ic">${iconSVG(e[5])}</i><span>${esc(e[0])}<small>${num(e[2])} → ${num(e[3])} ${esc(e[1])}</small></span></button>`).join('')}</div></section>`;
  }
  const todo = C.todayActions(state, d), rw = C.reviewWeek(state, d), top = C.topGoals(state), acts = goals.filter((g) => g.type === 'action');
  const o = C.overall(state, d), week = C.weekWork(state, C.weekStart(d));
  const good = top.filter((g) => !C.status(g, d).key.includes('late')).length;
  const banner = !rw.reviewed && !rw.early ? `<a class="banner" href="#sunday"><b>${T.updateDue}</b><span>${T.updateDueSub(dayLabel(rw.week), dayLabel(C.addDays(rw.week, 6)))}</span></a>` : '';
  const tile = (v, l) => `<div class="tile"><b>${v}</b><span>${l}</span></div>`;
  const months = [];
  for (let m = 1; m <= 12; m++) {
    const end = C.addDays(m === 12 ? `${C.YEAR + 1}-01-01` : `${C.YEAR}-${String(m + 1).padStart(2, '0')}-01`, -1), at = C.minDate(end, d);
    if (`${C.YEAR}-${String(m).padStart(2, '0')}-01` <= d) months.push([at, C.overallAt(state, at)]);
  }
  const active = gridMonths().filter((m) => `${m}-01` <= d).map((m) => {
    let n = 0;
    for (let x = `${m}-01`; x.startsWith(m) && x <= d; x = C.addDays(x, 1)) if (C.actionsOn(state, x)) n++;
    return [dayText(`${m}-01`, T).replace(/^\d+ /, ''), n];
  });
  return `${banner}<div class="tiles">${tile(pct(o.plan), T.tilePlan)}${tile(week ? `${week.done}/${week.plan}` : '0', T.tileWeek)}${tile(`${good}/${top.length}`, T.tileTrack)}${tile(num(Math.max(0, C.diff(C.maxDate(d, C.YEAR_START), C.YEAR_END) + 1)), T.tileLeft)}</div>
  <div class="cols">
    <section class="card"><h2>${T.today}</h2>${todo.length ? groups(todo).map(([r, list]) => `<p class="group">${r ? iconSVG(r.icon) + esc(r.title) : T.noResult}</p><ul class="tasks">${list.map((g) => actionRow(g, d)).join('')}</ul>`).join('')
    : `<p class="muted">${acts.length ? T.todayDone : T.todayNone}</p><a class="link" href="#goals">${T.seeGoals}</a>`}</section>
    <section class="card"><h2>${T.whereYouAre}</h2><p class="muted mark-note"><i></i>${T.markNote}</p><div class="goals">${top.map((g) => goalHead(g, d)).join('')}</div></section>
  </div>
  <section class="card"><div class="card-top"><div><h2>${T.yearTitle(C.YEAR)}</h2><p class="muted">${T.yearSub}</p></div>
    <p class="legend"><span><i class="k-line"></i>${T.you} <b>${pct(o.pct)}</b></span><span><i class="k-exp"></i>${T.plan} <b>${pct(o.plan)}</b></span></p></div>
    <div class="chart" id="c-year"></div>
    ${table([T.date, T.you], months.map(([m, v]) => [dayLabel(m), pct(v)]))}
  </section>
  ${acts.length ? `<div class="cols">
    <section class="card"><h2>${T.weeksTitle}</h2><p class="muted">${T.weeksSub}</p><div class="chart" id="c-weeks"></div>
      ${table([T.weekCol, T.doneCol, T.plannedCol], dashWeeks(d).filter((b) => b.plan).map((b) => [b.label, b.done, b.plan]))}</section>
    <section class="card"><h2>${T.daysTitle}</h2><p class="muted">${T.daysSub}</p><div class="chart" id="c-days"></div>
      <p class="scale">${T.less}<i class="l0"></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i>${T.more}</p>
      ${table([T.month, T.activeDays], active)}</section>
  </div>` : ''}`;
}

function dashboardCharts(d) {
  const top = C.topGoals(state), year = $('#c-year');
  if (year && top.length) {
    const from = top.reduce((a, g) => C.minDate(a, g.from), C.YEAR_START), to = top.reduce((a, g) => C.maxDate(a, g.deadline), C.YEAR_END);
    const pts = [], exp = [];
    for (let x = from; x < d && x < to; x = C.addDays(x, 7)) pts.push([x, C.overallAt(state, x)]);
    pts.push([C.minDate(d, to), C.overallAt(state, d)]);
    for (let x = from; x < to; x = C.addDays(x, 7)) exp.push([x, C.planAt(state, x)]);
    exp.push([to, C.planAt(state, to)]);
    lineChart(year, { from, to, y0: 0, y1: 1, pts, exp, now: d, fmt: pct, T, label: T.chartYear(pct(pts.at(-1)[1])) });
  }
  if ($('#c-weeks')) barChart($('#c-weeks'), { bars: dashWeeks(d), label: T.weeksTitle });
  if ($('#c-days')) dayGrid($('#c-days'), { months: gridMonths(), start: C.live(state).reduce((a, g) => C.minDate(a, g.from), d), now: d, count: (x) => C.actionsOn(state, x), tipText: T.actionsN, label: T.daysTitle, T });
}

/* ---------- Goals ---------- */
function goalsView(d) {
  const res = C.live(state).filter((g) => g.type === 'result'), solo = C.topGoals(state).filter((g) => g.type === 'action');
  return `<header class="page"><h1>${T.goalsTitle(C.YEAR)}</h1><button class="btn" data-act="new" data-type="result">+ ${T.newGoal}</button></header>
    ${!res.length && !solo.length ? `<p class="muted">${T.goalsEmpty}</p>` : ''}
    ${res.length ? `<p class="muted mark-note"><i></i>${T.markNote}</p><div class="goals full">${res.map((g) => goalCard(g, d)).join('')}</div>` : ''}
    ${solo.length ? `<section class="block"><h2>${T.noResult}</h2><div class="goals full">${solo.map((g) => `<article class="card goal">${goalHead(g, d)}</article>`).join('')}</div></section>` : ''}`;
}

/* ---------- L7ed ---------- */
function reviewView(d) {
  if (summary) {
    const up = Math.round((summary.after - summary.before) * 1000) / 10;
    return `<header class="page"><h1>${T.saved}</h1></header><section class="card sum">
      <p class="big ${C.overall(state, d).key}"><span>${Math.round(summary.after * 100)}</span><sup>%</sup></p>
      <p class="lead">${up > 0 ? T.gained(num(up)) : up < 0 ? T.lost(num(-up)) : T.same}</p>
      <ul class="needs">${C.live(state).filter((g) => C.status(g, d).key.includes('late')).map((g) => `<li>${esc(T.needFor(g.title, need(g, d)))}</li>`).join('')}</ul>
      <a class="btn" href="#dashboard">${T.seeDash}</a></section>`;
  }
  const rw = C.reviewWeek(state, d), end = C.addDays(rw.week, 6), at = C.minDate(end, d);
  const res = C.live(state).filter((g) => g.type === 'result' && g.from <= end);
  const acts = C.live(state).filter((g) => g.type === 'action' && g.perWeek && g.from <= end && g.deadline >= rw.week);
  const past = [...state.reviews].reverse(), prev = past.find((r) => r.week === rw.week);
  const days = (g) => `<div class="rv"><span class="t">${esc(g.title)}</span><span class="s">${C.countDays(g, rw.week, end)} / ${g.perWeek}</span>
      <span class="days">${T.week.map((n, i) => { const x = C.addDays(rw.week, i), on = !!g.days?.[x]; return `<button type="button" data-act="tick" data-id="${g.id}" data-d="${x}" aria-pressed="${on}" aria-label="${n} ${dayLabel(x)}" ${x > d || !C.activeOn(g, x) ? 'disabled' : ''}>${n}</button>`; }).join('')}</span></div>`;
  const solo = acts.filter((a) => !res.some((g) => g.id === a.parent));
  return `<header class="page"><h1>${T.sundayTitle}</h1><p class="muted">${T.weekOf(dayLabel(rw.week), dayLabel(end))} ${rw.reviewed ? T.already : rw.early ? T.early : ''}</p></header>
  ${res.length + acts.length ? `<form id="review" data-week="${rw.week}" data-at="${at}"><p class="lead">${T.sundayHow}</p>
    ${res.map((g) => `<section class="card"><h2 class="with-ic">${goalIcon(g)}<span>${esc(g.title)}</span></h2>
      <label class="rv"><span class="t">${T.numberNow}</span><span class="s">${esc(T.lastTime(num(C.valueAt(g, at)) + unit(g), num(g.target) + unit(g)))}</span>
      <span class="field"><input inputmode="decimal" autocomplete="off" data-draft="${g.id}" value="${esc(draft[g.id] ?? '')}" placeholder="${num(C.valueAt(g, at))}"><em>${esc(g.unit)}</em></span></label>
      ${acts.filter((a) => a.parent === g.id).map(days).join('')}</section>`).join('')}
    ${solo.length ? `<section class="card"><h2>${T.noResult}</h2>${solo.map(days).join('')}</section>` : ''}
    <section class="card"><label class="stack"><span class="t">${T.learned}</span><textarea id="note" rows="3" maxlength="500" placeholder="${T.optional}">${esc(draftNote || prev?.note || '')}</textarea></label></section>
    <button class="btn wide">${T.saveUpdate}</button></form>` : `<p class="muted">${T.sundayEmpty}</p><button class="btn solo" data-act="new" data-type="result">+ ${T.newGoal}</button>`}
  ${past.length ? `<section class="card"><h2>${T.past}</h2><ul class="hist">${past.slice(0, 12).map((r) => `<li><span>${dayLabel(r.week)} - ${dayLabel(C.addDays(r.week, 6))}</span><b>${pct(r.pct)}</b>${r.note ? `<p>${esc(r.note)}</p>` : ''}</li>`).join('')}</ul></section>` : ''}`;
}

/* ---------- Settings ---------- */
const langButtons = (full) => LANGS.map(([k, name, abbr]) => `<button type="button" data-act="lang" data-lang="${k}" lang="${strings(k).htmlLang}" aria-label="${name}" aria-pressed="${strings(k) === T}">${full ? name : abbr}</button>`).join('');

function settingsView() {
  const on = localStorage.getItem(PUSH) === '1' && 'Notification' in window && Notification.permission === 'granted';
  const app = matchMedia('(display-mode: standalone)').matches;
  return `<header class="page"><h1>${T.settingsTitle}</h1></header>
  <section class="card"><h2>${T.language}</h2><p class="muted">${T.langSub}</p><div class="langs big-langs" role="group" aria-label="${T.language}">${langButtons(true)}</div></section>
  <section class="card"><h2>${T.notifTitle}</h2><p class="muted">${T.notifSub}</p>
    <div class="row"><label class="inline">${T.at} <select id="hour">${Array.from({ length: 24 }, (_, h) => `<option value="${h}" ${h === state.settings.hour ? 'selected' : ''}>${String(h).padStart(2, '0')}:00</option>`).join('')}</select></label>
    ${on ? `<button class="btn" data-act="push-test">${T.testNow}</button><button class="btn ghost" data-act="push-off">${T.turnOff}</button>` : `<button class="btn" data-act="push-on">${T.turnOn}</button>`}</div>
    <details><summary>${T.preview}</summary><p class="preview"></p></details></section>
  <section class="card"><h2>${T.appTitle}</h2><p class="muted">${app ? T.inApp : T.appHow}</p>${!app && installEvt ? `<div class="row"><button class="btn" data-act="install">${T.install}</button></div>` : ''}</section>
  <section class="card"><h2>${T.syncTitle}</h2><p class="muted">${T.syncSub}</p>
    <div class="row"><code id="code">${esc(code)}</code><button class="btn ghost" data-act="copy">${T.copy}</button></div>
    <form id="join" class="row"><input id="join-code" autocomplete="off" placeholder="${T.otherCode}" aria-label="${T.otherCode}"><button class="btn ghost">${T.link}</button></form>
    <p class="muted" id="sync-info">${esc(syncInfo())}</p></section>
  <section class="card"><h2>${T.backupTitle}</h2><div class="row"><button class="btn ghost" data-act="export">${T.download}</button><label class="btn ghost">${T.restore}<input type="file" id="import" accept="application/json,.json" hidden></label></div></section>`;
}

/* ---------- Fenêtre: goal w formulaire ---------- */
function need(g, d) {
  const n = C.neededPerWeek(g, d), by = dayLabel(g.deadline);
  if (g.type === 'result') return T.needResult(`${n > 0 ? '+' : ''}${num(n)}${unit(g)}`, by);
  if (C.isOnce(g)) return T.needOnce(by);
  const times = Math.ceil(n * 10) / 10;
  return n > 7 ? T.needTooMuch(Math.ceil(n)) : T.needAction(times, by);
}

const sheetTop = (label) => `<div class="sheet-top"><span class="kind">${label}</span><button class="x" data-act="close" aria-label="${T.close}">✕</button></div>`;

function goalSheet(g, d) {
  const st = C.status(g, d), result = g.type === 'result', kids = result ? C.childrenOf(state, g.id) : [], parent = goal(g.parent);
  const entries = [...(g.entries || [])].sort((a, b) => (a.d < b.d ? 1 : -1));
  return `${sheetTop(result ? T.goal : parent ? esc(T.actionFor(parent.title)) : T.action)}
  <h2 class="with-ic">${goalIcon(g)}<span>${esc(g.title)}</span></h2>
  <p class="big ${st.key}"><span>${Math.round(st.pct * 100)}</span><sup>%</sup></p>
  ${trace(st.pct, st.exp, st.key)}<div class="between"><span class="g-sub">${result ? resultLine(g, d) : actionLine(g, d)}</span>${chip(st)}</div>
  ${st.key !== 'done' ? `<p class="need">${T.fromNow} ${esc(need(g, d))}.</p>` : ''}
  ${g.why ? `<p class="why">${esc(g.why)}</p>` : ''}
  ${result ? `<form id="entry"><label class="stack">${T.whereToday}<span class="row"><input inputmode="decimal" autocomplete="off" id="entry-v" placeholder="${num(C.valueAt(g, d))}"><button class="btn">${T.save}</button></span></label></form>
    <h3>${T.actions}</h3>${kids.length ? `<ul class="tasks">${kids.map((a) => actionRow(a, d)).join('')}</ul>` : `<p class="muted">${T.noActions}</p>`}<button class="link" data-act="new" data-type="action" data-parent="${g.id}">+ ${T.addAction}</button>
    <p class="legend"><span><i class="k-line"></i>${T.you}</span><span><i class="k-exp"></i>${T.plan}</span></p><div class="chart" id="c-goal"></div>`
    : C.isOnce(g) ? `<button class="btn wide once" data-act="tick" data-id="${g.id}" data-d="${d}">${C.isDoneOn(g, d) ? T.markUndone : T.markDone}</button>` : '<div class="chart" id="c-goal"></div>'}
  ${entries.length ? `<h3>${T.history}</h3><ul class="hist">${entries.slice(0, 20).map((e) => `<li><span>${dayLabel(e.d)}</span><b>${num(e.v)}${esc(unit(g))}</b><button class="link" data-act="del-entry" data-id="${g.id}" data-d="${e.d}">${T.del}</button></li>`).join('')}</ul>` : ''}
  <div class="row end"><button class="btn ghost" data-act="edit" data-id="${g.id}">${T.edit}</button><button class="btn danger" data-act="delete" data-id="${g.id}">${T.delGoal}</button></div>`;
}

const actionInput = (title = '') => `<li><input name="a-title" maxlength="80" value="${esc(title)}" placeholder="${T.fActionEx}" aria-label="${T.action}"><select name="a-freq" aria-label="${T.fFreq}">${[1, 2, 3, 4, 5, 6, 7, 0].map((n) => `<option value="${n}" ${n === 3 ? 'selected' : ''}>${T.freq(n)}</option>`).join('')}</select><button type="button" class="x" data-act="row-del" aria-label="${T.remove}">✕</button></li>`;

function formSheet({ g = {}, type, parent, idea }) {
  const t = g.type || type, res = C.live(state).filter((x) => x.type === 'result'), par = g.parent || parent || '', on = goal(parent);
  const last = g.deadline || (on && on.deadline > today() ? on.deadline : C.YEAR_END);
  const label = g.id ? T.editTitle : t === 'result' ? T.newGoal : on ? esc(T.actionFor(on.title)) : T.addAction;
  const when = `<label class="stack">${T.fWhen}<input type="date" name="deadline" required min="${C.addDays(g.from || today(), 1)}" value="${last}"></label>`;
  if (t === 'result') {
    const cell = (name, l, help, v, more) => `<label class="stack">${l}<input name="${name}" value="${esc(v)}" ${more}><small>${help}</small></label>`;
    return `${sheetTop(label)}<form id="goal-form" data-id="${g.id || ''}" data-type="result" novalidate>
    <label class="stack">${T.fGoal}<input name="title" maxlength="80" value="${esc(g.title)}" placeholder="${T.fGoalEx}"><small>${T.fGoalHelp}</small></label>
    <fieldset><legend>${T.fIcon}</legend><div class="icons">${Object.keys(ICONS).map((k) => `<label title="${T.icons[k]}"><input type="radio" name="icon" value="${k}" aria-label="${T.icons[k]}" ${k === (ICONS[g.icon] ? g.icon : 'target') ? 'checked' : ''}><span>${iconSVG(k)}</span></label>`).join('')}</div></fieldset>
    <fieldset><legend>${T.fNumbers}</legend><div class="three">
      ${cell('start', T.fStart, T.fStartHelp, g.start === undefined ? '' : num(g.start), 'inputmode="decimal" autocomplete="off" placeholder="0"')}
      ${cell('target', T.fTarget, T.fTargetHelp, g.target === undefined ? '' : num(g.target), `inputmode="decimal" autocomplete="off" placeholder="${num(3000)}"`)}
      ${cell('unit', T.fUnit, T.fUnitHelp, g.unit ?? '', 'maxlength="12" placeholder="DH"')}</div><p class="say" hidden></p></fieldset>
    ${when}
    ${g.id ? '' : `<fieldset class="acts"><legend>${T.fActions}</legend><p class="muted">${T.fActionsHelp}</p><ul id="a-list">${actionInput(idea)}</ul><button type="button" class="link" data-act="row-add">+ ${T.fAnother}</button></fieldset>`}
    <label class="stack">${T.fWhy}<input name="why" maxlength="120" value="${esc(g.why)}"><small>${T.fWhyHelp}</small></label>
    <p class="err" role="alert"></p><button class="btn wide">${g.id ? T.save : T.create}</button></form>`;
  }
  return `${sheetTop(label)}<form id="goal-form" data-id="${g.id || ''}" data-type="action" novalidate>
    <label class="stack">${T.fAction}<input name="title" maxlength="80" value="${esc(g.title)}" placeholder="${T.fActionEx}"><small>${T.fActionHelp}</small></label>
    <fieldset><legend>${T.fFreq}</legend><div class="freq">${[1, 2, 3, 4, 5, 6, 7, 0].map((n) => `<label><input type="radio" name="perWeek" value="${n}" ${n === (g.perWeek ?? 3) ? 'checked' : ''}><span>${n || T.once}</span></label>`).join('')}</div><small>${T.fFreqHelp}</small></fieldset>
    ${on ? `<input type="hidden" name="parent" value="${on.id}">` : `<label class="stack">${T.fParent}<select name="parent"><option value="">${T.fNoParent}</option>${res.map((r) => `<option value="${r.id}" ${r.id === par ? 'selected' : ''}>${esc(r.title)}</option>`).join('')}</select></label>`}
    ${when}
    <p class="err" role="alert"></p><button class="btn wide">${g.id ? T.save : T.createAction}</button></form>`;
}
// Jomla li katchre7 l ar9am: "You go from 0 to 3,000 DH before 31 Dec."
function sayNumbers() {
  const f = $('#goal-form'), el = f && $('.say', f);
  if (!el) return;
  const a = parseNum(f.elements.start.value || '0'), b = parseNum(f.elements.target.value), u = f.elements.unit.value.trim(), by = f.elements.deadline.value;
  el.hidden = a === null || b === null || !by;
  if (!el.hidden) el.textContent = T.fPreview(num(a), num(b) + (u ? ` ${u}` : ''), dayLabel(by));
}

function openSheet(s) {
  sheet = s;
  const dlg = $('#dlg');
  drawSheet();
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
}
function drawSheet() {
  const dlg = $('#dlg'), d = today();
  if (!sheet) return;
  if (sheet.goal) {
    const g = goal(sheet.goal);
    if (!g) { dlg.close(); return; }
    const y = dlg.scrollTop;
    dlg.innerHTML = goalSheet(g, d);
    dlg.scrollTop = y;
    requestAnimationFrame(() => goalChart(g, d));
  } else { dlg.innerHTML = formSheet(sheet); sayNumbers(); }
}
function goalChart(g, d) {
  const el = $('#c-goal');
  if (!el) return;
  if (g.type === 'result') {
    const pts = [[g.from, g.start], ...[...(g.entries || [])].filter((e) => e.d >= g.from).sort((a, b) => (a.d < b.d ? -1 : 1)).map((e) => [e.d, e.v])];
    const vals = [...pts.map((p) => p[1]), g.start, g.target];
    const end = C.maxDate(g.deadline, pts.at(-1)[0]);
    lineChart(el, { from: g.from, to: end, y0: Math.min(...vals), y1: Math.max(...vals), pts, exp: [[g.from, g.start], [g.deadline, g.target]], now: d, fill: g.target > g.start, fmt: (v, axis) => (axis ? short(v) : num(v) + unit(g)), T, label: g.title, height: 230 });
  } else {
    const bars = weekBars(d, g.from, (w, end) => ({ done: C.countDays(g, w, end), plan: g.perWeek }));
    barChart(el, { bars, label: `${g.title}: ${T.weeksTitle}`, height: 190 });
  }
}

/* ---------- Rendu ---------- */
const ROUTES = { goals: 'goals', sunday: 'sunday', dimanche: 'sunday', settings: 'settings', reglages: 'settings' };
const route = () => ROUTES[location.hash.slice(1)] || 'dashboard';
// Li barra dyal les pages: menu, langue, <html lang>
function chrome() {
  document.documentElement.lang = T.htmlLang;
  $('.nav').setAttribute('aria-label', T.navLabel);
  $$('[data-nav]').forEach((a) => { $('span', a).textContent = T.nav[a.dataset.nav]; });
  $('#langs').innerHTML = langButtons();
  $('#langs').setAttribute('aria-label', T.language);
  $('#dlg').setAttribute('aria-label', T.goal);
}
let shownRoute = '';
function render() {
  T = strings(state.settings.lang);
  chrome();
  const r = route(), d = today(), view = $('#view');
  if (r !== 'sunday') summary = null;
  $('#hero').hidden = r !== 'dashboard';
  $$('[data-nav]').forEach((a) => (a.dataset.nav === r ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  const rw = C.reviewWeek(state, d);
  $('.badge').hidden = rw.reviewed || rw.early || !C.live(state).length;
  if (r === 'dashboard') $('#hero-text').innerHTML = heroText(d);
  view.innerHTML = { dashboard, goals: goalsView, sunday: reviewView, settings: settingsView }[r](d);
  if (r === 'dashboard') dashboardCharts(d);
  if (r === 'settings') { const t = C.addDays(d, 1), m = C.morningMessage(state, t); $('.preview').textContent = `${m.title}\n${m.body}`; }
  if (r !== shownRoute) {
    shownRoute = r;
    scrollTo(0, 0);
    view.classList.remove('enter');
    void view.offsetWidth;
    view.classList.add('enter');
  }
  scene?.setLevel(C.live(state).length ? C.overall(state, d).pct : 1);
  drawSheetIfGoal();
}
const drawSheetIfGoal = () => { if (sheet?.goal && $('#dlg').open) drawSheet(); };

/* ---------- Actions ---------- */
let armed = null;
const acts = {
  open: (b) => openSheet({ goal: b.dataset.id }),
  close: () => $('#dlg').close(),
  new: (b) => openSheet({ type: b.dataset.type, parent: b.dataset.parent }),
  idea: (b) => { const [title, u, start, target, action, icon] = T.ideas[b.dataset.i]; openSheet({ g: { type: 'result', title, unit: u, start, target, icon }, idea: action }); },
  lang: (b) => {
    state.settings = { ...state.settings, lang: b.dataset.lang, u: Date.now() };
    const at = b.closest('#langs') ? '#langs' : '#view';
    save();
    $(`${at} [data-lang="${b.dataset.lang}"]`)?.focus({ preventScroll: true });
  },
  'row-add': () => { $('#a-list').insertAdjacentHTML('beforeend', actionInput()); $('#a-list li:last-child input').focus(); },
  'row-del': (b) => { const li = b.closest('li'); if ($$('#a-list li').length > 1) li.remove(); else $('input', li).value = ''; },
  edit: (b) => openSheet({ g: goal(b.dataset.id) }),
  tick: (b) => {
    const g = goal(b.dataset.id), day = b.dataset.d;
    if (!g) return;
    g.days = g.days || {};
    const was = C.isOnce(g) ? C.isDoneOn(g, day) : !!g.days[day];
    if (C.isOnce(g) && was) g.days = {};
    else if (was) delete g.days[day];
    else g.days[day] = 1;
    touch(g);
    if (!was) { scene?.pulse(); navigator.vibrate?.(18); }
    save();
    // l focus kayb9a f nefs lbouton mn b3d rendu
    $(`${sheet && $('#dlg').open ? '#dlg' : '#view'} [data-act=tick][data-id="${g.id}"][data-d="${day}"]`)?.focus({ preventScroll: true });
  },
  'del-entry': (b) => { const g = goal(b.dataset.id); g.entries = g.entries.filter((e) => e.d !== b.dataset.d); touch(g); save(); },
  delete: (b) => {
    if (armed !== b) { armed = b; b.textContent = T.sure; setTimeout(() => { if (b.isConnected) b.textContent = T.delGoal; armed = null; }, 3500); return; }
    const g = goal(b.dataset.id);
    Object.assign(g, { del: true, entries: [], days: {}, why: '' });
    touch(g);
    $('#dlg').close();
    save();
    toast(T.tDeleted);
  },
  copy: async () => { try { await navigator.clipboard.writeText(code); toast(T.tCopied); } catch { getSelection().selectAllChildren($('#code')); toast(T.tCopyHand); } },
  export: () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 1)], { type: 'application/json' }));
    a.download = `trackili-${today()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  },
  install: async () => { installEvt?.prompt(); await installEvt?.userChoice; installEvt = null; render(); },
  'push-on': pushOn,
  'push-off': async () => {
    const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
    if (sub) { await api('push', { method: 'POST', body: JSON.stringify({ action: 'unsubscribe', sub }) }).catch(() => {}); await sub.unsubscribe(); }
    localStorage.removeItem(PUSH);
    render();
    toast(T.tNotifOff);
  },
  'push-test': async () => {
    try {
      await sync();
      const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
      await api('push', { method: 'POST', body: JSON.stringify({ action: 'test', sub, offset: offset() }) });
      toast(T.tSent);
    } catch { toast(T.tNotSent); }
  },
};

const keyBytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0));
async function pushOn() {
  if (!('PushManager' in window) || !('Notification' in window)) { toast(T.tNoPush); return; }
  if ((await Notification.requestPermission()) !== 'granted') { toast(T.tBlocked); return; }
  try {
    const { publicKey } = await api('push');
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
    await sendSub(sub);
    localStorage.setItem(PUSH, '1');
    await sync();
    render();
    toast(T.tEvery(`${String(state.settings.hour).padStart(2, '0')}:00`));
  } catch (e) {
    console.error(e);
    toast(T.tNeedSite);
  }
}
const sendSub = (sub) => api('push', { method: 'POST', body: JSON.stringify({ action: 'subscribe', sub, offset: offset(), hour: state.settings.hour }) });
async function refreshSub() {
  if (localStorage.getItem(PUSH) !== '1' || !('serviceWorker' in navigator)) return;
  const sub = await (await navigator.serviceWorker.ready).pushManager?.getSubscription();
  if (sub) await sendSub(sub).catch(() => {});
}

function submitGoal(f) {
  const v = Object.fromEntries(new FormData(f)), err = $('.err', f), title = v.title.trim();
  if (!title) { err.textContent = T.eTitle; return; }
  const old = goal(f.dataset.id);
  const g = old || { id: crypto.randomUUID(), type: f.dataset.type, from: today(), ...(f.dataset.type === 'result' ? { entries: [] } : { days: {} }) };
  if (!v.deadline || v.deadline <= g.from) { err.textContent = T.eDate; return; }
  const next = { title, deadline: v.deadline };
  if (g.type === 'result') {
    next.why = v.why.trim(); next.icon = v.icon; next.start = parseNum(v.start || '0'); next.target = parseNum(v.target); next.unit = v.unit.trim();
    if (next.start === null || next.target === null) { err.textContent = T.eNum; return; }
    if (next.start === next.target) { err.textContent = T.eSame; return; }
  } else { next.perWeek = Number(v.perWeek); next.parent = v.parent || null; }
  Object.assign(g, next);
  touch(g);
  if (!old) state.goals.push(g);
  $$('#a-list li', f).forEach((li, i) => {
    const t = $('input', li).value.trim();
    if (t) state.goals.push({ id: crypto.randomUUID(), type: 'action', from: g.from, days: {}, title: t, perWeek: Number($('select', li).value), parent: g.id, deadline: g.deadline, u: Date.now() + i });
  });
  scene?.pulse();
  sheet = { goal: g.type === 'action' && !old && g.parent ? g.parent : g.id };
  save();
  drawSheet();
  $('#dlg').scrollTop = 0;
  toast(old ? T.tChanged : g.type === 'result' ? T.tGoal : T.tAction);
}

function setEntry(g, d, v) {
  g.entries = [...(g.entries || []).filter((e) => e.d !== d), { d, v }];
  touch(g);
}
function submitReview(f) {
  const { week, at } = f.dataset, d = today();
  for (const i of $$('[data-draft]', f)) {
    if (i.value.trim() && parseNum(i.value) === null) { i.focus(); toast(T.eNumber); return; }
  }
  const last = [...state.reviews].filter((r) => r.week < week).pop();
  const before = last ? last.pct : 0;
  for (const i of $$('[data-draft]', f)) { const v = parseNum(i.value); if (v !== null) setEntry(goal(i.dataset.draft), at, v); }
  const after = C.overallAt(state, d);
  state.reviews = [...state.reviews.filter((r) => r.week !== week), { week, pct: after, note: $('#note').value.trim(), u: Date.now() }].sort((a, b) => (a.week < b.week ? -1 : 1));
  draft = {}; draftNote = '';
  summary = { before, after };
  save();
  scrollTo(0, 0);
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (b) acts[b.dataset.act](b);
  else if (e.target.id === 'dlg') e.target.close();
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target;
  if (f.id === 'goal-form') submitGoal(f);
  if (f.id === 'review') submitReview(f);
  if (f.id === 'entry') {
    const v = parseNum($('#entry-v').value), g = goal(sheet.goal);
    if (v === null) { toast(T.eNumber); return; }
    setEntry(g, today(), v);
    scene?.pulse();
    save();
    toast(T.tSaved);
  }
  if (f.id === 'join') {
    const c = $('#join-code').value.trim().toLowerCase();
    if (!/^[0-9a-f-]{36}$/.test(c)) { toast(T.tBadCode); return; }
    code = c;
    localStorage.setItem(CODE, c);
    sync().then(() => { render(); refreshSub(); toast(T.tLinked); });
  }
});
document.addEventListener('input', (e) => {
  if (e.target.dataset.draft) draft[e.target.dataset.draft] = e.target.value;
  if (e.target.closest('#goal-form')) sayNumbers();
  if (e.target.id === 'note') draftNote = e.target.value;
});
document.addEventListener('change', async (e) => {
  if (e.target.id === 'hour') { state.settings = { ...state.settings, hour: Number(e.target.value), u: Date.now() }; save(); refreshSub(); }
  if (e.target.id === 'import') {
    try {
      const s = JSON.parse(await e.target.files[0].text()), e0 = C.emptyState();
      if (!Array.isArray(s.goals) || !Array.isArray(s.reviews)) throw 0;
      state = C.merge(state, { ...e0, ...s, settings: { ...e0.settings, ...s.settings } });
      save();
      toast(T.tRestored);
    } catch { toast(T.tBadFile); }
  }
});
$('#dlg').addEventListener('close', () => { sheet = null; });
addEventListener('hashchange', render);
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; if (route() === 'settings') render(); });
let rz, lastW = innerWidth;
addEventListener('resize', () => { if (innerWidth === lastW) return; lastW = innerWidth; clearTimeout(rz); rz = setTimeout(() => { if (route() === 'dashboard') dashboardCharts(today()); if (sheet?.goal) goalChart(goal(sheet.goal), today()); }, 150); });
let day = today();
document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (day !== today()) { day = today(); render(); refreshSub(); } sync(); });

$('.brand .mark').innerHTML = markSVG();
render();
sync();
refreshSub();
import('./scene.js').then((m) => { scene = m.initScene($('#scene')); render(); })
  .catch((e) => { console.warn('3D ma khdamch', e); $('.hero-3d').innerHTML = markSVG(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js');
