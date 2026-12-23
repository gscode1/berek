// Reads the site settings, games and skills, and checks everything that does not need a browser.
import fs from 'node:fs'
import path from 'node:path'
import { fitting, isLanguage } from '../portal/src/language.ts'
import type { GameInfo, Skill, Text } from '../portal/src/types.ts'
import { isObject } from '../sdk/protocol.ts'

export const root = path.dirname(import.meta.dirname)
const PORTAL_LANGUAGES = ['en', 'pl']
const MEDIA_LICENSES = ['CC0-1.0', 'CC-BY-4.0', 'CC-BY-SA-4.0', 'CC-BY-3.0', 'CC-BY-SA-3.0', 'OFL-1.1', 'MIT', 'Apache-2.0', 'BSD-3-Clause', 'ISC']

const LABELS = ['fighting', 'scary', 'gambling', 'bad-language', 'flashing']

export interface Site {
  name: string
  languages: string[]
  sync?: string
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

const isText = (value: unknown): value is Text =>
  isObject(value) && Object.keys(value).length > 0 &&
  Object.entries(value).every(([language, text]) => isLanguage(language) && typeof text === 'string' && text.trim() !== '')

const unknownKeys = (data: object, allowed: string[]) => Object.keys(data).filter(key => !allowed.includes(key))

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

const isList = (value: unknown): value is string[] => Array.isArray(value) && value.every(item => typeof item === 'string' && item)

/** Fills in what may be missing. Languages are the ones of the title, unless the game says otherwise. */
export const withDefaults = (data: Record<string, unknown>) => ({
  sdk: 1, description: {}, languages: isObject(data.title) ? Object.keys(data.title) : [], skills: [], authors: [], license: '', credits: [], ...data,
}) as unknown as GameInfo

/** Checks game.json. Only the title is always needed; a game that others can choose needs more. */
export function checkInfo(data: Record<string, unknown>, files: string[], skills: Record<string, Skill>, report: (text: string) => void, official: boolean) {
  const has = (field: string) => official || data[field] !== undefined
  for (const key of unknownKeys(data, ['sdk', 'title', 'description', 'languages', 'ages', 'skills', 'subject', 'labels', 'needs', 'authors', 'license', 'credits']))
    report(`game.json: unknown field "${key}"`)
  if (data.sdk !== undefined && data.sdk !== 1) report('game.json: "sdk" must be 1')
  if (!isText(data.title)) report('game.json: "title" must hold a text for each language')
  if (has('description') && !isText(data.description)) report('game.json: "description" must hold a text for each language')
  if (has('languages') && !(Array.isArray(data.languages) && data.languages.every(isLanguage)))
    report('game.json: "languages" must list the languages a child can play in, such as ["en", "pt-BR"], or be empty if nothing has to be understood')
  else if (official) for (const language of data.languages as string[]) for (const field of ['title', 'description'])
    if (isText(data[field]) && !fitting(language, Object.keys(data[field]))) report(`game.json: "${field}" has no text for "${language}"`)
  const ages = data.ages
  if (has('ages') && (!Array.isArray(ages) || ages.length !== 2 || !ages.every(Number.isInteger) || ages[0] < 1 || ages[1] > 99 || ages[0] > ages[1]))
    report('game.json: "ages" must be [from, to]; 99 means no upper age')
  if (data.skills !== undefined && !isList(data.skills)) report('game.json: "skills" must be a list')
  else for (const skill of data.skills as string[] ?? []) if (!Object.hasOwn(skills, skill)) report(`game.json: there is no skill "${skill}"`)
  if (data.subject !== undefined && !/^[a-z0-9-]+$/.test(String(data.subject))) report('game.json: "subject" must be one word, such as "math"')
  if (has('labels') && !(isList(data.labels) && data.labels.every(label => LABELS.includes(label))))
    report(`game.json: "labels" may list only ${LABELS.join(', ')}, or be empty if none apply`)
  if (data.needs !== undefined && !(Array.isArray(data.needs) && !data.needs.length)) report('game.json: "needs" names something this version of Berek does not have')
  if (has('authors') && !(isList(data.authors) && data.authors.length)) report('game.json: "authors" must name at least one person')
  if (has('license') && (typeof data.license !== 'string' || !data.license)) report('game.json: "license" is missing')

  if (!has('credits')) return
  if (!Array.isArray(data.credits)) return report('game.json: "credits" must be a list')
  const covered = new Set<string>()
  for (const credit of data.credits) {
    if (!isObject(credit) || typeof credit.path !== 'string' || typeof credit.source !== 'string' || !credit.source) {
      report('game.json: every credit needs "path" and "source"')
      continue
    }
    const matches = files.filter(file => file === credit.path || (String(credit.path).endsWith('/') && file.startsWith(String(credit.path))))
    if (!matches.length) report(`game.json: credit "${credit.path}" matches no file; a folder ends with "/"`)
    for (const file of matches) covered.add(file)
    if (credit.source === 'own') continue
    if (typeof credit.author !== 'string' || !credit.author) report(`game.json: credit "${credit.path}" needs an author`)
    if (!MEDIA_LICENSES.includes(String(credit.license)))
      report(`game.json: credit "${credit.path}" needs a licence from this list: ${MEDIA_LICENSES.join(', ')}`)
  }
  if (official) for (const file of files)
    if (/^(assets|vendor)\//.test(file) && !covered.has(file)) report(`game.json: no credit covers "${file}"`)
}

/** Loads all content named in a site settings file. Problems are collected, not thrown. */
export function loadSite(settingsFile = path.join(root, 'site.json')): Site {
  const problems: string[] = []
  const settings = readJson(settingsFile, problems)
  const base = path.dirname(path.resolve(settingsFile))
  const site: Site = { name: String(settings.name ?? 'Berek'), languages: PORTAL_LANGUAGES, games: [], skills: {}, problems, folders: [] }

  for (const key of unknownKeys(settings, ['name', 'languages', 'content', 'sync'])) problems.push(`${settingsFile}: unknown field "${key}"`)
  if (settings.languages !== undefined) {
    const languages = settings.languages
    if (!Array.isArray(languages) || !languages.length || !languages.every(language => PORTAL_LANGUAGES.includes(language)))
      problems.push(`${settingsFile}: "languages" may list only ${PORTAL_LANGUAGES.join(', ')}`)
    else site.languages = languages
  }
  if (settings.sync !== undefined) {
    if (typeof settings.sync === 'string' && /^(https:\/\/|http:\/\/localhost[:/]|\.\/)/.test(settings.sync)) site.sync = settings.sync
    else problems.push(`${settingsFile}: "sync" must start with https:// or, on the same host, with ./`)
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
      checkInfo(data, files, site.skills, report, official)
      if (problems.length === before) site.games.push({ id, folder: game, official, info: withDefaults(data) })
    }
  }
  return site
}
