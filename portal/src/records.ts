// The one record shape used for storage, backups and sync, and the check for records from outside.
import { answerProblem, isObject, MAX_ANSWERS, MAX_SAVE } from '../../sdk/protocol.ts'
import type { Answer } from '../../sdk/protocol.ts'

export interface Profile {
  nickname: string
  picture: string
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

interface Base {
  /** UUID; for a save "<profile>:<game>". */
  id: string
  /** For a profile record its own id. */
  profile: string
  /** UTC time. */
  updated: string
}
export type ProfileRecord = Base & { kind: 'profile'; data: Profile }
export type RoundRecord = Base & { kind: 'round'; data: Round }
export type SaveRecord = Base & { kind: 'save'; data: Save }
export type DataRecord = ProfileRecord | RoundRecord | SaveRecord

export const MAX_NICKNAME = 20

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const GAME = /^[a-z0-9-]{1,40}$/
const UTC = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,3})?Z$/
const LOCAL = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d[+-]\d\d:\d\d$/

const isTime = (value: unknown, form: RegExp) => typeof value === 'string' && form.test(value) && !Number.isNaN(Date.parse(value))
const isShort = (value: unknown, max: number) => typeof value === 'string' && value.length <= max

function isRoundAnswer(value: unknown): value is RoundAnswer {
  if (!isObject(value) || !isTime(value.time, UTC)) return false
  const { skill, item } = value
  if (!isShort(skill, 100) || !isShort(item, 100)) return false
  // Skills change over time, so an old answer only has to be well formed.
  return answerProblem(value, { [skill as string]: [item as string] }) === null
}

/** Checks a record from a backup or the sync server, which may be damaged or made by someone else. */
export function isRecord(value: unknown): value is DataRecord {
  if (!isObject(value) || !isObject(value.data)) return false
  const { id, profile, kind, updated, data } = value
  if (typeof id !== 'string' || typeof profile !== 'string' || !UUID.test(profile) || !isTime(updated, UTC)) return false
  if (kind === 'profile') return id === profile && isShort(data.nickname, MAX_NICKNAME) && isShort(data.picture, 20)
  if (typeof data.game !== 'string' || !GAME.test(data.game) || !isShort(data.version, 40)) return false
  if (kind === 'save') return id === `${profile}:${data.game}` && data.state !== undefined && JSON.stringify(data.state).length <= MAX_SAVE
  return kind === 'round' && UUID.test(id) && isTime(data.start, LOCAL) &&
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
