/* Goldshell service worker: offline app shell + push reminders. Bump VERSION on every deploy. */
const VERSION = 'gs-2025-01-18';
const SHELL = [
  './', 'css/styles.css', 'manifest.webmanifest', 'icon.svg',
  'vendor/supabase-2.120.0.js', 'vendor/qrcode-generator-1.5.2.js',
  'js/config.js', 'js/core.js', 'js/engine.js', 'js/data.js', 'js/debts.js', 'js/demo-data.js', 'js/visual.js', 'js/nlp.js', 'js/banks.js', 'js/vietqr.js', 'js/split.js',
  'js/cloud.js', 'js/chat.js', 'js/ui-home.js', 'js/ui-wallet.js', 'js/ui-groups.js', 'js/group-shelly.js', 'js/ui-other.js', 'js/ui-debts.js', 'js/products.js', 'js/lenders.js', 'js/ui-products.js', 'js/ui-account.js', 'js/main.js'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Same-origin GETs: network first, so a new release is used straight away; the cache is only the offline fallback
// (cache-first served the previous release after each deploy, which broke group sync for one user).
// Everything else (Supabase, Google, fonts) goes straight to the network.
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async cache => {
    const timeout = new Promise(res => setTimeout(() => res(null), 4000));
    const net = fetch(e.request).then(r => { if (r.ok) cache.put(e.request, r.clone()); return r; }).catch(() => null);
    const first = await Promise.race([net, timeout]);
    if (first) return first;
    const hit = await cache.match(e.request, { ignoreSearch: url.pathname === '/' || url.pathname.endsWith('index.html') });
    return hit || (await net) || Response.error();
  }));
});

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Goldshell', {
    body: d.body || '', icon: 'icon.svg', badge: 'icon.svg', tag: 'gs-reminder', renotify: true, data: { url: d.url || '/' }
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const target = new URL(e.notification.data?.url || '/', location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) if (c.url.startsWith(location.origin)) { c.navigate(target); return c.focus(); }
    return self.clients.openWindow(target);
  }));
});
