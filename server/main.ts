// The family server.
//   node server/main.ts          serves the built site and its API
//   node server/main.ts reset    prints a code for choosing a new PIN
// Settings come from the environment, see docs/self-hosting.md.
import fs from 'node:fs'
import path from 'node:path'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { createApp } from './app.ts'
import { openLibrary } from './library.ts'
import { openStore } from './store.ts'

const { DATABASE = 'berek.sqlite', PORT = '8080', SITE = 'dist', SETUP_CODE } = process.env
// For a server that strangers can reach: only somebody who can read the log may choose the first PIN.
const setupCode = SETUP_CODE === 'on'
const store = openStore(DATABASE)
const newCode = () => store.createCode('setup').match(/.{5}/g)!.join('-')

const [command] = process.argv.slice(2)
if (command === 'reset') {
  console.log(`${newCode()} (works once, for one day). Open Berek with #reset at the end of the address and enter it.`)
  store.close()
} else if (command) {
  console.error('usage: node server/main.ts [reset]')
  process.exitCode = 1
} else {
  const catalogue = path.join(SITE, 'catalogue.json')
  if (!fs.existsSync(catalogue)) throw new Error(`there is no built site in ${SITE}; run "npm run build", or name its folder in SITE`)
  const library = openLibrary(store, () => JSON.parse(fs.readFileSync(catalogue, 'utf8')))
  const app = createApp(store, library, { setupCode })
  const server = new Hono()
  server.route('/api', app)
  server.use(async (c, next) => {
    await next()
    // Names in these folders hold a hash of the content. Everything else must be fresh after an update.
    const fixed = c.res.ok && /^\/(assets|games)\//.test(c.req.path)
    c.header('Cache-Control', fixed ? 'public, max-age=31536000, immutable' : 'no-cache')
    c.header('X-Content-Type-Options', 'nosniff')
  })
  // The same address as on a plain web host, where the built file is a demo without a server.
  server.get('/catalogue.json', c => app.request('/catalogue', { headers: c.req.raw.headers }))
  server.get('/games/:name', async (c, next) => {
    const file = library.file(c.req.path.slice(1))
    return file ? c.body(new Uint8Array(file), 200, { 'Content-Type': c.req.path.endsWith('.webp') ? 'image/webp' : 'application/json' }) : next()
  })
  server.use(serveStatic({ root: path.relative(process.cwd(), SITE) || '.' }))
  const running = serve({ fetch: server.fetch, port: Number(PORT) }, ({ port }) => {
    console.log(`listening on port ${port}`)
    if (!store.isSetUp()) console.log(setupCode ? `Open Berek and enter this setup code: ${newCode()}` : 'Open Berek and choose the parent PIN')
  })
  for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => running.close(() => store.close()))
}
