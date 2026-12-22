// Takes a cover picture of a game: npm run cover -- <game> [--site my-site.json] [--tap "#go"] [--language en] [--wait 1500] [--style css]
// It opens the game, taps the given elements in turn and saves 640x360 as cover.webp.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { loadSite, root } from './content.ts'
import { serve } from './serve.ts'

const { positionals: [game], values } = parseArgs({
  allowPositionals: true,
  options: { site: { type: 'string' }, tap: { type: 'string', multiple: true, default: [] }, language: { type: 'string', default: 'en' }, style: { type: 'string', default: '' }, wait: { type: 'string', default: '1500' } },
})
const folder = loadSite(values.site).folders.map(folder => path.join(folder, 'games', game ?? '')).find(folder => game && fs.existsSync(folder))
if (!folder) {
  console.error(`✗ there is no game "${game ?? ''}" in this site; a private game needs --site`)
  process.exit(1)
}
const file = path.join(folder, 'cover.webp')
// A game without a cover cannot be built, so the first picture replaces a borrowed one.
if (!fs.existsSync(file)) fs.copyFileSync(path.join(root, 'games/times-table-bridge/cover.webp'), file)

const built = fs.mkdtempSync(path.join(os.tmpdir(), 'berek-cover-'))
execFileSync('node', [path.join(root, 'tools/build.ts'), ...(values.site ? ['--site', values.site] : []), '--out', built], { stdio: ['ignore', 'ignore', 'inherit'] })
const site = await serve(built)
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 2, locale: values.language, serviceWorkers: 'block' })
await page.goto(`${site.url}player.html?game=${game}`)
await page.addStyleTag({ content: '#pause { display: none !important; }' })
const frame = page.frameLocator('iframe')
for (const selector of values.tap) await frame.locator(selector).first().click()
if (values.style) await frame.locator('body').evaluate((body, css) => body.append(Object.assign(document.createElement('style'), { textContent: css })), values.style)
await page.waitForTimeout(Number(values.wait))
const picture = (await page.screenshot({ type: 'png' })).toString('base64')
// The browser scales the picture down and writes WebP, so no image tool has to be installed.
const cover = await page.evaluate(async data => {
  const image = new Image()
  image.src = `data:image/png;base64,${data}`
  await image.decode()
  const canvas = Object.assign(document.createElement('canvas'), { width: 640, height: 360 })
  const context = canvas.getContext('2d')!
  context.imageSmoothingQuality = 'high'
  context.drawImage(image, 0, 0, 640, 360)
  return canvas.toDataURL('image/webp', 0.88).split(',')[1]!
}, picture)
fs.writeFileSync(file, Buffer.from(cover, 'base64'))
await browser.close()
await site.close()
fs.rmSync(built, { recursive: true })
console.log(path.relative(process.cwd(), file))
