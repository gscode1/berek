// Reads the site settings, games and skills, and checks everything that does not need a browser.
import fs from 'node:fs'
import path from 'node:path'
import { isCatalogueId } from '../contract/catalogue.ts'
import { checkInfo, isObject, isText, unknownKeys, withDefaults } from '../contract/info.ts'
import { isLanguage } from '../contract/language.ts'
import type { GameInfo, Skill } from '../portal/src/types.ts'

export const root = path.dirname(import.meta.dirname)
const PORTAL_LANGUAGES = ['en', 'pl']

export interface Site {
  name: string
  /** The id of the published catalogue, if there is one. */
  id?: string
  languages: string[]
  /** `file` names the only file of a game without a folder. Our own games have stricter rules. */
  games: { id: string; folder: string; file?: string; official: boolean; info: GameInfo }[]
  skills: Record<string, Skill>
  /** Everything wrong with the content, as "where: what". */
  problems: string[]
  /** The content folders, as absolute paths. */
  folders: string[]
}

export const listFiles = (folder: string): string[] =>
  fs.readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile() && !entry.name.startsWith('.'))
    .map(entry => path.relative(folder, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))
    .sort()

function readJson(file: string, problems: string[]): Record<string, unknown> {
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'))
    if (isObject(data)) return data
    problems.push(`${file}: must be a JSON object`)
  } catch (error) {
    problems.push(`${file}: ${(error as Error).message}`)
  }
  return {}
}

function checkSkill(data: Record<string, unknown>, id: string, report: (text: string) => void) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*(\.[a-z0-9]+(-[a-z0-9]+)*)+$/.test(id)) report('the file name must look like "math.multiplication.json"')
  for (const key of unknownKeys(data, ['title', 'language', 'items', 'replaced'])) report(`unknown field "${key}"`)
  if (!isText(data.title)) report('"title" must hold a text for each language')
  if (data.language !== undefined && !isLanguage(data.language)) report('"language" must be a language code')
  if (!isObject(data.items) || !Object.keys(data.items).length) return report('"items" must list at least one item')
  for (const [item, text] of Object.entries(data.items)) {
    if (!/^[a-z0-9.-]+$/.test(item)) report(`item id "${item}" may use only lowercase letters, digits, dots and hyphens`)
    if (!isText(text) && (typeof text !== 'string' || !text.trim())) report(`item "${item}" needs a text for parents`)
  }
  if (data.replaced === undefined) return
  if (!isObject(data.replaced)) return report('"replaced" must map old ids to new ones')
  for (const [old, current] of Object.entries(data.replaced)) {
    if (Object.hasOwn(data.items, old)) report(`"${old}" is replaced, so it cannot stay in "items"`)
    if (!Object.hasOwn(data.items, String(current))) report(`"${old}" is replaced by "${current}", which is not in "items"`)
  }
}

/** Loads all content named in a site settings file. Problems are collected, not thrown. */
export function loadSite(settingsFile = path.join(root, 'site.json')): Site {
  const problems: string[] = []
  const settings = readJson(settingsFile, problems)
  const base = path.dirname(path.resolve(settingsFile))
  const site: Site = { name: String(settings.name ?? 'Berek'), languages: PORTAL_LANGUAGES, games: [], skills: {}, problems, folders: [] }

  for (const key of unknownKeys(settings, ['name', 'id', 'languages', 'content'])) problems.push(`${settingsFile}: unknown field "${key}"`)
  if (settings.id !== undefined) {
    if (isCatalogueId(settings.id)) site.id = settings.id
    else problems.push(`${settingsFile}: "id" must have 2 to 20 lowercase letters, digits or hyphens; "berek" and "local" are reserved`)
  }
  if (settings.languages !== undefined) {
    const languages = settings.languages
    if (!Array.isArray(languages) || !languages.length || !languages.every(language => PORTAL_LANGUAGES.includes(language)))
      problems.push(`${settingsFile}: "languages" may list only ${PORTAL_LANGUAGES.join(', ')}`)
    else site.languages = languages
  }

  const content = settings.content ?? ['.']
  if (!Array.isArray(content) || !content.every(folder => typeof folder === 'string')) {
    problems.push(`${settingsFile}: "content" must list folders`)
    return site
  }
  const folders = (site.folders = content.map(folder => path.resolve(base, folder)))
  // Private ids need a prefix, so that a later game of ours can never clash with them.
  const checkPrefix = (folder: string, id: string, where: string) => {
    if (folder !== root && !id.startsWith('local-')) problems.push(`${where}: the id of private content must start with "local-"`)
    if (folder === root && id.startsWith('local-')) problems.push(`${where}: "local-" is reserved for private content`)
  }

  for (const folder of folders) {
    if (!fs.existsSync(folder)) problems.push(`${settingsFile}: there is no folder "${folder}"`)
    const skillFolder = path.join(folder, 'skills')
    if (!fs.existsSync(skillFolder)) continue
    for (const file of fs.readdirSync(skillFolder).filter(name => name.endsWith('.json')).sort()) {
      const id = file.slice(0, -5)
      const where = path.relative(process.cwd(), path.join(skillFolder, file))
      const data = readJson(path.join(skillFolder, file), problems)
      checkSkill(data, id, text => problems.push(`${where}: ${text}`))
      checkPrefix(folder, id, where)
      if (Object.hasOwn(site.skills, id)) problems.push(`${where}: another folder already has a skill "${id}"`)
      site.skills[id] = data as unknown as Skill
    }
  }

  for (const folder of folders) {
    const gameFolder = path.join(folder, 'games')
    if (!fs.existsSync(gameFolder)) continue
    const official = folder === root
    for (const entry of fs.readdirSync(gameFolder, { withFileTypes: true })) {
      // A single HTML file is a whole game, called by its name.
      const file = entry.isFile() && entry.name.endsWith('.html') ? entry.name : undefined
      if (!file && !entry.isDirectory()) continue
      const id = file ? file.slice(0, -5) : entry.name
      const game = path.join(gameFolder, entry.name)
      const where = path.relative(process.cwd(), game)
      const before = problems.length
      const report = (text: string) => problems.push(`${where}: ${text}`)
      if (!/^[a-z0-9-]{1,40}$/.test(id)) report('the name may use only lowercase letters, digits and hyphens, at most 40')
      checkPrefix(folder, id, where)
      if (site.games.some(other => other.id === id)) report(`there is already a game "${id}"`)
      if (file) {
        const html = fs.readFileSync(game, 'utf8')
        const title = html.match(/<title>\s*([^<]*?)\s*<\/title>/i)?.[1]
        const language = html.match(/<html\b[^>]*\slang\s*=\s*["']?([\w-]+)/i)?.[1]
        if (official) report('our own games need a folder with game.json')
        if (!title) report('the page needs a <title>, which becomes the name of the game')
        if (problems.length === before) site.games.push({ id, folder: gameFolder, file, official, info: withDefaults({ title: { [isLanguage(language) ? language : 'en']: title } }) })
        continue
      }
      const files = listFiles(game)
      const missing = ['game.json', 'index.html', ...(official ? ['cover.webp'] : [])].filter(name => !files.includes(name))
      for (const name of missing) report(`${name} is missing${name === 'cover.webp' ? '; make one with "npm run cover"' : ''}`)
      if (missing.includes('game.json')) continue
      const data = readJson(path.join(game, 'game.json'), problems)
      checkInfo(data, { skills: site.skills, files, complete: official }, report)
      if (problems.length === before) site.games.push({ id, folder: game, official, info: withDefaults(data) })
    }
  }
  return site
}
