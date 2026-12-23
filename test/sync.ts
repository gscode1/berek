// The real family server with two devices: setup, connecting, one child on both devices, and the daily limit.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { chromium, webkit } from 'playwright'
import type { Browser, Page } from 'playwright'
import { root } from '../tools/content.ts'

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'berek-sync-'))
const site = path.join(folder, 'site')
fs.writeFileSync(path.join(folder, 'site.json'), JSON.stringify({ name: 'Synced', content: [root] }))
execFileSync('node', [path.join(root, 'tools/build.ts'), '--site', path.join(folder, 'site.json'), '--out', site], { stdio: ['ignore', 'ignore', 'inherit'] })

const PORT = 8141
const url = `http://localhost:${PORT}/`
const PASSWORD = 'correct horse'
const env = { ...process.env, DATABASE: path.join(folder, 'berek.sqlite'), PORT: String(PORT), SITE: site }
const main = path.join(root, 'server/main.ts')
const server = spawn('node', [main], { env, stdio: ['ignore', 'pipe', 'inherit'] })
const setupCode = await new Promise<string>(done => server.stdout.on('data', text => {
  const code = /setup code: (\S+)/.exec(String(text))?.[1]
  if (code) done(code)
}))

const time = () => new Date().toISOString()
const localDay = () => {
  const date = new Date()
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
}
const round = (n: number, profile: string, item: string) => ({
  id: `99999999-2222-3333-4444-${String(n).padStart(12, '0')}`, profile, kind: 'round', updated: time(),
  data: { game: 'times-table-bridge', version: 'v', start: '2026-01-01T10:00:00+01:00', seconds: 60, completed: true, ignored: false,
    answers: [{ time: '2026-01-01T09:00:10.000Z', skill: 'math.multiplication', item, correct: false, choices: 0, given: '1' }] },
})
const player = (id: string, nickname: string) => ({ id, profile: id, kind: 'profile', updated: time(), data: { nickname, picture: '🦊' } })
const save = (profile: string, crossed: number) => ({
  id: `${profile}:times-table-bridge`, profile, kind: 'save', updated: time(), data: { game: 'times-table-bridge', version: 'v', state: { crossed } },
})
const played = (profile: string, seconds: number) =>
  ({ id: `${profile}:time.abcdef01.${localDay()}`, profile, kind: 'play', updated: time(), data: { day: localDay(), games: { 'lantern-night': seconds } } })
const recordsOn = (page: Page) => page.evaluate(() => new Promise<any[]>(resolve => {
  indexedDB.open('berek').onsuccess = event => {
    const request = (event.target as IDBOpenDBRequest).result.transaction('records').objectStore('records').getAll()
    request.onsuccess = () => resolve(request.result)
  }
}))

async function open(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: 820, height: 1180 }, locale: 'en-GB' })
  const page = await context.newPage()
  page.setDefaultTimeout(8000)
  page.on('pageerror', error => assert.fail(error))
  await page.goto(url)
  return page
}
async function openParents(page: Page) {
  await page.getByRole('link', { name: 'For parents' }).click()
  await page.getByLabel('Parent password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Open' }).click()
  await synced(page)
}
/** Restoring a backup is the way a parent brings data in, too. */
async function restore(page: Page, records: object[]) {
  await page.locator('#restore').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 1, records })) })
  await page.getByText('The backup is restored').waitFor()
}
const synced = (page: Page) => page.getByText('Everything is up to date').waitFor()
async function syncNow(page: Page) {
  const answer = page.waitForResponse(reply => reply.url().endsWith('/api/sync'))
  await page.getByRole('button', { name: 'Sync now' }).click()
  await answer
  await page.getByRole('button', { name: 'Sync now', disabled: false }).waitFor()
  await synced(page)
}
const names = async (page: Page) => (await page.locator('main.parents > .row').first().locator('button').allTextContents()).filter(text => /🦊/u.test(text)).sort()

const ANNA = '11111111-2222-3333-4444-555555555555'
const ANIA = '22222222-2222-3333-4444-555555555555'
for (const [file, caching] of [['', 'no-cache'], ['sw.js', 'no-cache'], ['catalogue.json', 'no-cache'], [`games/${fs.readdirSync(path.join(site, 'games'))[0]}`, /immutable/]] as const)
  assert.match((await fetch(url + file)).headers.get('cache-control')!, new RegExp(caching))
const log = (text: string) => console.log(`✓ ${text}`)
let failure: unknown
const browsers = await Promise.all([chromium.launch(), webkit.launch()])
try {
  const [tablet, phone] = await Promise.all(browsers.map(open)) as [Page, Page]
  await tablet.goto(`${url}player.html?game=lantern-night`)
  await tablet.getByLabel('Setup code').fill('WRONG-WRONG')
  await tablet.getByLabel('New parent password').fill(PASSWORD)
  await tablet.getByLabel('Name of this device').fill('Tablet')
  await tablet.getByRole('button', { name: 'Start' }).click()
  await tablet.getByText('wrong or too old').waitFor()
  await tablet.getByLabel('Setup code').fill(setupCode)
  await tablet.getByRole('button', { name: 'Start' }).click()
  await tablet.locator('.game').first().waitFor()
  log('nothing plays before the setup, and the code from the log starts it')

  await openParents(tablet)
  await tablet.getByRole('button', { name: 'Connect another device' }).click()
  const code = (await tablet.locator('.ask').textContent())!
  await phone.reload()
  await phone.getByLabel('Parent password').fill('not this one')
  await phone.getByLabel('Name of this device').fill('Phone')
  await phone.getByRole('button', { name: 'Connect' }).click()
  await phone.getByText('This password is wrong').waitFor()
  await phone.getByRole('button', { name: 'Use a code instead' }).click()
  await phone.getByLabel('Code from another device').fill(code)
  await phone.getByRole('button', { name: 'Connect' }).click()
  await phone.locator('.game').first().waitFor()
  await openParents(phone)
  await restore(tablet, [player(ANNA, 'Anna'), round(1, ANNA, '6x7'), save(ANNA, 3)])
  await restore(phone, [player(ANIA, 'Ania'), round(2, ANIA, '7x8'), save(ANIA, 5)])
  await syncNow(phone)
  await syncNow(tablet)
  assert.deepEqual([await names(tablet), await names(phone)], [['🦊 Ania', '🦊 Anna'], ['🦊 Ania', '🦊 Anna']])
  log('a second device connects with a code, and both have both players')

  await tablet.getByRole('button', { name: '🦊 Anna' }).click()
  await tablet.getByRole('button', { name: 'Join with another player' }).click()
  await tablet.getByRole('dialog').getByRole('button', { name: 'Ania' }).click()
  await tablet.getByRole('button', { name: /Ania, / }).click() // keeps her saved game
  await tablet.getByRole('dialog').waitFor({ state: 'hidden' })
  await syncNow(phone)
  for (const page of [tablet, phone]) {
    assert.equal(await page.getByRole('button', { name: 'Join with another player' }).count(), 0)
    assert.equal(await page.locator('.played tbody tr').count(), 1)
    assert.equal(await page.getByLabel('Not my child').count(), 2)
  }
  assert.deepEqual((await recordsOn(phone)).filter(record => record.kind === 'save').map(record => record.data.state), [{ crossed: 5 }])
  log('two players of one child are joined on both devices')

  // The limit: the phone has used 29 minutes and 50 seconds of 30, so 10 seconds are left on the tablet.
  const child = (await recordsOn(phone)).find(record => record.kind === 'profile').id
  await phone.getByLabel('Daily limit').selectOption('30')
  await phone.getByText('30 min left').waitFor()
  await restore(phone, [player(child, 'Anna'), played(child, 29 * 60 + 50)])
  await syncNow(phone)
  await tablet.getByRole('link', { name: 'Back to the games' }).click()
  await tablet.reload()
  await tablet.getByText('1 min left today').waitFor()
  await tablet.locator('.game', { hasText: 'Lantern night' }).getByRole('link').click()
  await tablet.getByText('1 min left today').waitFor()
  await tablet.frameLocator('iframe').locator('#go').click()
  // At the same time the phone has a game open without a round, which is closed.
  const idle = await phone.context().newPage()
  await idle.goto(`${url}player.html?game=lantern-night`)
  await idle.frameLocator('iframe').locator('#go').waitFor()
  await Promise.all([
    tablet.getByText('Finish this round').waitFor({ timeout: 20_000 }),
    idle.getByText('Time is up for today').waitFor({ timeout: 20_000 }),
  ])
  assert.equal(await idle.locator('iframe').count(), 0)
  await idle.close()
  await tablet.waitForTimeout(500)
  assert.equal(await tablet.locator('iframe').count(), 1, 'an open round goes on')
  await tablet.getByRole('button', { name: 'Pause' }).click()
  await tablet.getByRole('link', { name: 'All games' }).click()
  await tablet.locator('.game', { hasText: 'Lantern night' }).getByRole('link').click()
  await tablet.getByText('Time is up for today').waitFor()
  assert.equal(await tablet.locator('iframe').count(), 0)
  log('a limit holds across two devices, and an open round may be finished')

  // What a clever child could try on a connected device.
  const cheat = await tablet.evaluate(async profile => {
    const token = localStorage.getItem('berek-token')
    const post = async (address: string, body: object) =>
      (await fetch(`api/${address}`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).status
    const limit = { id: `${profile}:time.limit`, profile, kind: 'limit', updated: new Date().toISOString(), data: { minutes: 600 } }
    return [await post('sync', { since: 0, records: [limit], deleted: [] }), await post('sync', { since: 0, records: [], deleted: [profile] }), await post('parents/password', { password: 'my own password' })]
  }, child)
  assert.deepEqual(cheat, [403, 403, 403])
  await tablet.getByRole('link', { name: 'All games' }).click()
  await tablet.getByRole('button', { name: 'Who is playing?' }).click()
  await tablet.getByRole('dialog').getByLabel('Parent password').waitFor()
  assert.equal(await tablet.getByRole('button', { name: 'New player' }).count(), 0)
  await tablet.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
  log('a connected device cannot change the limit, and changing the player needs the password')

  await syncNow(phone)
  await phone.getByRole('button', { name: '15 more minutes today' }).click()
  await phone.getByText('15 min left').waitFor()
  await tablet.reload()
  await tablet.getByText('15 min left today').waitFor()
  await tablet.locator('.game', { hasText: 'Lantern night' }).getByRole('link').click()
  await tablet.frameLocator('iframe').locator('#go').waitFor()
  await tablet.goto(url)
  log('15 more minutes from one device arrive on the other')

  // A parent never believes in a decision that did not reach the server.
  await phone.context().setOffline(true)
  await phone.getByLabel('Daily limit').selectOption('60')
  await phone.getByText('The server cannot be reached').first().waitFor()
  await phone.getByRole('button', { name: 'Delete this player' }).click()
  await phone.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click()
  await phone.getByRole('dialog').getByText('Nothing was changed').waitFor()
  await phone.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()
  assert.equal((await recordsOn(phone)).filter(record => record.kind === 'profile').length, 1)
  await phone.context().setOffline(false)
  log('without a connection, a limit or deletion fails visibly')

  await phone.getByRole('button', { name: 'Delete this player' }).click()
  await phone.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click()
  await phone.getByRole('dialog').waitFor({ state: 'hidden' })
  await tablet.reload()
  await openParents(tablet)
  assert.deepEqual((await recordsOn(tablet)).filter(record => record.profile === child), [])
  log('a deleted player is gone on every device')

  await tablet.locator('.round', { hasText: 'Phone' }).getByRole('button', { name: 'Disconnect' }).click()
  await tablet.getByRole('dialog').getByRole('button', { name: 'Disconnect' }).click()
  await tablet.locator('.round', { hasText: 'Phone' }).waitFor({ state: 'hidden' })
  await phone.goto(url)
  await phone.getByText('connect this device once').waitFor()
  log('a removed device has to be connected again')

  const reset = execFileSync('node', [main, 'reset'], { env }).toString().split(' ')[0]!
  await phone.goto(`${url}#reset`)
  await phone.reload()
  await phone.getByLabel('Setup code').fill(reset)
  await phone.getByLabel('New parent password').fill('another password')
  await phone.getByRole('button', { name: 'Start' }).click()
  await phone.locator('.game').first().waitFor()
  log('a forgotten password is replaced with a code from the command line')
} catch (error) {
  failure = error
  console.error('✗', error)
}
await Promise.all(browsers.map(browser => browser.close()))
server.kill()
await new Promise(done => server.once('exit', done))
fs.rmSync(folder, { recursive: true })
process.exit(failure ? 1 : 0)
