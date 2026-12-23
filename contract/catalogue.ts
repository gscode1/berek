// Published catalogues and packed games (sections 1 and 3 of docs/contract.md).
import type { GameInfo, PackedGame } from '../portal/src/types.ts'
import { checkInfo, isObject, isText, withDefaults } from './info.ts'

export const MAX_CATALOGUE = 2_000_000 // bytes
export const MAX_GAME = 5_000_000
export const MAX_COVER = 1_000_000

const GAME_ID = /^[a-z0-9-]{1,40}$/
export const isCatalogueId = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-z0-9-]{2,20}$/.test(value) && value !== 'berek' && value !== 'local'

export interface Entry {
  id: string
  /** Identifies the content and has no order. */
  version: string
  file: string
  sha256: string
  bytes: number
  cover?: string
  info: GameInfo
  /** Why the game should no longer be used. */
  withdrawn?: string
  /** Why this copy of Berek cannot take the game. */
  problem?: string
}

export interface PublishedCatalogue {
  id: string
  name: string
  games: Entry[]
}

const isShort = (value: unknown, max: number): value is string => typeof value === 'string' && value !== '' && value.length <= max
/** An address below the catalogue: no other host, no way up. */
const isBelow = (value: unknown): value is string => isShort(value, 300) && /^[\w-][\w.-]*(\/[\w-][\w.-]*)*$/.test(value)

/** The first problem of what a game says about itself, for a copy of Berek with these skills. */
export function infoProblem(info: unknown, skills: Record<string, unknown>): string | undefined {
  if (!isObject(info)) return 'game.json is missing'
  const problems: string[] = []
  checkInfo(info, { skills }, text => problems.push(text.replace('game.json: ', '')))
  return problems[0]
}

/** Reads catalogue.json. Broken entries are left out, and entries this copy cannot take carry the reason. */
export function readCatalogue(data: unknown, skills: Record<string, unknown>): PublishedCatalogue {
  if (!isObject(data)) throw new Error('this is not a catalogue')
  if (typeof data.format === 'number' && data.format > 1) throw new Error('this catalogue needs a newer version of Berek')
  if (data.format !== 1 || !isShort(data.name, 100) || !Array.isArray(data.games)) throw new Error('this is not a catalogue')
  if (!isCatalogueId(data.id)) throw new Error('the id of this catalogue is not valid or reserved')
  const games = new Map<string, Entry>()
  for (const game of data.games) {
    if (!isObject(game) || !isShort(game.id, 40) || !GAME_ID.test(game.id) || games.has(game.id)) continue
    if (!isShort(game.version, 40) || !isBelow(game.file) || typeof game.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(game.sha256)) continue
    if (!Number.isSafeInteger(game.bytes) || !isObject(game.info) || !isText(game.info.title)) continue
    const problem = (game.bytes as number) > MAX_GAME ? 'the game is larger than 5 MB' : infoProblem(game.info, skills)
    games.set(game.id, {
      id: game.id, version: game.version, file: game.file, sha256: game.sha256, bytes: game.bytes as number,
      // Whatever else a refused game says may have any form, so only its name is kept.
      info: cleanInfo(problem ? { title: game.info.title } : game.info),
      ...(isBelow(game.cover) && { cover: game.cover }), ...(isShort(game.withdrawn, 500) && { withdrawn: game.withdrawn }), ...(problem && { problem }),
    })
  }
  return { id: data.id, name: data.name, games: [...games.values()] }
}

/** Only the known fields, with defaults for what is missing. */
export function cleanInfo(data: Record<string, unknown>): GameInfo {
  const { sdk, title, description, languages, ages, skills, subject, labels, authors, license, credits } = data
  const known = Object.entries({ sdk, title, description, languages, ages, skills, subject, labels, authors, license, credits })
  return withDefaults(Object.fromEntries(known.filter(([, value]) => value !== undefined)))
}

/** The game of a packed file, or an error that says what is wrong. */
export function readPacked(data: unknown): PackedGame {
  if (isObject(data) && typeof data.format === 'number' && data.format > 1) throw new Error('this game needs a newer version of Berek')
  if (!isObject(data) || data.format !== 1 || typeof data.html !== 'string' || !data.html.trim()) throw new Error('this is not a packed game')
  const files: PackedGame['files'] = {}
  for (const [name, file] of Object.entries(isObject(data.files) ? data.files : {})) {
    if (!isObject(file) || typeof file.type !== 'string' || typeof file.data !== 'string') throw new Error(`the file "${name}" in this game is damaged`)
    files[name] = { type: file.type, data: file.data }
  }
  return { format: 1, html: data.html, files }
}

/** A cover is a WebP picture of a sensible size. */
export const isCover = (data: Uint8Array) =>
  data.length <= MAX_COVER && new TextDecoder('latin1').decode(data.subarray(0, 4)) === 'RIFF' && new TextDecoder('latin1').decode(data.subarray(8, 12)) === 'WEBP'
