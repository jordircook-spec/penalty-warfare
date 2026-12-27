// Penalty Warfare service worker: lets the home-screen app start and play with no internet.
// Pages are network-first (so updates arrive) with a 3 s fallback to the cache; hashed assets are cache-first.
const CACHE = 'penalty-warfare-v1';
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './index.html', './manifest.webmanifest', './apple-touch-icon.png', './icon-192.png', './icon-512.png'])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const isPage = req.mode === 'navigate' || req.destination === 'document';
  if (isPage) {
    // network-first so updates arrive, but never stall on a weak signal: after 3 s the cached game opens
    // (the download carries on in the background and is used next time)
    const net = fetch(req).then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); return res; });
    const cached = () => caches.match(req).then((r) => r || caches.match('./index.html'));
    const slow = new Promise((res) => setTimeout(res, 3000)).then(cached).then((r) => r || net);
    e.respondWith(Promise.race([net.catch(cached), slow]).then((r) => r || net));
    e.waitUntil(net.catch(() => {}));
    return;
  }
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  })));
});
