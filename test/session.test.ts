import assert from 'node:assert/strict'
import test from 'node:test'
import type { DataRecord } from '../portal/src/records.ts'
import { createSession } from '../portal/src/session.ts'

const profile = '11111111-2222-3333-4444-555555555555'
const info = { id: 'g', version: 'v', skills: { 's.a': ['x', 'y'] }, replaced: { 's.a': {} } }
const answer = { type: 'answer', answer: { skill: 's.a', item: 'x', correct: true, choices: 0 } }

function start({ replies = true, fails = false } = {}) {
  const stored = new Map<string, any>()
  const sent: any[] = []
  let writes = 0
  let failures = 0
  const times: number[] = []
  const session = createSession({
    info, profile, language: 'en',
    send(message) {
      sent.push(message)
      if (replies && message.type === 'pause') queueMicrotask(() => session.receive({ type: 'paused' }))
    },
    async put(record) {
      writes++
      if (fails) throw new Error('full')
      stored.set(record.id, structuredClone(record))
    },
    addTime: async seconds => void times.push(seconds),
    onRoundEnd: () => {},
    load: async () => [...stored.values()] as DataRecord[],
    onConnect() {},
    onFailure: () => failures++,
  })
  return { session, sent, stored, times, writes: () => writes, failures: () => failures, saved: () => stored.get(`${profile}:g`)?.data.state }
}
const later = (milliseconds = 5) => new Promise(resolve => setTimeout(resolve, milliseconds))

test('a second save waits, and pausing writes it at once', async () => {
  const { session, saved, sent } = start({ replies: false })
  session.receive({ type: 'save', call: 1, json: '1' })
  session.receive({ type: 'save', call: 2, json: '2' })
  session.receive({ type: 'save', call: 3, json: '3' })
  await later()
  assert.equal(saved(), 1)
  void session.pause() // the page may close now, so the save cannot wait for the game's reply
  await later()
  assert.equal(saved(), 3)
  assert.deepEqual(sent.filter(message => message.type === 'result').map(message => message.call), [1, 2, 3])
})

test('a save made while pausing is kept', async () => {
  const { session, saved, sent } = start({ replies: false })
  const pausing = session.pause()
  session.receive({ type: 'save', call: 1, json: '"last"' })
  session.receive({ type: 'paused' })
  await pausing
  assert.equal(saved(), 'last')
  assert.equal(sent.at(-1).error, undefined)
})

test('a failed write is reported to the game and to the player', async () => {
  const { session, sent, failures } = start({ fails: true })
  session.receive({ type: 'save', call: 1, json: '1' })
  await later()
  assert.match(sent[0].error, /could not store/)
  assert.equal(failures(), 1)
})

test('a paused round is not written again', async () => {
  const { session, writes, stored } = start()
  session.receive({ type: 'startRound' })
  session.receive(answer)
  await session.pause()
  const before = writes()
  await session.pause()
  await session.exit()
  assert.equal(writes(), before)
  assert.equal([...stored.values()][0].data.completed, false)
})

test('a round without answers is stored only when it lasted, and a finished one is completed', async () => {
  const { session, stored } = start()
  session.receive({ type: 'startRound' })
  session.receive({ type: 'endRound' })
  await later()
  assert.equal(stored.size, 0)
  session.receive({ type: 'startRound' })
  session.receive(answer)
  session.receive({ type: 'endRound' })
  session.receive(answer) // outside a round
  await later()
  const [round] = [...stored.values()]
  assert.deepEqual([round.data.completed, round.data.answers.length], [true, 1])
})

test('a game cannot store rounds without end', async () => {
  const { session, stored } = start()
  for (let i = 0; i < 300; i++) {
    session.receive({ type: 'startRound' })
    session.receive(answer)
  }
  await later(20)
  assert.equal(stored.size, 200)
})

test('playing time is measured without any help from the game, and stops during a pause', async t => {
  let clock = 0
  t.mock.method(performance, 'now', () => clock)
  t.mock.timers.enable({ apis: ['setInterval'] })
  const { session, times } = start()
  const pass = (seconds: number) => {
    clock += seconds * 1000
    t.mock.timers.tick(seconds * 1000)
  }
  pass(10) // still loading
  session.begin()
  session.begin()
  pass(15)
  pass(4.5)
  await session.pause()
  pass(60)
  session.resume()
  pass(3.6)
  await session.exit()
  pass(60)
  assert.deepEqual(times, [15, 4, 4])
})

test('a device that slept does not add hours', async t => {
  let clock = 0
  t.mock.method(performance, 'now', () => clock)
  const { session, times } = start()
  session.begin()
  clock = 8 * 3_600_000
  await session.exit()
  assert.deepEqual(times, [30])
})
