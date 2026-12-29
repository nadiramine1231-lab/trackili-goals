// Compte dyal l'app. Awel dkhla: admin / admin, w khassek tkhtar mot de passe jdid nichan.
import { randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { store, json, sha } from '../lib/server.mjs';

const USER = 'admin', FIRST_PASS = 'admin', MIN = 8;
const MAX_FAILS = 8, WINDOW = 15 * 60000;
const derive = promisify(scrypt);
const hash = async (pass, salt) => (await derive(pass, salt, 32)).toString('hex');
const isCode = (c) => typeof c === 'string' && /^[0-9a-f-]{36}$/.test(c);

export default async (req, context) => {
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const { user, pass, newPass, code } = await req.json().catch(() => ({}));
  if (typeof user !== 'string' || typeof pass !== 'string' || pass.length > 200) return json({ error: 'wrong' }, 401);
  const s = store(), failKey = `fail/${sha(context?.ip || 'x')}`;
  const fails = await s.get(failKey, { type: 'json' });
  const recent = fails && Date.now() - fails.at < WINDOW ? fails.n : 0;
  if (recent >= MAX_FAILS) return json({ error: 'locked' }, 429);

  const key = `user/${USER}`, account = await s.get(key, { type: 'json' });
  const ok = user.trim().toLowerCase() === USER && (account
    ? timingSafeEqual(Buffer.from(await hash(pass, account.salt)), Buffer.from(account.hash))
    : pass === FIRST_PASS);
  if (!ok) {
    await s.setJSON(failKey, { n: recent + 1, at: Date.now() });
    return json({ error: 'wrong' }, 401);
  }
  if (recent) await s.delete(failKey);

  if (newPass !== undefined) {
    if (typeof newPass !== 'string' || newPass.length < MIN || newPass.length > 200 || newPass === pass) return json({ error: 'weak' }, 400);
    const salt = randomBytes(16).toString('hex');
    const next = { salt, hash: await hash(newPass, salt), code: account?.code || (isCode(code) ? code : randomUUID()) };
    await s.setJSON(key, next, account ? undefined : { onlyIfNew: true });
    if (!account && (await s.get(key, { type: 'json' }))?.salt !== salt) return json({ error: 'wrong' }, 401);
    return json({ code: next.code });
  }
  return account ? json({ code: account.code }) : json({ mustChange: true });
};

export const config = { path: '/api/login' };
