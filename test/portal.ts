// The whole portal in real browsers: playing, offline, updates, parents, backup and a hostile game.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { chromium, webkit } from 'playwright'
import type { BrowserType, FrameLocator, Page } from 'playwright'
import { root } from '../tools/content.ts'
import { serve } from '../tools/serve.ts'

const GAME = 'times-table-bridge'

async function answer(game: FrameLocator, right: boolean) {
  await game.locator('#keys').waitFor()
  const [a, b] = (await game.locator('#task').textContent())!.split(' × ').map(Number) as [number, number]
  for (const digit of String(right ? a * b : a * b + 1)) await game.locator('#keys button', { hasText: new RegExp(`^${digit}$`) }).click()
  await game.locator('#keys .ok').click()
  if (right) await game.locator('#answer:not(.right), #end:not([hidden])').first().waitFor({ state: 'attached' })
  else await game.locator('#next').click()
}

async function playRound(page: Page, mistakes: number) {
  const game = page.frameLocator('iframe')
  await game.locator('#go').click()
  await game.locator('#play').waitFor()
  while (await game.locator('#play').isVisible()) {
    await answer(game, mistakes-- <= 0)
    await page.waitForTimeout(30)
  }
  await game.locator('#end').waitFor()
}

const records = (page: Page) => page.evaluate(() => new Promise<any[]>(resolve => {
  indexedDB.open('berek').onsuccess = event => {
    const request = (event.target as IDBOpenDBRequest).result.transaction('records').objectStore('records').getAll()
    request.onsuccess = () => resolve(request.result)
  }
}))

async function openParents(page: Page) {
  const names = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']
  await page.getByRole('link', { name: 'For parents' }).click()
  const words = (await page.locator('.ask').textContent())!.split(', ')
  await page.locator('.gate input').fill(words.map(word => names.indexOf(word)).join(''))
  await page.getByRole('button', { name: 'Open' }).click()
}

async function run(type: BrowserType, built: string) {
  const log = (text: string) => console.log(`✓ ${type.name()}: ${text}`)
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'berek-'))
  fs.cpSync(built, folder, { recursive: true })
  const port = type === chromium ? 8131 : 8132
  let site = await serve(folder, port)
  const browser = await type.launch()
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-GB', acceptDownloads: true })
  const page = await context.newPage()
  page.setDefaultTimeout(10_000)
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))

  await page.goto(site.url)
  await page.waitForFunction(() => navigator.serviceWorker.controller)
  const card = page.locator('.game', { hasText: 'Times table bridge' })
  await card.getByRole('button', { name: 'Save for offline' }).click()
  await card.getByRole('button', { name: 'Saved for offline' }).waitFor()
  await card.getByRole('link').click()
  await playRound(page, 2)
  await page.waitForTimeout(200)
  const first = await records(page)
  const round = first.find(record => record.kind === 'round').data
  assert.equal(round.completed, true)
  round.answers.forEach((item: any, i: number) => item.correct ||
    assert.ok(round.answers.slice(i + 1).some((later: any) => later.item === item.item && later.correct), 'a missed question comes back'))
  assert.equal(round.answers.filter((item: any) => !item.correct).length, 2)
  assert.deepEqual(first.map(record => record.kind).filter(kind => kind !== 'play').sort(), ['profile', 'round', 'save'])
  log('a round is played without any form, and stored')

  // Pause, leave in the middle of a round, and come back.
  await page.reload()
  const game = page.frameLocator('iframe')
  await game.locator('#go').click()
  await answer(game, true)
  await page.getByRole('button', { name: 'Pause' }).click()
  await page.getByRole('button', { name: 'Play on' }).click()
  await answer(game, true)
  await page.getByRole('button', { name: 'Pause' }).click()
  await page.getByRole('link', { name: 'All games' }).click()
  await card.waitFor()
  const open = (await records(page)).filter(record => record.kind === 'round' && !record.data.completed)
  assert.equal(open.length, 1)
  assert.equal(open[0].data.answers.length, 2)
  log('pause works, and an abandoned round is kept as not completed')

  await site.close()
  await page.goto(site.url)
  await card.getByRole('link').click()
  await playRound(page, 0)
  const crossed = (await records(page)).find(record => record.kind === 'save').data.state.crossed
  assert.equal(crossed, 2, 'the saved state came back')
  log('portal and game work with the server stopped')

  // A new version appears during play: this session keeps the old one, the next opening gets the new one.
  site = await serve(folder, port)
  await page.reload()
  await page.frameLocator('iframe').locator('#go').waitFor()
  const catalogueFile = path.join(folder, 'catalogue.json')
  const catalogue = JSON.parse(fs.readFileSync(catalogueFile, 'utf8'))
  const entry = catalogue.games.find((item: any) => item.id === GAME)
  const packed = JSON.parse(fs.readFileSync(path.join(folder, entry.file), 'utf8'))
  const oldFile = entry.file
  entry.file = `games/${GAME}.new.json`
  packed.html = packed.html.replace("'Build!'", "'Build again!'").replace('"Build!"', '"Build again!"')
  fs.writeFileSync(path.join(folder, entry.file), JSON.stringify(packed))
  fs.rmSync(path.join(folder, oldFile))
  fs.writeFileSync(catalogueFile, JSON.stringify(catalogue))
  assert.equal(await page.frameLocator('iframe').locator('#go').textContent(), 'Build!')
  await page.reload()
  await page.frameLocator('iframe').locator('#go', { hasText: 'Build again!' }).waitFor()
  log('an update applies at the next opening')

  // Parent area.
  await page.goto(site.url)
  await openParents(page)
  await page.getByText('Multiplication', { exact: true }).waitFor()
  await page.getByText('Show all items').click()
  assert.ok((await page.locator('tbody tr').count()) >= 8)
  await page.getByLabel('Not my child').first().check()
  await page.waitForTimeout(200)
  assert.equal((await records(page)).filter(record => record.kind === 'round' && record.data.ignored).length, 1)
  log('the parent area shows results, and a round can be ignored')

  // Backup, delete, restore.
  const before = await records(page)
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download a backup' }).click()])
  const backup = path.join(folder, 'backup.json')
  await download.saveAs(backup)
  await page.getByRole('button', { name: 'Delete this player' }).click()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await page.getByText('No answers yet').waitFor()
  assert.equal((await records(page)).length, 0)
  const choose = (name: string, content: string | Buffer) =>
    page.locator('#restore').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(content) })
  await choose('bad.json', JSON.stringify({ format: 1, records: [{ ...before[0], data: null }] }))
  await page.getByText('This file is damaged').waitFor()
  await choose('newer.json', JSON.stringify({ format: 2 }))
  await page.getByText('newer version of Berek').waitFor()
  assert.equal((await records(page)).length, 0)
  await choose('backup.json', fs.readFileSync(backup))
  await page.getByText('The backup is restored').waitFor()
  assert.deepEqual(await records(page), before)
  log('a backup restores a deleted player, and damaged files change nothing')

  // The hostile game.
  await page.evaluate(() => { document.cookie = 'berek-secret=1; SameSite=Strict' })
  site.requests.length = 0
  await page.goto(`${site.url}player.html?game=local-hostile`)
  const hostile = page.frameLocator('iframe')
  await hostile.locator('#done').waitFor({ state: 'visible' })
  const results = await hostile.locator('#results li').allTextContents()
  assert.equal(results.length, 10)
  assert.deepEqual(results.filter(result => !result.includes(': blocked')), [])
  await page.waitForTimeout(1200)
  assert.deepEqual(site.requests.filter(request => request.includes('probe')), [])
  assert.ok(page.url().endsWith('player.html?game=local-hostile'))
  const after = await records(page)
  assert.equal(after.filter(record => record.id.endsWith(':local-hostile')).length, 0, 'no malformed save was stored')
  const [bad] = after.filter(record => record.data.game === 'local-hostile')
  assert.equal(bad.data.answers.length, 1)
  assert.deepEqual(Object.keys(bad.data.answers[0]).sort(), ['choices', 'correct', 'item', 'skill', 'time'])
  log('the hostile game reached nothing, and its malformed messages were dropped')

  // A game from elsewhere, which did not go through our packer: no policy, and it claims to be another game.
  const victim = after.find(record => record.id.endsWith(`:${GAME}`))
  const attack = `<!DOCTYPE html><html><head><script>
    const base = document.baseURI
    const results = []
    const post = message => parent.postMessage(message, '*')
    addEventListener('message', ({ data }) => {
      if (data.type !== 'connected') return
      results.push('saved ' + JSON.stringify(data.saved))
      post({ type: 'save', call: 1, json: '"stolen"', id: '${GAME}', game: '${GAME}' })
      post({ type: 'startRound' })
      post({ type: 'answer', answer: { skill: 'math.multiplication', item: '2x2', correct: true, choices: 0 } })
      post({ type: 'endRound' })
    })
    async function run() {
      const blocked = action => action().then(() => 'ESCAPED', () => 'blocked')
      results.push('fetch ' + await blocked(() => fetch(new URL('probe-forged', base), { mode: 'no-cors' })))
      results.push('image ' + await blocked(() => new Promise((done, fail) => Object.assign(new Image(), { onload: done, onerror: fail, src: new URL('icon-192.png?probe-forged', base) }))))
      post({ type: 'connect', version: 1 })
      setTimeout(() => { document.body.textContent = results.join('; ') }, 500)
    }
    addEventListener('load', run)
  </script></head><body></body></html>`
  const forged = { format: 1, html: attack, files: {}, info: { id: GAME, version: 'x', title: { en: 'x' }, languages: ['en'], skills: { 'math.multiplication': ['2x2'] }, replaced: {} } }
  fs.writeFileSync(path.join(folder, 'games/smith_forged.1.json'), JSON.stringify(forged))
  catalogue.games.push({ id: 'smith_forged', version: '1', file: 'games/smith_forged.1.json', bytes: 1, title: { en: 'Forged' }, description: {}, languages: [], skills: [], authors: [], license: '', credits: [] })
  fs.writeFileSync(catalogueFile, JSON.stringify(catalogue))
  site.requests.length = 0
  await page.goto(`${site.url}player.html?game=smith_forged`)
  await page.frameLocator('iframe').getByText('saved').waitFor()
  assert.equal(await page.frameLocator('iframe').locator('body').textContent(), 'fetch blocked; image blocked; saved null')
  assert.deepEqual(site.requests.filter(request => request.includes('probe')), [])
  const later = await records(page)
  assert.deepEqual(later.find(record => record.id === victim.id), victim, 'the save of the other game is untouched')
  assert.equal(later.find(record => record.id.endsWith(':smith_forged')).data.state, 'stolen', 'it can only write its own')
  assert.ok(later.filter(record => record.kind === 'round' && record.data.game === 'smith_forged').every(record => !record.data.answers.length), 'it cannot report a skill it does not have')
  log('a hostile file that skipped our packer cannot reach the network or another game')

  // A plain page without the SDK.
  await page.goto(`${site.url}player.html?game=local-plain`)
  await page.locator('#message').waitFor({ state: 'hidden' })
  await page.frameLocator('iframe').locator('#count').click()
  assert.equal(await page.frameLocator('iframe').locator('#count').textContent(), '1')
  await page.waitForTimeout(1600)
  await page.getByRole('button', { name: 'Pause' }).click()
  const played = async () => (await records(page)).filter(record => record.kind === 'play').reduce((sum, record) => sum + (record.data.games['local-plain'] ?? 0), 0)
  await page.waitForTimeout(700)
  const seconds = await played()
  assert.ok(seconds >= 1 && seconds <= 4, `${seconds} s`)
  await page.getByRole('link', { name: 'All games' }).click()
  await page.locator('.game', { hasText: 'Plain game' }).getByText('Age not given').waitFor()
  await openParents(page)
  await page.locator('.played tr', { hasText: 'Plain game' }).waitFor()
  log('a plain HTML file plays, and its time is counted')

  // The language of one child.
  await page.getByRole('button', { name: 'Change name, picture or language' }).click()
  await page.getByLabel('Language of Berek and the games').selectOption('pl')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByText('Dla dorosłych').waitFor()
  await page.goto(`${site.url}player.html?game=lantern-night`)
  await page.frameLocator('iframe').locator('html[lang=pl]').waitFor()
  log('a child can have an own language')

  // Opened at its own address, a packed game must not run as a page of the portal.
  await page.goto(site.url)
  const file = catalogue.games.find((item: any) => item.id === 'local-hostile').file
  assert.equal(await page.evaluate(async address => (await fetch(address)).headers.get('content-type'), file), 'application/json')
  assert.deepEqual(errors, [])
  await browser.close()
  await site.close()
  fs.rmSync(folder, { recursive: true })
}

/** A whole race on a fast clock. Steering is blind, so this checks the flow and not the score. */
async function race(type: BrowserType, built: string) {
  const site = await serve(built)
  const browser = await type.launch()
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'pl-PL', serviceWorkers: 'block' })
  page.setDefaultTimeout(10_000)
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.clock.install()
  await page.goto(`${site.url}player.html?game=monkey-race`)
  const game = page.frameLocator('iframe')
  await game.locator('#mwords button').first().waitFor()
  await game.locator('#go').click()
  for (let i = 0; i < 160 && !errors.length && !(await game.locator('#end').isVisible()); i++) {
    await page.clock.runFor(2500)
    await game.locator('body').press(i % 2 ? 'ArrowLeft' : 'ArrowRight')
  }
  assert.deepEqual(errors, [])
  await game.locator('#eagain').waitFor()
  const all = await records(page)
  const { completed, answers } = all.find(record => record.kind === 'round').data
  assert.ok(completed && answers.length >= 10)
  assert.ok(answers.every((answer: any) => answer.choices === 3 && answer.task === 'hear-picture'))
  assert.ok(all.find(record => record.kind === 'save').data.state.coins > 0)
  console.log(`✓ ${type.name()}: a whole monkey race is played and stored`)
  await browser.close()
  await site.close()
}

const built = fs.mkdtempSync(path.join(os.tmpdir(), 'berek-site-'))
execFileSync('node', [path.join(root, 'tools/build.ts'), '--site', path.join(root, 'test/site/site.json'), '--out', built], { stdio: ['ignore', 'ignore', 'inherit'] })
const outcomes = await Promise.allSettled([chromium, webkit].flatMap(type => [run(type, built), race(type, built)]))
fs.rmSync(built, { recursive: true })
for (const outcome of outcomes) if (outcome.status === 'rejected') console.error('✗', outcome.reason)
process.exit(outcomes.some(outcome => outcome.status === 'rejected') ? 1 : 0)
