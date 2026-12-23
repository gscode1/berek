// The games of the family: those built into the site, own games, and copies of games from catalogues.
import { createHash } from 'node:crypto'
import { cleanInfo, infoProblem, isCover, MAX_CATALOGUE, MAX_COVER, MAX_GAME, readCatalogue, readPacked } from '../contract/catalogue.ts'
import type { Entry, PublishedCatalogue } from '../contract/catalogue.ts'
import type { Catalogue, CatalogueGame, GameInfo, PackedGame } from '../portal/src/types.ts'
import type { Store } from './store.ts'

/** Something the parent has to read, in contrast to an error of the program. */
export class Problem extends Error {}

export interface LibraryGame {
  id: string
  title: CatalogueGame['title']
  /** The id of a catalogue, "local" for an own game, or nothing for one built into the site. */
  source?: string
  sha256?: string
  /** What the parent agreed to, to show what an update changes. */
  ages?: CatalogueGame['ages']
  labels?: string[]
  /** Built into the site, but taken out by the parent. */
  hidden?: boolean
}

const TIMEOUT = 20_000

const sha256 = (data: Uint8Array | string) => createHash('sha256').update(data).digest('hex')

/** The folder of a catalogue, ending in a slash. */
function folderOf(address: string): string {
  let url: URL
  try {
    url = new URL(address.trim().replace(/catalogue\.json$/, ''))
  } catch {
    throw new Problem('this is not an address')
  }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && url.hostname === 'localhost')) throw new Problem('the address must start with https://')
  if (url.username || url.password || url.search || url.hash) throw new Problem('the address must not contain a password or "?" or "#"')
  return url.href.replace(/\/*$/, '/')
}

async function download(address: string, limit: number): Promise<Buffer> {
  let reply: Response
  try {
    reply = await fetch(address, { redirect: 'error', signal: AbortSignal.timeout(TIMEOUT) })
  } catch {
    throw new Problem(`${address} cannot be reached`)
  }
  if (!reply.ok || !reply.body) throw new Problem(`${address} answered with ${reply.status}`)
  const parts: Uint8Array[] = []
  let size = 0
  try {
    for await (const part of reply.body) {
      size += part.length
      if (size > limit) break // also ends the connection
      parts.push(part)
    }
  } catch {
    throw new Problem(`${address} stopped answering`)
  }
  if (size > limit) throw new Problem(`${address} is too large`)
  return Buffer.concat(parts)
}

function parse(data: Buffer | string): unknown {
  try {
    return JSON.parse(String(data))
  } catch {
    throw new Problem('this file is damaged')
  }
}
const asProblem = <T>(action: () => T): T => {
  try {
    return action()
  } catch (error) {
    throw new Problem((error as Error).message)
  }
}

/** `readSite` gives the catalogue that was built into the site. */
export function openLibrary(store: Store, readSite: () => Catalogue) {
  /** As last shown to a parent. Trying and adding a game use the same one. */
  const seen = new Map<string, PublishedCatalogue>()

  async function read(address: string): Promise<PublishedCatalogue> {
    const data = parse(await download(`${address}catalogue.json`, MAX_CATALOGUE))
    const catalogue = asProblem(() => readCatalogue(data, readSite().skills))
    seen.set(address, catalogue)
    return catalogue
  }
  function addressOf(id: string): string {
    const known = store.catalogues().find(catalogue => catalogue.id === id)
    if (!known) throw new Problem('this catalogue is not in the list')
    return known.address
  }
  async function offers(id: string): Promise<Entry[]> {
    const catalogue = await read(addressOf(id))
    if (catalogue.id !== id) throw new Problem('there is now a different catalogue at this address')
    return catalogue.games
  }
  async function entryOf(id: string, game: string) {
    const address = addressOf(id)
    const known = seen.get(address)
    const entry = (known?.id === id ? known.games : await offers(id)).find(other => other.id === game)
    if (!entry) throw new Problem('this game is no longer in the catalogue')
    return { address, entry }
  }
  async function fetchGame(address: string, entry: Entry): Promise<PackedGame> {
    if (entry.problem) throw new Problem(entry.problem)
    const data = await download(address + entry.file, MAX_GAME)
    if (data.length !== entry.bytes || sha256(data) !== entry.sha256) throw new Problem('the file is not the one named in the catalogue')
    return asProblem(() => readPacked(parse(data)))
  }

  function put(id: string, from: { source: string; sha256?: string }, info: GameInfo, game: PackedGame, cover?: Uint8Array) {
    const packed = Buffer.from(JSON.stringify(game))
    const version = sha256(packed).slice(0, 12)
    const { sdk: _, ...rest } = info
    store.putGame({
      ...from,
      entry: {
        ...rest, id, version, bytes: packed.length, file: `games/${id}.${version}.json`,
        ...(cover && { cover: `games/${id}.${sha256(cover).slice(0, 12)}.webp` }),
      },
    }, packed, cover)
    return id
  }

  return {
    /** What a connected device can play. */
    catalogue(): Catalogue {
      const site = readSite()
      const added = store.games().map(({ entry }) => entry)
      const without = new Set([...store.hiddenGames(), ...added.map(({ id }) => id)])
      return { ...site, server: true, games: [...added, ...site.games.filter(({ id }) => !without.has(id))] }
    },
    /** A file of an added game, by its address. */
    file(address: string): Uint8Array | null {
      const entry = store.games().find(({ entry }) => entry.file === address || entry.cover === address)?.entry
      const files = entry && store.gameFiles(entry.id)
      return (files && (address === entry.file ? files.packed : files.cover)) ?? null
    },

    games(): LibraryGame[] {
      const hidden = new Set(store.hiddenGames())
      return [
        ...store.games().map(({ entry: { id, title, ages, labels }, source, sha256 }) => ({ id, title, source, sha256, ages, labels })),
        ...readSite().games.map(({ id, title }) => ({ id, title, ...(hidden.has(id) && { hidden: true }) })),
      ]
    },
    /** Adds an own game. With the id of an own game, only its content is replaced. */
    addOwn({ id, packed, info }: Record<string, unknown>): string {
      const game = asProblem(() => readPacked(packed))
      if (Buffer.byteLength(JSON.stringify(game)) > MAX_GAME) throw new Problem('the game is larger than 5 MB')
      if (id !== undefined) {
        const before = store.games().find(({ entry, source }) => entry.id === id && source === 'local')
        if (!before) throw new Problem('there is no such own game')
        return put(before.entry.id, { source: 'local' }, cleanInfo({ ...before.entry }), game)
      }
      const problem = infoProblem(info, readSite().skills)
      if (problem) throw new Problem(problem)
      const clean = cleanInfo(info as Record<string, unknown>)
      const name = Object.values(clean.title)[0]!.replace(/ł/gi, 'l').normalize('NFD').toLowerCase()
        .replace(/[^a-z0-9 -]/g, '').split(/[ -]+/).filter(Boolean).join('-').slice(0, 30).replace(/-$/, '') || 'game'
      const taken = new Set([...store.games().map(({ entry }) => entry.id), ...readSite().games.map(other => other.id)])
      let free = `local-${name}`
      for (let n = 2; taken.has(free); n++) free = `local-${name}-${n}`
      return put(free, { source: 'local' }, clean, game)
    },
    remove(id: string) {
      if (store.games().some(({ entry }) => entry.id === id)) store.removeGame(id)
      else store.hideGame(id, true)
    },
    restore: (id: string) => store.hideGame(id, false),

    catalogues: () => store.catalogues(),
    async addCatalogue(text: string) {
      const address = folderOf(text)
      const { id, name } = await read(address)
      // The id decides which games an address may update, so a second one needs a decision.
      if (store.catalogues().some(other => other.id === id)) throw new Problem(`a catalogue with the id "${id}" is already in the list; if it has moved, remove the old one first`)
      store.putCatalogue({ id, name, address })
      return id
    },
    removeCatalogue: (id: string) => store.removeCatalogue(id),
    /** The games of a catalogue as they are now, for a parent to choose from. */
    offers,
    async try(id: string, game: string) {
      const { address, entry } = await entryOf(id, game)
      return { packed: await fetchGame(address, entry), info: entry.info }
    },
    /** Adds a game or its new version. The family keeps this copy, whatever happens to the catalogue. */
    async install(id: string, game: string): Promise<string> {
      const { address, entry } = await entryOf(id, game)
      if (entry.withdrawn) throw new Problem(entry.withdrawn)
      const packed = await fetchGame(address, entry)
      const cover = entry.cover && (await download(address + entry.cover, MAX_COVER))
      return put(`${id}_${entry.id}`, { source: id, sha256: entry.sha256 }, entry.info, packed, cover && isCover(cover) ? cover : undefined)
    },
  }
}

export type Library = ReturnType<typeof openLibrary>
