import assert from 'node:assert/strict'
import test from 'node:test'
import { createApp } from '../server/app.ts'
import type { Options } from '../server/app.ts'
import { openStore } from '../server/store.ts'

const child = '11111111-2222-3333-4444-555555555555'
const at = (minute: number) => new Date(Date.UTC(2026, 0, 1, 10, minute)).toISOString()
const profile = (minute: number, nickname = 'A', id = child) => ({ id, profile: id, kind: 'profile', updated: at(minute), data: { nickname } })
const round = (n: number, owner = child) => ({ id: `99999999-2222-3333-4444-${String(n).padStart(12, '0')}`, profile: owner, kind: 'round', updated: at(0), data: { n } })

function start(options: Options & { quota?: number } = {}) {
  let time = Date.UTC(2026, 0, 1, 12)
  const store = openStore(':memory:', { quota: options.quota, clock: () => time })
  const app = createApp(store, options)
  const call = async (method: string, path: string, body?: unknown, token = '') => {
    const reply = await app.request(path, { method, body: body === undefined ? undefined : JSON.stringify(body), headers: { Authorization: `Bearer ${token}` } })
    return { status: reply.status, body: (await reply.json()) as any }
  }
  const logIn = async (name = 'parent') => (await call('POST', '/login', { name, code: store.createCode(name)! })).body.token as string
  const sync = async (token: string, since = 0, records: unknown[] = [], deleted: string[] = []) => (await call('POST', '/sync', { since, records, deleted }, token)).body
  return { store, call, logIn, sync, pass: (milliseconds: number) => (time += milliseconds) }
}

test('a code works once, for its own name, and not for long', async () => {
  const { store, call, pass } = start()
  const code = store.createCode('parent')!
  assert.match(code, /^[A-Z2-9]{12}$/)
  assert.equal((await call('POST', '/login', { name: 'other', code })).status, 403)
  assert.equal((await call('POST', '/login', { name: ' Parent ', code: `${code.slice(0, 4)}-${code.slice(4).toLowerCase()}` })).status, 200)
  assert.equal((await call('POST', '/login', { name: 'parent', code })).status, 403)
  const late = store.createCode('parent')!
  pass(16 * 60_000)
  assert.equal((await call('POST', '/login', { name: 'parent', code: late })).status, 403)
})

test('a mailed code cannot be guessed, and strangers cannot use up its tries', async () => {
  const sent: string[] = []
  const { call } = start({ openRegistration: true, sendCode: async (_, code) => void sent.push(code) })
  const name = 'a@example.org'
  const [mine, theirs] = [(await call('POST', '/code', { name })).body.request, (await call('POST', '/code', { name })).body.request]
  const wrong = sent.includes('00000000') ? '00000001' : '00000000'
  for (let i = 0; i < 5; i++) await call('POST', '/login', { name, code: wrong, request: theirs })
  assert.equal((await call('POST', '/login', { name, code: sent[1], request: theirs })).status, 403, 'no tries left')
  assert.equal((await call('POST', '/login', { name, code: sent[0], request: theirs })).status, 403, 'the code of another request')
  assert.equal((await call('POST', '/login', { name, code: sent[0], request: mine })).status, 200)
  for (let i = 0; i < 20; i++) await call('POST', '/code', { name })
  assert.ok(sent.length <= 11)
})

test('mail goes only to known accounts, and the answer does not tell', async () => {
  const sent: string[] = []
  const { call, logIn } = start({ sendCode: async name => void sent.push(name) })
  await logIn('a@example.org')
  const replies = await Promise.all(['a@example.org', 'b@example.org', 'a@example.org, b@example.org'].map(name => call('POST', '/code', { name })))
  assert.deepEqual(replies.map(reply => [reply.body.mail, typeof reply.body.request]), Array(3).fill([true, 'string']))
  assert.deepEqual(sent, ['a@example.org'])
})

test('records travel between two devices, and the latest update wins', async () => {
  const { logIn, sync } = start()
  const [tablet, phone] = [await logIn(), await logIn()]
  const first = await sync(tablet, 0, [profile(1), round(1)])
  assert.deepEqual(first.records, [], 'a device does not get its own records back')
  assert.deepEqual((await sync(phone)).records, [profile(1), round(1)])
  await sync(phone, 2, [profile(5, 'B')])
  assert.deepEqual((await sync(tablet, first.seq)).records, [profile(5, 'B')])
  assert.deepEqual((await sync(tablet, 3, [profile(3, 'old')])).records, [profile(5, 'B')], 'the loser learns the current version')
})

test('a clock that is ahead does not win forever', async () => {
  const { logIn, sync } = start()
  const token = await logIn()
  const { records } = await sync(token, 0, [{ ...profile(0, 'future'), updated: '2030-01-01T00:00:00.000Z' }])
  assert.equal(records[0].updated, '2026-01-01T12:00:00.000Z')
  await sync(token, 1, [{ ...profile(0, 'later'), updated: '2026-01-01T12:00:00.001Z' }])
  assert.equal((await sync(token)).records[0].data.nickname, 'future', 'equal after limiting, so the first one stays')
})

test('a deleted profile stays deleted, with all its records', async () => {
  const { logIn, sync } = start()
  const token = await logIn()
  const { seq } = await sync(token, 0, [profile(1), round(1), round(2)])
  await sync(token, seq, [], [child])
  const late = await sync(token, seq, [profile(9), round(3)])
  assert.deepEqual([late.records, late.deleted], [[], [child]])
  assert.deepEqual((await sync(token)).records, [])
  assert.deepEqual((await sync(token, late.seq, [round(4)])).deleted, [child], 'a device that still writes to it is told again')
})

test('large accounts arrive in pages, and a full account changes nothing', async () => {
  const { logIn, sync, call } = start({ quota: 160_000 })
  const token = await logIn()
  await sync(token, 0, Array.from({ length: 700 }, (_, i) => round(i)))
  const one = await sync(token)
  const two = await sync(token, one.seq)
  assert.deepEqual([one.records.length, one.more, two.records.length, two.more], [500, true, 200, false])
  const big = { ...round(9999), data: { text: 'x'.repeat(100_000) } }
  assert.equal((await call('POST', '/sync', { since: 0, records: [big], deleted: [] }, token)).status, 413)
  assert.equal((await sync(token, two.seq)).records.length, 0)
})

test('accounts are separate, and wrong requests are refused', async () => {
  const { logIn, sync, call } = start()
  const [one, two] = [await logIn('one'), await logIn('two')]
  await sync(one, 0, [profile(1)])
  assert.deepEqual((await sync(two)).records, [])
  await sync(two, 0, [], [child])
  assert.equal((await sync(one)).records.length, 1)
  for (const [method, path] of [['POST', '/sync'], ['DELETE', '/account']] as const)
    assert.equal((await call(method, path, {}, 'wrong')).status, 401)
  for (const body of [null, {}, { since: -1, records: [], deleted: [] }, { since: 0, records: [{ ...profile(1), id: '../x' }], deleted: [] }, { since: 0, records: [profile(1), profile(2)], deleted: [] },
    { since: 0, records: [{ ...profile(1), updated: 'now' }], deleted: [] }, { since: 0, records: [{ ...profile(1), kind: '<b>' }], deleted: [] }, { since: 0, records: [], deleted: ['all'] }])
    assert.equal((await call('POST', '/sync', body, one)).status, 400)
})

test('logging out and deleting an account end its sessions', async () => {
  const { logIn, sync, call, store, pass } = start()
  const status = async (token: string) => (await call('POST', '/sync', { since: 0, records: [], deleted: [] }, token)).status
  const [one, two] = [await logIn(), await logIn()]
  await sync(one, 0, [profile(1)])
  await call('POST', '/logout', {}, one)
  assert.equal(await status(one), 401)
  pass(300 * 86_400_000)
  assert.equal(await status(two), 200, 'use keeps a session alive')
  await call('DELETE', '/account', undefined, two)
  assert.equal(await status(two), 401)
  assert.equal(store.hasAccount('parent'), false)
})

test('strangers cannot make the server read large requests', async () => {
  const { call, logIn } = start()
  const large = { name: 'x'.repeat(20_000), code: 'x', since: 0, records: [], deleted: [] }
  assert.deepEqual([(await call('POST', '/code', large)).status, (await call('POST', '/login', large)).status], [400, 400])
  assert.equal((await call('POST', '/sync', large)).status, 401)
  assert.equal((await call('POST', '/sync', large, await logIn())).status, 200)
})

test('the server keeps records of kinds it does not know', async () => {
  const { logIn, sync } = start()
  const token = await logIn()
  const records = [{ ...round(1), kind: 'badge' }, { ...round(2), kind: 'play', id: `${child}:time.abcdef01.2026-01-01` }, { ...round(3), kind: 'save', id: `${child}:smith_maze` }]
  await sync(token, 0, records)
  assert.deepEqual((await sync(token)).records, records)
})
