import { createHash } from 'node:crypto';
import { getStore } from '@netlify/blobs';
import webpush from 'web-push';
import { STORE } from './where.mjs';

let open = () => getStore({ name: STORE, consistency: 'strong' });
export const store = () => open();
export const useStore = (fn) => { open = fn; }; // ghir l les tests
export const sha = (s) => createHash('sha256').update(s).digest('hex');
export const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

// L code dyal l'user kaywsel f header, w kan-stockiw ghir hash dyalo.
export function userKey(req) {
  const code = req.headers.get('x-trackili-code') || '';
  return /^[0-9a-f-]{36}$/.test(code) ? sha(code) : null;
}

// Les clés dyal push kaytsawbou bo7dhom f lwwel merra. Ma khassek tconfigurer walo.
export async function vapid() {
  const s = store();
  let keys = await s.get('vapid', { type: 'json' });
  if (!keys) {
    await s.setJSON('vapid', webpush.generateVAPIDKeys(), { onlyIfNew: true });
    keys = await s.get('vapid', { type: 'json' });
  }
  return keys;
}

const HOSTS = [/^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/, /^web\.push\.apple\.com$/];
export function validSub(sub) {
  try {
    const u = new URL(sub.endpoint);
    return u.protocol === 'https:' && HOSTS.some((h) => h.test(u.hostname)) && !!sub.keys?.p256dh && !!sub.keys?.auth;
  } catch { return false; }
}

let push = (...a) => webpush.sendNotification(...a);
export const usePush = (fn) => { push = fn; }; // ghir l les tests
// Katrejje3 false ila l'abonnement ma b9ach khdam (app tms7at).
export async function send(sub, message, ttl = 6 * 3600) {
  const k = await vapid();
  const subject = (process.env.URL || '').startsWith('https://') ? process.env.URL : 'https://www.netlify.com';
  try {
    await push(sub, JSON.stringify(message), { vapidDetails: { subject, ...k }, TTL: ttl, urgency: 'high' });
    return true;
  } catch (e) {
    if (e.statusCode === 404 || e.statusCode === 410) return false;
    throw e;
  }
}
