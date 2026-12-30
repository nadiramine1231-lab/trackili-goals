import { store, userKey, json } from '../lib/server.mjs';

export default async (req) => {
  const user = userKey(req);
  if (!user) return json({ error: 'code' }, 401);
  const key = `state/${user}`;
  if (req.method === 'GET') return json({ state: await store().get(key, { type: 'json' }) });
  if (req.method === 'PUT') {
    const text = await req.text();
    if (text.length > 500_000) return json({ error: 'kbir bzaf' }, 413);
    let s;
    try { s = JSON.parse(text); } catch { return json({ error: 'json' }, 400); }
    if (!Array.isArray(s?.goals) || !Array.isArray(s?.reviews)) return json({ error: 'format' }, 400);
    // Copie wa7da dyal data kif kanet 9bel "Nhari" (2.1), 9bel awel ktaba
    const old = await store().get(key, { type: 'json' });
    if (old) await store().setJSON(`backup/2.1/${user}`, old, { onlyIfNew: true });
    await store().setJSON(key, s);
    return json({ ok: true });
  }
  return json({ error: 'method' }, 405);
};

export const config = { path: '/api/sync' };
