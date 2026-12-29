// Dashboard dyal admin: fin wsel kola wa7ed. Ghir l code dyal compte `admin` li kaydkhel.
import { store, json, sha, userKey } from '../lib/server.mjs';
import * as C from '../../public/core.js';

const text = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');

function summary(state, d) {
  const goals = C.topGoals(state), st = C.overall(state, d), monday = C.weekStart(d);
  const done = C.live(state).filter((g) => g.type === 'action').reduce((n, g) => n + C.doneThisWeek(g, d), 0);
  const u = Math.max(0, ...state.goals.map((g) => Number(g.u) || 0), ...state.reviews.map((r) => Number(r.u) || 0));
  return {
    st, streak: C.dayStreak(state, d), done, seen: u || null, active: u >= Date.parse(monday),
    goals: goals.map((g) => ({ title: text(g.title, 120), icon: text(g.icon, 30), area: text(g.area, 20), st: C.status(g, d) })),
  };
}

export default async (req) => {
  if (req.method !== 'GET') return json({ error: 'method' }, 405);
  const s = store(), me = userKey(req), admin = await s.get('user/admin', { type: 'json' });
  if (!me || !admin?.code || me !== sha(admin.code)) return json({ error: 'admin' }, 403);
  const d = /^2\d{3}-\d\d-\d\d$/.test(new URL(req.url).searchParams.get('d') || '') ? new URL(req.url).searchParams.get('d') : new Date().toISOString().slice(0, 10);
  const { blobs } = await s.list({ prefix: 'user/' });
  const people = await Promise.all(blobs.filter((b) => b.key !== 'user/admin').map(async ({ key }) => {
    const a = await s.get(key, { type: 'json' });
    if (!a?.code) return null;
    const row = { user: key.slice(5), name: text(a.name, 30), joined: a.at || null };
    try {
      const state = await s.get(`state/${sha(a.code)}`, { type: 'json' });
      return { ...row, name: text(state?.settings?.name, 30) || row.name, ...summary(state || C.emptyState(), d) };
    } catch { return { ...row, ...summary(C.emptyState(), d) }; } // data mkhrreb9a dyal wa7ed ma ttiye7ch l page
  }));
  return json({ people: people.filter(Boolean).sort((a, b) => b.st.pct - a.st.pct || (b.seen || 0) - (a.seen || 0)) });
};

export const config = { path: '/api/admin' };
