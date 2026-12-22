import assert from 'node:assert/strict'
import test from 'node:test'
import { plan, retry } from '../kit/plan.ts'
import type { ItemStatus } from '../sdk/protocol.ts'

const items = Array.from({ length: 30 }, (_, i) => `i${i}`)
const status = (states: Record<string, [ItemStatus['state'], due?: boolean, missed?: boolean]>) =>
  Object.fromEntries(Object.entries(states).map(([item, [state, due = false, missed = false]]) => [item, { state, due, missed }]))
const times = (list: string[], item: string) => list.filter(other => other === item).length
const repeats = (list: string[]) => list.filter((item, i) => item === list[i - 1]).length
/** Checks a rule against many random rounds. */
const many = (check: () => void) => { for (let i = 0; i < 300; i++) check() }

test('without history a round starts easy and holds at most eight new items', () => many(() => {
  const round = plan(items, {})
  assert.equal(round.length, 10)
  assert.equal(round[0], 'i0')
  assert.ok(new Set(round).size <= 8)
  assert.ok([...new Set(round)].every(item => items.indexOf(item) < 8))
  assert.equal(repeats(round), 0)
}))

test('a round starts with a known item and is at most half difficult', () => many(() => {
  const difficult = Object.fromEntries(items.slice(0, 9).map(item => [item, ['difficult'] as ['difficult']]))
  const round = plan(items, status({ ...difficult, i20: ['known'], i21: ['known'], i22: ['learning'] }))
  assert.ok(['i20', 'i21'].includes(round[0]!))
  assert.equal(round.length, 10)
  assert.ok(round.filter(item => Object.hasOwn(difficult, item)).length <= 5)
  assert.ok(!round.some(item => !['i20', 'i21', 'i22'].includes(item) && !Object.hasOwn(difficult, item)), 'no new items while nine are unfinished')
  assert.equal(repeats(round), 0)
}))

test('correct answers from today do not hold up new items, but missed ones do', () => many(() => {
  const eight = (missed: boolean) => status(Object.fromEntries(items.slice(0, 8).map(item => [item, ['learning', false, missed]])))
  assert.equal(new Set(plan(items, eight(false)).filter(item => items.indexOf(item) >= 8)).size, 8)
  assert.ok(plan(items, eight(true)).every(item => items.indexOf(item) < 8))
}))

test('due items come before new ones', () => many(() => {
  const due = items.slice(10, 20).map(item => [item, ['known', true]] as const)
  const round = plan(items, status(Object.fromEntries(due) as any))
  assert.ok(round.every(item => items.indexOf(item) >= 10 && items.indexOf(item) < 20))
}))

test('a short list is repeated without asking an item twice in a row', () => many(() => {
  for (const size of [2, 3, 4]) assert.equal(repeats(plan(items.slice(0, size), {})), 0)
  const only = plan(['a', 'b', 'c'], status({ a: ['difficult'], b: ['difficult'], c: ['known'] }))
  assert.equal(only.length, 10)
  assert.equal(repeats(only), 0)
}))

test('one item or none does not break', () => {
  assert.deepEqual(plan([], {}), [])
  assert.deepEqual(plan(['a'], {}, { size: 3 }), ['a', 'a', 'a'])
})

test('a missed item comes back once, a few questions later', () => {
  const queue = ['a', 'b', 'c', 'd', 'e']
  assert.equal(retry(queue, 0), true)
  assert.deepEqual(queue, ['a', 'b', 'c', 'a', 'd', 'e'])
  assert.equal(retry(queue, 0), false)
  assert.equal(times(queue, 'a'), 2)
  retry(queue, 5)
  assert.deepEqual(queue.slice(-2), ['e', 'e'])
})
