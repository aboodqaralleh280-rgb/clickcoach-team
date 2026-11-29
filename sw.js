// Keeps the app's own files on the device so it opens fast. Team data is never stored here.
// Other sites can share this address (name.github.io), so this worker only touches its own folder and its own cache.
const BASE = new URL('./', self.location.href).pathname
const PREFIX = 'cchq-'
const CACHE = PREFIX + 'v2'
const MAX = 90
const saved = (key) => caches.open(CACHE).then((c) => c.match(key))

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll([BASE, BASE + 'manifest.webmanifest', BASE + 'icon-192.png'].map((u) => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()))
})
async function save(key, response) {
  if (!response.ok || response.redirected) return
  const cache = await caches.open(CACHE)
  await cache.put(key, response)
  const old = (await cache.keys()).filter((r) => new URL(r.url).pathname.startsWith(BASE + 'assets/'))
  await Promise.all(old.slice(0, Math.max(0, old.length - MAX)).map((r) => cache.delete(r)))
}
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(BASE)) return
  if (e.request.mode === 'navigate') {
    // Always ask for the newest page (GitHub Pages lets browsers keep it for minutes); the saved one is for offline.
    e.respondWith(fetch(url.pathname, { cache: 'no-cache' }).then((r) => {
      if (url.pathname === BASE && (r.headers.get('content-type') || '').includes('text/html')) e.waitUntil(save(BASE, r.clone()))
      return r
    }).catch(() => saved(BASE).then((r) => r || Response.error())))
  } else if (url.pathname.startsWith(BASE + 'assets/')) {
    // File names change with every build, so a saved copy is always the right one.
    e.respondWith(saved(e.request).then((hit) => hit || fetch(e.request).then((r) => {
      if (!(r.headers.get('content-type') || '').includes('text/html')) e.waitUntil(save(e.request, r.clone()))
      return r
    })))
  }
})
