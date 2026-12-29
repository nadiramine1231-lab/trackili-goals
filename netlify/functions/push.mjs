import { store, userKey, json, vapid, validSub, sha, send } from '../lib/server.mjs';
import { emptyState, morningMessage, nowAtOffset } from '../../public/core.js';

export default async (req) => {
  if (req.method === 'GET') return json({ publicKey: (await vapid()).publicKey });
  const user = userKey(req);
  if (!user) return json({ error: 'code' }, 401);
  const { action, sub, offset, hour } = await req.json().catch(() => ({}));
  if (!validSub(sub)) return json({ error: 'sub' }, 400);
  const s = store(), key = `sub/${sha(sub.endpoint)}`;

  if (action === 'unsubscribe') { await s.delete(key); return json({ ok: true }); }

  const off = Number.isInteger(offset) && Math.abs(offset) <= 840 ? offset : 0;
  if (action === 'subscribe') {
    const old = await s.get(key, { type: 'json' });
    const h = Number.isInteger(hour) && hour >= 0 && hour < 24 ? hour : 8;
    await s.setJSON(key, { ...old, user, sub, offset: off, hour: h });
    return json({ ok: true });
  }
  if (action === 'test') {
    const state = (await s.get(`state/${user}`, { type: 'json' })) || emptyState();
    const ok = await send(sub, morningMessage(state, nowAtOffset(off).date));
    return ok ? json({ ok }) : json({ error: 'expired' }, 410);
  }
  return json({ error: 'action' }, 400);
};

export const config = { path: '/api/push' };
