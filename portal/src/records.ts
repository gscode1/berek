// The one record shape used for storage, backups and sync, and the check for records from outside.
import { answerProblem, isObject, MAX_ANSWERS, MAX_SAVE } from '../../sdk/protocol.ts'
import type { Answer } from '../../sdk/protocol.ts'
import { isLanguage } from '../../contract/language.ts'

export interface Profile {
  nickname: string
  picture: string
  /** Language of Berek and the games for this child. Without it, the one of the device. */
  language?: string
}

export interface RoundAnswer extends Answer {
  /** UTC time. */
  time: string
}

export interface Round {
  game: string
  version: string
  /** Start in local time with the UTC offset, so that local days are known later. */
  start: string
  /** Play time without pauses. */
  seconds: number
  completed: boolean
  /** Marked "not my child" by a parent. */
  ignored: boolean
  answers: RoundAnswer[]
}

export interface Save {
  game: string
  version: string
  state: unknown
}

/** What one child played on one device in one day. Only that device writes it, so devices never overwrite each other. */
export interface Play {
  /** Local date, "2026-12-23". */
  day: string
  /** Seconds for each game. */
  games: Record<string, number>
}

/** What a parent allows. Only a parent session can send it to the server. */
export interface Limit {
  /** Minutes a day, or null for no limit. */
  minutes: number | null
  /** More time on one day only. */
  extra?: { day: string; minutes: number }
}

interface Base {
  /** UUID; for a save "<profile>:<game>", for playing time "<profile>:time.<device>.<day>", for a limit "<profile>:time.limit". */
  id: string
  /** For a profile record its own id. */
  profile: string
  /** UTC time. */
  updated: string
}
export type ProfileRecord = Base & { kind: 'profile'; data: Profile }
export type RoundRecord = Base & { kind: 'round'; data: Round }
export type SaveRecord = Base & { kind: 'save'; data: Save }
export type PlayRecord = Base & { kind: 'play'; data: Play }
export type LimitRecord = Base & { kind: 'limit'; data: Limit }
export type DataRecord = ProfileRecord | RoundRecord | SaveRecord | PlayRecord | LimitRecord

export const MAX_NICKNAME = 20

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
/** A game from another catalogue has the id of the catalogue in front. */
const GAME = /^([a-z0-9-]{2,20}_)?[a-z0-9-]{1,40}$/
const DATE = /^\d{4}-\d\d-\d\d$/
/** The same as on the server, which refuses a whole request for one bad id. */
const ID = /^[0-9a-f-]{36}(:[a-z0-9._-]{1,80})?$/
const UTC = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,3})?Z$/
const LOCAL = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d[+-]\d\d:\d\d$/

const isTime = (value: unknown, form: RegExp) => typeof value === 'string' && form.test(value) && !Number.isNaN(Date.parse(value))
const isMinutes = (value: unknown) => typeof value === 'number' && value >= 0 && value <= 10_000
const isShort = (value: unknown, max: number) => typeof value === 'string' && value.length <= max

function isRoundAnswer(value: unknown): value is RoundAnswer {
  if (!isObject(value) || !isTime(value.time, UTC)) return false
  const { skill, item } = value
  if (!isShort(skill, 100) || !isShort(item, 100)) return false
  // Skills change over time, so an old answer only has to be well formed.
  return answerProblem(value, { [skill as string]: [item as string] }) === null
}

/** Checks a record from a backup or the family server, which may be damaged or made by someone else. */
export function isRecord(value: unknown): value is DataRecord {
  if (!isObject(value) || !isObject(value.data)) return false
  const { id, profile, kind, updated, data } = value
  if (typeof id !== 'string' || !ID.test(id) || typeof profile !== 'string' || !UUID.test(profile) || !isTime(updated, UTC)) return false
  if (!UUID.test(id) && !id.startsWith(`${profile}:`)) return false
  if (kind === 'profile') return id === profile && isShort(data.nickname, MAX_NICKNAME) && isShort(data.picture, 20) && (data.language === undefined || isLanguage(data.language))
  if (kind === 'play') return isTime(data.day, DATE) && new RegExp(`^${profile}:time\\.[0-9a-f]{8}\\.${data.day}$`).test(id) && isObject(data.games) &&
    Object.entries(data.games).every(([game, seconds]) => GAME.test(game) && typeof seconds === 'number' && seconds >= 0 && seconds <= 90_000)
  if (kind === 'limit') return id === `${profile}:time.limit` && (data.minutes === null || isMinutes(data.minutes)) &&
    (data.extra === undefined || (isObject(data.extra) && isTime(data.extra.day, DATE) && isMinutes(data.extra.minutes)))
  // A newer version of Berek made it. It is kept as it is, because it would not be sent again.
  if (kind !== 'round' && kind !== 'save') return typeof kind === 'string' && /^[a-z]{1,20}$/.test(kind) && JSON.stringify(data).length <= MAX_SAVE
  if (typeof data.game !== 'string' || !GAME.test(data.game) || !isShort(data.version, 40)) return false
  if (kind === 'save') return id === `${profile}:${data.game}` && data.state !== undefined && JSON.stringify(data.state).length <= MAX_SAVE
  return UUID.test(id) && isTime(data.start, LOCAL) &&
    typeof data.seconds === 'number' && data.seconds >= 0 && data.seconds < 1e6 &&
    typeof data.completed === 'boolean' && typeof data.ignored === 'boolean' &&
    Array.isArray(data.answers) && data.answers.length <= MAX_ANSWERS && data.answers.every(isRoundAnswer)
}

const two = (value: number) => String(Math.floor(Math.abs(value))).padStart(2, '0')

/** Local time with its UTC offset, for example "2026-12-22T19:30:00+01:00". */
export function localTime(date: Date): string {
  const offset = -date.getTimezoneOffset()
  const local = new Date(date.getTime() + offset * 60_000).toISOString().slice(0, 19)
  return `${local}${offset < 0 ? '-' : '+'}${two(offset / 60)}:${two(offset % 60)}`
}
