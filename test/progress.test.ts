import assert from 'node:assert/strict'
import test from 'node:test'
import { localDay, skillProgress } from '../portal/src/progress.ts'
import type { Round } from '../portal/src/records.ts'

type Given = boolean | { correct?: boolean; choices?: number; counts?: boolean; given?: string }

/** One round on day `day` of January 2026 at noon UTC, asking only the item "a". */
const round = (day: number, answers: Given[], extra: Partial<Round> = {}): Round => ({
  game: 'g', version: '1', seconds: 60, completed: true, ignored: false,
  start: `2026-01-${String(day).padStart(2, '0')}T12:00:00+00:00`,
  answers: answers.map((answer, i) => ({
    skill: 's', item: 'a', correct: true, choices: 0,
    time: `2026-01-${String(day).padStart(2, '0')}T12:0${i}:00Z`,
    ...(typeof answer === 'boolean' ? { correct: answer } : answer),
  })),
  ...extra,
})
const on = (day: number) => new Date(2026, 0, day, 12)
const state = (rounds: Round[], day = 28) => skillProgress('s', undefined, rounds, on(day))[0]!

test('three correct answers without options on two days make an item known', () => {
  assert.equal(state([round(1, [true]), round(1, [true]), round(2, [true])]).state, 'known')
  assert.equal(state([round(1, [true]), round(2, [true])]).state, 'learning', 'two are not enough')
  assert.equal(state([round(1, [true]), round(1, [true]), round(1, [true])]).state, 'learning', 'one day is not enough')
})

test('choices make each answer weaker: four with three options, five with two', () => {
  const correct = (choices: number, times: number) => Array.from({ length: times }, (_, i) => round(i + 1, [{ choices }]))
  assert.equal(state(correct(3, 3)).state, 'learning')
  assert.equal(state(correct(3, 4)).state, 'known')
  assert.equal(state(correct(2, 4)).state, 'learning')
  assert.equal(state(correct(2, 5)).state, 'known')
})

test('only the first counted answer in a round adds evidence', () => {
  assert.equal(state([round(1, [true, true, true]), round(2, [true])]).state, 'learning')
  assert.equal(state([round(1, [{ counts: false }, true]), round(2, [true]), round(3, [true])]).state, 'known')
})

test('one slip on a known item makes it learning, a second makes it difficult', () => {
  const known = [round(1, [true]), round(2, [true]), round(3, [true])]
  assert.equal(state([...known, round(4, [false])]).state, 'learning')
  assert.equal(state([...known, round(4, [false]), round(5, [false])]).state, 'difficult')
  assert.equal(state([...known, round(4, [false, true])]).state, 'learning', 'correcting it in the same round is no evidence')
})

test('difficult looks at the last five rounds, and known wins over it', () => {
  const mistakes = [round(1, [false]), round(2, [false])]
  assert.equal(state(mistakes).state, 'difficult')
  assert.equal(state([...mistakes, round(3, [true]), round(4, [true])]).state, 'difficult')
  assert.equal(state([...mistakes, round(3, [true]), round(4, [true]), round(5, [true])]).state, 'known')
})

test('reviews come after 1, 3, 7, 14 and 30 days', () => {
  const due = (rounds: Round[], day: number) => state(rounds, day).due
  const one = [round(1, [true])]
  assert.deepEqual([due(one, 1), due(one, 2)], [false, true])
  const two = [...one, round(2, [true])]
  assert.deepEqual([due(two, 4), due(two, 5)], [false, true])
  const early = [...two, round(3, [true])]
  assert.deepEqual([due(early, 4), due(early, 5)], [false, true], 'an answer before the due date changes nothing')
  const three = [...two, round(5, [true])]
  assert.deepEqual([due(three, 11), due(three, 12)], [false, true])
  const slip = [...three, round(12, [false])]
  assert.deepEqual([due(slip, 12), due(slip, 13)], [false, true], 'a mistake makes it due the next day')
  assert.deepEqual([due([...slip, round(13, [true])], 15), due([...slip, round(13, [true])], 16)], [false, true])
})

test('answers that do not count leave the item learning and due the next day', () => {
  const result = [round(1, [{ counts: false }])]
  assert.equal(state(result).state, 'learning')
  assert.deepEqual([state(result, 1).due, state(result, 2).due], [false, true])
})

test('ignored rounds have no effect', () => {
  assert.equal(skillProgress('s', undefined, [round(1, [false], { ignored: true })]).length, 0)
})

test('replaced ids are joined with their replacement', () => {
  const old = round(1, [true])
  old.answers[0]!.item = 'old'
  const result = skillProgress('s', { old: 'a' }, [old, round(2, [true]), round(3, [true])], on(4))
  assert.deepEqual(result.map(({ item, state, answers }) => [item, state, answers]), [['a', 'known', 3]])
})

test('wrong answers are counted, most frequent first', () => {
  const wrong = (given: string) => ({ correct: false, given })
  assert.deepEqual(state([round(1, [wrong('42'), wrong('48'), wrong('48')])]).given, [['48', 2], ['42', 1]])
})

test('days are local to the place of the round', () => {
  const evening = localDay('2026-01-01T23:30:00Z', '2026-01-02T00:30:00+01:00')
  assert.equal(evening, localDay('2026-01-02T12:00:00Z', '2026-01-02T12:00:00+00:00'))
  assert.equal(localDay('2026-01-02T03:00:00Z', '2026-01-01T22:00:00-05:00'), evening - 1)
})
