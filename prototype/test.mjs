// Runs the parts of milestone 0 that need no real iPad, in Chromium (Android size) and WebKit (iPad size).
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { chromium, webkit } from 'playwright'
import { serve } from './serve.mjs'

const failures = results => Object.entries(results).filter(([, value]) => value.startsWith('FAIL'))
const until = async (read, text) => {
  for (let i = 0; i < 100; i++) {
    const value = await read()
    if (value) return value
    await new Promise(done => setTimeout(done, 150))
  }
  throw new Error(`timed out: ${text}`)
}

const other = await serve(8098)

async function run(name, type, options, port) {
  const log = text => console.log(`${name}: ${text}`)
  const url = `http://localhost:${port}/`
  let portal = await serve(port)
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'berek-'))
  const context = await type.launchPersistentContext(profile, options)
  try {
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))

    const last = () => page.evaluate(async () => {
      const { all } = await import('./lib.js')
      return (await all()).filter(record => record.id.startsWith('run:')).at(-1)?.data
    })
    const game = () => page.frames().find(frame => frame !== page.mainFrame())
    const play = async () => {
      await page.goto(`${url}player.html?game=test`)
      await until(() => game()?.locator('#info').textContent().catch(() => ''), 'game connects')
      await game().locator('#start').click()
      const data = await until(async () => {
        const run = await last()
        return run?.results.checks && run
      }, 'checks finish')
      assert.deepEqual(failures(data.results), [])
      return data
    }

    await page.goto(url)
    await page.evaluate(() => navigator.serviceWorker.ready)
    await page.reload()
    await page.locator('#offline').click()
    await until(async () => (await page.locator('#message').textContent()).includes('saved'), 'save offline')

    const online = await play()
    assert.equal(online.version, 3)
    log(`online: all checks passed (${online.results.start})`)

    const names = await game().locator('#sounds p').count()
    for (let i = 0; i < names; i++) await game().getByRole('button', { name: 'Play' }).nth(i).click()
    await until(async () => Object.keys((await last()).results).filter(name => name.startsWith('log,')).length === names, 'every way of playing answers')
    const logs = Object.entries((await last()).results).filter(([name]) => name.startsWith('log,'))
    assert.deepEqual(logs.filter(([, value]) => /FAIL|STILL/.test(value)), [])
    log('sound: every way of playing runs')
    await game().getByRole('button', { name: 'Heard it' }).first().click()
    await game().locator('#reload').click()
    await until(() => game()?.locator('#start').isVisible().catch(() => false), 'game returns after reload')
    await until(async () => (await game().locator('#info').textContent()).includes('Start number 2'), 'saved data after reload')
    await game().locator('#start').click()
    await until(async () => (await last()).results.reload, 'reload recorded')
    const reloaded = (await last()).results
    assert.equal(reloaded['sound, normal'], 'heard')
    assert.equal(reloaded.start, online.results.start)
    log('reload: saved data came back, earlier results kept')

    // The game's own reports would replace this one, so wait for the last of them.
    await until(async () => (await last()).results['checks after reload'], 'checks finish after reload')
    await game().evaluate(() => parent.postMessage({ type: 'report', results: new Map([['big', 'x'.repeat(100_000)]]), version: 1 }, '*'))
    await page.waitForTimeout(300)
    assert.equal(await page.evaluate(async () => {
      const { all } = await import('./lib.js')
      return (await all()).some(record => record.data?.results instanceof Map)
    }), false, 'a Map must never be stored as results')

    await page.evaluate(async () => (await import('./lib.js')).publish(4))
    assert.equal(await game().locator('#version').textContent(), '3')

    portal.server.closeAllConnections()
    await new Promise(done => portal.server.close(done))
    const offline = await play()
    assert.equal(offline.network, 'offline')
    assert.equal(offline.version, 3)
    log(`offline: all checks passed (${offline.results.start})`)

    portal = await serve(port)
    assert.equal((await play()).version, 4)
    log('update: version 4 only on the next online start')

    portal.hits.length = 0
    other.hits.length = 0
    await page.goto(`${url}player.html?game=hostile`)
    const hostile = await until(async () => {
      const run = await last()
      return run?.game === 'hostile' && Object.keys(run.results).length > 0 && run
    }, 'hostile game reports')
    await page.waitForTimeout(2500)
    assert.deepEqual(failures(hostile.results), [])
    assert.equal(Object.keys(hostile.results).length, 10)
    assert.deepEqual(other.hits, [])
    assert.deepEqual(portal.hits.filter(hit => hit.includes('probe')), [])
    assert.equal(new URL(page.url()).pathname, '/player.html')
    log('hostile: nothing got out')

    await page.goto(url)
    const saved = await page.evaluate(async () => (await (await import('./lib.js')).get('save:hostile'))?.data)
    assert.deepEqual(saved, {})
    await until(() => page.locator('#results details').count(), 'portal shows results after bad messages')
    log('hostile: malformed messages were cleaned or dropped')

    // Valid JSON that throws when converted to a number, stored as the test game's own save.
    await page.evaluate(async () => {
      const { get, put } = await import('./lib.js')
      window.kept = await get('save:test')
      await put({ id: 'save:test', data: { starts: { valueOf: 1, toString: 1 } } })
    })
    const kept = await page.evaluate(() => window.kept)
    await page.reload()
    await until(() => page.locator('#results details').count(), 'portal shows results despite a crafted save')
    await page.evaluate(async record => (await import('./lib.js')).put(record), kept)

    const before = await page.evaluate(async () => (await (await import('./lib.js')).all()).length)
    const [file] = await Promise.all([page.waitForEvent('download'), page.locator('#download').click()])
    const backup = path.join(profile, 'backup.json')
    await file.saveAs(backup)
    page.on('dialog', dialog => dialog.accept())
    await page.locator('#delete').click()
    await until(async () => (await page.locator('#message').textContent()) === 'Deleted.', 'delete')
    await page.locator('#import').setInputFiles(backup)
    await until(async () => (await page.locator('#message').textContent()).startsWith('Imported'), 'import')
    assert.equal(await page.evaluate(async () => (await (await import('./lib.js')).all()).length), before)
    const damaged = { format: 1, records: [{ id: 'run:x', data: null }] }
    await page.locator('#import').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(damaged)) })
    await until(async () => (await page.locator('#message').textContent()).includes('damaged'), 'damaged backup refused')
    assert.equal(await page.evaluate(async () => (await (await import('./lib.js')).all()).length), before)
    log('backup: export, delete and import work, a damaged file is refused')
    assert.deepEqual(errors, [])
  } finally {
    await context.close()
    portal.server.closeAllConnections()
    portal.server.close()
    fs.rmSync(profile, { recursive: true, force: true })
  }
}

// Ports differ, so both browsers can run at once. The hostile step shares the other origin's log:
// any hit there is a failure whichever browser caused it.
const outcomes = await Promise.allSettled([
  run('chromium', chromium, { viewport: { width: 360, height: 740 }, hasTouch: true }, 8111),
  run('webkit', webkit, { viewport: { width: 810, height: 1080 }, hasTouch: true }, 8112),
])
other.server.close()
for (const { status, reason } of outcomes) if (status === 'rejected') console.error(reason)
process.exit(outcomes.every(({ status }) => status === 'fulfilled') ? 0 : 1)
