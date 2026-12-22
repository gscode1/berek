// Keeps the portal itself available offline. Game files are cached by the pages, not here.
const SHELL = 'shell-SHELL_VERSION'
const FILES = ['./', 'player.html', 'portal.js', 'player.js', 'lib.js', 'style.css', 'manifest.webmanifest', 'icon.png']

self.addEventListener('install', event => event.waitUntil(
  caches.open(SHELL).then(cache => cache.addAll(FILES.map(file => new Request(file, { cache: 'reload' }))))))

self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith('shell-') && name !== SHELL) await caches.delete(name)
  await self.clients.claim()
})()))

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url)
  const shell = FILES.some(file => new URL(file, self.registration.scope).pathname === url.pathname)
  if (event.request.method !== 'GET' || url.origin !== location.origin || !shell) return
  event.respondWith(caches.open(SHELL)
    .then(cache => cache.match(event.request, { ignoreSearch: true }))
    .then(hit => hit ?? fetch(event.request)))
})
