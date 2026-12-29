// Service worker: l'app khdama offline + notifications.
const CACHE = 'trackili-v6';
const SHELL = ['/', '/style.css', '/app.js', '/core.js', '/game.js', '/i18n.js', '/charts.js', '/logo.js', '/icons.js', '/scene.js', '/vendor/three.module.min.js', '/manifest.webmanifest', '/icons/icon-192.png'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)));
});
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

const keep = async (req, res) => { if (res.ok) (await caches.open(CACHE)).put(req, res.clone()); return res; };
self.addEventListener('fetch', (e) => {
  const { request } = e, url = new URL(request.url);
  if (request.method !== 'GET' || url.pathname.startsWith('/api/')) return;
  if (url.origin === location.origin) {
    // Dima version jdida ila kayn internet
    e.respondWith(fetch(request).then((r) => keep(request, r)).catch(async () => (await caches.match(request, { ignoreSearch: true })) || caches.match('/')));
  } else if (['fonts.googleapis.com', 'fonts.gstatic.com'].includes(url.hostname)) {
    e.respondWith(caches.match(request).then((r) => r || fetch(request).then((x) => keep(request, x))));
  }
});

self.addEventListener('push', (e) => {
  const m = e.data ? e.data.json() : { title: 'Trackili My Goals', body: 'Open the app to see your goals.' };
  e.waitUntil(self.registration.showNotification(m.title, {
    body: m.body, icon: '/icons/icon-192.png', badge: '/icons/badge.png', tag: 'trackili', renotify: true, data: { url: m.url || '/' },
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const url = new URL(e.notification.data.url, location.origin).href;
    const [w] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (w) { await w.focus(); return w.navigate(url).catch(() => {}); }
    return self.clients.openWindow(url);
  })());
});
