/*
 * Stay+ service worker (web only): lets the web app open without internet.
 * - Pages: network first, the saved app if offline.
 * - Files with a hash in the name (main.abc123.js...): saved once, read from the cache.
 * - Other own files and Google Fonts: network first, cache if offline.
 * Data (database, Cloud Functions) is never cached here: the app's own offline queue handles it.
 */
const CACHE = 'stayplus-v1';
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/assets/logo/logo_256_transparent.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/** Saves a good answer and returns it. */
function keep(request, response) {
  if (response && response.ok && (response.type === 'basic' || response.type === 'cors')) {
    const copy = response.clone();
    caches.open(CACHE).then(c => c.put(request, copy));
  }
  return response;
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') {
    return;
  }
  const url = new URL(req.url);
  const own = url.origin === self.location.origin;
  const fonts = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (!own && !fonts) {
    return; // database, functions, maps...: straight to the network
  }
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).then(r => keep('/index.html', r)).catch(() => caches.match('/index.html')));
    return;
  }
  if (/\.[0-9a-f]{16,}\.(js|css)$/.test(url.pathname) || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => keep(req, r))));
    return;
  }
  event.respondWith(fetch(req).then(r => keep(req, r)).catch(() => caches.match(req)));
});
