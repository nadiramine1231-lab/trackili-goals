// Charts SVG bla librairie. T = les textes dyal la langue li mkhtara.
import { diff, addDays, minDate, weekday, YEAR } from './core.js';
import { dayLabel } from './i18n.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const monthOf = (d, T) => T.months[Number(d.slice(5, 7)) - 1];

function frame(el, svg, W, H, label) {
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(label)}">${svg}</svg><div class="tip" hidden></div>`;
  return { svg: el.querySelector('svg'), tip: el.querySelector('.tip') };
}
function showTip(tip, html, x, y, W) {
  tip.innerHTML = html;
  tip.hidden = false;
  const w = tip.offsetWidth, h = tip.offsetHeight, above = y - h - 14;
  tip.style.transform = `translate(${Math.max(0, Math.min(W - w, x - w / 2))}px, ${above >= 0 ? above : y + 18}px)`;
}

// pts: [[date, valeur]] (nta), exp: nefs l forme (l plan)
export function lineChart(el, { from, to, y0, y1, pts, exp, fmt, label, T, now, fill = true, height = 260 }) {
  const W = Math.max(260, el.clientWidth), H = height, L = 48, R = 16, top = 26, B = 30;
  const span = Math.max(1, diff(from, to));
  const x = (d) => L + (diff(from, d) / span) * (W - L - R);
  const y = (v) => H - B - ((v - y0) / (y1 - y0)) * (H - top - B);
  const expAt = (d) => {
    const k = Math.max(1, exp.findIndex((e) => e[0] >= d)), [a, b] = [exp[k - 1], exp[k]];
    return a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, diff(a[0], d) / Math.max(1, diff(a[0], b[0]))));
  };
  let s = `<defs><linearGradient id="fill-${el.id}" x1="0" y1="0" x2="0" y2="1"><stop class="fill-stop" offset="0" stop-opacity=".34"/><stop class="fill-stop" offset="1" stop-opacity="0"/></linearGradient></defs>`;
  for (let i = 0; i <= 4; i++) {
    const v = y0 + ((y1 - y0) * i) / 4;
    s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${L - 10}" y="${y(v) + 4}" text-anchor="end">${esc(fmt(v, true))}</text>`;
  }
  const firsts = [];
  for (let d = from; d <= to; d = addDays(d, 1)) if (d.endsWith('-01')) firsts.push(d);
  const step = Math.ceil(firsts.length / Math.max(2, Math.floor((W - L - R) / 48)));
  firsts.forEach((d, i) => { if (i % step === 0) s += `<text x="${x(d)}" y="${H - 8}" text-anchor="${x(d) > W - 34 ? 'end' : 'start'}">${monthOf(d, T)}</text>`; });

  const [ld, lv] = pts.at(-1), nx = x(minDate(now, to));
  s += `<line class="now-line" x1="${nx}" x2="${nx}" y1="${top - 6}" y2="${H - B}"/><text class="now-text" x="${Math.max(L + 20, Math.min(W - 40, nx))}" y="12" text-anchor="middle">${esc(T.todayMark)}</text>`;
  s += `<polyline class="exp-line" points="${exp.map(([d, v]) => `${x(d)},${y(v)}`).join(' ')}"/>`;
  const line = pts.map(([d, v]) => `${x(d).toFixed(1)},${y(v).toFixed(1)}`);
  if (pts.length > 1) {
    if (fill) s += `<polygon fill="url(#fill-${el.id})" points="${x(pts[0][0])},${H - B} ${line.join(' ')} ${x(ld)},${H - B}"/>`;
    s += `<polyline class="line" points="${line.join(' ')}"/>`;
  }
  s += `<circle class="dot" cx="${x(ld)}" cy="${y(lv)}" r="6"/>`;
  s += `<g class="cross" hidden><line y1="${top}" y2="${H - B}"/><circle class="exp-dot" r="4"/><circle class="dot" r="6"/></g><rect x="${L}" y="0" width="${W - L - R}" height="${H - B}" fill="transparent" class="hit"/>`;
  const { svg, tip } = frame(el, s, W, H, label);
  const cross = svg.querySelector('.cross'), set = (q, a) => { for (const k in a) cross.querySelector(q).setAttribute(k, a[k]); };
  const show = (e) => {
    const mx = ((e.clientX - svg.getBoundingClientRect().left) / svg.clientWidth) * W;
    const [d, v] = pts.reduce((a, b) => (Math.abs(x(b[0]) - mx) < Math.abs(x(a[0]) - mx) ? b : a)), pv = expAt(d);
    cross.removeAttribute('hidden');
    set('line', { x1: x(d), x2: x(d) });
    set('.dot', { cx: x(d), cy: y(v) });
    set('.exp-dot', { cx: x(d), cy: y(pv) });
    showTip(tip, `<span>${dayLabel(d, T)}</span><b><i class="k-line"></i>${esc(T.you)}: ${esc(fmt(v))}</b><span><i class="k-exp"></i>${esc(T.plan)}: ${esc(fmt(pv))}</span>`, x(d), Math.min(y(v), y(pv)), W);
  };
  svg.addEventListener('pointermove', show);
  svg.addEventListener('pointerdown', show);
  svg.addEventListener('pointerleave', () => { cross.setAttribute('hidden', ''); tip.hidden = true; });
}

// bars: [{label, done, plan, now, tip, text}]. Kola bar: l khlfiya hiya l plan, l 3amer howa li tdar.
export function barChart(el, { bars, label, every = 0, height = 220 }) {
  const W = Math.max(260, el.clientWidth), H = height, top = 26, B = 30;
  const step = W / bars.length, w = Math.min(34, step - 6), full = H - B - top;
  const shape = (cx, h, c) => { const r = Math.min(5, h, w / 2); return `<path class="${c}" d="M${cx - w / 2} ${H - B}v${-(h - r)}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}v${h - r}z"/>`; };
  const each = every || Math.ceil(50 / step), last = Math.max(0, bars.findIndex((b) => b.now));
  let s = '';
  bars.forEach((b, i) => {
    const cx = step * (i + 0.5), v = b.plan ? Math.min(1, b.done / b.plan) : 0;
    // size: ila l plan kaykber mn bar l bar (tri9 chher b chher)
    const tall = Math.max(6, full * (b.size ?? 1));
    s += shape(cx, tall, 'bar-track');
    if (v > 0) s += shape(cx, Math.max(4, tall * v), `bar${b.now ? ' now' : ''}`);
    if (b.plan && (step >= 38 || b.now)) s += `<text class="${b.now ? 'strong' : ''}" x="${cx}" y="${H - B - tall - 9}" text-anchor="middle">${b.text ?? `${b.done}/${b.plan}`}</text>`;
    if (Math.abs(last - i) % each === 0) s += `<text x="${cx}" y="${H - 8}" text-anchor="${i === 0 && step < 50 ? 'start' : i === bars.length - 1 && step < 50 ? 'end' : 'middle'}" ${i === 0 && step < 50 ? `dx="${-w / 2}"` : i === bars.length - 1 && step < 50 ? `dx="${w / 2}"` : ''}>${esc(b.label)}</text>`;
    s += `<rect class="hit" data-i="${i}" x="${cx - step / 2}" y="0" width="${step}" height="${H - B}" fill="transparent"/>`;
  });
  const { svg, tip } = frame(el, s, W, H, label);
  const show = (e) => {
    const b = bars[e.target.dataset?.i];
    if (!b?.tip) { tip.hidden = true; return; }
    showTip(tip, b.tip, step * (Number(e.target.dataset.i) + 0.5), top + full * (1 - (b.plan ? Math.min(1, b.done / b.plan) : 0)), W);
  };
  svg.addEventListener('pointermove', show);
  svg.addEventListener('pointerdown', show);
  svg.addEventListener('pointerleave', () => { tip.hidden = true; });
}

// Calendrier: ster l kola chher, mrebbe3 l kola nhar. count(d) = ch7al mn action tdarat.
export function dayGrid(el, { months, start, now, count, tipText, label, T }) {
  const W = Math.max(260, el.clientWidth), L = 48, gap = W < 420 ? 2 : 3;
  const cell = (W - L - gap * 30) / 31, h = Math.max(12, Math.min(20, cell)), row = h + gap + 1, T0 = 20;
  const H = T0 + months.length * row;
  let s = '';
  for (const n of [1, 5, 10, 15, 20, 25, 30]) s += `<text x="${L + (n - 1) * (cell + gap) + cell / 2}" y="11" text-anchor="middle">${n}</text>`;
  months.forEach((m, r) => {
    const y = T0 + r * row, name = monthOf(`${m}-01`, T) + (m.startsWith(String(YEAR)) ? '' : ` ${m.slice(2, 4)}`);
    s += `<text x="${L - 10}" y="${y + h / 2 + 4}" text-anchor="end">${name}</text>`;
    for (let d = `${m}-01`, i = 0; d.startsWith(m); d = addDays(d, 1), i++) {
      const c = d > now || d < start ? 'next' : `l${Math.min(4, count(d))}`;
      s += `<rect class="day ${c}${d === now ? ' is-now' : ''}" x="${L + i * (cell + gap)}" y="${y}" width="${cell}" height="${h}" rx="${Math.min(4, cell / 3)}"/>`;
    }
  });
  const { svg, tip } = frame(el, s, W, H, label);
  const show = (e) => {
    const b = svg.getBoundingClientRect(), mx = e.clientX - b.left - L, my = e.clientY - b.top - T0;
    const i = Math.floor(mx / (cell + gap)), m = months[Math.floor(my / row)], d = m && i >= 0 && i < 31 ? `${m}-${String(i + 1).padStart(2, '0')}` : '';
    if (!d || d > now || d < start || addDays(d, 0) !== d) { tip.hidden = true; return; }
    showTip(tip, `<b>${esc(tipText(count(d)))}</b><span>${T.week[(weekday(d) + 6) % 7]} ${dayLabel(d, T)}</span>`, L + i * (cell + gap) + cell / 2, T0 + months.indexOf(m) * row, W);
  };
  svg.addEventListener('pointermove', show);
  svg.addEventListener('pointerdown', show);
  svg.addEventListener('pointerleave', () => { tip.hidden = true; });
}

// Chart sghir l l carte dyal goal: l plan b no9at, nta b khett. Kolchi mn 0 l 1.
export function spark({ from, to, now, pts, plan }) {
  const span = Math.max(1, diff(from, to)), x = (d) => ((diff(from, minDate(d, to)) / span) * 292 + 4).toFixed(1), y = (v) => (52 - v * 44).toFixed(1);
  const line = pts.map(([d, v]) => `${x(d)},${y(v)}`), [ld, lv] = pts.at(-1);
  return `<svg class="spark" viewBox="0 0 300 60" aria-hidden="true"><line class="grid" x1="4" x2="296" y1="52" y2="52"/><polyline class="exp-line" points="${plan.map(([d, v]) => `${x(d)},${y(v)}`).join(' ')}"/>${pts.length > 1 ? `<polygon class="spark-fill" points="${line[0].split(',')[0]},52 ${line.join(' ')} ${x(ld)},52"/><polyline class="line" points="${line.join(' ')}"/>` : ''}<line class="now-line" x1="${x(now)}" x2="${x(now)}" y1="6" y2="52"/><circle class="dot" cx="${x(ld)}" cy="${y(lv)}" r="5"/></svg>`;
}
