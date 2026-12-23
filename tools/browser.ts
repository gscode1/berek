// Opens every game of the built site in Chromium and WebKit, at phone and tablet sizes.
// Fails on errors, blocked requests, or a game that never starts.
import fs from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { chromium, webkit } from 'playwright'
import type { Browser } from 'playwright'
import type { Catalogue } from '../portal/src/types.ts'
import { root } from './content.ts'
import { serve } from './serve.ts'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { dist: { type: 'string', default: path.join(root, 'dist') }, shots: { type: 'string' } },
})
const SIZES = { phone: [360, 740], 'phone-landscape': [740, 360], tablet: [768, 1024], 'tablet-landscape': [1024, 768] } as const

const stop = (text: string): never => {
  console.error(`✗ ${text}`)
  process.exit(1)
}
if (!fs.existsSync(path.join(values.dist, 'catalogue.json'))) stop(`there is no built site in ${values.dist}; run "npm run build" first, or name its folder with --dist`)
const catalogue: Catalogue = JSON.parse(fs.readFileSync(path.join(values.dist, 'catalogue.json'), 'utf8'))
const games = catalogue.games.map(game => game.id).filter(id => !positionals.length || positionals.includes(id))
if (!games.length) stop(`the site in ${values.dist} has only ${catalogue.games.map(({ id }) => id).join(', ')}; build it again, or name another folder with --dist`)
const site = await serve(values.dist)

async function open(browser: Browser, game: string, size: keyof typeof SIZES): Promise<string[]> {
  const problems: string[] = []
  const [width, height] = SIZES[size]
  const page = await browser.newPage({ viewport: { width, height }, serviceWorkers: 'block' })
  page.on('pageerror', error => problems.push(error.message))
  page.on('console', message => (message.type() === 'error' || message.text().startsWith('Berek SDK:')) && problems.push(message.text()))
  page.on('request', request => {
    if (!/^(data|blob|about):/.test(request.url()) && !request.url().startsWith(site.url)) problems.push(`asked for ${request.url()}`)
  })
  try {
    await page.addInitScript(() => addEventListener('message', ({ data }) => data?.type === 'connect' && (document.documentElement.dataset.connected = '')))
    await page.goto(`${site.url}player.html?game=${game}`)
    await page.locator('#message').waitFor({ state: 'hidden', timeout: 10_000 })
    // Only a game that reports answers has to use the SDK.
    if (catalogue.games.find(({ id }) => id === game)!.skills.length) await page.locator('html[data-connected]').waitFor({ state: 'attached', timeout: 10_000 })
    await page.waitForTimeout(800)
    const wider = await page.frames().at(-1)!.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    if (wider > 1) problems.push(`the page is ${wider} px wider than the screen`)
    if (values.shots) await page.screenshot({ path: path.join(values.shots, `${game}-${size}-${browser.browserType().name()}.png`) })
  } catch {
    problems.push('the game did not start, or lists skills and did not call connect()')
  }
  await page.close()
  return problems
}

let failed = false
if (values.shots) fs.mkdirSync(values.shots, { recursive: true })
await Promise.all([chromium, webkit].map(async type => {
  const browser = await type.launch()
  for (const game of games) {
    const sizes = Object.keys(SIZES) as (keyof typeof SIZES)[]
    const results = await Promise.all(sizes.map(size => open(browser, game, size)))
    results.forEach((problems, i) => {
      failed ||= problems.length > 0
      console.log(`${problems.length ? '✗' : '✓'} ${game}, ${type.name()}, ${sizes[i]}${problems.map(problem => `\n    ${problem}`).join('')}`)
    })
  }
  await browser.close()
}))
await site.close()
process.exit(failed ? 1 : 0)
