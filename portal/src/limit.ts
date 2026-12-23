// The daily limit of a child. It is calculated from records, so it works offline and across devices.
import { playTime } from './playtime.ts'
import { localTime } from './records.ts'
import type { DataRecord, Limit, LimitRecord } from './records.ts'

export const WARN = 5 * 60 // seconds left
export const GRACE = 3 * 60 // seconds to finish an open round

const today = (now: Date) => localTime(now).slice(0, 10)
export const limitOf = (records: DataRecord[], profile: string) =>
  records.find((record): record is LimitRecord => record.kind === 'limit' && record.profile === profile)?.data

/** Seconds a child may still play today, negative after playing longer, or null without a limit. */
export function timeLeft(records: DataRecord[], profile: string, now = new Date()): number | null {
  const limit = limitOf(records, profile)
  if (!limit || limit.minutes === null) return null
  const played = playTime(records.filter(record => record.profile === profile), now).reduce((sum, game) => sum + game.today, 0)
  return Math.round((limit.minutes + (limit.extra?.day === today(now) ? limit.extra.minutes : 0)) * 60 - played)
}

/** Gives more time today. It counts from now, also when the child has already played too long. */
export function withExtra(limit: Limit, left: number, minutes: number, now = new Date()): Limit {
  const day = today(now)
  const before = limit.extra?.day === day ? limit.extra.minutes : 0
  return { ...limit, extra: { day, minutes: before + minutes + Math.max(0, -left) / 60 } }
}

/** What the player does now: go on, say how much is left, or end the game. */
export function verdict(left: number | null, inRound: boolean): 'play' | 'warn' | 'finish' | 'end' {
  if (left === null || left > WARN) return 'play'
  if (left > 0) return 'warn'
  return inRound && left > -GRACE ? 'finish' : 'end'
}
