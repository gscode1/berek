// The HTTP interface of the sync server.
import { randomUUID } from 'node:crypto'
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

const MAX_SYNC = 6_000_000 // several saved games of 1 MB
const MAX_BODY = 10_000 // of all other requests, which anyone can send
const MAX_RECORDS = 1000
const NEW_ACCOUNT_MAILS_PER_HOUR = 200 // so that a public server cannot be used to flood strangers

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const ID = /^[0-9a-f-]{36}(:[a-z0-9._-]{1,80})?$/
const KIND = /^[a-z]{1,20}$/ // of any kind, because only the devices know what the records mean
const UTC = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,3})?Z$/

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const nameOf = (value: unknown) => (typeof value === 'string' ? value.trim().toLowerCase().slice(0, 200) : '')

function isRecord(value: unknown): value is StoredRecord {
  return isObject(value) && typeof value.id === 'string' && ID.test(value.id) && typeof value.profile === 'string' && UUID.test(value.profile) &&
    typeof value.kind === 'string' && KIND.test(value.kind) &&
    typeof value.updated === 'string' && UTC.test(value.updated) && !Number.isNaN(Date.parse(value.updated)) && isObject(value.data)
}

function readChanges(value: unknown): (Changes & { since: number }) | null {
  if (!isObject(value) || !Number.isSafeInteger(value.since) || (value.since as number) < 0) return null
  const { since, records, deleted } = value
  if (!Array.isArray(records) || records.length > MAX_RECORDS || !records.every(isRecord)) return null
  if (new Set(records.map(record => record.id)).size < records.length) return null
  if (!Array.isArray(deleted) || deleted.length > MAX_RECORDS || !deleted.every(id => typeof id === 'string' && UUID.test(id))) return null
  return { since: since as number, records, deleted }
}

export function createApp(store: Store, { origin, openRegistration = false, sendCode }: Options = {}) {
  const app = new Hono()
  let invitations: number[] = []
  const mayInvite = () => {
    if (!openRegistration) return false
    invitations = invitations.filter(time => time > Date.now() - 3_600_000)
    return invitations.length < NEW_ACCOUNT_MAILS_PER_HOUR && invitations.push(Date.now()) > 0
  }
  if (origin) app.use(cors({ origin, allowHeaders: ['Authorization', 'Content-Type'], allowMethods: ['POST', 'DELETE'] }))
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

  const limit = (maxSize: number) => bodyLimit({ maxSize, onError: c => c.json({ error: 'size' }, 400) })
  app.use('/code', limit(MAX_BODY))
  app.use('/login', limit(MAX_BODY))
  // Reads a large body only for someone who is signed in.
  app.use('/sync', async (c, next) => (store.session(tokenOf(c)) === null ? c.json({ error: 'session' }, 401) : next()), limit(MAX_SYNC))

  // The answer never tells whether an account exists.
  app.post('/code', async c => {
    const data = await body(c)
    const name = isObject(data) ? nameOf(data.name) : ''
    const request = randomUUID()
    if (sendCode && /^[^\s@<>",;:]+@[^\s@<>",;:]+$/.test(name) && (store.hasAccount(name) || mayInvite())) {
      const code = store.createCode(name, request)
      // Not awaited, because the waiting time would tell that the account exists.
      if (code) sendCode(name, code).catch(error => console.error('mail failed:', error.message))
    }
    return c.json({ mail: Boolean(sendCode), request })
  })

  app.post('/login', async c => {
    const data = await body(c)
    if (!isObject(data) || typeof data.code !== 'string') return c.json({ error: 'code' }, 403)
    const code = data.code.replace(/[\s-]/g, '').toUpperCase()
    const token = store.logIn(nameOf(data.name), code, typeof data.request === 'string' ? data.request : '')
    return token ? c.json({ token }) : c.json({ error: 'code' }, 403)
  })

  app.post('/logout', c => {
    store.logOut(tokenOf(c))
    return c.json({})
  })

  app.post('/sync', async c => {
    const changes = readChanges(await body(c))
    // Checked again after waiting for the body: the session can end in the meantime.
    const account = store.session(tokenOf(c))
    if (account === null) return c.json({ error: 'session' }, 401)
    if (!changes) return c.json({ error: 'records' }, 400)
    return c.json(store.sync(account, changes.since, changes))
  })

  app.delete('/account', c => {
    const account = store.session(tokenOf(c))
    if (account === null) return c.json({ error: 'session' }, 401)
    store.deleteAccount(account)
    return c.json({})
  })

  return app
}
