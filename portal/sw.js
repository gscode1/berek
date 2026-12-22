// Keeps the portal itself available offline. Saved games are cached by the pages, not here.
// The build fills in the list of files and the version.
const SHELL = 'shell-__VERSION__'
const FILES = __FILES__

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL)
    await cache.addAll(FILES.map(file => new Request(file, { cache: 'reload' })))
    // Every page loads all its files at the start, so a new version cannot disturb an open one.
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith('shell-') && name !== SHELL) await caches.delete(name)
    await self.clients.claim()
  })())
})

const shellPaths = new Set(FILES.map(file => new URL(file, self.registration.scope).pathname))

self.addEventListener('fetch', event => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== location.origin) return
  const options = { ignoreSearch: true }
  if (shellPaths.has(url.pathname))
    event.respondWith(caches.open(SHELL).then(cache => cache.match(request, options)).then(hit => hit ?? fetch(request)))
  else if (url.pathname.endsWith('.webp')) event.respondWith(caches.match(request).then(hit => hit ?? fetch(request)))
})
