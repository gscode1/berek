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
  assert.match(code, /^\d{8}$/)
  assert.equal((await call('POST', '/login', { name: 'other', code })).status, 403)
  assert.equal((await call('POST', '/login', { name: ' Parent ', code: `${code.slice(0, 4)} ${code.slice(4)}` })).status, 200)
  assert.equal((await call('POST', '/login', { name: 'parent', code })).status, 403)
  const late = store.createCode('parent')!
  pass(16 * 60_000)
  assert.equal((await call('POST', '/login', { name: 'parent', code: late })).status, 403)
})

test('codes cannot be guessed or requested without end', async () => {
  const { store, call } = start()
  const code = store.createCode('parent')!
  const wrong = code === '00000000' ? '00000001' : '00000000'
  for (let i = 0; i < 5; i++) assert.equal((await call('POST', '/login', { name: 'parent', code: wrong })).status, 403)
  assert.equal((await call('POST', '/login', { name: 'parent', code })).status, 403)
  for (let i = 0; i < 4; i++) assert.ok(store.createCode('parent'))
  assert.equal(store.createCode('parent'), null)
})

test('mail goes only to known accounts, and the answer does not tell', async () => {
  const sent: string[] = []
  const { call, logIn } = start({ sendCode: async name => void sent.push(name) })
  await logIn('a@example.org')
  const replies = await Promise.all(['a@example.org', 'b@example.org', 'a@example.org, b@example.org'].map(name => call('POST', '/code', { name })))
  assert.deepEqual(replies.map(reply => reply.body), Array(3).fill({ mail: true }))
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
  const { logIn, sync, call } = start()
  const token = await logIn()
  const { seq } = await sync(token, 0, [profile(1), round(1), round(2)])
  await sync(token, seq, [], [child])
  const late = await sync(token, seq, [profile(9), round(3)])
  assert.deepEqual([late.records, late.deleted], [[], [child]])
  assert.deepEqual((await call('GET', '/export', undefined, token)).body, { format: 1, records: [] })
})

test('large accounts arrive in pages, and a full account changes nothing', async () => {
  const { logIn, sync, call } = start({ quota: 20_000 })
  const token = await logIn()
  await sync(token, 0, Array.from({ length: 700 }, (_, i) => round(i)))
  const one = await sync(token)
  const two = await sync(token, one.seq)
  assert.deepEqual([one.records.length, one.more, two.records.length, two.more], [500, true, 200, false])
  const big = { ...round(9999), data: { text: 'x'.repeat(30_000) } }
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
  for (const [method, path] of [['POST', '/sync'], ['GET', '/export'], ['DELETE', '/account']] as const)
    assert.equal((await call(method, path, method === 'GET' ? undefined : {}, 'wrong')).status, 401)
  for (const body of [null, {}, { since: -1, records: [], deleted: [] }, { since: 0, records: [{ ...profile(1), id: '../x' }], deleted: [] },
    { since: 0, records: [{ ...profile(1), updated: 'now' }], deleted: [] }, { since: 0, records: [], deleted: ['all'] }])
    assert.equal((await call('POST', '/sync', body, one)).status, 400)
})

test('logging out and deleting an account end its sessions', async () => {
  const { logIn, sync, call, store, pass } = start()
  const [one, two] = [await logIn(), await logIn()]
  await sync(one, 0, [profile(1)])
  await call('POST', '/logout', {}, one)
  assert.equal((await call('GET', '/export', undefined, one)).status, 401)
  pass(300 * 86_400_000)
  assert.equal((await call('GET', '/export', undefined, two)).status, 200, 'use keeps a session alive')
  await call('DELETE', '/account', undefined, two)
  assert.equal((await call('GET', '/export', undefined, two)).status, 401)
  assert.equal(store.hasAccount('parent'), false)
})
