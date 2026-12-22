// The contract between a game and the portal. Both sides import this file.
// Version 1 may only gain optional parts, because published games depend on it.

export const VERSION = 1
export const MAX_SAVE = 1_000_000 // characters of JSON
export const MAX_ANSWERS = 500 // in one round

export interface Answer {
  /** Listed in game.json. */
  skill: string
  /** Listed in the skill. */
  item: string
  correct: boolean
  /** How many options were shown; 0 if the child produced the answer. */
  choices: number
  /** The wrong answer: an item id if it is one, otherwise what the child entered. */
  given?: string
  /** How it was asked, for example "hear-picture". */
  task?: string
  /** False for a correct answer that proves nothing. Default true. */
  counts?: boolean
}

export interface ItemStatus {
  state: 'difficult' | 'learning' | 'known'
  /** Time to review it. */
  due: boolean
  /** The child got it wrong in the last round that asked it. */
  missed: boolean
}

export type GameMessage =
  | { type: 'connect'; version: number }
  | { type: 'save'; call: number; json: string }
  | { type: 'items'; call: number; skill: string }
  | { type: 'startRound' }
  | { type: 'answer'; answer: Answer }
  | { type: 'endRound' }
  | { type: 'paused' }

export type PortalMessage =
  | { type: 'connected'; language: string; saved: unknown }
  | { type: 'result'; call: number; value?: unknown; error?: string }
  | { type: 'pause' }
  | { type: 'resume' }

/** Item ids by skill id. */
export type SkillItems = Record<string, string[]>

export const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isText = (value: unknown, max: number) => typeof value === 'string' && value.length <= max

/** Says what is wrong with an answer, or returns null. */
export function answerProblem(answer: unknown, skills: SkillItems): string | null {
  if (!isObject(answer)) return 'an answer must be an object'
  const { skill, item, correct, choices, given, task, counts } = answer
  if (typeof skill !== 'string' || !Object.hasOwn(skills, skill)) return `skill "${skill}" is not listed in game.json`
  if (typeof item !== 'string' || !skills[skill]!.includes(item)) return `item "${item}" is not listed in skill "${skill}"`
  if (typeof correct !== 'boolean') return '"correct" must be true or false'
  if (!Number.isInteger(choices) || (choices as number) < 0 || (choices as number) > 100)
    return '"choices" must be the number of options shown, or 0 if there were none'
  if (given !== undefined && !isText(given, 100)) return '"given" must be a text of at most 100 characters'
  if (task !== undefined && !isText(task, 40)) return '"task" must be a text of at most 40 characters'
  if (counts !== undefined && typeof counts !== 'boolean') return '"counts" must be true or false'
  return null
}
