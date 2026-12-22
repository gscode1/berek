// Storage shared by the portal page and the player page.
const open = new Promise((done, fail) => {
  const request = indexedDB.open('berek-m0', 1)
  request.onupgradeneeded = () => request.result.createObjectStore('records', { keyPath: 'id' })
  request.onsuccess = () => done(request.result)
  request.onerror = () => fail(request.error)
})

async function run(mode, action) {
  const store = (await open).transaction('records', mode).objectStore('records')
  return new Promise((done, fail) => {
    const request = action(store)
    request.onsuccess = () => done(request.result)
    request.onerror = () => fail(request.error)
  })
}

export const get = id => run('readonly', store => store.get(id))
export const all = () => run('readonly', store => store.getAll())
export const put = record => run('readwrite', store => store.put(record))
export const clear = () => run('readwrite', store => store.clear())

export const mode = () =>
  navigator.standalone || matchMedia('(display-mode: standalone)').matches ? 'installed' : 'browser tab'

// Asks the server instead of trusting navigator.onLine, which only sees the network interface.
export const online = () => fetch('ping', { cache: 'no-store' }).then(() => true, () => false)

// Stands in for catalogue.json: the version the portal would currently offer.
export const published = () => Number(localStorage.getItem('published') ?? 1)
export const publish = version => localStorage.setItem('published', version)

const games = () => caches.open('games')
export const gameUrl = (id, version) => `games/${id}-${version}.html`

export async function saveOffline(id, version) {
  const cache = await games()
  await cache.add(gameUrl(id, version))
  for (const request of await cache.keys()) {
    if (request.url.includes(`/${id}-`) && !request.url.endsWith(gameUrl(id, version))) await cache.delete(request)
  }
}

export async function savedVersion(id) {
  const request = (await (await games()).keys()).find(item => item.url.includes(`/${id}-`))
  return request ? Number(request.url.match(/-(\d+)\.html$/)[1]) : null
}

// Newest published version when it can be had, otherwise the offline copy.
export async function loadGame(id, version) {
  const cache = await games()
  const hit = await cache.match(gameUrl(id, version))
  if (hit) return { html: await hit.text(), source: 'offline copy' }
  const saved = await savedVersion(id)
  try {
    if (saved !== null) {
      await saveOffline(id, version)
      return { html: await (await cache.match(gameUrl(id, version))).text(), source: 'updated copy' }
    }
    const response = await fetch(gameUrl(id, version))
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    return { html: await response.text(), source: 'network' }
  } catch (error) {
    if (saved === null) throw error
    return { html: await (await cache.match(gameUrl(id, saved))).text(), source: 'older offline copy' }
  }
}
