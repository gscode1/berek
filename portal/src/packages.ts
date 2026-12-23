// Game files: from the network, or from the copies saved for offline play.
import { device } from './store.ts'
import type { Catalogue, CatalogueGame, PackedGame, Skill } from './types.ts'

const games = () => caches.open('games')
const data = () => caches.open('data')

/** Newest catalogue when there is a connection, otherwise the last one seen. */
export async function loadCatalogue(): Promise<Catalogue> {
  const cache = await data()
  const token = device.get('token') // a family server tells its games only to connected devices
  try {
    const response = await fetch('catalogue.json', { headers: token ? { Authorization: `Bearer ${token}` } : {}, cache: 'no-cache', signal: AbortSignal.timeout(4000) })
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
const idOf = (url: string) => url.match(/\/games\/([a-z0-9_-]+)\.[^/]*$/)?.[1]
const savedFiles = async (id: string) => (await (await games()).keys()).filter(request => idOf(request.url) === id)

export async function savedGames(): Promise<Set<string>> {
  return new Set((await (await games()).keys()).map(request => idOf(request.url)!))
}

export async function saveOffline(game: CatalogueGame, signal?: AbortSignal): Promise<void> {
  const cache = await games()
  const files = [game.file, ...(game.cover ? [game.cover] : [])]
  await cache.addAll(files.map(file => new Request(file, { signal })))
  const current = files.map(file => new URL(file, location.href).href)
  for (const request of await savedFiles(game.id)) if (!current.includes(request.url)) await cache.delete(request)
}

export async function removeOffline(id: string): Promise<void> {
  for (const request of await savedFiles(id)) await (await games()).delete(request)
}

export interface LoadedGame {
  game: CatalogueGame
  packed: PackedGame
  /** Of the file that is played, which can be older than the catalogue. */
  version: string
  skills: Record<string, Skill>
}

/** Everything about a game except its page comes from the catalogue, which is kept for offline use. */
export async function loadGame(id: string, catalogue: Catalogue): Promise<LoadedGame> {
  const game = catalogue.games.find(other => other.id === id)
  if (!game) throw new Error(`there is no game "${id}"`)
  const loaded = async (response: Response, address: string): Promise<LoadedGame> => {
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const packed: PackedGame = await response.json()
    if (packed.format > 1) throw new Error('this game needs a newer version of Berek')
    return {
      game, packed, version: address.split('.').at(-2)!, skills: Object.fromEntries(game.skills.map(skill => [skill, catalogue.skills[skill]!])),
    }
  }

  const cache = await games()
  const saved = (await savedFiles(id)).find(request => request.url.endsWith('.json'))
  if (!saved) return loaded(await fetch(game.file), game.file)
  try {
    // Moves a saved game to the newest version before it starts, never during play. On a slow
    // connection the child plays the old version instead of waiting.
    if (!(await cache.match(game.file))) await saveOffline(game, AbortSignal.timeout(15_000))
    return await loaded((await cache.match(game.file))!, game.file)
  } catch {
    return loaded((await cache.match(saved))!, saved.url)
  }
}

/** Hands a game to the player page without adding it. */
export async function prepareTrial(packed: PackedGame, info: Partial<CatalogueGame>, { skills }: Catalogue) {
  const game = { languages: [], skills: [], ...info, id: 'trial' }
  const loaded = { game, packed, version: 'trial', skills: Object.fromEntries(game.skills.map(skill => [skill, skills[skill]])) }
  await (await data()).put('trial', new Response(JSON.stringify(loaded)))
}
/** Works once and only inside the parent area, because a trial has no limit and leaves no record. */
export async function loadTrial(): Promise<LoadedGame> {
  const trial = window.top === window ? undefined : await (await data()).match('trial')
  await forgetTrial()
  if (!trial) throw new Error('there is no game to try')
  return trial.json()
}
export const forgetTrial = async () => (await data()).delete('trial')
