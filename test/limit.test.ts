import assert from 'node:assert/strict'
import test from 'node:test'
import { joinProfiles, readBackup } from '../portal/src/backup.ts'
import { GRACE, timeLeft, verdict, withExtra } from '../portal/src/limit.ts'
import { isRecord } from '../portal/src/records.ts'
import type { DataRecord, Limit } from '../portal/src/records.ts'

const now = new Date(2026, 0, 8, 12)
const [anna, ania] = ['11111111-2222-3333-4444-555555555555', '22222222-2222-3333-4444-555555555555'] as const
const updated = '2026-01-08T10:00:00.000Z'
const limit = (data: Limit, profile: string = anna) => ({ id: `${profile}:time.limit`, profile, kind: 'limit', updated, data }) as DataRecord
const play = (device: string, day: string, seconds: number, profile: string = anna) =>
  ({ id: `${profile}:time.${device}.${day}`, profile, kind: 'play', updated, data: { day, games: { g: seconds } } }) as DataRecord

test('the time of all devices counts, for this child and this day only', () => {
  const played = [play('abcdef01', '2026-01-08', 600), play('abcdef02', '2026-01-08', 300), play('abcdef01', '2026-01-07', 9000), play('abcdef01', '2026-01-08', 9000, ania)]
  assert.equal(timeLeft([limit({ minutes: 30 }), ...played], anna, now), 900)
  assert.equal(timeLeft(played, anna, now), null)
  assert.equal(timeLeft([limit({ minutes: null }), limit({ minutes: 10 }, ania), ...played], anna, now), null)
})

test('extra time counts from now, and only today', () => {
  const played = play('abcdef01', '2026-01-08', 33 * 60)
  const more = withExtra({ minutes: 30 }, timeLeft([limit({ minutes: 30 }), played], anna, now)!, 15, now)
  assert.equal(timeLeft([limit(more), played], anna, now), 15 * 60)
  const late = play('abcdef01', '2026-01-08', 30 * 60 + 7)
  assert.equal(timeLeft([limit(withExtra({ minutes: 30 }, -7, 15, now)), late], anna, now), 15 * 60, 'exactly, not a minute more')
  const twice = withExtra(more, 15 * 60, 15, now)
  assert.equal(timeLeft([limit(twice), played], anna, now), 30 * 60)
  assert.equal(timeLeft([limit(twice)], anna, new Date(2026, 0, 9, 12)), 30 * 60)
})

test('a child is warned, may finish a round, and then the game ends', () => {
  assert.deepEqual([verdict(null, true), verdict(600, false), verdict(300, false)], ['play', 'play', 'warn'])
  assert.deepEqual([verdict(0, true), verdict(1 - GRACE, true), verdict(-GRACE, true)], ['finish', 'finish', 'end'])
  assert.equal(verdict(0, false), 'end')
})

test('a limit has one id, and neither a backup nor joining players changes it', () => {
  const profile = { id: anna, profile: anna, kind: 'profile', updated, data: { nickname: 'A', picture: '🦊' } } as DataRecord
  const good = limit({ minutes: 30, extra: { day: '2026-01-08', minutes: 15 } })
  assert.ok(isRecord(good))
  for (const record of [{ ...good, id: `${anna}:limit` }, limit({ minutes: -1 }), limit({ minutes: '9' as any }), limit({ minutes: 9, extra: { day: 'x', minutes: 1 } })])
    assert.equal(isRecord(record), false)
  assert.deepEqual(readBackup(JSON.stringify({ format: 1, records: [profile, good] })), [profile])
  assert.deepEqual(joinProfiles([good], anna, ania).changed, [])
})
