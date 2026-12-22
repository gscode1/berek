// The HTTP interface of the sync server.
import { Hono } from 'hono'
import type { Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { cors } from 'hono/cors'
import { QuotaError } from './store.ts'
import type { Changes, Store, StoredRecord } from './store.ts'

export interface Options {
  /** The portal's origin, needed only when the server runs under another address. */
  origin?: string
  /** Lets anyone who can read their email create an account. */
  openRegistration?: boolean
  /** Without it, codes come only from the command line. */
  sendCode?(name: string, code: string): Promise<void>
}

const MAX_BODY = 6_000_000 // several saved games of 1 MB
const MAIL_PER_HOUR = 200 // so that a public server cannot be used to flood strangers

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const ID = /^[0-9a-f-]{36}(:[a-z0-9-]{1,40})?$/
const UTC = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,3})?Z$/

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const nameOf = (value: unknown) => (typeof value === 'string' ? value.trim().toLowerCase().slice(0, 200) : '')

function isRecord(value: unknown): value is StoredRecord {
  return isObject(value) && typeof value.id === 'string' && ID.test(value.id) && typeof value.profile === 'string' && UUID.test(value.profile) &&
    ['profile', 'round', 'save'].includes(value.kind as string) &&
    typeof value.updated === 'string' && UTC.test(value.updated) && !Number.isNaN(Date.parse(value.updated)) && isObject(value.data)
}

function readChanges(value: unknown): (Changes & { since: number }) | null {
  if (!isObject(value) || !Number.isSafeInteger(value.since) || (value.since as number) < 0) return null
  const { since, records, deleted } = value
  if (!Array.isArray(records) || !records.every(isRecord)) return null
  if (!Array.isArray(deleted) || !deleted.every(id => typeof id === 'string' && UUID.test(id))) return null
  return { since: since as number, records, deleted }
}

export function createApp(store: Store, { origin, openRegistration = false, sendCode }: Options = {}) {
  const app = new Hono()
  let mails: number[] = []
  app.use(bodyLimit({ maxSize: MAX_BODY }))
  if (origin) app.use(cors({ origin, allowHeaders: ['Authorization', 'Content-Type'], allowMethods: ['GET', 'POST', 'DELETE'] }))
  app.use(async (c, next) => {
    await next()
    c.header('Cache-Control', 'no-store')
  })
  app.onError((error, c) => {
    if (error instanceof QuotaError) return c.json({ error: 'full' }, 413)
    console.error(error)
    return c.json({ error: 'server' }, 500)
  })

  const body = (c: Context): Promise<unknown> => c.req.json().catch(() => null)
  const tokenOf = (c: Context) => c.req.header('Authorization')?.replace(/^Bearer /, '') ?? ''

  // The answer never tells whether an account exists.
  app.post('/code', async c => {
    const data = await body(c)
    const name = isObject(data) ? nameOf(data.name) : ''
    mails = mails.filter(time => time > Date.now() - 3_600_000)
    if (sendCode && /^[^\s@<>",;:]+@[^\s@<>",;:]+$/.test(name) && mails.length < MAIL_PER_HOUR && (openRegistration || store.hasAccount(name))) {
      const code = store.createCode(name)
      if (code) {
        mails.push(Date.now())
        // Not awaited, because the waiting time would tell that the account exists.
        sendCode(name, code).catch(error => console.error('mail failed:', error.message))
      }
    }
    return c.json({ mail: Boolean(sendCode) })
  })

  app.post('/login', async c => {
    const data = await body(c)
    const token = isObject(data) && typeof data.code === 'string' ? store.logIn(nameOf(data.name), data.code.replace(/\s/g, '')) : null
    return token ? c.json({ token }) : c.json({ error: 'code' }, 403)
  })

  app.post('/logout', c => {
    store.logOut(tokenOf(c))
    return c.json({})
  })

  app.post('/sync', async c => {
    const account = store.session(tokenOf(c))
    if (account === null) return c.json({ error: 'session' }, 401)
    const changes = readChanges(await body(c))
    if (!changes) return c.json({ error: 'records' }, 400)
    return c.json(store.sync(account, changes.since, changes))
  })

  // The same format as a backup from the portal, so it can be restored there.
  app.get('/export', c => {
    const account = store.session(tokenOf(c))
    return account === null ? c.json({ error: 'session' }, 401) : c.json({ format: 1, records: store.allRecords(account) })
  })

  app.delete('/account', c => {
    const account = store.session(tokenOf(c))
    if (account === null) return c.json({ error: 'session' }, 401)
    store.deleteAccount(account)
    return c.json({})
  })

  return app
}
