/** Lets the game open with no signal once it has been opened once. Written into the build by vite.config.ts, which fills in the two lists.
 *  The page itself is always asked for fresh when there is a connection, so nobody is stuck on an old version. */
const VERSION = '__VERSION__', CORE = __CORE__, REST = __REST__
const NAME = `mythara-${VERSION}`

self.addEventListener('install', (e) => e.waitUntil(caches.open(NAME).then((c) => c.addAll(CORE)).then(() => self.skipWaiting())))
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('mythara-') && k !== NAME) await caches.delete(k)
  await self.clients.claim()
})()))
// the pictures come afterwards, a few at a time, so they never hold up the game
self.addEventListener('message', (e) => {
  if (e.data !== 'fill') return
  e.waitUntil((async () => {
    const c = await caches.open(NAME), todo = []
    for (const f of REST) if (!(await c.match(f, { ignoreVary: true }))) todo.push(f)
    let missed = 0
    await Promise.all([0, 1, 2].map(async () => { for (let f = todo.shift(); f; f = todo.shift()) await c.add(f).catch(() => { missed++ }) }))
    e.source?.postMessage(missed ? 'part' : 'ready')
  })())
})
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== location.origin) return
  if (u.pathname.startsWith(new URL('./trailer/', location).pathname)) return // the watch page beside the game is not part of it
  if (e.request.mode === 'navigate') { e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(NAME).then((c) => c.put('./', k))) } return r }).catch(() => caches.match('./', { ignoreVary: true }))); return }
  e.respondWith(caches.match(e.request, { ignoreSearch: true, ignoreVary: true }).then((hit) => hit ?? fetch(e.request).then((r) => { if (r.ok && r.type === 'basic') { const k = r.clone(); e.waitUntil(caches.open(NAME).then((c) => c.put(e.request, k))) } return r })))
})
