// Takes a cover picture of a game: npm run cover -- <game> [--tap "#go"] [--language en]
// It opens the built site, taps the given elements in turn and saves 640x360 as cover.webp.
import fs from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { root } from './content.ts'
import { serve } from './serve.ts'

const { positionals: [game], values } = parseArgs({
  allowPositionals: true,
  options: { tap: { type: 'string', multiple: true, default: [] }, language: { type: 'string', default: 'en' }, style: { type: 'string', default: '' }, wait: { type: 'string', default: '1500' } },
})
const folder = path.join(root, 'games', game ?? '')
if (!game || !fs.existsSync(folder)) throw new Error('name a folder in games/')

const site = await serve(path.join(root, 'dist'))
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
fs.writeFileSync(path.join(folder, 'cover.webp'), Buffer.from(cover, 'base64'))
await browser.close()
await site.close()
console.log(`games/${game}/cover.webp`)
