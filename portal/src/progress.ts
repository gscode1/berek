// Item states and reviews (PRD section 7). Calculated from the answers, never stored.
import type { ItemStatus } from '../../sdk/protocol.ts'
import type { Round } from './records.ts'
import type { Skill } from './types.ts'

const ENOUGH_EVIDENCE = 2.5
const ENOUGH_DAYS = 2
const RECENT_ROUNDS = 5
const RECENT_MISTAKES = 2
const REVIEW_DAYS = [1, 3, 7, 14, 30]

export interface ItemProgress extends ItemStatus {
  item: string
  /** All answers, including those that do not count. */
  answers: number
  /** Rounds with a mistake among the last rounds that asked the item. */
  recentMistakes: number
  /** How many rounds that covers, at most five. */
  recentRounds: number
  lastMistake: string
  /** Wrong answers and how often each was given, most frequent first. */
  given: [answer: string, times: number][]
}

const DAY = 86_400_000

/** Days since 1970 at the place where the round was played. */
export function localDay(time: string, start: string): number {
  const [, sign, hours, minutes] = start.match(/([+-])(\d\d):(\d\d)$/)!
  const offset = (Number(hours) * 60 + Number(minutes)) * (sign === '-' ? -1 : 1)
  return Math.floor((Date.parse(time) + offset * 60_000) / DAY)
}

function itemProgress(item: string, rounds: { round: Round; answers: Round['answers'] }[], today: number): ItemProgress {
  let evidence = 0
  let days = new Set<number>()
  let due: number | undefined
  let step = -1
  let uncountedDue = 0
  let lastMistake = ''
  const mistakes: boolean[] = []
  const given = new Map<string, number>()

  for (const { round, answers } of rounds) {
    const counted = answers.filter(answer => answer.counts !== false)
    const dayOf = (time: string) => localDay(time, round.start)
    if (!counted.length) {
      uncountedDue = dayOf(answers.at(-1)!.time) + 1
      continue
    }

    const first = counted[0]!
    if (first.correct) {
      const day = dayOf(first.time)
      evidence += first.choices ? 1 - 1 / first.choices : 1
      days.add(day)
      if (due === undefined || day >= due) {
        step = Math.min(step + 1, REVIEW_DAYS.length - 1)
        due = day + REVIEW_DAYS[step]!
      }
    }

    const wrong = counted.filter(answer => !answer.correct)
    mistakes.push(wrong.length > 0)
    for (const answer of wrong) if (answer.given) given.set(answer.given, (given.get(answer.given) ?? 0) + 1)
    if (wrong.length) {
      lastMistake = wrong.at(-1)!.time
      evidence = 0
      days = new Set()
      step = 0
      due = dayOf(lastMistake) + 1
    }
  }

  const recent = mistakes.slice(-RECENT_ROUNDS)
  const recentMistakes = recent.filter(Boolean).length
  const known = evidence >= ENOUGH_EVIDENCE - 1e-9 && days.size >= ENOUGH_DAYS
  return {
    item,
    state: known ? 'known' : recentMistakes >= RECENT_MISTAKES ? 'difficult' : 'learning',
    due: today >= (due ?? uncountedDue),
    missed: mistakes.at(-1) ?? false,
    answers: rounds.reduce((sum, { answers }) => sum + answers.length, 0),
    recentMistakes,
    recentRounds: recent.length,
    lastMistake,
    given: [...given].sort((a, b) => b[1] - a[1]),
  }
}

/** Progress for every item of a skill that was answered before. */
export function skillProgress(id: string, replaced: Skill['replaced'], rounds: Round[], now = new Date()): ItemProgress[] {
  const items = new Map<string, { round: Round; answers: Round['answers'] }[]>()
  const inOrder = rounds.filter(round => !round.ignored).sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
  for (const round of inOrder) {
    const byItem = Map.groupBy(round.answers.filter(answer => answer.skill === id), answer => replaced?.[answer.item] ?? answer.item)
    for (const [item, answers] of byItem) items.set(item, [...(items.get(item) ?? []), { round, answers }])
  }
  const today = Math.floor((now.getTime() - now.getTimezoneOffset() * 60_000) / DAY)
  return [...items].map(([item, list]) => itemProgress(item, list, today))
}
