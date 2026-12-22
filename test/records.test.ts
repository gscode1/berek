import assert from 'node:assert/strict'
import test from 'node:test'
import { mergeBackup, readBackup } from '../portal/src/backup.ts'
import { isRecord, localTime } from '../portal/src/records.ts'
import type { DataRecord } from '../portal/src/records.ts'

const profile = '11111111-2222-3333-4444-555555555555'
const updated = '2026-01-01T10:00:00.000Z'
const child = { id: profile, profile, kind: 'profile', updated, data: { nickname: 'A', picture: '🦊' } } as DataRecord
const save = (state: unknown, time = updated) =>
  ({ id: `${profile}:g`, profile, kind: 'save', updated: time, data: { game: 'g', version: '1', state } }) as DataRecord
const round = {
  id: '99999999-2222-3333-4444-555555555555', profile, kind: 'round', updated,
  data: {
    game: 'g', version: '1', start: '2026-01-01T11:00:00+01:00', seconds: 5, completed: true, ignored: false,
    answers: [{ time: updated, skill: 's.a', item: 'x', correct: false, choices: 3, given: 'y' }],
  },
} as DataRecord
const file = (records: unknown[], format = 1) => JSON.stringify({ format, records })

test('good records are accepted, and each broken field is refused', () => {
  for (const record of [child, save(null), save({ a: [1] }), round]) assert.ok(isRecord(record))
  const broken = (change: object, data: object = {}) => ({ ...round, ...change, data: { ...round.data, ...data } })
  for (const record of [
    null, [], {}, broken({ id: 1 }), broken({ id: 'x' }), broken({ profile: 'x' }), broken({ updated: 'yesterday' }), broken({ kind: 'other' }),
    broken({}, { game: '../x' }), broken({}, { start: updated }), broken({}, { seconds: -1 }), broken({}, { seconds: '5' }), broken({}, { ignored: 1 }),
    broken({}, { answers: {} }), broken({}, { answers: [{}] }), broken({}, { answers: [{ time: updated, skill: 's', item: 'x', correct: true, choices: -1 }] }),
    { ...child, data: { nickname: 'x'.repeat(50), picture: '' } }, { ...child, id: round.id }, { ...save(1), id: `${profile}:other` },
  ]) assert.equal(isRecord(record), false, JSON.stringify(record))
})

test('a backup is read whole or not at all', () => {
  assert.equal((readBackup(file([child, save(1), round])) as DataRecord[]).length, 3)
  assert.equal(readBackup('{'), 'damaged')
  assert.equal(readBackup(file([child, { ...round, data: 5 }])), 'damaged')
  assert.equal(readBackup(file([round])), 'damaged', 'a round without its player')
  assert.equal(readBackup(file([], 2)), 'newer')
})

test('the latest update wins, and saves that differ are left to the parent', () => {
  const later = '2026-01-02T10:00:00.000Z'
  const renamed = { ...child, updated: later, data: { nickname: 'B', picture: '🐼' } } as DataRecord
  assert.deepEqual(mergeBackup([child], [renamed]).changed, [renamed])
  assert.deepEqual(mergeBackup([renamed], [child]).changed, [])
  assert.deepEqual(mergeBackup([], [child, save(1)]).changed.length, 2)
  assert.equal(mergeBackup([save(1)], [save(1, later)]).conflicts.length, 0)
  const result = mergeBackup([save(1)], [save(2, later)])
  assert.deepEqual([result.changed.length, result.conflicts.length], [0, 1])
})

test('local times carry their offset', () => {
  assert.match(localTime(new Date()), /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d[+-]\d\d:\d\d$/)
  assert.equal(Math.floor(Date.parse(localTime(new Date(1_750_000_000_000))) / 1000), 1_750_000_000)
})
