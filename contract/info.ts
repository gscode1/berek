// What a game says about itself, and the check for it (section 1 of docs/contract.md).
// Used by the tools for authors and by the family server for games from elsewhere.
import type { GameInfo, Text } from '../portal/src/types.ts'
import { fitting, isLanguage } from './language.ts'

export const LABELS = ['fighting', 'scary', 'gambling', 'bad-language', 'flashing']

const MEDIA_LICENSES = ['CC0-1.0', 'CC-BY-4.0', 'CC-BY-SA-4.0', 'CC-BY-3.0', 'CC-BY-SA-3.0', 'OFL-1.1', 'MIT', 'Apache-2.0', 'BSD-3-Clause', 'ISC']

export const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

export const isText = (value: unknown): value is Text =>
  isObject(value) && Object.keys(value).length > 0 &&
  Object.entries(value).every(([language, text]) => isLanguage(language) && typeof text === 'string' && text.trim() !== '')

export const unknownKeys = (data: object, allowed: string[]) => Object.keys(data).filter(key => !allowed.includes(key))

const isList = (value: unknown): value is string[] => Array.isArray(value) && value.every(item => typeof item === 'string' && item)

/** Fills in what may be missing. Languages are the ones of the title, unless the game says otherwise. */
export const withDefaults = (data: Record<string, unknown>) => ({
  sdk: 1, description: {}, languages: isObject(data.title) ? Object.keys(data.title) : [], skills: [], authors: [], license: '', credits: [], ...data,
}) as unknown as GameInfo

interface Rules {
  /** The skills Berek has, by id. */
  skills: Record<string, unknown>
  /** The files of the game, while its author checks it. */
  files?: string[]
  /** For a game that others can choose: more than the title is needed. */
  complete?: boolean
}

/** Checks game.json. */
export function checkInfo(data: Record<string, unknown>, { skills, files, complete = false }: Rules, report: (text: string) => void) {
  const has = (field: string) => complete || data[field] !== undefined
  // Usually typing mistakes, so an author hears about them. Berek itself ignores them.
  if (files) for (const key of unknownKeys(data, ['sdk', 'title', 'description', 'languages', 'ages', 'skills', 'subject', 'labels', 'needs', 'authors', 'license', 'credits']))
    report(`game.json: unknown field "${key}"`)
  if (data.sdk !== undefined && data.sdk !== 1) report('game.json: "sdk" must be 1')
  if (!isText(data.title)) report('game.json: "title" must hold a text for each language')
  if (has('description') && !isText(data.description)) report('game.json: "description" must hold a text for each language')
  if (has('languages') && !(Array.isArray(data.languages) && data.languages.every(isLanguage)))
    report('game.json: "languages" must list the languages a child can play in, such as ["en", "pt-BR"], or be empty if nothing has to be understood')
  else if (complete) for (const language of data.languages as string[]) for (const field of ['title', 'description'])
    if (isText(data[field]) && !fitting(language, Object.keys(data[field]))) report(`game.json: "${field}" has no text for "${language}"`)
  const ages = data.ages
  if (has('ages') && (!Array.isArray(ages) || ages.length !== 2 || !ages.every(Number.isInteger) || ages[0] < 1 || ages[1] > 99 || ages[0] > ages[1]))
    report('game.json: "ages" must be [from, to]; 99 means no upper age')
  if (data.skills !== undefined && !isList(data.skills)) report('game.json: "skills" must be a list')
  else for (const skill of data.skills as string[] ?? []) if (!Object.hasOwn(skills, skill)) report(`game.json: there is no skill "${skill}"`)
  if (data.subject !== undefined && !(typeof data.subject === 'string' && /^[a-z0-9-]+$/.test(data.subject))) report('game.json: "subject" must be one word, such as "math"')
  // Berek shows a label it does not know as written, because a newer version may have added it.
  if (has('labels') && !(isList(data.labels) && (!files || data.labels.every(label => LABELS.includes(label)))))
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
    const matches = !files ? [] : files.filter(file => file === credit.path || (String(credit.path).endsWith('/') && file.startsWith(String(credit.path))))
    if (files && !matches.length) report(`game.json: credit "${credit.path}" matches no file; a folder ends with "/"`)
    for (const file of matches) covered.add(file)
    if (credit.source === 'own') continue
    if (typeof credit.author !== 'string' || !credit.author) report(`game.json: credit "${credit.path}" needs an author`)
    if (typeof credit.license !== 'string' || !MEDIA_LICENSES.includes(credit.license))
      report(`game.json: credit "${credit.path}" needs a licence from this list: ${MEDIA_LICENSES.join(', ')}`)
  }
  if (complete && files) for (const file of files)
    if (/^(assets|vendor)\//.test(file) && !covered.has(file)) report(`game.json: no credit covers "${file}"`)
}
