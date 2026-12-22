// Reads the site settings, games and skills, and checks everything that does not need a browser.
import fs from 'node:fs'
import path from 'node:path'
import type { GameInfo, Skill, Text } from '../portal/src/types.ts'
import { isObject } from '../sdk/protocol.ts'

export const root = path.dirname(import.meta.dirname)
const PORTAL_LANGUAGES = ['en', 'pl']
const MEDIA_LICENSES = ['CC0-1.0', 'CC-BY-4.0', 'CC-BY-SA-4.0', 'CC-BY-3.0', 'CC-BY-SA-3.0', 'OFL-1.1', 'MIT', 'Apache-2.0', 'BSD-3-Clause', 'ISC']

export interface Site {
  name: string
  languages: string[]
  sync?: string
  games: { id: string; folder: string; info: GameInfo }[]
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
  Object.entries(value).every(([language, text]) => /^[a-z]{2,3}$/.test(language) && typeof text === 'string' && text.trim() !== '')

const unknownKeys = (data: object, allowed: string[]) => Object.keys(data).filter(key => !allowed.includes(key))

function checkSkill(data: Record<string, unknown>, id: string, report: (text: string) => void) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*(\.[a-z0-9]+(-[a-z0-9]+)*)+$/.test(id)) report('the file name must look like "math.multiplication.json"')
  for (const key of unknownKeys(data, ['title', 'language', 'items', 'replaced'])) report(`unknown field "${key}"`)
  if (!isText(data.title)) report('"title" must hold a text for each language')
  if (data.language !== undefined && !/^[a-z]{2,3}$/.test(String(data.language))) report('"language" must be a language code')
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

function checkInfo(data: Record<string, unknown>, files: string[], skills: Record<string, Skill>, report: (text: string) => void) {
  for (const key of unknownKeys(data, ['sdk', 'title', 'description', 'ages', 'skills', 'authors', 'license', 'credits']))
    report(`game.json: unknown field "${key}"`)
  if (data.sdk !== 1) report('game.json: "sdk" must be 1')
  if (!isText(data.title)) report('game.json: "title" must hold a text for each language')
  if (!isText(data.description)) report('game.json: "description" must hold a text for each language')
  if (isText(data.title) && isText(data.description) && String(Object.keys(data.title).sort()) !== String(Object.keys(data.description).sort()))
    report('game.json: "title" and "description" must use the same languages')
  const ages = data.ages
  if (!Array.isArray(ages) || ages.length !== 2 || !ages.every(Number.isInteger) || ages[0] < 2 || ages[1] > 18 || ages[0] > ages[1])
    report('game.json: "ages" must be [from, to]')
  if (!Array.isArray(data.skills)) report('game.json: "skills" must be a list, empty for a game without right or wrong answers')
  else for (const skill of data.skills) if (!Object.hasOwn(skills, skill)) report(`game.json: there is no skill "${skill}"`)
  if (!Array.isArray(data.authors) || !data.authors.length || !data.authors.every(author => typeof author === 'string' && author))
    report('game.json: "authors" must name at least one person')
  if (typeof data.license !== 'string' || !data.license) report('game.json: "license" is missing')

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
  for (const file of files)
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
    for (const entry of fs.readdirSync(gameFolder, { withFileTypes: true }).filter(item => item.isDirectory())) {
      const id = entry.name
      const game = path.join(gameFolder, id)
      const where = path.relative(process.cwd(), game)
      const report = (text: string) => problems.push(`${where}: ${text}`)
      if (!/^[a-z0-9-]{1,40}$/.test(id)) report('the folder name may use only lowercase letters, digits and hyphens, at most 40')
      checkPrefix(folder, id, where)
      const files = listFiles(game)
      const missing = ['game.json', 'index.html', 'cover.webp'].filter(file => !files.includes(file))
      for (const file of missing) report(`${file} is missing${file === 'cover.webp' ? '; make one with "npm run cover"' : ''}`)
      if (missing.includes('game.json')) continue
      const data = readJson(path.join(game, 'game.json'), problems)
      const before = problems.length
      checkInfo(data, files, site.skills, report)
      if (site.games.some(other => other.id === id)) report(`another folder already has a game "${id}"`)
      if (problems.length === before && !missing.length) site.games.push({ id, folder: game, info: data as unknown as GameInfo })
    }
  }
  return site
}
