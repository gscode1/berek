// The optional sync server.
//   node server/main.ts                  serves the API under /api, and a built site if SITE is set
//   node server/main.ts code <name>      creates a login code; the first login creates the account
// Settings come from the environment, see docs/self-hosting.md.
import path from 'node:path'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { createTransport } from 'nodemailer'
import { createApp } from './app.ts'
import { openStore } from './store.ts'

const { DATABASE = 'berek.sqlite', PORT = '8080', SITE, ORIGIN, REGISTRATION = 'closed', SMTP_URL, MAIL_FROM } = process.env
const store = openStore(DATABASE)

const [command, name] = process.argv.slice(2)
if (command === 'code' && name) {
  const code = store.createCode(name.trim().toLowerCase())
  console.log(code ? `${code} (works once, for 15 minutes)` : 'Too many codes for this name; wait an hour.')
  store.close()
} else if (command) {
  console.error('usage: node server/main.ts [code <name>]')
  process.exitCode = 1
} else {
  if (SMTP_URL && !MAIL_FROM) throw new Error('SMTP_URL needs MAIL_FROM')
  if (REGISTRATION !== 'open' && REGISTRATION !== 'closed') throw new Error('REGISTRATION must be "open" or "closed"')
  const mail = SMTP_URL ? createTransport(SMTP_URL) : null
  const server = new Hono()
  server.route('/api', createApp(store, {
    origin: ORIGIN,
    openRegistration: REGISTRATION === 'open',
    sendCode: mail
      ? async (to, code) => void (await mail.sendMail({ from: MAIL_FROM, to, subject: `${code} – Berek`, text: `${code}\n\nBerek, 15 min.` }))
      : undefined,
  }))
  if (SITE) server.use(serveStatic({ root: path.relative(process.cwd(), SITE) || '.' }))
  const running = serve({ fetch: server.fetch, port: Number(PORT) }, ({ port }) => console.log(`listening on port ${port}`))
  for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => running.close(() => store.close()))
}
