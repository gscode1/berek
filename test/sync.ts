// The real sync server with two devices: one child starts on a tablet and goes on on a phone.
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
fs.writeFileSync(path.join(folder, 'site.json'), JSON.stringify({ name: 'Synced', content: [root], sync: './api' }))
execFileSync('node', [path.join(root, 'tools/build.ts'), '--site', path.join(folder, 'site.json'), '--out', site], { stdio: ['ignore', 'ignore', 'inherit'] })

const PORT = 8141
const url = `http://localhost:${PORT}/`
const env = { ...process.env, DATABASE: path.join(folder, 'berek.sqlite'), PORT: String(PORT), SITE: site }
const main = path.join(root, 'server/main.ts')
const server = spawn('node', [main], { env, stdio: ['ignore', 'pipe', 'inherit'] })
await new Promise(done => server.stdout.once('data', done))
const newCode = () => execFileSync('node', [main, 'code', 'Family'], { env }).toString().split(' ')[0]!

const round = (n: number, profile: string, item: string) => ({
  id: `99999999-2222-3333-4444-${String(n).padStart(12, '0')}`, profile, kind: 'round', updated: new Date().toISOString(),
  data: { game: 'times-table-bridge', version: 'v', start: '2026-01-01T10:00:00+01:00', seconds: 60, completed: true, ignored: false,
    answers: [{ time: '2026-01-01T09:00:10.000Z', skill: 'math.multiplication', item, correct: false, choices: 0, given: '1' }] },
})
const player = (id: string, nickname: string) => ({ id, profile: id, kind: 'profile', updated: new Date().toISOString(), data: { nickname, picture: '🦊' } })
const save = (profile: string, crossed: number) => ({
  id: `${profile}:times-table-bridge`, profile, kind: 'save', updated: new Date().toISOString(), data: { game: 'times-table-bridge', version: 'v', state: { crossed } },
})

async function device(browser: Browser, records: object[]): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: 820, height: 1180 }, locale: 'en-GB' })
  const page = await context.newPage()
  page.setDefaultTimeout(8000)
  page.on('pageerror', error => assert.fail(error))
  await page.goto(url)
  await page.locator('.game').first().waitFor()
  await openParents(page)
  await restore(page, records)
  return page
}

/** Restoring a backup is the way a parent brings data in, too. */
async function restore(page: Page, records: object[]) {
  await page.locator('#restore').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 1, records })) })
  await page.getByText('The backup is restored').waitFor()
}

async function openParents(page: Page) {
  const digits = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']
  await page.getByRole('link', { name: 'For parents' }).click()
  const words = (await page.locator('.ask').textContent())!.split(', ')
  await page.locator('.gate input').fill(words.map(word => digits.indexOf(word)).join(''))
  await page.getByRole('button', { name: 'Open' }).click()
}

async function signIn(page: Page) {
  await page.getByLabel('Email or account name').fill('Family')
  await page.getByRole('button', { name: 'Next' }).click()
  await page.getByText('cannot send email').waitFor()
  await page.getByLabel('Login code').fill('WRONG')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.getByText('wrong or too old').waitFor()
  await page.getByLabel('Login code').fill(newCode())
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.getByText('Signed in as family').waitFor()
  await synced(page)
}
const synced = (page: Page) => page.getByText('Everything is up to date').waitFor()
async function syncNow(page: Page) {
  await page.getByRole('button', { name: 'Sync now' }).click()
  await page.getByText('One moment').waitFor({ state: 'hidden' })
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
  const [tablet, phone] = await Promise.all([
    device(browsers[0]!, [player(ANNA, 'Anna'), round(1, ANNA, '6x7'), save(ANNA, 3)]),
    device(browsers[1]!, [player(ANIA, 'Ania'), round(2, ANIA, '7x8'), save(ANIA, 5)]),
  ])
  await signIn(tablet)
  await signIn(phone)
  await syncNow(tablet)
  assert.deepEqual([await names(tablet), await names(phone)], [['🦊 Ania', '🦊 Anna'], ['🦊 Ania', '🦊 Anna']])
  log('both devices have both players')

  await tablet.getByRole('button', { name: '🦊 Anna' }).click()
  await tablet.getByRole('button', { name: 'Join with another player' }).click()
  await tablet.getByRole('dialog').getByRole('button', { name: 'Ania' }).click()
  await tablet.getByRole('button', { name: /Ania, / }).click() // keeps her saved game
  await tablet.getByRole('dialog').waitFor({ state: 'hidden' })
  await syncNow(tablet)
  await syncNow(phone)
  for (const page of [tablet, phone]) {
    assert.equal(await page.getByRole('button', { name: 'Join with another player' }).count(), 0)
    assert.match((await page.locator('.time').textContent())!, /Rounds|rounds/)
    assert.equal(await page.locator('.round').count(), 2)
  }
  const [state] = await phone.evaluate(() => new Promise<any[]>(resolve => {
    indexedDB.open('berek').onsuccess = event => {
      const request = (event.target as IDBOpenDBRequest).result.transaction('records').objectStore('records').getAll()
      request.onsuccess = () => resolve(request.result.filter(record => record.kind === 'save').map(record => record.data.state))
    }
  }))
  assert.deepEqual(state, { crossed: 5 })
  log('two players of one child are joined on both devices')

  await tablet.getByRole('button', { name: 'Sign out' }).click()
  await tablet.getByRole('button', { name: 'Delete this player' }).click()
  await tablet.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click()
  await tablet.getByRole('dialog').waitFor({ state: 'hidden' })
  assert.equal(await tablet.locator('.round').count(), 0)
  await signIn(tablet)
  assert.equal(await tablet.locator('.round').count(), 2)
  log('deleting a player while signed out leaves the account alone')

  // Without a connection the deletion waits, also when the parent signs out in between.
  const deleteOn = async (page: Page) => {
    await page.getByRole('button', { name: 'Delete this player' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click()
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
  }
  await tablet.context().setOffline(true)
  await deleteOn(tablet)
  await tablet.getByRole('button', { name: 'Sign out' }).click()
  await tablet.getByLabel('Email or account name').waitFor()
  await tablet.context().setOffline(false)
  await signIn(tablet)
  assert.equal(await tablet.locator('.round').count(), 0)
  await syncNow(phone)
  assert.equal(await phone.locator('.round').count(), 0)
  log('a deletion made while signed in reaches the account later')

  await restore(phone, [player(ANNA, 'Anna'), round(1, ANNA, '6x7')])
  await syncNow(phone)
  await syncNow(tablet)
  await phone.getByRole('button', { name: 'Delete account' }).click()
  await phone.getByRole('button', { name: 'Delete', exact: true }).click()
  await phone.getByText('The account is deleted').waitFor()
  await tablet.getByRole('button', { name: 'Sync now' }).click()
  await tablet.getByText('You are signed out').waitFor()
  for (const page of [phone, tablet]) assert.equal(await page.locator('.round').count(), 1)
  log('a deleted account signs every device out, and the devices keep their data')
} catch (error) {
  failure = error
  console.error('✗', error)
}
await Promise.all(browsers.map(browser => browser.close()))
server.kill()
await new Promise(done => server.once('exit', done))
fs.rmSync(folder, { recursive: true })
process.exit(failure ? 1 : 0)
