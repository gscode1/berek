// How long a child has played. Berek measures it itself, so it works for every game.
import { localDay } from './progress.ts'
import type { DataRecord } from './records.ts'

const DAY = 86_400_000
const dayOf = (date: string) => Date.parse(date) / DAY
/** Today at this place, in days since 1970. */
const today = (now: Date) => Math.floor((now.getTime() - now.getTimezoneOffset() * 60_000) / DAY)

export interface GameTime {
  game: string
  /** Seconds. */
  today: number
  week: number
  month: number
  /** Days since 1970, so that it can be written as a date without a time zone. */
  lastDay: number
}

/** Playing time of one child for each game, most recently played first. */
export function playTime(records: DataRecord[], now = new Date()): GameTime[] {
  const days = new Map<string, { game: string; day: number; seconds: number }>()
  const add = (game: string, day: number, seconds: number) => {
    const key = `${day} ${game}`
    days.set(key, { game, day, seconds: (days.get(key)?.seconds ?? 0) + seconds })
  }
  for (const record of records)
    if (record.kind === 'play') for (const [game, seconds] of Object.entries(record.data.games)) add(game, dayOf(record.data.day), seconds)
  // Days from before Berek measured time itself have only the length of their rounds.
  const measured = new Set(days.keys())
  for (const record of records) {
    if (record.kind !== 'round' || record.data.ignored) continue
    const { game, start, seconds } = record.data
    const day = localDay(start, start)
    if (!measured.has(`${day} ${game}`)) add(game, day, seconds)
  }
  return [...Map.groupBy(days.values(), ({ game }) => game)].map(([game, list]) => {
    const since = (count: number) => list.filter(({ day }) => day > today(now) - count).reduce((sum, { seconds }) => sum + seconds, 0)
    return { game, today: since(1), week: since(7), month: since(30), lastDay: Math.max(...list.map(({ day }) => day)) }
  }).sort((a, b) => b.lastDay - a.lastDay || b.week - a.week)
}
