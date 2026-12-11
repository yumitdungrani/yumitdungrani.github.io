/* Ark Diamond app: lets it open from the home screen with a weak signal.
   The app's own files: fresh from the network first, the saved copy when offline.
   Fonts and the QR library are kept once fetched. Records from the database are never stored here.
   It also shows the phone alerts the link service sends (a shop opened its link, asked for a quote, booked a call…);
   tapping one opens the app. */
const CACHE = 'ark-diamond-47ae708595';
const SHELL = ['./', 'index.html', 'app.css', 'app.js', 'bridge.js', 'config.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];
const KEEP = /^https:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com|cdnjs\.cloudflare\.com)\//;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('ark-diamond-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (KEEP.test(req.url)) {
    e.respondWith(caches.open(CACHE).then(async (c) => {
      const hit = await c.match(req);
      const net = fetch(req).then((res) => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()).catch(() => {}); return res; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }
  if (url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {}); }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((m) => m || (req.mode === 'navigate' ? caches.match('index.html') : undefined)))
  );
});

// Phone alerts: a short note from the link service. Tapping it opens the app (or brings it forward) at Today.
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : '' }; }
  const title = String(d.title || 'Ark Diamond').slice(0, 80);
  const tag = String(d.tag || 'ark').slice(0, 40);
  e.waitUntil(self.registration.showNotification(title, { body: String(d.body || '').slice(0, 240), tag, renotify: true, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { url: String(d.url || './#today') } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const target = new URL(String((e.notification.data && e.notification.data.url) || './#today'), self.registration.scope);
  if (target.origin !== self.location.origin) return;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const open = list.find((c) => c.url.startsWith(self.registration.scope));
    if (open) return open.focus().then((c) => (c && 'navigate' in c ? c.navigate(target.href).catch(() => c) : c));
    return self.clients.openWindow(target.href);
  }));
});
