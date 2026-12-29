// Compte dyal l'app: login nichan b `admin` w l mot de passe li f Netlify (ADMIN_PASSWORD), machi f l code.
// Ila tbeddel mot de passe mn Settings, l hash li tsejjel howa li kaykhdem.
import { randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { store, json, sha } from '../lib/server.mjs';

const USER = 'admin', MIN = 8;
const MAX_FAILS = 8, WINDOW = 15 * 60000;
const derive = promisify(scrypt);
const hash = async (pass, salt) => (await derive(pass, salt, 32)).toString('hex');
const same = (a, b) => timingSafeEqual(Buffer.from(sha(a)), Buffer.from(sha(b)));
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
  const envPass = process.env.ADMIN_PASSWORD;
  if (!account?.hash && !envPass) return json({ error: 'setup' }, 503);
  const ok = user.trim().toLowerCase() === USER && (account?.hash
    ? same(await hash(pass, account.salt), account.hash)
    : same(pass, envPass));
  if (!ok) {
    await s.setJSON(failKey, { n: recent + 1, at: Date.now() });
    return json({ error: 'wrong' }, 401);
  }
  if (recent) await s.delete(failKey);

  if (newPass !== undefined) {
    if (typeof newPass !== 'string' || newPass.length < MIN || newPass.length > 200 || newPass === pass) return json({ error: 'weak' }, 400);
    const salt = randomBytes(16).toString('hex');
    await s.setJSON(key, { salt, hash: await hash(newPass, salt), code: account?.code || (isCode(code) ? code : randomUUID()) });
  } else if (!account) {
    // Awel appareil kaydkhel: l code dyalo kaywelli howa l compte, w goals li fih kayb9aw
    await s.setJSON(key, { code: isCode(code) ? code : randomUUID() }, { onlyIfNew: true });
  }
  const saved = await s.get(key, { type: 'json' });
  return json({ code: saved.code, name: (process.env.ADMIN_NAME || '').slice(0, 30) });
};

export const config = { path: '/api/login' };
