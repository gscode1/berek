// Game files: from the network, or from the copies saved for offline play.
import type { Catalogue, CatalogueGame, PackedGame } from './types.ts'

const games = () => caches.open('games')
const data = () => caches.open('data')

/** Newest catalogue when there is a connection, otherwise the last one seen. */
export async function loadCatalogue(): Promise<Catalogue> {
  const cache = await data()
  try {
    const response = await fetch('catalogue.json', { cache: 'no-cache', signal: AbortSignal.timeout(4000) })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const copy = response.clone()
    const catalogue: Catalogue = await response.json() // the login page of a public network fails here
    await cache.put('catalogue.json', copy)
    return catalogue
  } catch (error) {
    const saved = await cache.match('catalogue.json')
    if (!saved) throw error
    return saved.json()
  }
}

/** Packed files are named games/<id>.<hash>.json, and an id has no dot. */
const idOf = (url: string) => url.match(/\/games\/([a-z0-9-]+)\.[^/]*$/)?.[1]
const savedFiles = async (id: string) => (await (await games()).keys()).filter(request => idOf(request.url) === id)

export async function savedGames(): Promise<Set<string>> {
  return new Set((await (await games()).keys()).map(request => idOf(request.url)!))
}

export async function saveOffline(game: CatalogueGame, signal?: AbortSignal): Promise<void> {
  const cache = await games()
  await cache.addAll([game.file, game.cover].map(file => new Request(file, { signal })))
  const current = [game.file, game.cover].map(file => new URL(file, location.href).href)
  for (const request of await savedFiles(game.id)) if (!current.includes(request.url)) await cache.delete(request)
}

export async function removeOffline(id: string): Promise<void> {
  for (const request of await savedFiles(id)) await (await games()).delete(request)
}

/** A saved game describes itself, so it starts without a connection. */
export async function loadGame(id: string): Promise<PackedGame> {
  const cache = await games()
  const saved = (await savedFiles(id)).find(request => request.url.endsWith('.json'))
  try {
    const game = (await loadCatalogue()).games.find(other => other.id === id)
    if (!game) throw new Error(`there is no game "${id}"`)
    if (saved) {
      // Moves a saved game to the newest version before it starts, never during play. On a slow
      // connection the child plays the old version instead of waiting.
      if (!(await cache.match(game.file))) await saveOffline(game, AbortSignal.timeout(15_000))
      return await (await cache.match(game.file))!.json()
    }
    const response = await fetch(game.file)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    return await response.json()
  } catch (error) {
    if (!saved) throw error
    return (await cache.match(saved))!.json()
  }
}
