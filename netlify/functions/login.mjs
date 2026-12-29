// Comptes: ay wa7ed y9der ydir compte (register) wla ydkhel (login), w kola wa7ed b goals dyalo.
// `admin` howa compte dyal moul l'app: l mot de passe dyalo f Netlify (ADMIN_PASSWORD) 7ta ytbeddel mn Settings.
import { randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { store, json, sha } from '../lib/server.mjs';

const ADMIN = 'admin', MIN = 8, MAX = 200;
const MAX_FAILS = 8, FAIL_WINDOW = 15 * 60000;
const MAX_NEW = 10, NEW_WINDOW = 60 * 60000;
const derive = promisify(scrypt);
const hash = async (pass, salt) => (await derive(pass, salt, 32)).toString('hex');
const same = (a, b) => timingSafeEqual(Buffer.from(sha(a)), Buffer.from(sha(b)));
const isCode = (c) => typeof c === 'string' && /^[0-9a-f-]{36}$/.test(c);
const goodPass = (p) => typeof p === 'string' && p.length >= MIN && p.length <= MAX;
const secret = async (pass) => { const salt = randomBytes(16).toString('hex'); return { salt, hash: await hash(pass, salt) }; };

// 3eddad l kola IP: ch7al mn merra f had l we9t
async function counter(s, key, window) {
  const c = await s.get(key, { type: 'json' }), n = c && Date.now() - c.at < window ? c.n : 0;
  return { n, add: () => s.setJSON(key, { n: n + 1, at: Date.now() }), clear: () => n && s.delete(key) };
}

async function register(s, ip, { user, pass, name, code }) {
  if (!/^[a-z0-9][a-z0-9._-]{2,19}$/.test(user)) return json({ error: 'user' }, 400);
  if (!goodPass(pass) || pass.toLowerCase() === user) return json({ error: 'weak' }, 400);
  const key = `user/${user}`;
  if (user === ADMIN || await s.get(key, { type: 'json' })) return json({ error: 'taken' }, 409);
  const made = await counter(s, `new/${ip}`, NEW_WINDOW);
  if (made.n >= MAX_NEW) return json({ error: 'locked' }, 429);
  await made.add();

  // Goals li deja f l'appareil kaymchiw l l compte jdid, ila l code machi dyal chi compte akhor
  let mine = randomUUID();
  if (isCode(code) && (await s.get(`user/${ADMIN}`, { type: 'json' }))?.code !== code) {
    const owner = `claim/${sha(code)}`;
    await s.setJSON(owner, { user }, { onlyIfNew: true });
    if ((await s.get(owner, { type: 'json' }))?.user === user) mine = code;
  }
  const account = { ...await secret(pass), code: mine, name: typeof name === 'string' ? name.trim().slice(0, 30) : '', at: Date.now() };
  await s.setJSON(key, account, { onlyIfNew: true });
  if ((await s.get(key, { type: 'json' }))?.salt !== account.salt) return json({ error: 'taken' }, 409);
  return json({ code: account.code, name: account.name, user });
}

export default async (req, context) => {
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const body = await req.json().catch(() => null) || {}, { pass, newPass, code } = body;
  if (typeof body.user !== 'string' || typeof pass !== 'string' || pass.length > MAX) return json({ error: 'wrong' }, 401);
  const s = store(), ip = sha(context?.ip || 'x'), user = body.user.trim().toLowerCase();
  if (body.action === 'register') return register(s, ip, { ...body, user });

  const fails = await counter(s, `fail/${ip}`, FAIL_WINDOW);
  if (fails.n >= MAX_FAILS) return json({ error: 'locked' }, 429);
  const known = /^[a-z0-9._-]{3,20}$/.test(user), key = `user/${user}`;
  const account = known ? await s.get(key, { type: 'json' }) : null;
  const envPass = user === ADMIN && !account?.hash ? process.env.ADMIN_PASSWORD : '';
  if (user === ADMIN && !account?.hash && !envPass) return json({ error: 'setup' }, 503);
  const ok = account?.hash ? same(await hash(pass, account.salt), account.hash) : !!envPass && same(pass, envPass);
  if (!ok) { await fails.add(); return json({ error: 'wrong' }, 401); }
  await fails.clear();

  if (newPass !== undefined) {
    if (!goodPass(newPass) || newPass === pass) return json({ error: 'weak' }, 400);
    await s.setJSON(key, { ...account, ...await secret(newPass), code: account?.code || (isCode(code) ? code : randomUUID()) });
  } else if (!account) {
    // Admin, awel appareil kaydkhel: l code dyalo kaywelli howa l compte, w goals li fih kayb9aw
    await s.setJSON(key, { code: isCode(code) ? code : randomUUID() }, { onlyIfNew: true });
  }
  const saved = await s.get(key, { type: 'json' });
  return json({ code: saved.code, name: saved.name || (user === ADMIN ? (process.env.ADMIN_NAME || '').slice(0, 30) : ''), user });
};

export const config = { path: '/api/login' };
