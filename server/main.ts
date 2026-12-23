// The family server.
//   node server/main.ts          serves the built site and its API
//   node server/main.ts reset    prints a code for choosing a new password
// Settings come from the environment, see docs/self-hosting.md.
import fs from 'node:fs'
import path from 'node:path'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { createApp } from './app.ts'
import { openStore } from './store.ts'

const { DATABASE = 'berek.sqlite', PORT = '8080', SITE = 'dist' } = process.env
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
  const server = new Hono()
  server.route('/api', createApp(store))
  server.use(async (c, next) => {
    await next()
    // Names in these folders hold a hash of the content. Everything else must be fresh after an update.
    const fixed = c.res.ok && /^\/(assets|games)\//.test(c.req.path)
    c.header('Cache-Control', fixed ? 'public, max-age=31536000, immutable' : 'no-cache')
    c.header('X-Content-Type-Options', 'nosniff')
  })
  // Tells the portal that it belongs to a family server. The same files on a plain web host are a demo.
  server.get('/catalogue.json', c => c.json({ ...JSON.parse(fs.readFileSync(catalogue, 'utf8')), server: true }))
  server.use(serveStatic({ root: path.relative(process.cwd(), SITE) || '.' }))
  const running = serve({ fetch: server.fetch, port: Number(PORT) }, ({ port }) => {
    console.log(`listening on port ${port}`)
    if (!store.isSetUp()) console.log(`Open Berek and enter this setup code: ${newCode()}`)
  })
  for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => running.close(() => store.close()))
}
