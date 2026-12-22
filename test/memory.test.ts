import assert from 'node:assert/strict'
import test from 'node:test'
import type { Round } from '../portal/src/records.ts'
import { memory } from '../tools/memory.ts'

const round = (day: string, answers: [item: string, correct: boolean, choices?: number][]): Round => ({
  game: 'g', version: 'v', start: `2026-${day}T10:00:00+01:00`, seconds: 60, completed: true, ignored: false,
  answers: answers.map(([item, correct, choices = 0]) => ({ time: `2026-${day}T09:00:10.000Z`, skill: 's.a', item, correct, choices })),
})

test('only the first answer after a long break counts, and only for items that were right before', () => {
  const rounds = [
    round('03-01', [['a', true], ['b', false], ['c', true]]),
    round('03-09', [['a', false, 4], ['a', true, 4], ['b', true], ['c', true, 2]]), // 8 days
    round('03-10', [['b', false]]),
    round('04-20', [['a', true], ['b', true], ['c', false]]), // more than 30 days
  ]
  assert.deepEqual(memory(rounds, 7, 30), { asked: 2, right: 1, guessed: 0.75 })
  assert.deepEqual(memory(rounds, 30), { asked: 3, right: 2, guessed: 0 })
})
