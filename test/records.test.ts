import assert from 'node:assert/strict'
import test from 'node:test'
import { joinProfiles, mergeBackup, readBackup, renewIds } from '../portal/src/backup.ts'
import { isRecord, localTime } from '../portal/src/records.ts'
import { playTime } from '../portal/src/playtime.ts'
import type { DataRecord, PlayRecord } from '../portal/src/records.ts'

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
    null, [], {}, broken({ id: 1 }), broken({ id: 'x' }), broken({ profile: 'x' }), broken({ updated: 'yesterday' }), broken({ kind: 'Other!' }),
    broken({}, { game: '../x' }), broken({}, { start: updated }), broken({}, { seconds: -1 }), broken({}, { seconds: '5' }), broken({}, { ignored: 1 }),
    broken({}, { answers: {} }), broken({}, { answers: [{}] }), broken({}, { answers: [{ time: updated, skill: 's', item: 'x', correct: true, choices: -1 }] }),
    { ...child, data: { nickname: 'x'.repeat(50), picture: '' } }, { ...child, id: round.id }, { ...save(1), id: `${profile}:other` },
  ]) assert.equal(isRecord(record), false, JSON.stringify(record))
})

test('a backup is read whole or not at all', () => {
  assert.equal((readBackup(file([child, save(1), round])) as DataRecord[]).length, 3)
  assert.equal(readBackup('{'), 'damaged')
  assert.equal(readBackup(file([child, { ...round, data: 5 }])), 'damaged')
  assert.deepEqual(readBackup(file([round, child])), [round, child])
  assert.deepEqual(readBackup(file([round])), [], 'a round without its player is left out')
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

test('joining two players moves rounds, and asks when both have a save', () => {
  const other = '22222222-2222-3333-4444-555555555555'
  const theirs = { ...round, id: '88888888-2222-3333-4444-555555555555', profile: other } as DataRecord
  const theirSave = { ...save(2), id: `${other}:g`, profile: other } as DataRecord
  const all = [child, round, theirs, theirSave]
  const free = joinProfiles(all, other, profile)
  assert.deepEqual(free.changed.map(({ id, profile }) => [id, profile]), [[theirs.id, profile], [`${profile}:g`, profile]])
  const asked = joinProfiles([...all, save(1)], other, profile)
  assert.deepEqual([asked.changed.length, asked.conflicts.map(({ other }) => other.id)], [1, [`${profile}:g`]])
})

test('moved records are later than the stored ones even when the clock is slow', () => {
  const future = new Date(Date.now() + 3_600_000).toISOString()
  const [moved] = joinProfiles([{ ...round, updated: future } as DataRecord], profile, '22222222-2222-3333-4444-555555555555').changed
  assert.ok(Date.parse(moved!.updated) > Date.parse(future))
})

test('a restored player gets new ids, and one who is still here keeps them', () => {
  const renewed = renewIds([child, save(1), round], [])
  assert.ok(renewed.every(isRecord))
  assert.equal(new Set(renewed.map(record => record.profile)).size, 1)
  assert.ok(renewed.every(record => record.profile !== profile))
  assert.deepEqual(renewIds([child, round], [child]), [child, round])
})

const play = (day: string, games: Record<string, number>, owner = profile, device = 'abcdef01') =>
  ({ id: `${owner}:time.${device}.${day}`, profile: owner, kind: 'play', updated, data: { day, games } }) as PlayRecord

test('playing time is accepted only under its own id', () => {
  const good = play('2026-01-01', { g: 60, smith_maze: 5 })
  assert.ok(isRecord(good))
  for (const record of [{ ...good, id: `${profile}:g` }, { ...good, id: `${profile}:time.abcdef01.2026-01-02` }, play('.*', {}), play('(', {}), play('2026-01-01', { g: -1 }), play('2026-01-01', { '../x': 1 })])
    assert.equal(isRecord(record), false, JSON.stringify(record))
})

test('a record of a newer version is kept as it is', () => {
  const unknown = { ...round, kind: 'badge', data: { anything: 1 } }
  assert.ok(isRecord(unknown))
  assert.deepEqual(readBackup(file([child, unknown])), [child, unknown])
  for (const id of ['x', `${profile}:`, `${profile}:A b`, `${profile}:${'x'.repeat(81)}`]) assert.equal(isRecord({ ...unknown, id }), false, id)
})

test('playing time adds up devices and days, and older days use the length of their rounds', () => {
  const now = new Date(2026, 0, 8, 12)
  const old = { ...round, data: { ...(round as any).data, start: '2025-12-20T11:00:00+01:00', seconds: 300 } } as DataRecord
  const sameDay = { ...round, data: { ...(round as any).data, start: '2026-01-08T11:00:00+01:00', seconds: 999 } } as DataRecord
  const [g, h] = playTime([play('2026-01-08', { g: 60 }), play('2026-01-08', { g: 30, h: 10 }, profile, 'abcdef02'), play('2026-01-02', { g: 100 }), play('2026-01-01', { g: 1000 }), old, sameDay], now)
  assert.deepEqual([g!.game, g!.today, g!.week, g!.month], ['g', 90, 190, 1490])
  assert.deepEqual([h!.game, h!.today, h!.week], ['h', 10, 10])
})

test('joining players adds up a day they both played on one device', () => {
  const other = '22222222-2222-3333-4444-555555555555'
  const { changed } = joinProfiles([child, play('2026-01-01', { g: 60 }), play('2026-01-01', { g: 5, h: 1 }, other), play('2026-01-02', { g: 7 }, other)], other, profile)
  assert.ok(changed.every(isRecord))
  assert.deepEqual(changed.map(record => [record.id, (record as PlayRecord).data.games]), [
    [`${profile}:time.abcdef01.2026-01-01`, { g: 65, h: 1 }], [`${profile}:time.abcdef01.2026-01-02`, { g: 7 }],
  ])
  assert.ok(renewIds([child, play('2026-01-01', { g: 60 })], []).every(isRecord))
})
