import assert from 'node:assert/strict'
import test from 'node:test'
import { createApp } from '../server/app.ts'
import { openLibrary } from '../server/library.ts'
import { openStore } from '../server/store.ts'

const SITE = { name: 'Home', languages: ['en'], games: [], skills: {} }
const PASSWORD = '2468'
const child = '11111111-2222-3333-4444-555555555555'
const at = (minute: number) => new Date(Date.UTC(2026, 0, 1, 10, minute)).toISOString()
const profile = (minute: number, nickname = 'A', id = child) => ({ id, profile: id, kind: 'profile', updated: at(minute), data: { nickname } })
const round = (n: number, owner = child) => ({ id: `99999999-2222-3333-4444-${String(n).padStart(12, '0')}`, profile: owner, kind: 'round', updated: at(0), data: { n } })
const limit = (minutes: number) => ({ id: `${child}:time.limit`, profile: child, kind: 'limit', updated: at(0), data: { minutes } })

async function start() {
  let time = Date.UTC(2026, 0, 1, 12)
  const clock = () => time
  const store = openStore(':memory:', { clock })
  const app = createApp(store, openLibrary(store, () => SITE), { clock })
  const call = async (method: string, path: string, body?: unknown, token = '') => {
    const reply = await app.request(path, { method, body: body === undefined ? undefined : JSON.stringify(body), headers: { Authorization: `Bearer ${token}` } })
    return { status: reply.status, body: (await reply.json()) as any }
  }
  const first = (await call('POST', '/setup', { code: store.createCode('setup'), password: PASSWORD, name: 'Phone' })).body as { token: string; parent: string }
  const connect = async (name = 'Tablet') => (await call('POST', '/connect', { password: PASSWORD, name })).body.token as string
  const unlock = async (token: string) => (await call('POST', '/parent', { password: PASSWORD }, token)).body.parent as string
  const send = (token: string, since = 0, records: unknown[] = [], deleted: string[] = [], parent?: string) => call('POST', '/sync', { since, records, deleted, parent }, token)
  const sync = async (...given: Parameters<typeof send>) => (await send(...given)).body
  return { store, call, first, connect, unlock, send, sync, pass: (milliseconds: number) => (time += milliseconds) }
}

test('without a setup code, the first PIN can be chosen once', async () => {
  const store = openStore(':memory:')
  const app = createApp(store, openLibrary(store, () => SITE))
  const setUp = async (password: string, code?: string) => (await app.request('/setup', { method: 'POST', body: JSON.stringify({ code, password }) })).status
  for (const wrong of ['', '123', 'abcd', '12 34']) assert.equal(await setUp(wrong), 400)
  assert.equal(await setUp(PASSWORD), 200)
  assert.equal(await setUp('9999'), 403, 'a second time needs a code')
  assert.ok(store.isPassword(PASSWORD))
  assert.equal(await setUp('9999', store.createCode('setup')), 200)
})

test('with a setup code, only the code from the log can choose the PIN, once', async () => {
  const store = openStore(':memory:')
  const app = createApp(store, openLibrary(store, () => SITE), { setupCode: true })
  const setUp = async (code: string, password = PASSWORD) => (await app.request('/setup', { method: 'POST', body: JSON.stringify({ code, password }) })).status
  const isSetUp = async () => ((await (await app.request('/status')).json()) as any).setUp
  const old = store.createCode('setup')
  const code = store.createCode('setup')
  assert.equal(await isSetUp(), false)
  assert.equal((await app.request('/connect', { method: 'POST', body: '{"password":""}' })).status, 403, 'no password is not an empty password')
  assert.equal(await setUp(old), 403, 'a newer code replaces it')
  assert.equal(await setUp(store.createCode('connect')), 403, 'a connect code is not enough')
  assert.equal(await setUp(code, 'short'), 400)
  assert.equal(await setUp(`${code.slice(0, 5)}-${code.slice(5).toLowerCase()}`), 200)
  assert.equal(await isSetUp(), true)
  assert.equal(await setUp(code), 403)
})

test('a forgotten password is replaced, and devices stay connected', async () => {
  const { store, call, first, send } = await start()
  assert.equal((await call('POST', '/setup', { code: store.createCode('setup'), password: '13579' })).status, 200)
  assert.equal((await call('POST', '/parent', { password: PASSWORD }, first.token)).status, 403)
  assert.equal((await call('POST', '/parent', { password: '13579' }, first.token)).status, 200)
  assert.equal((await call('GET', '/parents/devices', undefined, first.parent)).status, 403, 'the old parent session has ended')
  assert.equal((await send(first.token)).status, 200)
})

test('a device connects with the password or a code, and can be removed', async () => {
  const { call, first, send, pass } = await start()
  const { code } = (await call('POST', '/parents/code', {}, first.parent)).body
  const tablet = (await call('POST', '/connect', { code, name: 'Tablet' })).body.token
  assert.equal((await call('POST', '/connect', { code, name: 'Again' })).status, 403)
  const { code: late } = (await call('POST', '/parents/code', {}, first.parent)).body
  const { devices } = (await call('GET', '/parents/devices', undefined, first.parent)).body
  assert.deepEqual(devices.map((device: any) => [device.name, device.current]).sort(), [['Phone', true], ['Tablet', false]])
  await call('DELETE', `/parents/devices/${devices.find((device: any) => !device.current).id}`, undefined, first.parent)
  assert.deepEqual([(await send(tablet)).status, (await send(first.token)).status], [401, 200])
  pass(16 * 60_000)
  assert.equal((await call('POST', '/connect', { code: late })).status, 403)
  await call('DELETE', '/device', undefined, first.token)
  assert.equal((await send(first.token)).status, 401)
})

test('passwords cannot be guessed, and strangers cannot lock out a connected device', async () => {
  const { call, first, pass } = await start()
  for (let i = 0; i < 10; i++) assert.equal((await call('POST', '/connect', { password: `${1000 + i}` })).status, 403)
  assert.equal((await call('POST', '/connect', { password: PASSWORD })).status, 429)
  assert.equal((await call('POST', '/parent', { password: PASSWORD }, first.token)).status, 200)
  assert.equal((await call('POST', '/parent', { password: PASSWORD })).status, 401, 'only on a connected device')
  pass(16 * 60_000)
  assert.equal((await call('POST', '/connect', { password: PASSWORD })).status, 200)
})

test('a device alone cannot change a limit or delete a player', async () => {
  const { connect, unlock, send, sync, first, call, pass } = await start()
  const tablet = await connect()
  await sync(tablet, 0, [profile(1)])
  const parent = await unlock(first.token)
  assert.equal((await send(first.token, 0, [limit(30)], [], parent)).status, 200)
  for (const [records, deleted, token] of [[[limit(600)], [], undefined], [[], [child], undefined], [[limit(600)], [], parent], [[limit(600)], [], tablet]] as const)
    assert.equal((await send(tablet, 0, [...records], [...deleted], token)).status, 403)
  const seen = (await sync(tablet)).records
  assert.deepEqual(seen.find((record: any) => record.kind === 'limit').data, { minutes: 30 })
  assert.ok(seen.some((record: any) => record.kind === 'profile'))
  await sync(first.token, 0, [{ ...limit(45), updated: '2020-01-01T00:00:00.000Z' }], [], parent)
  assert.equal((await sync(tablet)).records.find((record: any) => record.kind === 'limit').data.minutes, 45, 'a slow clock does not matter')
  pass(16 * 60_000)
  assert.equal((await send(first.token, 0, [limit(600)], [], parent)).status, 403, 'a parent session is short')
  for (const [method, path] of [['GET', '/parents/devices'], ['POST', '/parents/code'], ['POST', '/parents/password'], ['DELETE', '/parents/devices/x']] as const)
    assert.equal((await call(method, path, method === 'POST' ? { password: 'new password' } : undefined, tablet)).status, 403)
})

test('a record cannot replace a limit or a player under another kind', async () => {
  const { connect, unlock, sync, first } = await start()
  const tablet = await connect()
  const other = '22222222-2222-3333-4444-555555555555'
  await sync(first.token, 0, [profile(1), profile(1, 'B', other), limit(30)], [], await unlock(first.token))
  const late = new Date(Date.UTC(2026, 0, 1, 11)).toISOString()
  const before = (await sync(tablet)).records
  for (const kind of ['play', 'save', 'unknown'])
    assert.deepEqual((await sync(tablet, 0, [{ ...limit(600), kind, updated: late }])).records.length, before.length, 'the device gets the real one back')
  await sync(tablet, 0, [{ ...round(1, other), id: child, updated: late }])
  const content = (records: any[]) => records.map(({ id, profile, kind, data }) => ({ id, profile, kind, data })).sort((a, b) => (a.id < b.id ? -1 : 1))
  assert.deepEqual(content((await sync(await connect())).records), content(before))
})

test('records travel between two devices, and the latest update wins', async () => {
  const { first: { token: tablet }, connect, sync } = await start()
  const phone = await connect()
  const first = await sync(tablet, 0, [profile(1), round(1)])
  assert.deepEqual(first.records, [], 'a device does not get its own records back')
  assert.deepEqual((await sync(phone)).records, [profile(1), round(1)])
  await sync(phone, 2, [profile(5, 'B')])
  assert.deepEqual((await sync(tablet, first.seq)).records, [profile(5, 'B')])
  assert.deepEqual((await sync(tablet, 3, [profile(3, 'old')])).records, [profile(5, 'B')], 'the loser learns the current version')
})

test('a clock that is ahead does not win forever', async () => {
  const { first: { token }, sync } = await start()
  const { records } = await sync(token, 0, [{ ...profile(0, 'future'), updated: '2030-01-01T00:00:00.000Z' }])
  assert.equal(records[0].updated, '2026-01-01T12:00:00.000Z')
  await sync(token, 1, [{ ...profile(0, 'later'), updated: '2026-01-01T12:00:00.001Z' }])
  assert.equal((await sync(token)).records[0].data.nickname, 'future', 'equal after limiting, so the first one stays')
})

test('a deleted profile stays deleted, with all its records', async () => {
  const { first: { token, parent }, sync } = await start()
  const { seq } = await sync(token, 0, [profile(1), round(1), round(2)])
  await sync(token, seq, [], [child], parent)
  const late = await sync(token, seq, [profile(9), round(3)])
  assert.deepEqual([late.records, late.deleted], [[], [child]])
  assert.deepEqual((await sync(token)).records, [])
  assert.deepEqual((await sync(token, late.seq, [round(4)])).deleted, [child], 'a device that still writes to it is told again')
})

test('many records arrive in pages', async () => {
  const { first: { token }, sync } = await start()
  await sync(token, 0, Array.from({ length: 700 }, (_, i) => round(i)))
  const one = await sync(token)
  const two = await sync(token, one.seq)
  assert.deepEqual([one.records.length, one.more, two.records.length, two.more], [500, true, 200, false])
})

test('wrong requests are refused', async () => {
  const { first: { token }, call } = await start()
  assert.equal((await call('POST', '/sync', {}, 'wrong')).status, 401)
  for (const body of [null, {}, { since: -1, records: [], deleted: [] }, { since: 0, records: [{ ...profile(1), id: '../x' }], deleted: [] }, { since: 0, records: [profile(1), profile(2)], deleted: [] },
    { since: 0, records: [{ ...profile(1), updated: 'now' }], deleted: [] }, { since: 0, records: [{ ...profile(1), kind: '<b>' }], deleted: [] }, { since: 0, records: [], deleted: ['all'] },
    { since: 0, records: [{ ...round(1), id: '22222222-2222-3333-4444-555555555555:time.limit' }], deleted: [] },
    { since: 0, records: [{ ...profile(1), profile: '22222222-2222-3333-4444-555555555555' }], deleted: [] }])
    assert.equal((await call('POST', '/sync', body, token)).status, 400)
})

test('a device stays connected while it is used', async () => {
  const { first: { token }, send, pass } = await start()
  for (let i = 0; i < 3; i++) {
    pass(300 * 86_400_000)
    assert.equal((await send(token)).status, 200)
  }
  pass(366 * 86_400_000)
  assert.equal((await send(token)).status, 401)
})

test('strangers cannot make the server read large requests', async () => {
  const { call, first } = await start()
  const large = { name: 'x'.repeat(20_000), code: 'x', since: 0, records: [], deleted: [] }
  assert.deepEqual([(await call('POST', '/setup', large)).status, (await call('POST', '/connect', large)).status], [400, 400])
  assert.equal((await call('POST', '/sync', large)).status, 401)
  assert.equal((await call('POST', '/sync', large, first.token)).status, 200)
})

test('the server keeps records of kinds it does not know', async () => {
  const { first: { token }, sync } = await start()
  const records = [{ ...round(1), kind: 'badge' }, { ...round(2), kind: 'play', id: `${child}:time.abcdef01.2026-01-01` }, { ...round(3), kind: 'save', id: `${child}:smith_maze` }]
  await sync(token, 0, records)
  assert.deepEqual((await sync(token)).records, records)
})
