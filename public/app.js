import * as C from './core.js';
import { lineChart, barChart, dayGrid, spark } from './charts.js';
import { LANGS, strings, dayLabel as dayText } from './i18n.js';
import { markSVG } from './logo.js';
import * as G from './game.js';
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
// L'app Android (MainActivity.java) kat3ti had l'objet. F navigateur makaynch.
const native = window.TrackiliApp || null;
const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
const offset = () => -new Date().getTimezoneOffset();
const today = () => C.nowIn(tz).date;
const minNow = () => C.nowIn(tz).min;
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
  celebrateNew();
  clearTimeout(save.t);
  planNative();
  save.t = setTimeout(() => { save.t = 0; sync(); }, 900);
}
const goal = (id) => state.goals.find((g) => g.id === id && !g.del);
const touch = (g) => { g.u = Date.now(); };
const shownName = (id) => { const g = goal(id); return g && !C.isPrivate(state, g) ? `${C.emojiOf(state, g)} ${g.title}`.trim() : ''; }; // f notifications
const soon = (g) => C.upcoming(state, g, today());
const startOf = (g) => C.maxDate(g.from, goal(g.parent)?.from || g.from);

async function api(path, opts = {}) {
  const r = await fetch(`/api/${path}`, { ...opts, headers: { 'content-type': 'application/json', 'x-trackili-code': code } });
  if (!r.ok || !r.headers.get('content-type')?.includes('json')) throw new Error(`HTTP ${r.status}`);
  return r.json();
}
// Kola action b notification dyalha: ra9m tabet mn l'id (1..99 dyal l'app)
const noteId = (id) => 100 + [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 1000000007, 7);
// Notifications dyal l'app Android: messages dyal 30 yom li jayin + l akhir dyal focus
function planNative() {
  if (!native) return;
  const list = [], now = Date.now(), at = (d, h, m = 0) => new Date(`${d}T00:00:00`).setHours(h, m); // h y9der yfout 24
  if (localStorage.getItem(PUSH) === '1') {
    for (let i = 0; i < 30; i++) {
      const d = C.addDays(today(), i), sunday = C.sundayMessage(state, d);
      list.push({ id: 1, at: at(d, state.settings.hour), ...C.morningMessage(state, d), place: '#dashboard' });
      if (sunday) list.push({ id: 2, at: at(d, 19), title: sunday.title, body: sunday.body, place: '#sunday' });
    }
    for (let i = -1; i < 7; i++) {
      const d = C.addDays(today(), i);
      for (const x of C.remindersOn(state, d)) { const m = C.reminderMessage(state, x); list.push({ id: noteId(x.g.id), at: at(d, Math.floor(x.at / 60), x.at % 60), title: m.title, body: m.body, place: '#day' }); }
    }
    if (focus?.end) list.push({ id: 3, at: focus.end, title: `⏱️ ${T.focusDone}`, body: shownName(focus.id), place: `#goal/${focus.id}` });
  }
  native.plan(JSON.stringify(list.filter((x) => x.at > now)));
}
async function sync() {
  let done = false;
  try {
    const { state: remote } = await api('sync');
    const merged = C.merge(state, remote);
    const changed = JSON.stringify(merged) !== JSON.stringify(state);
    state = merged;
    localStorage.setItem(KEY, JSON.stringify(state));
    if (JSON.stringify(merged) !== JSON.stringify(remote)) await api('sync', { method: 'PUT', body: JSON.stringify(merged) });
    const at = new Date();
    syncInfo = () => T.syncOk(at.toLocaleTimeString(T.locale, { hour: '2-digit', minute: '2-digit' }));
    if (changed) { render(); won = G.game(state, today()); }
    done = true;
    planNative();
  } catch {
    const on = navigator.onLine;
    syncInfo = () => (on ? T.syncErr : T.syncOff);
  }
  const el = $('#sync-info');
  if (el) el.textContent = syncInfo();
  return done;
}

// Popover bach yban fo9 l fenêtre
function raise(el) { try { if (el.matches(':popover-open')) el.hidePopover(); el.showPopover(); void el.offsetWidth; } catch { /* navigateur 9dim */ } }

// Mlli tosel l étape, badge wla level jdid
let won = null;
function celebrateNew() {
  const now = G.game(state, today()), old = won;
  won = now;
  if (!old) return;
  const up = C.live(state).find((g) => g.type === 'result' && (now.quarters[g.id] || 0) > (old.quarters[g.id] ?? now.quarters[g.id]));
  const badge = now.badges.find((b, i) => b.on && !old.badges[i].on);
  if (up && now.quarters[up.id] >= 4) celebrate('trophy', T.wonGoal(up.title), up.reward ? T.reward(up.reward) : T.wonGoalSub);
  else if (up) celebrate(up.icon || 'target', T.wonQuarter(pct(now.quarters[up.id] / 4), up.title), T.wonQuarterSub);
  else if (badge) celebrate(badge.icon, T.wonBadge(T.badge[badge.key][0]), T.badge[badge.key][1]);
  else if (now.level > old.level) celebrate('sparkles', T.wonLevel(now.level), T.wonLevelSub);
}
function celebrate(icon, title, sub) {
  const el = $('#won'), colors = ['#35d8ff', '#ff8a1f', '#0aac23', '#e24d8b', '#9887ef', '#ffc24d'];
  el.innerHTML = `<div class="won-card"><i class="g-ic">${iconSVG(icon)}</i><b>${esc(title)}</b><span>${esc(sub)}</span></div>${Array.from({ length: 36 }, (_, i) => `<i class="bit" style="--x:${Math.round(Math.cos(i * 2.4) * (90 + (i * 37) % 140))}px;--y:${Math.round(Math.sin(i * 2.4) * (80 + (i * 53) % 150))}px;--r:${i * 47}deg;background:${colors[i % 4]}"></i>`).join('')}`;
  raise(el);
  scene?.pulse();
  clearTimeout(celebrate.t);
  celebrate.t = setTimeout(() => { try { el.hidePopover(); } catch { /* */ } }, 3400);
}

function toast(t) {
  const el = $('#toast');
  el.textContent = t;
  raise(el);
  el.classList.add('on');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove('on'), 2800);
}

// Mse7 b "Undo" 10 tawani: `old` = copies dyal li tbeddel
function offerUndo(old, back) {
  const el = $('#undo');
  const hide = () => { el.classList.remove('on'); el.innerHTML = ''; offerUndo.go = null; };
  clearTimeout(offerUndo.t);
  el.innerHTML = `<span>${T.tDeleted}</span><button data-act="undo">${T.undo}</button>`;
  raise(el);
  el.classList.add('on');
  offerUndo.go = () => {
    hide();
    for (const g of old) { const i = state.goals.findIndex((x) => x.id === g.id), next = { ...g, u: Date.now() }; if (i < 0) state.goals.push(next); else state.goals[i] = next; }
    location.hash = back;
    won = null;
    save();
    toast(T.tUndone);
  };
  offerUndo.t = setTimeout(hide, 10000);
}
function removeGoal(g, withKids) {
  const kids = g.type === 'result' ? C.childrenOf(state, g.id) : [], old = structuredClone([g, ...kids]), at = Date.now();
  const kill = (x) => Object.assign(x, { del: true, entries: [], days: {}, mins: {}, why: '', reward: '', pin: false, ess: false, u: at });
  for (const k of kids) {
    if (withKids) kill(k);
    else { Object.assign(k, { parent: null, u: at }); if (g.priv) k.priv = true; } // l privé kayb9a privé
  }
  kill(g);
  const back = `goal/${g.id}`;
  location.hash = g.type === 'action' && goal(g.parent) ? `goal/${g.parent}` : 'goals';
  won = null; // lmsi7 ma kaya3tich badge
  save();
  offerUndo(old, back);
}

/* ---------- Morceaux ---------- */
const chip = (st) => `<span class="chip ${st.key}">${C.statusText(st, T)}</span>`;
const trace = (p, e, key = '') => `<div class="trace ${key}" style="--p:${p};--e:${e}" role="img" aria-label="${pct(p)}. ${T.plan}: ${pct(e)}"><i class="node"></i><span class="rail"><span class="fill"></span><span class="exp"></span></span><svg class="arrow" viewBox="0 0 22 22"><path d="M3 19 18 4M7 4h11v11"/></svg></div>`;
const elbow = '<svg class="elbow" viewBox="0 0 34 40" aria-hidden="true"><path d="M5 -70V8L15 20H24"/><circle cx="28" cy="20" r="5"/></svg>';

function resultLine(g, d) {
  return `<b>${num(C.valueAt(g, d))}</b> / ${num(g.target)}${esc(unit(g))}`;
}
// "Tla, Jem3a · 18:00" bach tban f kola blassa
const wdShort = (g) => [...g.wd].sort((a, b) => (a + 6) % 7 - (b + 6) % 7).map((w) => T.week[(w + 6) % 7]).join(', ');
const span = (at, dur) => (dur ? T.fromTo(C.hhmm(at), C.hhmm(at + dur)) : C.hhmm(at));
const relText = (n) => (n ? T.afterWake(T.lasts(n)) : T.atWake);
const whenLine = (g) => [C.fixedDays(g) ? wdShort(g) : '', g.rel !== undefined ? relText(g.rel) : C.toMin(g.time) === null ? '' : span(C.toMin(g.time), g.dur)].filter(Boolean).map((x) => ` · ${x}`).join('');
function actionLine(g, d) {
  if (soon(g)) return T.startsOn(farLabel(startOf(g))) + whenLine(g);
  if (C.isMonthly(g)) return `${C.isDoneOn(g, d) ? `${T.doneMonth} · ` : ''}${T.monthOn(g.dom)}${whenLine(g)}`;
  if (C.isOnce(g)) return C.isDoneOn(g, d) ? T.doneOnce : T.onceBefore(dayLabel(g.deadline)) + whenLine(g);
  return `<b>${C.doneThisWeek(g, d)}</b> / ${g.perWeek} ${T.thisWeek}${whenLine(g)}`;
}

function actionRow(g, d) {
  const on = C.isDoneOn(g, d), wait = soon(g);
  return `<li class="task ${on ? 'on' : ''}">
    <button class="tick" data-act="tick" data-id="${g.id}" data-d="${d}" aria-pressed="${on}" aria-label="${esc(g.title)}" ${wait ? 'disabled' : ''}><i></i></button>
    <button class="task-body" data-act="open" data-id="${g.id}"><span class="t">${esc(g.title)}${g.ess ? essMark() : ''}</span><span class="s">${actionLine(g, d)}${G.weekStreak(g, d) > 1 ? `<em class="run">${iconSVG('flame')}${G.weekStreak(g, d)}</em>` : ''}</span></button>
    ${on || wait ? '' : `<button class="play" data-act="focus-new" data-id="${g.id}" aria-label="${esc(T.focusOn(g.title))}">${iconSVG('timer')}</button>`}
  </li>`;
}

const essMark = () => `<i class="ess" title="${T.essential}">${iconSVG('star')}</i>`;
const lockMark = (g) => (g.priv ? `<i class="ess lock" title="${T.privTitle}">${iconSVG('lock')}</i>` : '');
const tint = (g) => `style="--c:${G.colorOf(g?.type === 'action' ? goal(g.parent) : g)}"`;
const goalIcon = (g) => (g.type === 'result' ? `<i class="g-ic" ${tint(g)}>${iconSVG(g.icon)}</i>` : '');
// Progression (0..1) nhar b nhar, ghir fin kayn tbdil
function curve(g, d) {
  const days = g.type === 'result' ? (g.entries || []).map((e) => e.d) : Object.keys(g.days || {});
  const at = [...new Set(days.filter((x) => x > g.from && x <= d))].sort();
  return [[g.from, g.type === 'result' ? 0 : C.progressAt(g, g.from)], ...at.map((x) => [x, C.progressAt(g, x)]), ...(d > g.from ? [[C.minDate(d, g.deadline), C.progressAt(g, d)]] : [])];
}
const sparkOf = (g, d) => spark({ from: g.from, to: g.deadline, now: d, pts: curve(g, d), plan: [[g.from, 0], [g.deadline, 1]] });
const scoreTag = (g, d) => { const { score } = G.health(state, g, d); return score === null ? '' : `<span>${T.score} <b>${score}/100</b></span>`; };
const goalHead = (g, d) => {
  const st = C.status(g, d);
  return `<button class="goal-head" ${tint(g)} data-act="open" data-id="${g.id}">
      <span class="g-title">${goalIcon(g)}<span>${esc(g.title)}${lockMark(g)}${g.pin ? `<small class="main-tag">${iconSVG('pin')}${T.mainGoal}</small>` : ''}</span></span><span class="g-pct">${pct(st.pct)}</span>
      ${trace(st.pct, st.exp, st.key)}
      <span class="g-sub">${g.type === 'result' ? resultLine(g, d) : actionLine(g, d)}</span>${chip(st)}
      ${C.isOnce(g) ? '' : `${sparkOf(g, d)}<span class="g-facts"><span>${T.daysLeftN(Math.max(0, C.diff(d, g.deadline)))}</span>${scoreTag(g, d)}<span class="g-more">${T.seeCharts}</span></span>`}
    </button>`;
};

// Goals li mazal ma bdaw: smiya w nhar lbedya safi
const soonCard = (list, d) => (list.length ? `<section class="card soon"><h2>${T.upcomingTitle}</h2><p class="muted">${T.upcomingSub}</p><ul>${list.map((g) => `<li ${tint(g)}><button data-act="open" data-id="${g.id}">${goalIcon(g) || `<i class="g-ic">${iconSVG('check')}</i>`}<span class="t">${esc(g.title)}${lockMark(g)}</span><span class="s">${T.startsOn(farLabel(g.from))} · ${T.inDays(C.diff(d, g.from))}</span></button></li>`).join('')}</ul></section>` : '');
function goalCard(g, d) {
  const kids = C.childrenOf(state, g.id);
  return `<article class="card goal">${goalHead(g, d)}
    <div class="kids"><h3>${T.actions}</h3>${kids.length ? `<ul class="tasks">${kids.map((a) => actionRow(a, d)).join('')}</ul>` : `<p class="muted">${T.noActions}</p>`}
    <button class="link" data-act="new" data-type="action" data-parent="${g.id}">+ ${T.addAction}</button></div>
  </article>`;
}

/* ---------- Nhari (lfo9 dyal Dashboard) ---------- */
const clashLine = (c) => `<p class="clash">${iconSVG('clock')}<span>${esc(T.clash(c.rel.title, c.fixed.title, C.hhmm(c.at)))}</span></p>`;
const pushReady = () => localStorage.getItem(PUSH) === '1' && (native ? native.allowed() : 'Notification' in window && Notification.permission === 'granted');
function dayView(d) {
  const acts = C.live(state).filter((g) => g.type === 'action' && !C.upcoming(state, g, d)), min = C.minDayOn(state, d);
  if (!acts.length) return '';
  const now = minNow(), wake = C.wakeAt(state, d), clash = C.clashes(state, d, 1), { timed, any, passed } = C.myDay(state, d, now);
  const row = ({ g, at, state: st = '', done }) => {
    const r = goal(g.parent), tag = st === 'now' ? T.nowTag : st === 'next' ? T.nextTag(T.lasts(at - now)) : st === 'past' ? T.pastTag : '';
    return `<li class="slot ${st} ${done ? 'on' : ''}" ${tint(g)}>
      <span class="at">${at === null ? '' : C.hhmm(at)}</span>
      <button class="tick" data-act="tick" data-id="${g.id}" data-d="${d}" aria-pressed="${done}" aria-label="${esc(g.title)}"><i></i></button>
      <button class="task-body" data-act="open" data-id="${g.id}">${tag ? `<em class="tag">${tag}</em>` : ''}<span class="t">${esc(g.title)}${g.ess ? essMark() : ''}</span><span class="s">${[at !== null && g.dur ? T.untilT(C.hhmm(at + g.dur)) : '', r ? esc(r.title) : ''].filter(Boolean).join(' · ')}</span></button>
      ${done ? '' : `<button class="play" data-act="focus-new" data-id="${g.id}" aria-label="${esc(T.focusOn(g.title))}">${iconSVG('timer')}</button>`}</li>`;
  };
  const mark = `<li class="now-row"><span>${C.hhmm(now)}</span><i></i></li>`, rows = timed.map(row);
  rows.splice(passed, 0, mark);
  const off = timed.some((x) => x.g.remind !== false) && !pushReady();
  return `<section class="card day"><div class="between"><h2>${T.myDay}</h2><span class="muted">${T.week[(C.weekday(d) + 6) % 7]} ${dayLabel(d)}</span></div>
    ${wake === null ? '' : `<p class="wake-line"><span>${T.wakeUp} <b>${C.hhmm(wake)}</b></span><span>${T.bed} <b>${C.hhmm(C.bedAt(state, d))}</b></span></p>`}
    ${min ? `<p class="min-note">${T.minOn}</p>` : ''}
    ${clash.map(clashLine).join('')}
    ${timed.length ? `<ul class="line">${rows.join('')}</ul>` : ''}
    ${any.length ? `${timed.length ? `<h3>${T.anyTime}</h3>` : ''}<ul class="line any">${any.map(row).join('')}</ul>` : ''}
    ${!timed.length && any.length && !min ? `<p class="muted s">${T.addTimes}</p>` : ''}
    ${!timed.length && !any.length ? `<p class="muted">${T.todayDone}</p>` : ''}
    ${off ? `<p class="remind-off">${T.remindOff} <button class="link" data-act="push-on">${T.turnOn}</button></p>` : ''}
    <div class="row min-row"><button class="btn ghost" data-act="min-day">${min ? T.minAll : T.minBtn}</button>${C.essentials(state).length ? `<button class="link" data-act="ess-open">${T.essEdit}</button>` : ''}</div></section>`;
}
// Kaytjedded kola d9i9a, bla ma ydi3 l focus dyal clavier
function drawDay() {
  const el = $('#day'), html = route() === 'dashboard' ? dayView(today()) : '';
  if (drawDay.last === html) return;
  const f = el.contains(document.activeElement) && document.activeElement.dataset;
  el.innerHTML = drawDay.last = html;
  if (f?.act) $(`[data-act="${f.act}"]${f.id ? `[data-id="${f.id}"]` : ''}`, el)?.focus({ preventScroll: true });
}

/* ---------- Dashboard ---------- */
function heroText(d) {
  const goals = C.live(state), before = C.diff(d, C.YEAR_START);
  const hi = state.settings.name ? `${esc(T.hi(state.settings.name))} · ` : '';
  const count = hi + (before > 0 ? T.daysTo(before, C.YEAR) : d <= C.YEAR_END ? T.dayOf(1 - before) : T.yearOver(C.YEAR));
  if (!goals.length) {
    return `<p class="count">${count}</p><h1>${T.startTitle(C.YEAR)}</h1>
      <p class="lead">${T.startLead}</p>
      <button class="btn" data-act="new" data-type="result">${T.firstGoal}</button>`;
  }
  if (!C.startedGoals(state, d).length) {
    const g = C.soonGoals(state, d)[0];
    return `<p class="count">${count}</p><h1>${T.soonHero(farLabel(g.from))}</h1><p class="lead">${esc(g.title)}</p>`;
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
const dashWeeks = (d) => weekBars(d, C.live(state).filter(C.isWeekly).reduce((a, g) => C.minDate(a, g.from), d), (w) => C.weekWork(state, w));
function gridMonths() {
  const out = [];
  for (let m = firstDay().slice(0, 7); m <= `${C.YEAR}-12`; m = C.addDays(`${m}-01`, 32).slice(0, 7)) out.push(m);
  return out;
}
const table = (head, rows) => (rows.length ? `<details><summary>${T.numbers}</summary><table><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</table></details>` : '');

const pinned = (list) => [...list].sort((a, b) => !!b.pin - !!a.pin);
const plans = () => `<div class="ideas">${T.ideas.map((e, i) => `<button data-act="idea" data-i="${i}" style="--c:${G.COLORS[e[5]]}"><i class="g-ic">${iconSVG(e[4])}</i><span>${esc(e[0])}<small>${num(e[2])} → ${num(e[3])} ${esc(e[1])}</small></span></button>`).join('')}</div>`;

// Haja we7da: chno ahemm haja tdirha daba
function coach(d, todo) {
  const left = todo.filter((g) => !C.isDoneOn(g, d)), res = C.live(state).filter((g) => g.type === 'result' && !['done', 'soon'].includes(C.status(g, d).key));
  const empty = res.find((g) => !C.childrenOf(state, g.id).length);
  const late = res.map((g) => ({ g, st: C.status(g, d) })).filter((x) => x.st.key.includes('late')).sort((a, b) => a.st.days - b.st.days).map((x) => ({ g: x.g, a: left.find((l) => l.parent === x.g.id) })).find((x) => x.a);
  const go = (a) => `<button class="btn" data-act="focus-new" data-id="${a.id}">${iconSVG('timer')}${T.focus}</button><button class="btn ghost" data-act="tick" data-id="${a.id}" data-d="${d}">${T.markDone}</button>`;
  if (late) return [T.coachLate(late.g.title, late.a.title), go(late.a)];
  if (empty) return [T.coachNoAction(empty.title), `<button class="btn" data-act="new" data-type="action" data-parent="${empty.id}">+ ${T.addAction}</button>`];
  if (left.length) return [T.coachNext(left.length, left[0].title), go(left[0])];
  return [todo.length ? T.coachDone : T.coachRest, ''];
}
const levelBar = (m) => `<div class="lvl"><b>${T.level(m.level)}</b><span>${T.points(num(m.points))}</span></div>
  <div class="meter" role="img" aria-label="${T.toNext(num(m.next - m.points), m.level + 1)}"><i style="width:${((m.points - m.from) / (m.next - m.from)) * 100}%"></i></div><p class="muted">${T.toNext(num(m.next - m.points), m.level + 1)}</p>`;

function dashboard(d) {
  const goals = C.live(state);
  if (!goals.length) {
    return `<section class="block"><h2>${T.ideasTitle}</h2><p class="muted">${T.ideasSub}</p>
      ${plans()}</section>`;
  }
  const todo = C.myActions(state, d), rw = C.reviewWeek(state, d), top = pinned(C.startedGoals(state, d)), m = G.game(state, d), [say, go] = coach(d, todo), acts = goals.filter((g) => g.type === 'action');
  const o = C.overall(state, d), week = C.weekWork(state, C.weekStart(d));
  const good = top.filter((g) => !C.status(g, d).key.includes('late')).length;
  const banner = !rw.reviewed && !rw.early ? `<a class="banner" href="#sunday"><b>${T.updateDue}</b><span>${T.updateDueSub(dayLabel(rw.week), dayLabel(C.addDays(rw.week, 6)))}</span></a>` : '';
  const tile = (icon, c, v, l) => `<div class="tile" style="--c:${c}"><i class="g-ic">${iconSVG(icon)}</i><b>${v}</b><span>${l}</span></div>`;
  const months = [];
  for (let m = 1; m <= 12; m++) {
    const end = C.addDays(m === 12 ? `${C.YEAR + 1}-01-01` : `${C.YEAR}-${String(m + 1).padStart(2, '0')}-01`, -1), at = C.minDate(end, d);
    if (`${C.YEAR}-${String(m).padStart(2, '0')}-01` <= d) months.push([at, C.overallAt(state, at, d)]);
  }
  const active = gridMonths().filter((m) => `${m}-01` <= d).map((m) => {
    let n = 0;
    for (let x = `${m}-01`; x.startsWith(m) && x <= d; x = C.addDays(x, 1)) if (C.actionsOn(state, x)) n++;
    return [dayText(`${m}-01`, T).replace(/^\d+ /, ''), n];
  });
  return `${banner}<div class="tiles">${tile('target', G.COLORS.work, pct(o.plan), T.tilePlan)}${tile('check', G.COLORS.health, week ? `${week.done}/${week.plan}` : '0', T.tileWeek)}${tile('trending-up', G.COLORS.learning, `${good}/${top.length}`, T.tileTrack)}${tile('clock', G.COLORS.fun, num(Math.max(0, C.diff(C.maxDate(d, C.YEAR_START), C.YEAR_END) + 1)), T.tileLeft)}</div>
  <div class="cols">
    <section class="card coach"><h2>${T.coachTitle}</h2><p class="lead">${esc(say)}</p><div class="row">${go}</div></section>
    <section class="card">${levelBar(m)}<div class="between"><span class="run big-run">${iconSVG('flame')}${T.streakDays(m.streak)}</span><a class="link" href="#progress">${T.seeProgress}</a></div></section>
  </div>
  ${soonCard(C.soonGoals(state, d), d)}
  ${top.length ? `<section class="card"><h2>${T.whereYouAre}</h2><p class="muted mark-note"><i></i>${T.markNote}</p>${acts.length ? '' : `<p class="muted">${T.todayNone}</p>`}<div class="goals wide">${top.map((g) => goalHead(g, d)).join('')}</div></section>
  <section class="card"><div class="card-top"><div><h2>${T.yearTitle(C.YEAR)}</h2><p class="muted">${T.yearSub}</p></div>
    <p class="legend"><span><i class="k-line"></i>${T.you} <b>${pct(o.pct)}</b></span><span><i class="k-exp"></i>${T.plan} <b>${pct(o.plan)}</b></span></p></div>
    <div class="chart" id="c-year"></div>
    ${table([T.date, T.you], months.map(([m, v]) => [dayLabel(m), pct(v)]))}
  </section>` : ''}
  ${acts.length ? `<div class="cols">
    <section class="card"><h2>${T.weeksTitle}</h2><p class="muted">${T.weeksSub}</p><div class="chart" id="c-weeks"></div>
      ${table([T.weekCol, T.doneCol, T.plannedCol], dashWeeks(d).filter((b) => b.plan).map((b) => [b.label, b.done, b.plan]))}</section>
    <section class="card"><h2>${T.daysTitle}</h2><p class="muted">${T.daysSub}</p><div class="chart" id="c-days"></div>
      <p class="scale">${T.less}<i class="l0"></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i>${T.more}</p>
      ${table([T.month, T.activeDays], active)}</section>
  </div>` : ''}`;
}

function dashboardCharts(d) {
  const top = C.startedGoals(state, d), year = $('#c-year');
  if (year && top.length) {
    const from = top.reduce((a, g) => C.minDate(a, g.from), C.YEAR_START), to = top.reduce((a, g) => C.maxDate(a, g.deadline), C.YEAR_END);
    const pts = [], exp = [];
    for (let x = from; x < d && x < to; x = C.addDays(x, 7)) pts.push([x, C.overallAt(state, x, d)]);
    pts.push([C.minDate(d, to), C.overallAt(state, d)]);
    for (let x = from; x < to; x = C.addDays(x, 7)) exp.push([x, C.planAt(state, x, d)]);
    exp.push([to, C.planAt(state, to, d)]);
    lineChart(year, { from, to, y0: 0, y1: 1, pts, exp, now: d, fmt: pct, T, label: T.chartYear(pct(pts.at(-1)[1])) });
  }
  if ($('#c-weeks')) barChart($('#c-weeks'), { bars: dashWeeks(d), label: T.weeksTitle });
  if ($('#c-days')) dayGrid($('#c-days'), { months: gridMonths(), start: C.live(state).reduce((a, g) => C.minDate(a, g.from), d), now: d, count: (x) => C.actionsOn(state, x), tipText: T.actionsN, label: T.daysTitle, T });
}

/* ---------- Goals ---------- */
let area = '';
const BADGE_COLOR = { star: G.COLORS.money, trophy: G.COLORS.money, flame: G.COLORS.fun, dumbbell: G.COLORS.health, target: G.COLORS.family, 'book-open': G.COLORS.learning, 'graduation-cap': G.COLORS.learning, timer: G.COLORS.faith };
/* ---------- Progress ---------- */
function progressView(d) {
  const m = G.game(state, d), weeks = G.lastWeeks(state, d), areas = G.byArea(state, d), days = G.byWeekday(state);
  const tile = (icon, c, v, l) => `<div class="tile" style="--c:${c}"><i class="g-ic">${iconSVG(icon)}</i><b>${v}</b><span>${l}</span></div>`;
  const act = (x, label) => `<button class="insight" data-act="open" data-id="${x.g.id}"><span class="s">${label}</span><span class="t">${esc(x.g.title)}</span><span class="s">${T.last4(x.done, x.plan)}</span></button>`;
  const weak = weeks.length > 1 && weeks.at(-1).pct < 1 && weeks.at(-1);
  return `<header class="page"><h1>${T.progressTitle}</h1></header>
  <section class="card">${levelBar(m)}<p class="muted how">${T.pointsHow}</p></section>
  <div class="tiles">${tile('flame', G.COLORS.fun, m.streak, T.streakTile)}${tile('trophy', G.COLORS.money, m.best, T.bestStreak)}${tile('check', G.COLORS.health, num(m.ticks), T.totalDone)}${tile('clock', G.COLORS.learning, T.duration(m.mins), T.focusTotal)}</div>
  <section class="card"><div class="between"><h2>${T.badgesTitle}</h2><span class="muted">${T.badgesGot(m.badges.filter((b) => b.on).length, m.badges.length)}</span></div>
    <ul class="badges">${m.badges.map((b) => `<li class="${b.on ? 'on' : ''}" style="--c:${BADGE_COLOR[b.icon] || G.COLORS.work}"><i class="g-ic">${iconSVG(b.on ? b.icon : 'lock')}</i><b>${T.badge[b.key][0]}</b><span>${T.badge[b.key][1]}</span>${b.on ? '' : `<div class="meter"><i style="width:${(b.now / b.need) * 100}%"></i></div>`}</li>`).join('')}</ul></section>
  <section class="card"><h2>${T.insightsTitle}</h2>${weeks.length ? `<div class="insights">${act(weeks[0], T.strong)}${weak ? act(weak, T.weak) : ''}</div>` : `<p class="muted">${T.insightsEmpty}</p>`}</section>
  <div class="cols">
    ${m.ticks ? `<section class="card"><h2>${T.weekdayTitle}</h2><p class="muted">${T.weekdaySub}</p><div class="chart" id="c-weekday"></div>${table([T.tableDay, T.doneCol], days.map((n, i) => [T.week[i], n]))}</section>` : ''}
    ${areas.length ? `<section class="card"><h2>${T.areaTitle}</h2><p class="muted">${T.areaSub}</p><ul class="areas">${areas.map((a) => `<li style="--c:${G.COLORS[a.area]}">${iconSVG(G.AREAS[a.area])}<span class="t">${T.areas[a.area]}</span><b>${pct(a.pct)}</b><div class="meter"><i style="width:${a.pct * 100}%"></i></div><span class="s">${T.goalsN(a.n)}</span></li>`).join('')}</ul></section>` : ''}
  </div>`;
}

function goalsView(d) {
  const all = C.live(state).filter((g) => g.type === 'result'), used = Object.keys(G.AREAS).filter((a) => all.some((g) => g.area === a));
  if (!used.includes(area)) area = '';
  const res = pinned(all.filter((g) => g.from <= d && (!area || g.area === area))), solo = C.startedGoals(state, d).filter((g) => g.type === 'action'), later = C.soonGoals(state, d).filter((g) => !area || g.area === area);
  return `<header class="page"><h1>${T.goalsTitle(C.YEAR)}</h1><button class="btn" data-act="new" data-type="result">+ ${T.newGoal}</button></header>
    ${used.length > 1 ? `<div class="filters" role="group" aria-label="${T.fArea}">${['', ...used].map((a) => `<button data-act="area" data-area="${a}" ${a ? `style="--c:${G.COLORS[a]}"` : ''} aria-pressed="${a === area}">${a ? iconSVG(G.AREAS[a]) + T.areas[a] : T.all}</button>`).join('')}</div>` : ''}
    ${!res.length && !solo.length && !later.length ? `<p class="muted">${T.goalsEmpty}</p>` : ''}
    ${res.length ? `<p class="muted mark-note"><i></i>${T.markNote}</p><div class="goals full">${res.map((g) => goalCard(g, d)).join('')}</div>` : ''}
    ${solo.length && !area ? `<section class="block"><h2>${T.noResult}</h2><div class="goals full">${solo.map((g) => `<article class="card goal">${goalHead(g, d)}</article>`).join('')}</div></section>` : ''}
    ${soonCard(later, d)}
    <section class="block"><h2>${T.ideasTitle}</h2><p class="muted">${T.ideasSub}</p>${plans()}</section>`;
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
  const acts = C.live(state).filter((g) => C.isWeekly(g) && startOf(g) <= end && g.deadline >= rw.week);
  const past = [...state.reviews].reverse(), prev = past.find((r) => r.week === rw.week);
  const days = (g) => `<div class="rv"><span class="t">${esc(g.title)}</span><span class="s">${C.countDays(g, rw.week, end)} / ${g.perWeek}</span>
      <span class="days">${T.week.map((n, i) => { const x = C.addDays(rw.week, i), on = !!g.days?.[x]; return `<button type="button" data-act="tick" data-id="${g.id}" data-d="${x}" aria-pressed="${on}" aria-label="${n} ${dayLabel(x)}" ${x > d || !C.activeOn(g, x) || C.upcoming(state, g, x) ? 'disabled' : ''}>${n}</button>`; }).join('')}</span></div>`;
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

const STEPS = [15, 30, 45, 60, 90, 120];
function wakeCard() {
  const w = state.settings.wake, d = today(), now = C.wakeAt(state, d), on = now !== null, list = on ? C.clashes(state, d) : [];
  return `<section class="card" id="wake"><h2>${T.wakeTitle}</h2><p class="muted">${T.wakeSub}</p>
    ${on ? `<div class="wake-now"><div><span>${T.wakeWeek}</span><b>${C.hhmm(now)}</b></div><div><span>${T.bedWeek}</span><b>${C.hhmm(C.bedAt(state, d))}</b></div></div><p class="muted">${now === C.toMin(w.to) ? T.wakeThere : T.wakeNext(C.hhmm(C.wakeAt(state, C.addDays(C.maxDate(C.weekStart(d), w.start), 7))), dayLabel(C.addDays(C.maxDate(C.weekStart(d), w.start), 7)), w.to, farLabel(C.wakeReached(state)))}</p>${list.map(clashLine).join('')}` : ''}
    <form id="wake-form" class="wake-form"><div class="two"><label class="stack">${T.wakeFrom}<input type="time" name="from" required value="${on ? C.hhmm(now) : ''}"></label><label class="stack">${T.wakeTo}<input type="time" name="to" required value="${esc(w?.to)}"></label></div>
      <label class="stack">${T.wakeStep}<select name="step">${STEPS.map((n) => `<option value="${n}" ${n === (w?.step || 60) ? 'selected' : ''}>${T.lasts(n)}</option>`).join('')}</select></label>
      <p class="err" role="alert"></p><div class="row"><button class="btn">${on ? T.save : T.wakeStart}</button>${on ? `<button type="button" class="btn ghost" data-act="wake-off">${T.wakeStop}</button>` : ''}</div></form></section>`;
}
const APK = 'https://github.com/nadiramine1231-lab/trackili-goals/releases/latest/download/trackili.apk';
function settingsView() {
  const on = pushReady(), quiet = state.settings.quiet;
  const app = native || matchMedia('(display-mode: standalone)').matches;
  return `<header class="page"><h1>${T.settingsTitle}</h1></header>
  <section class="card"><h2>${T.language}</h2><p class="muted">${T.langSub}</p><div class="langs big-langs" role="group" aria-label="${T.language}">${langButtons(true)}</div></section>
  <section class="card"><h2>${T.nameTitle}</h2><p class="muted">${T.nameSub}</p><form id="name-form" class="row"><input id="name" maxlength="30" autocomplete="given-name" value="${esc(state.settings.name || '')}" placeholder="${T.nameEx}" aria-label="${T.nameTitle}"><button class="btn">${T.save}</button></form></section>
  <section class="card"><h2>${T.accountTitle}</h2>${logged() ? `<p class="muted">${T.accountOn(esc(account()))}</p><p class="muted" id="sync-info">${esc(syncInfo())}</p>
    <details><summary>${T.changePass}</summary><form id="pass-form" class="pass"><label class="stack">${T.oldPassword}<input type="password" name="pass" autocomplete="current-password" required></label><label class="stack">${T.newPassword}<input type="password" name="newPass" autocomplete="new-password" required><small>${T.passHelp}</small></label><p class="err" role="alert"></p><button class="btn">${T.changePass}</button></form></details>
    <div class="row"><button class="btn ghost" data-act="logout">${T.logOut}</button></div>` : `<p class="muted">${T.accountOff}</p><div class="row"><button class="btn" data-act="login-open">${T.logIn}</button></div>`}</section>
  <section class="card"><h2>${T.notifTitle}</h2><p class="muted">${T.notifSub}</p>
    <div class="row"><label class="inline">${T.at} <select id="hour">${Array.from({ length: 24 }, (_, h) => `<option value="${h}" ${h === state.settings.hour ? 'selected' : ''}>${String(h).padStart(2, '0')}:00</option>`).join('')}</select></label>
    ${on ? `<button class="btn" data-act="push-test">${T.testNow}</button><button class="btn ghost" data-act="push-off">${T.turnOff}</button>` : `<button class="btn" data-act="push-on">${T.turnOn}</button>`}</div>
    <div class="quiet"><label class="switch"><input type="checkbox" id="quiet" ${quiet ? 'checked' : ''}><span>${T.quietTitle}<small>${T.quietSub}</small></span></label>
      <div class="two" ${quiet ? '' : 'hidden'}><label class="stack">${T.quietFrom}<input type="time" id="q-from" value="${esc(quiet?.from || '22:00')}"></label><label class="stack">${T.quietTo}<input type="time" id="q-to" value="${esc(quiet?.to || '07:00')}"></label></div></div>
    <details><summary>${T.preview}</summary><p class="preview"></p></details></section>
  ${wakeCard()}
  <section class="card"><h2>${T.appTitle}</h2><p class="muted">${native ? T.appVersion(esc(native.version())) : app ? T.inApp : T.appHow}</p>${app ? '' : `<div class="row"><a class="btn" href="${APK}">${T.getApk}</a></div><p class="muted s">${T.apkHelp}</p>`}${!app && installEvt ? `<div class="row"><button class="btn" data-act="install">${T.install}</button></div>` : ''}</section>
  ${logged() ? '' : `<section class="card"><h2>${T.syncTitle}</h2><p class="muted">${T.syncSub}</p>
    <div class="row"><code id="code">${esc(code)}</code><button class="btn ghost" data-act="copy">${T.copy}</button></div>
    <form id="join" class="row"><input id="join-code" autocomplete="off" placeholder="${T.otherCode}" aria-label="${T.otherCode}"><button class="btn ghost">${T.link}</button></form>
    <p class="muted" id="sync-info">${esc(syncInfo())}</p></section>`}
  <section class="card"><h2>${T.backupTitle}</h2><div class="row"><button class="btn ghost" data-act="export">${T.download}</button><label class="btn ghost">${T.restore}<input type="file" id="import" accept="application/json,.json" hidden></label></div></section>`;
}

/* ---------- Compte ---------- */
const AUTH = 'trackili.auth'; // 'in' = dakhel
const logged = () => localStorage.getItem(AUTH) === 'in';
const USER = 'trackili.user', account = () => localStorage.getItem(USER) || 'admin';
const isAdmin = () => logged() && account() === 'admin';
let loginOpen = false, loginTab = 'login';
function drawLogin() {
  const el = $('#login'), reg = loginTab === 'register';
  el.hidden = !loginOpen;
  document.body.classList.toggle('locked', loginOpen);
  $('main').inert = $('.nav').inert = loginOpen;
  if (!loginOpen) { el.innerHTML = ''; return; }
  el.innerHTML = `<div class="langs" role="group" aria-label="${T.language}">${langButtons()}</div><form id="login-form" class="login-box"><div class="mark">${markSVG({ id: 'tkg-login' })}</div>
    <div class="tabs" role="group" aria-label="${T.accountTitle}">${[['login', 'user', T.logIn], ['register', 'user-plus', T.register]].map(([k, icon, label]) => `<button type="button" data-act="login-tab" data-tab="${k}" aria-pressed="${loginTab === k}">${iconSVG(icon)}${label}</button>`).join('')}</div>
    <h1>${reg ? T.registerTitle : T.loginTitle}</h1><p class="muted">${reg ? T.registerSub : T.loginSub}</p>
    ${reg ? `<label class="stack">${T.nameTitle}<input name="name" maxlength="30" autocomplete="given-name" value="${esc(state.settings.name || '')}" placeholder="${T.nameEx}" required><small>${T.nameSub}</small></label>` : ''}
    <label class="stack">${T.userName}<input name="user" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="20" required>${reg ? `<small>${T.userHelp}</small>` : ''}</label>
    <label class="stack">${T.password}<input type="password" name="pass" autocomplete="${reg ? 'new' : 'current'}-password" required>${reg ? `<small>${T.passHelp}</small>` : ''}</label>
    <p class="err" role="alert"></p><button class="btn wide">${reg ? T.registerGo : T.logIn}</button></form>`;
}
async function callLogin(body) {
  const r = await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
  if (!r?.headers.get('content-type')?.includes('json')) return { error: 'server' };
  return r.json().catch(() => ({ error: 'server' }));
}
const loginError = (e) => ({ wrong: T.eWrong, locked: T.eLocked, weak: T.eWeak, user: T.eUser, taken: T.eTaken }[e] || T.eServer);
async function submitLogin(f) {
  const v = Object.fromEntries(new FormData(f)), btn = $('.btn', f), reg = loginTab === 'register';
  btn.disabled = true;
  const r = await callLogin({ ...(reg && { action: 'register', name: v.name }), user: v.user, pass: v.pass, code });
  btn.disabled = false;
  if (r.error || !r.code) { $('.err', f).textContent = loginError(r.error); return; }
  code = r.code;
  localStorage.setItem(CODE, code);
  localStorage.setItem(AUTH, 'in');
  localStorage.setItem(USER, r.user || 'admin');
  localStorage.setItem(KEY, JSON.stringify(state));
  loginOpen = false;
  drawLogin();
  await sync();
  if (r.name && (reg ? r.name !== state.settings.name : !state.settings.name)) {
    state.settings = { ...state.settings, name: r.name, u: Date.now() };
    localStorage.setItem(KEY, JSON.stringify(state));
    await sync();
  }
  render();
  refreshSub();
}

/* ---------- Dashboard dyal admin (bo7do, ma fih walo mn goals dyal admin) ---------- */
let people = null, peopleErr = false;
async function loadPeople() {
  try { people = (await api(`admin?d=${today()}`)).people; peopleErr = false; } catch { peopleErr = true; }
  if (route() === 'users') render();
}
const whenSeen = (at) => {
  if (!at) return T.neverUsed;
  const n = C.diff(new Date(at).toISOString().slice(0, 10), today());
  return T.lastSeen(new Intl.RelativeTimeFormat(T.locale, { numeric: 'auto' }).format(-Math.max(0, n), 'day'), n);
};
function personCard(p) {
  return `<li class="card person"><div class="p-top"><i class="g-ic">${iconSVG('user')}</i><div><h2>${esc(p.name || p.user)}</h2><p class="muted">${esc(p.user)} · ${whenSeen(p.seen)}</p></div><b class="g-pct">${pct(p.st.pct)}</b></div>
    ${p.goals.length ? `${trace(p.st.pct, p.st.exp, p.st.key)}<p class="p-facts"><span>${T.weekDone(p.done)}</span>${p.streak > 1 ? `<span class="run">${iconSVG('flame')}${p.streak}</span>` : ''}${chip({ ...p.st, days: p.st.gap })}</p>${p.hidden ? `<p class="muted s">${T.hiddenGoals(p.hidden)}</p>` : ''}
    <details><summary>${T.openGoals(p.goals.length)}</summary><ul class="p-goals">${p.goals.map((g) => `<li style="--c:${G.colorOf(g)}"><i class="g-ic">${iconSVG(g.icon)}</i><span>${esc(g.title)}</span><b>${pct(g.st.pct)}</b>${trace(g.st.pct, g.st.exp, g.st.key)}</li>`).join('')}</ul></details>` : `<p class="muted">${p.hidden ? T.hiddenGoals(p.hidden) : T.noGoalsYet}</p>`}</li>`;
}
function usersView() {
  const head = `<header class="page"><h1>${T.usersTitle}</h1><button class="btn ghost" data-act="users-load">${T.refresh}</button></header><p class="muted">${T.usersSub}</p>`;
  if (peopleErr) return `${head}<section class="card"><p role="alert">${T.eServer}</p></section>`;
  if (!people) return `${head}<section class="card"><p class="muted">${T.loading}</p></section>`;
  if (!people.length) return `${head}<section class="card"><h2>${T.noUsers}</h2><p class="muted">${T.noUsersSub}</p></section>`;
  const withGoals = people.filter((p) => p.goals.length), avg = withGoals.reduce((n, p) => n + p.st.pct, 0) / (withGoals.length || 1);
  const tile = (icon, c, v, l) => `<div class="tile" style="--c:${c}"><i class="g-ic">${iconSVG(icon)}</i><b>${v}</b><span>${l}</span></div>`;
  return `${head}<section class="tiles">${tile('users', G.COLORS.work, people.length, T.accounts)}${tile('flame', G.COLORS.fun, people.filter((p) => p.active).length, T.activeWeek)}${tile('trending-up', G.COLORS.learning, `${withGoals.filter((p) => p.st.key !== 'late').length}/${withGoals.length}`, T.peopleTrack)}${tile('target', G.COLORS.health, pct(avg), T.avgProgress)}</section>
    <ul class="people">${people.map(personCard).join('')}</ul>`;
}

/* ---------- Fenêtre: goal w formulaire ---------- */
function need(g, d) {
  const n = C.neededPerWeek(g, d), by = dayLabel(g.deadline);
  if (g.type === 'result') return T.needResult(`${n > 0 ? '+' : ''}${num(n)}${unit(g)}`, by);
  if (C.isOnce(g)) return T.needOnce(by);
  if (C.isMonthly(g)) return T.needMonth(C.planned(g) - C.doneCount(g, d), by);
  const times = Math.ceil(n * 10) / 10;
  return n > 7 ? T.needTooMuch(Math.ceil(n)) : T.needAction(times, by);
}

const sheetTop = (label) => `<div class="sheet-top"><span class="kind">${label}</span><button class="x" data-act="close" aria-label="${T.close}">✕</button></div>`;

/* ---------- Page dyal goal wa7ed ---------- */
let entryDraft = '';
const only = (list) => ({ goals: list, reviews: [] });
const fmtOf = (g) => (v) => `${num(Math.round(v * 100) / 100)}${unit(g)}`;
// Ch7al tzad kola chher (+ = 9rebti l l hadaf)
function monthGains(g, d) {
  const dir = Math.sign(g.target - g.start), out = [];
  for (let m = g.from.slice(0, 7); m <= g.deadline.slice(0, 7) && out.length < 12; m = C.addDays(`${m}-01`, 32).slice(0, 7)) {
    const first = `${m}-01`, end = C.addDays(`${C.addDays(first, 32).slice(0, 7)}-01`, -1);
    out.push({ m, first, gain: end < g.from || first > d ? null : C.valueAt(g, C.minDate(end, d)) - C.valueAt(g, C.addDays(first, -1)), dir, now: m === d.slice(0, 7) });
  }
  return out;
}
const monthName = (m) => dayLabel(`${m}-01`).replace(/^\d+ /, '');
const signed = (v) => `${v > 0 ? '+' : ''}${short(Math.round(v * 100) / 100)}`;

// Bars b l3erd: [smiya, valeur 0..1, texte, plan?]
const hbars = (rows) => `<ul class="hbars">${rows.map(([l, v, t, c = '']) => `<li class="${c}"><span>${l}</span><b>${t}</b><i style="--p:${Math.max(0, Math.min(1, v))}"></i></li>`).join('')}</ul>`;
const rate = (g) => (v) => (g.type === 'result' ? `${signed(v)}${unit(g)}` : num(v));
// T7lil: score, coach, sor3a, tri9 chher b chher, actions, tafasil
function analysis(g, d) {
  const h = G.health(state, g, d), p = G.pace(g, d), r = rate(g), dir = g.type === 'result' ? Math.sign(g.target - g.start) : 1;
  const say = ([k, ...a]) => T[k](...(k === 'cFaster' || k === 'cStill' ? a.map(r) : a));
  const top = Math.max(p.need * dir, (p.now || 0) * dir) || 1;
  const cards = `<div class="cols"><section class="card"><h2>${T.scoreTitle}</h2>${h.score === null ? `<p class="muted">${T.scoreNew}</p>` : `<p class="score"><b>${h.score}</b><span>/100</span></p>${hbars(Object.entries(h.parts).map(([k, v]) => [T.scoreParts[k], v, pct(v)]))}`}</section>
    <section class="card"><h2>${T.gCoach}</h2><ul class="coach">${G.coach(state, g, d).map((x) => `<li>${iconSVG('sparkles')}<span>${esc(say(x))}</span></li>`).join('')}</ul></section></div>`;
  const pace = `<section class="card"><h2>${T.paceTitle}</h2><p class="muted">${T.paceSub}</p>${hbars([[T.paceNow, ((p.now || 0) * dir) / top, p.now === null ? T.tooEarly : r(p.now)], [T.paceNeed, (p.need * dir) / top, r(p.need), 'plan']])}</section>`;
  const list = G.road(g, d), val = (x) => (g.type === 'result' ? g.start + (g.target - g.start) * x : Math.round(C.planned(g) * x)), f = (x) => `${num(Math.round(val(x) * 10) / 10)}${unit(g)}`;
  const road = `<section class="card"><h2>${T.roadTitle}</h2><p class="muted">${T.roadSub}</p><div class="chart" id="c-road"></div>${table([T.month, T.plan, T.you], list.map((x) => [monthName(x.m), esc(f(x.plan)), x.you === null ? '-' : esc(f(x.you))]))}</section>`;
  return { cards, pace, road };
}
function facts(g, d, acts) {
  const total = C.totalDays(g), gone = Math.max(0, Math.min(1, C.diff(g.from, d) / total)), done = acts.reduce((n, a) => n + C.countDays(a, '0000', d), 0), last = C.lastEntry(g, d);
  const rows = [[T.dStart, farLabel(g.from)], [T.dEnd, farLabel(g.deadline)], [T.dTime, pct(gone)], [T.totalDone, num(done)], [T.bestStreak, T.daysN(G.bestDayStreak(only(acts)))], [T.focusTotal, T.duration(acts.reduce((n, a) => n + G.minutes(a), 0))]];
  if (g.type === 'result') rows.push([T.dUpdates, num((g.entries || []).length)], [T.dLast, last ? farLabel(last) : '-']);
  return `<section class="card"><h2>${T.detailsTitle}</h2><dl class="facts">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl></section>`;
}
function goalPage(d) {
  const g = goal(openId());
  if (!g) return `<header class="page"><h1>${T.goalsTitle(C.YEAR)}</h1><a class="btn" href="#goals">${T.back}</a></header>`;
  const st = C.status(g, d), result = g.type === 'result', kids = result ? C.childrenOf(state, g.id) : [], parent = goal(g.parent), f = fmtOf(g);
  const entries = [...(g.entries || [])].sort((a, b) => (a.d < b.d ? 1 : -1)), habits = kids.filter(C.isWeekly), repeat = kids.filter((a) => !C.isOnce(a));
  const tile = (v, l) => `<div class="tile"><b>${v}</b><span>${l}</span></div>`;
  const daysLeft = num(Math.max(0, C.diff(d, g.deadline))), plan = C.expectedAt(g, d), at = C.valueAt(g, d);
  const scale = `<p class="scale">${T.less}<i class="l0"></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i>${T.more}</p>`;
  const top = `<a class="link back" href="${parent ? `#goal/${parent.id}` : '#goals'}">← ${parent ? esc(parent.title) : T.back}</a>
  <header class="goal-top">${goalIcon(g)}<div><h1>${esc(g.title)}${lockMark(g)}${g.ess ? essMark() : ''}</h1><p class="muted">${g.pin ? `<span class="main-tag">${iconSVG('pin')}${T.mainGoal}</span>` : ''}${parent ? esc(T.forGoal(parent.title)) : esc(g.why || '')}</p></div></header>
  <section class="card where"><div><p class="big ${st.key}" aria-label="${pct(st.pct)}"><span>${Math.round(st.pct * 100)}</span><sup>%</sup></p>${chip(st)}</div>
    <div>${trace(st.pct, C.isOnce(g) ? 0 : plan, st.key)}${C.isOnce(g) ? '' : `<p class="muted mark-note"><i></i>${T.markNote}</p>`}
    ${st.key !== 'done' ? `<p class="need"><b>${T.fromNow}</b> ${esc(need(g, d))}.</p>` : ''}${forecastLine(g, d)}
    ${G.weekStreak(g, d) ? `<p class="run big-run">${iconSVG('flame')}${T.streakWeeks(G.weekStreak(g, d))}</p>` : ''}</div></section>`;
  const foot = `<div class="row end">${result ? `<button class="btn ghost" data-act="pin" data-id="${g.id}">${iconSVG('pin')}${g.pin ? T.unpin : T.pinIt}</button>` : ''}<button class="btn ghost" data-act="edit" data-id="${g.id}">${T.edit}</button><button class="btn danger" data-act="delete" data-id="${g.id}">${T.delGoal}</button></div>`;
  if (soon(g)) {
    return `<a class="link back" href="${parent ? `#goal/${parent.id}` : '#goals'}">← ${parent ? esc(parent.title) : T.back}</a>
    <header class="goal-top">${goalIcon(g)}<div><h1>${esc(g.title)}${lockMark(g)}</h1><p class="muted">${parent ? esc(T.forGoal(parent.title)) : esc(g.why || '')}</p></div></header>
    <section class="card"><p class="lead"><b>${T.startsOn(farLabel(startOf(g)))}</b> · ${T.inDays(C.diff(d, startOf(g)))}</p><p class="muted">${T.soonNote}</p></section>
    ${result ? `<section class="card"><h2>${T.actions}</h2>${kids.length ? `<ul class="tasks">${kids.map((a) => actionRow(a, d)).join('')}</ul>` : `<p class="muted">${T.noActions}</p>`}<button class="link" data-act="new" data-type="action" data-parent="${g.id}">+ ${T.addAction}</button></section>` : ''}${foot}`;
  }
  const an = C.isOnce(g) || C.isMonthly(g) ? null : analysis(g, d);
  const rhythm = `<div class="cols"><section class="card"><h2>${T.weekdayTitle}</h2><p class="muted">${T.weekdaySub}</p><div class="chart" id="c-gweekday"></div></section>
    <section class="card"><h2>${T.focusWeeks}</h2><p class="muted">${T.focusWeeksSub}</p>${(result ? habits : [g]).some((a) => G.minutes(a)) ? '<div class="chart" id="c-gfocus"></div>' : `<p class="none">${T.noFocus}</p>`}</section></div>`;
  if (!result) {
    return `${top}<div class="tiles">${tile(C.isWeekly(g) ? `${C.doneThisWeek(g, d)}/${g.perWeek}` : C.isDoneOn(g, d) ? '1/1' : '0/1', C.isOnce(g) ? T.once : C.isMonthly(g) ? T.monthTile : T.weekTile)}${tile(num(C.countDays(g, '0000', d)), T.totalDone)}${tile(T.duration(G.minutes(g)), T.focusTotal)}${tile(daysLeft, T.daysLeft)}</div>
    <section class="card"><ul class="tasks">${actionRow(g, d)}</ul></section>
    ${C.isMonthly(g) ? `<section class="card"><h2>${T.monthlyTitle}</h2><ul class="dues">${C.monthlyDues(g).map((x) => { const ok = C.isDoneOn(g, x); return `<li class="${ok ? 'on' : ''}">${iconSVG(ok ? 'check' : 'clock')}<span>${farLabel(x)}</span></li>`; }).join('')}</ul></section>` : ''}
    ${!an ? '' : `${an.cards}<section class="card"><h2>${T.chartGoal}</h2><p class="legend"><span><i class="k-line"></i>${T.you}</span><span><i class="k-exp"></i>${T.plan}</span></p><div class="chart" id="c-goal"></div></section>
    <div class="cols">${an.road}${an.pace}</div><div class="cols"><section class="card"><h2>${T.actionWeeks}</h2><p class="muted">${T.weeksSub}</p><div class="chart" id="c-gweeks"></div></section>
    <section class="card"><h2>${T.daysTitle}</h2><div class="chart" id="c-gdays"></div></section></div>${rhythm}`}${facts(g, d, [g])}${foot}`;
  }
  const gains = monthGains(g, d), big = (v) => `${num(Math.abs(v) >= 1000 ? Math.round(v) : v)}${g.unit ? `<small>${esc(g.unit)}</small>` : ''}`;
  return `${top}
  <div class="tiles">${tile(big(at), T.nowAt)}${tile(big(st.pct >= 1 ? 0 : Math.abs(g.target - at)), T.leftTo)}${tile(big(g.start + (g.target - g.start) * plan), T.planNow)}${tile(daysLeft, T.daysLeft)}</div>
  <section class="card"><div class="card-top"><div><h2>${T.chartGoal}</h2><p class="muted">${esc(T.chartGoalSub(f(g.target)))}</p></div><p class="legend"><span><i class="k-line"></i>${T.you}</span><span><i class="k-exp"></i>${T.plan}</span></p></div><div class="chart" id="c-goal"></div></section>
  ${an.cards}
  <div class="cols">
    <section class="card"><h2>${T.updateTitle}</h2><form id="entry"><label class="stack">${T.whereToday}<span class="row"><input inputmode="decimal" autocomplete="off" id="entry-v" value="${esc(entryDraft)}" placeholder="${num(at)}"><button class="btn">${T.save}</button></span></label></form>
      <div class="quick"><span class="s">${T.quickAdd}</span>${G.quickSteps(g).map((x) => `<button class="chip-btn" data-act="quick" data-id="${g.id}" data-v="${x}">${x > 0 ? '+' : ''}${num(x)}${esc(unit(g))}</button>`).join('')}</div>
      <h3>${T.milestones}</h3><ul class="miles">${G.milestones(g, d).map((m) => `<li class="${m.date ? 'on' : ''}"><b>${pct(m.pct)}</b><span>${m.date ? T.reachedOn(dayLabel(m.date)) : ''}</span></li>`).join('')}</ul>${g.reward ? `<p class="gift">${iconSVG('gift')}${esc(T.reward(g.reward))}</p>` : ''}</section>
    <section class="card"><h2>${T.actions}</h2>${kids.length ? `<ul class="tasks">${kids.map((a) => actionRow(a, d)).join('')}</ul>` : `<p class="muted">${T.noActions}</p>`}<button class="link" data-act="new" data-type="action" data-parent="${g.id}">+ ${T.addAction}</button></section>
  </div>
  <div class="cols">${an.road}${an.pace}</div>
  ${repeat.length ? `<section class="card"><h2>${T.eachAction}</h2><p class="muted">${T.eachActionSub}</p>${hbars(repeat.map((a) => { const n = C.doneCount(a, d), all = C.planned(a); return [esc(a.title), n / all, T.ofActions(n, all)]; }))}</section>` : ''}
  ${habits.length ? `<div class="cols"><section class="card"><h2>${T.actionsWeeks}</h2><p class="muted">${T.weeksSub}</p><div class="chart" id="c-gweeks"></div></section>
    <section class="card"><h2>${T.daysTitle}</h2><p class="muted">${T.daysSub}</p><div class="chart" id="c-gdays"></div>${scale}</section></div>${rhythm}` : `<section class="card"><h2>${T.actionsWeeks}</h2><p class="muted">${T.noHabits}</p><button class="link" data-act="new" data-type="action" data-parent="${g.id}">+ ${T.addAction}</button></section>`}
  ${entries.length ? `<div class="cols"><section class="card"><h2>${T.monthsTitle}</h2><p class="muted">${T.monthsSub}</p><div class="chart" id="c-gmonths"></div>${table([T.month, T.gainCol], gains.filter((x) => x.gain !== null).map((x) => [monthName(x.m), `${x.gain > 0 ? '+' : ''}${f(x.gain)}`]))}</section>
    <section class="card"><h2>${T.history}</h2><ul class="hist">${entries.slice(0, 8).map((e) => entryRow(g, e)).join('')}</ul>${entries.length > 8 ? `<details><summary>${T.numbers}</summary><ul class="hist">${entries.slice(8, 60).map((e) => entryRow(g, e)).join('')}</ul></details>` : ''}</section></div>` : ''}
  ${facts(g, d, habits)}${foot}`;
}
const entryRow = (g, e) => `<li><span>${dayLabel(e.d)}</span><b>${num(e.v)}${esc(unit(g))}</b><button class="link" data-act="del-entry" data-id="${g.id}" data-d="${e.d}">${T.del}</button></li>`;

function goalCharts(d) {
  const g = goal(openId());
  if (!g || soon(g)) return;
  const acts = (g.type === 'result' ? C.childrenOf(state, g.id) : [g]).filter(C.isWeekly), s = only(acts);
  const from = acts.reduce((a, x) => C.minDate(a, x.from), d);
  if (g.type === 'result') goalChart(g, d);
  else if ($('#c-goal')) { const all = C.planned(g); lineChart($('#c-goal'), { from: g.from, to: g.deadline, y0: 0, y1: all, pts: curve(g, d).map(([x]) => [x, Math.min(all, C.countDays(g, '0000', x))]), exp: [[g.from, 0], [g.deadline, all]], now: d, fmt: (v) => num(Math.round(v)), T, label: g.title }); }
  if ($('#c-road')) barChart($('#c-road'), { bars: G.road(g, d).map((x) => ({ label: monthName(x.m), done: x.you || 0, plan: x.plan || 0.001, size: x.plan, now: x.now, text: pct(x.plan), tip: `<b>${monthName(x.m)}</b><span>${T.plan}: ${pct(x.plan)}</span>${x.you === null ? '' : `<span>${T.you}: ${pct(x.you)}</span>`}` })), label: T.roadTitle, height: 240 });
  if ($('#c-gweekday')) weekdayChart($('#c-gweekday'), s);
  if ($('#c-gfocus')) {
    const mins = (a, b) => acts.reduce((n, x) => n + Object.entries(x.mins || {}).reduce((m, [k, v]) => m + (k >= a && k <= b ? v : 0), 0), 0);
    const bars = weekBars(d, from, (a, b) => ({ done: mins(a, b), plan: 1 })), max = Math.max(...bars.map((b) => b.done)) || 1;
    barChart($('#c-gfocus'), { bars: bars.map((b) => ({ ...b, plan: b.tip ? max : 0, text: b.done || '', tip: b.tip && `<b>${T.duration(b.done)}</b><span>${b.label}</span>` })), label: T.focusWeeks });
  }
  if ($('#c-gweeks')) barChart($('#c-gweeks'), { bars: weekBars(d, from, (w) => C.weekWork(s, w)), label: T.actionsWeeks });
  if ($('#c-gdays')) dayGrid($('#c-gdays'), { months: gridMonths(), start: from, now: d, count: (x) => C.actionsOn(s, x) * (acts.length === 1 ? 3 : 1), tipText: (n) => T.actionsN(acts.length === 1 ? n / 3 : n), label: T.daysTitle, T });
  if ($('#c-gmonths')) {
    const list = monthGains(g, d), max = Math.max(...list.map((x) => Math.max(0, (x.gain || 0) * x.dir))) || 1;
    barChart($('#c-gmonths'), { bars: list.map((x) => ({ label: monthName(x.m), done: Math.max(0, (x.gain || 0) * x.dir), plan: x.gain === null ? 0 : max, now: x.now, text: x.gain === null ? '' : signed(x.gain), tip: x.gain === null ? '' : `<b>${signed(x.gain)}${esc(unit(g))}</b><span>${monthName(x.m)}</span>` })), label: T.monthsTitle });
  }
}

// Date b l3am ila machi 2027
const farLabel = (x) => dayLabel(x) + (x.startsWith(String(C.YEAR)) ? '' : ` ${x.slice(0, 4)}`);
function forecastLine(g, d) {
  const f = G.forecast(g, d);
  return f ? `<p class="why">${f.onTime ? T.forecastOk(farLabel(f.at)) : T.forecastLate(pct(f.end), farLabel(g.deadline))}</p>` : '';
}

/* ---------- Focus ---------- */
const FOCUS = 'trackili.focus';
let focus = null;
try { focus = JSON.parse(localStorage.getItem(FOCUS)); } catch { /* */ }
const focusLeft = () => (focus.end ? Math.max(0, focus.end - Date.now()) : focus.left);
const clockText = (t) => { const x = Math.ceil(t / 1000); return `${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}`; };
function keepFocus(f) {
  focus = f;
  setTimeout(planNative);
  if (f) localStorage.setItem(FOCUS, JSON.stringify(f)); else localStorage.removeItem(FOCUS);
  focusTick();
}
function focusSheet(id) {
  const g = goal(id), run = focus?.id === id;
  if (!g) return '';
  return `${sheetTop(T.focus)}<h2>${esc(g.title)}</h2><p class="muted">${T.focusSub}</p>
    ${run ? `<div class="ring"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="54"/><circle id="f-ring" cx="60" cy="60" r="54" pathLength="100"/></svg><b id="f-time" role="timer"></b></div>
      <div class="row center"><button class="btn" data-act="focus-toggle">${focus.end ? T.focusPause : T.focusResume}</button><button class="btn ghost" data-act="focus-stop">${T.focusStop}</button></div>`
    : `<div class="freq lengths">${[10, 15, 25, 45, 60, 90].map((n) => `<label><input type="radio" name="mins" value="${n}" ${n === 25 ? 'checked' : ''}><span>${T.focusMin(n)}</span></label>`).join('')}</div><button class="btn wide once" data-act="focus-start" data-id="${id}">${T.focusStart}</button>`}`;
}
function endFocus(full) {
  const f = focus, g = goal(f.id), d = today(), n = full ? f.mins : Math.floor((f.mins * 60000 - focusLeft()) / 60000);
  const open = sheet?.focus && $('#dlg').open;
  keepFocus(null);
  if (open) $('#dlg').close();
  if (!g || n < 1) return;
  g.mins = { ...g.mins, [d]: (g.mins?.[d] || 0) + n };
  if (full && !C.isDoneOn(g, d)) g.days = { ...g.days, [d]: 1 };
  touch(g);
  toast(full ? T.focusDone : T.focusSaved(n));
  save();
  if (full) {
    navigator.vibrate?.([200, 100, 200]);
    if (document.hidden && 'Notification' in window && Notification.permission === 'granted') navigator.serviceWorker?.ready.then((r) => r.showNotification(`⏱️ ${T.focusDone}`, { body: shownName(g.id), icon: '/icons/icon-192.png', badge: '/icons/badge.png' }));
  }
}
function focusTick() {
  const pill = $('#pill');
  clearTimeout(focusTick.t);
  if (focus && !goal(focus.id)) { focus = null; localStorage.removeItem(FOCUS); }
  pill.hidden = !focus;
  if (!focus) return;
  const left = focusLeft();
  if (focus.end && left <= 0) { endFocus(true); return; }
  pill.innerHTML = `${iconSVG(focus.end ? 'timer' : 'pause')}<b>${clockText(left)}</b><span>${esc(goal(focus.id).title)}</span>`;
  if ($('#f-time')) { $('#f-time').textContent = clockText(left); $('#f-ring').style.strokeDashoffset = 100 - (left / (focus.mins * 60000)) * 100; }
  if (focus.end) focusTick.t = setTimeout(focusTick, 500);
}

const actionInput = (title = '', f = 3, time = '') => `<li><input name="a-title" maxlength="80" value="${esc(title)}" placeholder="${T.fActionEx}" aria-label="${T.action}"><select name="a-freq" aria-label="${T.fFreq}">${[1, 2, 3, 4, 5, 6, 7, 'm', 0].map((n) => `<option value="${n}" ${n === f ? 'selected' : ''}>${n === 'm' ? T.monthly : T.freq(n)}</option>`).join('')}</select><input type="time" name="a-time" value="${time}" aria-label="${T.fTime}"><button type="button" class="x" data-act="row-del" aria-label="${T.remove}">✕</button></li>`;

const RELS = [0, 15, 30, 45, 60, 90, 120, 150, 180, 240, 300, 360, 420, 480, 540, 600, 660, 720, 780, 840, 900];
function formSheet({ g = {}, type, parent, idea }) {
  const t = g.type || type, res = C.live(state).filter((x) => x.type === 'result'), par = g.parent || parent || '', on = goal(parent);
  const last = g.deadline || (on && on.deadline > today() ? on.deadline : C.YEAR_END);
  const label = g.id ? T.editTitle : t === 'result' ? T.newGoal : on ? esc(T.actionFor(on.title)) : T.addAction;
  const first = g.from || C.maxDate(on?.from || today(), today()), monthly = g.type === 'action' && C.isMonthly(g), rel = g.rel !== undefined;
  const when = `<div class="two"><label class="stack">${T.fFrom}<input type="date" name="from" required ${g.id ? '' : `min="${today()}"`} value="${first}"></label><label class="stack">${T.fWhen}<input type="date" name="deadline" required min="${C.addDays(first, 1)}" value="${last}"></label><small>${T.fFromHelp}</small></div>`;
  const priv = `<label class="switch"><input type="checkbox" name="priv" ${g.priv ? 'checked' : ''}><span>${T.privTitle}<small>${T.privSub}</small></span></label>`;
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
    ${g.id ? '' : `<fieldset class="acts"><legend>${T.fActions}</legend><p class="muted">${T.fActionsHelp}</p><ul id="a-list">${idea ? idea.map((a) => actionInput(...a)).join('') : actionInput()}</ul><button type="button" class="link" data-act="row-add">+ ${T.fAnother}</button></fieldset>`}
    <details class="more" ${g.id && (g.why || g.reward || g.area) ? 'open' : ''}><summary>${T.moreOptions}</summary><div class="more-in">
      <label class="stack">${T.fWhy}<input name="why" maxlength="120" value="${esc(g.why)}"><small>${T.fWhyHelp}</small></label>
      <label class="stack">${T.fReward}<input name="reward" maxlength="80" value="${esc(g.reward)}"><small>${T.fRewardHelp}</small></label>
      <label class="stack">${T.fArea}<select name="area"><option value="">${T.areaNone}</option>${Object.keys(G.AREAS).map((a) => `<option value="${a}" ${a === g.area ? 'selected' : ''}>${T.areas[a]}</option>`).join('')}</select><small>${T.fAreaHelp}</small></label></div></details>
    ${priv}
    <p class="err" role="alert"></p><button class="btn wide">${g.id ? T.save : T.create}</button></form>`;
  }
  return `${sheetTop(label)}<form id="goal-form" data-id="${g.id || ''}" data-type="action" novalidate>
    <label class="stack">${T.fAction}<input name="title" maxlength="80" value="${esc(g.title)}" placeholder="${T.fActionEx}"><small>${T.fActionHelp}</small></label>
    <fieldset><legend>${T.fFreq}</legend><div class="freq">${[1, 2, 3, 4, 5, 6, 7, 'm', 0].map((n) => `<label><input type="radio" name="perWeek" value="${n}" ${n === (monthly ? 'm' : g.perWeek ?? 3) ? 'checked' : ''}><span>${n === 'm' ? T.monthly : n || T.once}</span></label>`).join('')}</div><small>${T.fFreqHelp}</small></fieldset>
    <label class="stack" data-month ${monthly ? '' : 'hidden'}>${T.fDom}<input inputmode="numeric" autocomplete="off" maxlength="2" name="dom" value="${g.dom || Number(first.slice(8))}"><small>${T.fDomHelp}</small></label>
    <fieldset data-days ${monthly ? 'hidden' : ''}><legend>${T.fDays}</legend><div class="freq days-in">${[1, 2, 3, 4, 5, 6, 0].map((w, i) => `<label><input type="checkbox" name="wd" value="${w}" ${g.wd?.includes(w) ? 'checked' : ''}><span>${T.week[i]}</span></label>`).join('')}</div><small>${T.fDaysHelp}</small></fieldset>
    <fieldset><legend>${T.fMode}</legend><div class="freq modes">${[['fixed', T.modeFixed], ['rel', T.modeRel]].map(([k, l]) => `<label><input type="radio" name="mode" value="${k}" ${rel === (k === 'rel') ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div><small data-rel ${rel ? '' : 'hidden'}>${C.wakeAt(state, today()) === null ? T.relNoPlan : T.relHelp(C.hhmm(C.wakeAt(state, today())))}</small></fieldset>
    <div class="two"><label class="stack" data-fixed ${rel ? 'hidden' : ''}>${T.fTime}<input type="time" name="time" value="${esc(g.time)}"></label><label class="stack" data-rel ${rel ? '' : 'hidden'}>${T.fRel}<select name="rel">${[...new Set([...RELS, g.rel ?? 60])].sort((a, b) => a - b).map((n) => `<option value="${n}" ${n === (g.rel ?? 60) ? 'selected' : ''}>${n ? T.lasts(n) : T.atWake}</option>`).join('')}</select></label><label class="stack">${T.fDur}<input inputmode="numeric" autocomplete="off" maxlength="3" name="dur" value="${g.dur || ''}" placeholder="45"></label><small>${T.fTimeHelp}</small></div>
    <label class="switch"><input type="checkbox" name="remind" ${g.remind === false ? '' : 'checked'}><span>${T.fRemind}<small>${T.fRemindHelp}</small></span></label>
    ${on ? `<input type="hidden" name="parent" value="${on.id}">` : `<label class="stack">${T.fParent}<select name="parent"><option value="">${T.fNoParent}</option>${res.map((r) => `<option value="${r.id}" ${r.id === par ? 'selected' : ''}>${esc(r.title)}</option>`).join('')}</select></label>${priv}`}
    ${when}
    <p class="err" role="alert"></p><button class="btn wide">${g.id ? T.save : T.createAction}</button></form>`;
}
// Khtar 7ta l 3 actions mohimmin
function essSheet() {
  const list = C.live(state).filter((g) => g.type === 'action');
  return `${sheetTop(T.minBtn)}<form id="ess-form"><h2>${T.essTitle}</h2><p class="muted">${T.essSub}</p><ul class="ess-list">${list.map((g) => `<li><label><input type="checkbox" name="ess" value="${g.id}" ${g.ess ? 'checked' : ''}><span><b>${esc(g.title)}</b>${goal(g.parent) ? `<small>${esc(goal(g.parent).title)}</small>` : ''}</span></label></li>`).join('')}</ul><button class="btn wide">${T.save}</button></form>`;
}
function limitEss() {
  const all = $$('#ess-form [name=ess]'), full = all.filter((x) => x.checked).length >= C.MAX_ESS;
  all.forEach((x) => { x.disabled = full && !x.checked; });
}
// Goal b actions: nmes7ouhom m3ah wla nkhelliwhom?
function delSheet(id) {
  const g = goal(id), n = C.childrenOf(state, id).length;
  return `${sheetTop(T.delGoal)}<h2>${esc(g.title)}</h2><p class="lead">${T.delAsk(n)}</p><div class="del-row"><button class="btn wide" data-act="delete-go" data-id="${id}" data-kids="1">${T.delAll(n)}</button><button class="btn ghost wide" data-act="delete-go" data-id="${id}">${T.delKeep(n)}</button><button class="link" data-act="close">${T.cancel}</button></div>`;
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
  const dlg = $('#dlg');
  if (!sheet) return;
  if (sheet.focus) { dlg.innerHTML = focusSheet(sheet.focus); focusTick(); return; }
  if (sheet.ess) { dlg.innerHTML = essSheet(); limitEss(); return; }
  if (sheet.del) { dlg.innerHTML = delSheet(sheet.del); return; }
  dlg.innerHTML = formSheet(sheet);
  sayNumbers();
}
function weekdayChart(el = $('#c-weekday'), s = state) {
  const n = G.byWeekday(s), max = Math.max(1, ...n);
  if (el) barChart(el, { bars: n.map((v, i) => ({ label: T.week[i], done: v, plan: max, text: v, now: v === max, tip: `<b>${T.weekdayBest(T.week[i], v)}</b>` })), label: T.weekdayTitle, height: 200, every: 1 });
}
function goalChart(g, d) {
  const pts = [[g.from, g.start], ...[...(g.entries || [])].filter((e) => e.d >= g.from).sort((a, b) => (a.d < b.d ? -1 : 1)).map((e) => [e.d, e.v])];
  const vals = [...pts.map((p) => p[1]), g.start, g.target], end = C.maxDate(g.deadline, pts.at(-1)[0]);
  lineChart($('#c-goal'), { from: g.from, to: end, y0: Math.min(...vals), y1: Math.max(...vals), pts, exp: [[g.from, g.start], [g.deadline, g.target]], now: d, fill: g.target > g.start, fmt: (v, axis) => (axis ? short(v) : num(v) + unit(g)), T, label: g.title, height: 280 });
}

/* ---------- Rendu ---------- */
const ROUTES = { goals: 'goals', progress: 'progress', sunday: 'sunday', dimanche: 'sunday', settings: 'settings', reglages: 'settings', day: 'dashboard', users: 'users' };
const openId = () => (location.hash.startsWith('#goal/') ? location.hash.slice(6) : '');
const route = () => { const r = openId() ? 'goal' : ROUTES[location.hash.slice(1)] || 'dashboard'; return r === 'users' && !isAdmin() ? 'dashboard' : r; };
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
  if (offerUndo.go) { $('#undo span').textContent = T.tDeleted; $('#undo button').textContent = T.undo; }
  if (loginOpen && $('#login').dataset.lang !== T.htmlLang) { $('#login').dataset.lang = T.htmlLang; drawLogin(); }
  const r = route(), d = today(), view = $('#view');
  if (r !== 'sunday') summary = null;
  $('#hero').hidden = r !== 'dashboard';
  $('[data-nav=users]').hidden = !isAdmin();
  $$('[data-nav]').forEach((a) => (a.dataset.nav === (r === 'goal' ? 'goals' : r) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  const rw = C.reviewWeek(state, d);
  $('.badge').hidden = rw.reviewed || rw.early || !C.live(state).length;
  if (r === 'dashboard') $('#hero-text').innerHTML = heroText(d);
  drawDay();
  // Page dyal goal katakhod loun dyalo, 7ta l charts
  const shown = r === 'goal' && goal(openId());
  view.classList.toggle('tinted', !!shown);
  if (shown) view.style.setProperty('--c', G.colorOf(shown.type === 'action' ? goal(shown.parent) : shown)); else view.style.removeProperty('--c');
  view.innerHTML = { dashboard, goals: goalsView, goal: goalPage, progress: progressView, sunday: reviewView, settings: settingsView, users: usersView }[r](d);
  if (r === 'dashboard') dashboardCharts(d);
  if (r === 'progress') weekdayChart();
  if (r === 'goal') goalCharts(d);
  if (r === 'settings') { const t = C.addDays(d, 1), m = C.morningMessage(state, t); $('.preview').textContent = `${m.title}\n${m.body}`; }
  const place = r + openId();
  if (place !== shownRoute) {
    shownRoute = place;
    if (r === 'users') loadPeople();
    entryDraft = '';
    if ($('#entry-v')) $('#entry-v').value = '';
    scrollTo(0, 0);
    view.classList.remove('enter');
    void view.offsetWidth;
    view.classList.add('enter');
  }
  scene?.setLevel(C.startedGoals(state, d).length ? C.overall(state, d).pct : 1);
}

/* ---------- Actions ---------- */
const setMin = (on) => { state.settings = { ...state.settings, minDay: on ? today() : null, u: Date.now() }; save(); };
const acts = {
  open: (b) => { location.hash = `goal/${b.dataset.id}`; },
  close: () => $('#dlg').close(),
  new: (b) => openSheet({ type: b.dataset.type, parent: b.dataset.parent }),
  idea: (b) => { const [title, u, start, target, icon, area, list] = T.ideas[b.dataset.i]; openSheet({ g: { type: 'result', title, unit: u, start, target, icon, area }, idea: list }); },
  lang: (b) => {
    state.settings = { ...state.settings, lang: b.dataset.lang, u: Date.now() };
    const at = b.closest('#langs') ? '#langs' : b.closest('#login') ? '#login' : '#view';
    save();
    $(`${at} [data-lang="${b.dataset.lang}"]`)?.focus({ preventScroll: true });
  },
  'login-tab': (b) => {
    const v = Object.fromEntries(new FormData($('#login-form')));
    loginTab = b.dataset.tab;
    drawLogin();
    $('#login [name=user]').value = v.user || '';
    $('#login [name=name], #login [name=user]').focus();
  },
  'users-load': async () => { await loadPeople(); if (!peopleErr) toast(T.tUpdated); },
  'login-open': () => { loginOpen = true; drawLogin(); $('#login [name=user]').focus(); },
  logout: async () => {
    // Ma nms7ou walo mn had l'appareil 7ta nt2ekkdou anno msejjel online
    if (!(await sync())) { toast(T.eLogout); return; }
    if (localStorage.getItem(PUSH) === '1') await acts['push-off']();
    [KEY, CODE, AUTH, USER, PUSH, FOCUS].forEach((k) => localStorage.removeItem(k));
    location.hash = '';
    location.reload();
  },
  area: (b) => { area = b.dataset.area; render(); $(`[data-act=area][data-area="${area}"]`)?.focus({ preventScroll: true }); },
  pin: (b) => {
    const g = goal(b.dataset.id), on = !g.pin;
    for (const x of C.live(state)) if (x.pin) { x.pin = false; touch(x); }
    g.pin = on; touch(g); save(); toast(T.tSaved);
  },
  quick: (b) => { const g = goal(b.dataset.id), d = today(); setEntry(g, d, Math.round((C.valueAt(g, d) + Number(b.dataset.v)) * 100) / 100); scene?.pulse(); toast(T.tSaved); save(); },
  'focus-new': (b) => openSheet({ focus: focus ? focus.id : b.dataset.id }),
  'focus-open': () => openSheet({ focus: focus.id }),
  'focus-start': (b) => { const mins = Number($('#dlg [name=mins]:checked').value); keepFocus({ id: b.dataset.id, mins, end: Date.now() + mins * 60000 }); drawSheet(); },
  'focus-toggle': () => { const left = focusLeft(); keepFocus({ ...focus, end: focus.end ? 0 : Date.now() + left, left }); drawSheet(); },
  'focus-stop': () => endFocus(false),
  'row-add': () => { $('#a-list').insertAdjacentHTML('beforeend', actionInput()); $('#a-list li:last-child input').focus(); },
  'row-del': (b) => { const li = b.closest('li'); if ($$('#a-list li').length > 1) li.remove(); else $$('input', li).forEach((i) => { i.value = ''; }); },
  edit: (b) => openSheet({ g: goal(b.dataset.id) }),
  tick: (b) => {
    const g = goal(b.dataset.id), day = b.dataset.d;
    if (!g) return;
    const on = C.toggle(g, day);
    touch(g);
    if (on) { scene?.pulse(); navigator.vibrate?.(18); }
    save();
    // l focus kayb9a f nefs lbouton mn b3d rendu
    $(`${sheet && $('#dlg').open ? '#dlg' : 'main'} [data-act=tick][data-id="${g.id}"][data-d="${day}"]`)?.focus({ preventScroll: true });
  },
  'del-entry': (b) => { const g = goal(b.dataset.id); g.entries = g.entries.filter((e) => e.d !== b.dataset.d); touch(g); save(); },
  delete: (b) => { const g = goal(b.dataset.id); if (g.type === 'result' && C.childrenOf(state, g.id).length) openSheet({ del: g.id }); else removeGoal(g); },
  'delete-go': (b) => { $('#dlg').close(); removeGoal(goal(b.dataset.id), !!b.dataset.kids); },
  undo: () => offerUndo.go?.(),
  'min-day': () => {
    if (!C.essentials(state).length) { openSheet({ ess: true, start: true }); return; }
    setMin(!C.minDayOn(state, today()));
    $('[data-act=min-day]')?.focus({ preventScroll: true });
  },
  'ess-open': () => openSheet({ ess: true }),
  'wake-off': () => { state.settings = { ...state.settings, wake: null, u: Date.now() }; save(); toast(T.tSaved); },
  copy: async () => { try { await navigator.clipboard.writeText(code); toast(T.tCopied); } catch { getSelection().selectAllChildren($('#code')); toast(T.tCopyHand); } },
  export: () => {
    if (native) { native.save(`trackili-${today()}.json`, JSON.stringify(state, null, 1)); return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 1)], { type: 'application/json' }));
    a.download = `trackili-${today()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  },
  install: async () => { installEvt?.prompt(); await installEvt?.userChoice; installEvt = null; render(); },
  'push-on': pushOn,
  'push-off': async () => {
    if (native) { localStorage.removeItem(PUSH); planNative(); render(); toast(T.tNotifOff); return; }
    const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
    if (sub) { await api('push', { method: 'POST', body: JSON.stringify({ action: 'unsubscribe', sub }) }).catch(() => {}); await sub.unsubscribe(); }
    localStorage.removeItem(PUSH);
    render();
    toast(T.tNotifOff);
  },
  'push-test': async () => {
    if (native) { const m = C.morningMessage(state, today()); native.show(m.title, m.body); toast(T.tSent); return; }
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
  if (native) {
    const ok = await new Promise((done) => { window.onAppPermission = done; native.ask(); });
    if (!ok) { toast(T.tBlockedApp); return; }
    localStorage.setItem(PUSH, '1');
    planNative(); render();
    toast(T.tEvery(`${String(state.settings.hour).padStart(2, '0')}:00`));
    return;
  }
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
  if (native) return;
  if (localStorage.getItem(PUSH) !== '1' || !('serviceWorker' in navigator)) return;
  const sub = await (await navigator.serviceWorker.ready).pushManager?.getSubscription();
  if (sub) await sendSub(sub).catch(() => {});
}

const freqFrom = (x, from) => (x === 'm' ? { perWeek: 0, freq: 'month', dom: Number(from.slice(8)) } : { perWeek: Number(x), freq: Number(x) ? 'week' : 'once' });
function submitGoal(f) {
  const v = Object.fromEntries(new FormData(f)), err = $('.err', f), title = v.title.trim();
  if (!title) { err.textContent = T.eTitle; return; }
  const old = goal(f.dataset.id);
  const g = old || { id: crypto.randomUUID(), type: f.dataset.type, from: today(), ...(f.dataset.type === 'result' ? { entries: [] } : { days: {} }) };
  const from = v.from || g.from;
  if (!v.deadline || v.deadline <= from) { err.textContent = T.eDate; return; }
  const next = { title, deadline: v.deadline, from };
  if (g.type === 'result') {
    next.why = v.why.trim(); next.icon = v.icon; next.reward = v.reward.trim(); next.area = v.area; next.start = parseNum(v.start || '0'); next.target = parseNum(v.target); next.unit = v.unit.trim();
    if (next.start === null || next.target === null) { err.textContent = T.eNum; return; }
    if (next.start === next.target) { err.textContent = T.eSame; return; }
  } else {
    const wd = new FormData(f).getAll('wd').map(Number), dur = v.dur.trim() ? parseNum(v.dur) : 0;
    if (dur === null || dur < 0 || dur > 720 || (v.dur.trim() && !Number.isInteger(dur))) { err.textContent = T.eDur; return; }
    next.parent = v.parent || null;
    const month = v.perWeek === 'm', dom = month ? parseNum(v.dom) : null;
    if (month && !(Number.isInteger(dom) && dom >= 1 && dom <= 31)) { err.textContent = T.eDom; return; }
    next.perWeek = month ? 0 : wd.length || Number(v.perWeek);
    next.freq = month ? 'month' : next.perWeek ? 'week' : 'once';
    // Les champs li khawyin kaytmes7ou, bach l actions l9dam yb9aw kifma kanou
    const rel = v.mode === 'rel';
    const extra = { dom, wd: wd.length && !month ? wd : null, rel: rel ? Number(v.rel) : null, time: rel || C.toMin(v.time) === null ? null : v.time, dur: dur || null, remind: v.remind ? null : false };
    for (const [k, x] of Object.entries(extra)) if (x === null) delete g[k]; else next[k] = x;
  }
  if ('priv' in f.elements) { if (v.priv) next.priv = true; else delete g.priv; }
  Object.assign(g, next);
  touch(g);
  // Goal t2ekhher: l actions dyalo li mazal ma bdaw kaytb3ouh
  if (old && g.type === 'result') for (const k of C.childrenOf(state, g.id)) if (k.from < g.from && k.deadline > g.from && !Object.keys(k.days || {}).length) { k.from = g.from; touch(k); }
  if (!old) state.goals.push(g);
  $$('#a-list li', f).forEach((li, i) => {
    const t = $('input', li).value.trim(), time = $('[name=a-time]', li).value;
    if (t) state.goals.push({ id: crypto.randomUUID(), type: 'action', from: g.from, days: {}, title: t, ...freqFrom($('select', li).value, g.from), parent: g.id, deadline: g.deadline, ...(C.toMin(time) === null ? {} : { time }), u: Date.now() + i });
  });
  scene?.pulse();
  $('#dlg').close();
  location.hash = `goal/${g.type === 'action' && !old && g.parent ? g.parent : g.id}`;
  save();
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
  if (f.id === 'login-form') submitLogin(f);
  if (f.id === 'name-form') { state.settings = { ...state.settings, name: $('#name').value.trim(), u: Date.now() }; save(); toast(T.tSaved); }
  if (f.id === 'pass-form') callLogin({ user: account(), ...Object.fromEntries(new FormData(f)) }).then((r) => { if (r.error) $('.err', f).textContent = loginError(r.error); else { f.reset(); $('.err', f).textContent = ''; toast(T.tPass); } });
  if (f.id === 'review') submitReview(f);
  if (f.id === 'wake-form') {
    const v = Object.fromEntries(new FormData(f));
    if (C.toMin(v.from) === null || C.toMin(v.to) === null) { $('.err', f).textContent = T.eWake; return; }
    state.settings = { ...state.settings, wake: C.newWake(v.from, v.to, Number(v.step), today()), u: Date.now() };
    save();
    toast(T.tSaved);
  }
  if (f.id === 'ess-form') {
    const on = new FormData(f).getAll('ess').slice(0, C.MAX_ESS), start = sheet?.start && on.length;
    for (const g of C.live(state)) if (g.type === 'action' && !!g.ess !== on.includes(g.id)) { g.ess = on.includes(g.id); touch(g); }
    $('#dlg').close();
    if (start) setMin(true); else save();
    toast(T.tSaved);
  }
  if (f.id === 'entry') {
    const v = parseNum($('#entry-v').value), g = goal(openId());
    if (v === null) { toast(T.eNumber); return; }
    setEntry(g, today(), v);
    entryDraft = '';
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
  if (e.target.id === 'entry-v') entryDraft = e.target.value;
  if (e.target.id === 'note') draftNote = e.target.value;
});
function formMode(f) {
  const month = f.elements.perWeek.value === 'm', rel = f.elements.mode.value === 'rel';
  $('[data-month]', f).hidden = !month; $('[data-days]', f).hidden = month; $('[data-fixed]', f).hidden = rel;
  $$('[data-rel]', f).forEach((x) => { x.hidden = !rel; });
}
document.addEventListener('change', async (e) => {
  // Ayam m7eddin w "ch7al mn nhar" kaymchiw m3a ba3dhom
  const gf = e.target.closest('#goal-form');
  if (e.target.name === 'ess') limitEss();
  if (gf && ['perWeek', 'wd', 'mode'].includes(e.target.name)) setTimeout(() => formMode(gf));
  if (gf && e.target.name === 'wd') { const n = $$('[name=wd]:checked', gf).length; if (n) $(`[name=perWeek][value="${n}"]`, gf).checked = true; }
  if (gf && e.target.name === 'perWeek') $$('[name=wd]', gf).forEach((x) => { x.checked = false; });
  if (['quiet', 'q-from', 'q-to'].includes(e.target.id)) {
    const from = $('#q-from').value, to = $('#q-to').value;
    state.settings = { ...state.settings, quiet: $('#quiet').checked && from && to ? { from, to } : null, u: Date.now() };
    save();
    $(`#${e.target.id}`)?.focus({ preventScroll: true });
  }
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
addEventListener('hashchange', () => { render(); if (location.hash === '#day') scrollTo(0, 0); });
setInterval(() => { if (!document.hidden) drawDay(); }, 20000);
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; if (route() === 'settings') render(); });
let rz, lastW = innerWidth;
addEventListener('resize', () => { if (innerWidth === lastW) return; lastW = innerWidth; clearTimeout(rz); rz = setTimeout(() => { if (route() === 'dashboard') dashboardCharts(today()); if (route() === 'progress') weekdayChart(); if (route() === 'goal') goalCharts(today()); }, 150); });
let day = today();
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (save.t) { clearTimeout(save.t); save.t = 0; sync(); } return; } if (day !== today()) { day = today(); render(); } drawDay(); refreshSub(); sync(); });

$('.brand .mark').innerHTML = markSVG();
render();
won = G.game(state, today());
focusTick();
if (!logged()) { loginOpen = true; drawLogin(); }
sync();
refreshSub();
import('./scene.js').then((m) => { scene = m.initScene($('#scene')); render(); })
  .catch((e) => { console.warn('3D ma khdamch', e); $('.hero-3d').innerHTML = markSVG(); });
if (native) {
  // Bouton "retour" dyal téléphone: lwel kaysedd l fenêtre li me7loula
  window.appBack = () => { const d = $('#dlg'); if (!d.open) return false; d.close(); return true; };
  planNative();
  native.ready();
} else if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js');
