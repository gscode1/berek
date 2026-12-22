// Do children remember? npm run memory -- <backup.json> ...
// Of the items answered correctly before, it counts how many are right at the first try after a long break (PRD section 1).
import fs from 'node:fs'
import { parseArgs } from 'node:util'
import { readBackup } from '../portal/src/backup.ts'
import { localDay } from '../portal/src/progress.ts'
import type { Round } from '../portal/src/records.ts'
import { loadSite } from './content.ts'

export interface Memory { asked: number; right: number; guessed: number }

/** First answers after a break of at least `from` and less than `to` days. `guessed` is how many luck alone would give. */
export function memory(rounds: Round[], from: number, to = Infinity, idOf = (_skill: string, item: string) => item): Memory {
  const result = { asked: 0, right: 0, guessed: 0 }
  const last = new Map<string, { day: number; known: boolean }>()
  for (const round of rounds.filter(({ ignored }) => !ignored).sort((a, b) => Date.parse(a.start) - Date.parse(b.start))) {
    const seen = new Set<string>()
    for (const { skill, item, correct, choices, counts, time } of round.answers) {
      if (counts === false) continue
      const key = `${skill}/${idOf(skill, item)}`
      const before = last.get(key)
      const day = localDay(time, round.start)
      if (!seen.has(key) && before?.known && day - before.day >= from && day - before.day < to) {
        result.asked++
        if (correct) result.right++
        if (choices) result.guessed += 1 / choices
      }
      seen.add(key)
      last.set(key, { day, known: correct || Boolean(before?.known) })
    }
  }
  return result
}

if (import.meta.main) {
  const { positionals } = parseArgs({ allowPositionals: true, options: {} })
  if (!positionals.length) throw new Error('name at least one backup file')
  const { skills } = loadSite(undefined)
  const children = positionals.flatMap(file => {
    const records = readBackup(fs.readFileSync(file, 'utf8'))
    if (!Array.isArray(records)) throw new Error(`${file} is ${records}`)
    return [...Map.groupBy(records.filter(record => record.kind === 'round'), record => record.profile).values()].map(list => list.map(({ data }) => data))
  })
  const percent = (part: number, whole: number) => (whole ? `${Math.round((100 * part) / whole)}%` : '-')
  for (const [name, from, to] of [['7 to 29 days', 7, 30], ['30 days or more', 30, Infinity]] as const) {
    const all = children.map(rounds => memory(rounds, from, to, (skill, item) => skills[skill]?.replaced?.[item] ?? item))
    const sum = (key: keyof Memory) => all.reduce((total, child) => total + child[key], 0)
    console.log(`After ${name}: ${percent(sum('right'), sum('asked'))} right of ${sum('asked')} questions from ${all.filter(child => child.asked).length} children; guessing gives ${percent(sum('guessed'), sum('asked'))}`)
  }
}
