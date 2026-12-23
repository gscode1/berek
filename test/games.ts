// A parent chooses the games in the browser: an own one, and one from the catalogue of another family.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { chromium, webkit } from 'playwright'
import type { Browser, Page } from 'playwright'
import { root } from '../tools/content.ts'
import { serve } from '../tools/serve.ts'
import { PASSWORD, startFamily } from './family.ts'

const { folder, url, setupCode, stop } = await startFamily(8142)

// The other family: a folder with a game, published with the command from the documentation.
const smith = path.join(folder, 'smith')
const published = path.join(folder, 'published')
const publish = (text: string, labels: string[]) => {
  const game = path.join(smith, 'games/local-stars')
  fs.mkdirSync(game, { recursive: true })
  fs.writeFileSync(path.join(smith, 'site.json'), JSON.stringify({ name: 'Smith games', id: 'smith' }))
  fs.copyFileSync(path.join(root, 'games/lantern-night/cover.webp'), path.join(game, 'cover.webp'))
  fs.writeFileSync(path.join(game, 'index.html'), `<!DOCTYPE html><html lang="en"><body><button id="star">${text}</button><script type="module">
    import { connect } from 'sdk'
    const berek = await connect()
    berek.save({ seen: true })
    document.body.dataset.ready = 'yes'
  </script></body></html>`)
  fs.writeFileSync(path.join(game, 'game.json'), JSON.stringify({
    title: { en: 'Stars' }, description: { en: 'Count the stars.' }, languages: ['en'], ages: [4, 7], skills: [], labels, authors: ['smith'], license: 'MIT', credits: [],
  }))
  execFileSync('node', [path.join(root, 'tools/catalogue.ts'), '--site', path.join(smith, 'site.json'), '--out', published], { stdio: ['ignore', 'ignore', 'inherit'] })
}
publish('Old stars', [])
const host = await serve(published)

const log = (text: string) => console.log(`✓ ${text}`)
const recordsOn = (page: Page) => page.evaluate(() => new Promise<any[]>(resolve => {
  indexedDB.open('berek').onsuccess = event => {
    const request = (event.target as IDBOpenDBRequest).result.transaction('records').objectStore('records').getAll()
    request.onsuccess = () => resolve(request.result)
  }
}))
async function open(browser: Browser): Promise<Page> {
  const page = await (await browser.newContext({ viewport: { width: 820, height: 1180 }, locale: 'en-GB' })).newPage()
  page.setDefaultTimeout(8000)
  page.on('pageerror', error => assert.fail(error))
  await page.goto(url)
  return page
}
const card = (page: Page, name: string) => page.locator('.game', { hasText: name })
const row = (page: Page, name: string) => page.locator('.round', { hasText: name })
const ownPage = (text: string) => `<!DOCTYPE html><html lang="en"><title>Dino shop</title><body><p id="dino">${text}</p></body></html>`
/** Plays a trial and comes back. */
async function tryOut(page: Page, text: string) {
  await page.getByRole('button', { name: 'Try' }).click()
  await page.frameLocator('.trial').frameLocator('iframe').getByText(text).waitFor()
  await page.waitForTimeout(500) // a record would be written by now
  await page.getByRole('button', { name: 'Back', exact: true }).click()
}

let failure: unknown
const browsers = await Promise.all([webkit.launch(), chromium.launch()])
try {
  const [parent, child] = await Promise.all(browsers.map(open)) as [Page, Page]
  await parent.getByLabel('Setup code').fill(setupCode)
  await parent.getByLabel('New parent password').fill(PASSWORD)
  await parent.getByLabel('Name of this device').fill('Phone')
  await parent.getByRole('button', { name: 'Start' }).click()
  await card(parent, 'Lantern night').waitFor()
  await child.reload()
  await child.getByLabel('Parent password').fill(PASSWORD)
  await child.getByLabel('Name of this device').fill('Tablet')
  await child.getByRole('button', { name: 'Connect' }).click()
  await card(child, 'Lantern night').waitFor()
  await parent.getByRole('link', { name: 'For parents' }).click()
  await parent.getByLabel('Parent password').fill(PASSWORD)
  await parent.getByRole('button', { name: 'Open' }).click()

  await parent.getByRole('button', { name: 'Add own game' }).click()
  await parent.getByLabel('Or the code').fill(ownPage('Rawr'))
  assert.equal(await parent.getByLabel('Name of the game').inputValue(), 'Dino shop')
  await tryOut(parent, 'Rawr')
  assert.deepEqual(await recordsOn(parent), [])
  // A trial that was left open must not become a way to play without a limit.
  const left = await parent.context().newPage()
  await left.goto(url)
  await left.evaluate(async () => (await caches.open('data')).put('trial', new Response(JSON.stringify({ game: { id: 'trial', title: { en: 'x' }, languages: [], skills: [] }, packed: { format: 1, html: 'Left over', files: {} }, version: 'trial', skills: {} }))))
  await left.goto(`${url}player.html?try`)
  await left.getByRole('link', { name: 'All games' }).waitFor()
  assert.equal(await left.locator('iframe').count(), 0)
  await left.close()
  await parent.getByLabel('From age').fill('5')
  await parent.getByRole('button', { name: 'Add', exact: true }).click()
  await row(parent, 'Dino shop').waitFor()
  await child.reload()
  await card(child, 'Dino shop').getByText('5').first().waitFor()
  await card(child, 'Dino shop').getByRole('link').click()
  await child.frameLocator('iframe').getByText('Rawr').waitFor()
  log('a pasted game is tried without a trace, added, and played on another device')

  await row(parent, 'Dino shop').getByRole('button', { name: 'New version' }).click()
  await parent.getByLabel('HTML file').setInputFiles({ name: 'dino.html', mimeType: 'text/html', buffer: Buffer.from(ownPage('Rawr twice')) })
  await parent.getByRole('button', { name: 'Save' }).click()
  await parent.getByRole('dialog').waitFor({ state: 'hidden' })
  await child.reload()
  await child.frameLocator('iframe').getByText('Rawr twice').waitFor()
  log('a new version from a file replaces it')

  await parent.getByRole('button', { name: 'Add catalogue' }).click()
  await parent.getByLabel('Address').fill(`${host.url}nothing/`)
  await parent.getByRole('button', { name: 'Add', exact: true }).click()
  await parent.getByText('answered with 404').waitFor()
  await parent.getByLabel('Address').fill(host.url)
  await parent.getByRole('button', { name: 'Add', exact: true }).click()
  await parent.getByRole('button', { name: 'Choose games' }).click()
  await parent.getByRole('heading', { name: 'Stars' }).waitFor()
  await parent.getByRole('dialog').getByLabel('Age', { exact: true }).selectOption('12')
  await parent.getByRole('heading', { name: 'Stars' }).waitFor({ state: 'hidden' })
  await parent.getByRole('dialog').getByLabel('Age', { exact: true }).selectOption('5')
  await tryOut(parent, 'Old stars')
  assert.deepEqual(await recordsOn(parent), [], 'also not the saved state')
  await parent.getByRole('dialog').getByRole('button', { name: 'Add', exact: true }).click()
  await parent.getByText('✓ Added').waitFor()
  await parent.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
  await child.goto(url)
  await card(child, 'Stars').getByRole('button', { name: 'Save for offline' }).click()
  await card(child, 'Stars').getByText('✓').waitFor()
  await card(child, 'Stars').getByRole('link').click()
  await child.frameLocator('iframe').getByText('Old stars').waitFor()
  await child.frameLocator('iframe').locator('body[data-ready]').waitFor()
  await child.getByRole('button', { name: 'Pause' }).click()
  await child.getByRole('link', { name: 'All games' }).click()
  await card(child, 'Stars').waitFor()
  assert.ok((await recordsOn(child)).some(record => record.kind === 'save' && record.data.game === 'smith_stars'))
  log('a game from another catalogue is filtered, tried, added and played with a saved state')

  publish('New stars', ['scary'])
  await parent.getByRole('button', { name: 'Look for updates' }).click()
  await parent.getByText('nothing to warn about → scary').waitFor()
  await child.reload()
  await card(child, 'Stars').getByRole('link').click()
  await child.frameLocator('iframe').getByText('Old stars').waitFor()
  await parent.getByRole('button', { name: 'Update all (1)' }).click()
  await parent.getByRole('dialog').waitFor({ state: 'hidden' })
  await host.close()
  await child.reload()
  await child.frameLocator('iframe').getByText('New stars').waitFor()
  log('an update shows what changes, waits for the parent, and the game outlives its catalogue')

  await parent.getByRole('button', { name: 'Look for updates' }).click()
  await parent.getByText('No answer from: Smith games').waitFor()
  await parent.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
  await row(parent, 'Lantern night').getByRole('button', { name: 'Remove' }).click()
  await parent.getByRole('dialog').getByRole('button', { name: 'Remove' }).click()
  await parent.getByText('Removed games').waitFor()
  await child.goto(url)
  await card(child, 'Stars').waitFor()
  assert.equal(await card(child, 'Lantern night').count(), 0)
  await child.context().clearCookies()
  await child.evaluate(() => localStorage.removeItem('berek-token'))
  assert.deepEqual(await child.evaluate(async () => (await (await fetch('catalogue.json')).json()).games), [])
  log('a game can be taken away, and strangers do not see the list')
} catch (error) {
  failure = error
  console.error('✗', error)
}
await Promise.all(browsers.map(browser => browser.close()))
await host.close()
await stop()
process.exit(failure ? 1 : 0)
