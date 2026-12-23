// The HTTP interface of the family server. A device token can play and sync. What a parent decides needs a
// parent token as well, which the password, a PIN, gives for a short time.
import { Hono } from 'hono'
import type { Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { Problem } from './library.ts'
import type { Library } from './library.ts'
import type { Store, StoredRecord } from './store.ts'

const MAX_SYNC = 6_000_000 // several saved games of 1 MB
const MAX_OWN_GAME = 8_000_000 // the server says itself that 5 MB is the limit
const MAX_BODY = 10_000 // of all other requests, which anyone can send
const MAX_RECORDS = 1000
const PIN = /^\d{4,20}$/ // short, because a family types it often; the pause after wrong tries protects it
const TRIES = 10 // wrong passwords in TRIES_TIME, for each device and for all strangers together
const TRIES_TIME = 15 * 60_000

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const ID = /^[0-9a-f-]{36}(:[a-z0-9._-]{1,80})?$/
const KIND = /^[a-z]{1,20}$/ // of any kind, because only the devices know what the records mean
const UTC = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,3})?Z$/
/** The kinds of records only a parent may write. */
const DECISIONS = ['limit']

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const textOf = (value: unknown) => (typeof value === 'string' ? value : '')
const nameOf = (value: unknown) => textOf(value).trim().slice(0, 60) || '?'

function isRecord(value: unknown): value is StoredRecord {
  return isObject(value) && typeof value.id === 'string' && ID.test(value.id) && typeof value.profile === 'string' && UUID.test(value.profile) &&
    (UUID.test(value.id) || value.id.startsWith(`${value.profile}:`)) &&
    typeof value.kind === 'string' && KIND.test(value.kind) && (value.kind !== 'profile' || value.id === value.profile) &&
    typeof value.updated === 'string' && UTC.test(value.updated) && !Number.isNaN(Date.parse(value.updated)) && isObject(value.data)
}

function readChanges(value: unknown) {
  if (!isObject(value) || !Number.isSafeInteger(value.since) || (value.since as number) < 0) return null
  const { since, records, deleted } = value
  if (!Array.isArray(records) || records.length > MAX_RECORDS || !records.every(isRecord)) return null
  if (new Set(records.map(record => record.id)).size < records.length) return null
  if (!Array.isArray(deleted) || deleted.length > MAX_RECORDS || !deleted.every(id => typeof id === 'string' && UUID.test(id))) return null
  return { since: since as number, records, deleted: deleted as string[], parent: textOf(value.parent) }
}

export function createApp(store: Store, library: Library, { clock = Date.now, setupCode = false } = {}) {
  const app = new Hono()
  app.use(async (c, next) => {
    await next()
    c.header('Cache-Control', 'no-store')
  })
  app.onError((error, c) => {
    if (error instanceof Problem) return c.json({ error: 'problem', text: error.message }, 422)
    console.error(error)
    return c.json({ error: 'server' }, 500)
  })

  const body = async (c: Context): Promise<Record<string, unknown>> => {
    const data: unknown = await c.req.json().catch(() => null)
    return isObject(data) ? data : {}
  }
  const tokenOf = (c: Context) => c.req.header('Authorization')?.replace(/^Bearer /, '') ?? ''
  const limit = (maxSize: number) => bodyLimit({ maxSize, onError: c => c.json({ error: 'size' }, 400) })
  const small = limit(MAX_BODY)

  const failures = new Map<string, number[]>()
  /** Checks the password for a device, or for a stranger without one. */
  function tryPassword(password: string, device = ''): 'right' | 'wrong' | 'wait' {
    const recent = (failures.get(device) ?? []).filter(time => time > clock() - TRIES_TIME)
    if (recent.length >= TRIES) return 'wait'
    if (store.isPassword(password)) return 'right'
    failures.set(device, [...recent, clock()])
    return 'wrong'
  }
  const refuse = (c: Context, why: 'wrong' | 'wait') => c.json({ error: why }, why === 'wait' ? 429 : 403)

  app.get('/status', c => c.json({ setUp: store.isSetUp(), setupCode }))

  /** The first password, or a new one with a code from `node server/main.ts reset`. Also connects this device. */
  app.post('/setup', small, async c => {
    const { code, password, name } = await body(c)
    if (!PIN.test(textOf(password))) return c.json({ error: 'pin' }, 400)
    const open = !setupCode && !store.isSetUp()
    if (!open && !store.useCode('setup', textOf(code))) return refuse(c, 'wrong')
    store.setPassword(textOf(password))
    const token = store.addDevice(nameOf(name))
    return c.json({ token, parent: store.addParent(store.device(token)!) })
  })

  app.post('/connect', small, async c => {
    const { code, password, name } = await body(c)
    if (code !== undefined) return store.useCode('connect', textOf(code)) ? c.json({ token: store.addDevice(nameOf(name)) }) : refuse(c, 'wrong')
    const result = tryPassword(textOf(password))
    return result === 'right' ? c.json({ token: store.addDevice(nameOf(name)) }) : refuse(c, result)
  })

  /** A device leaves by itself. */
  app.delete('/device', c => {
    const device = store.device(tokenOf(c))
    if (device) store.removeDevice(device)
    return c.json({})
  })

  app.post('/parent', small, async c => {
    const device = store.device(tokenOf(c))
    if (!device) return c.json({ error: 'device' }, 401)
    const result = tryPassword(textOf((await body(c)).password), device)
    return result === 'right' ? c.json({ parent: store.addParent(device) }) : refuse(c, result)
  })

  // Reads a large body only for a connected device.
  app.post('/sync', async (c, next) => (store.device(tokenOf(c)) ? next() : c.json({ error: 'device' }, 401)), limit(MAX_SYNC), async c => {
    const changes = readChanges(await body(c))
    // Checked again after waiting for the body: the device can be removed in the meantime.
    const device = store.device(tokenOf(c))
    if (!device) return c.json({ error: 'device' }, 401)
    if (!changes) return c.json({ error: 'records' }, 400)
    const decisions = changes.records.filter(record => DECISIONS.includes(record.kind))
    if (decisions.length || changes.deleted.length) {
      if (store.parent(changes.parent) !== device) return c.json({ error: 'parent' }, 403)
      store.decide({ records: decisions, deleted: changes.deleted })
    }
    return c.json(store.sync(changes.since, changes.records.filter(record => !decisions.includes(record))))
  })

  const parents = new Hono<{ Variables: { device: string } }>()
  parents.use(async (c, next) => {
    const device = store.parent(tokenOf(c))
    if (!device) return c.json({ error: 'parent' }, 403)
    c.set('device', device)
    await next()
  })
  parents.get('/devices', c => c.json({ devices: store.devices().map(device => ({ ...device, current: device.id === c.get('device') })) }))
  parents.delete('/devices/:id', c => {
    store.removeDevice(c.req.param('id'))
    return c.json({})
  })
  parents.post('/code', c => c.json({ code: store.createCode('connect') }))
  parents.post('/password', small, async c => {
    const password = textOf((await body(c)).password)
    if (!PIN.test(password)) return c.json({ error: 'pin' }, 400)
    store.setPassword(password)
    return c.json({ parent: store.addParent(c.get('device')) })
  })

  parents.get('/games', c => c.json({ games: library.games(), catalogues: library.catalogues() }))
  parents.post('/games', limit(MAX_OWN_GAME), async c => c.json({ id: library.addOwn(await body(c)) }))
  parents.delete('/games/:id', c => {
    library.remove(c.req.param('id'))
    return c.json({})
  })
  parents.post('/games/:id/restore', c => {
    library.restore(c.req.param('id'))
    return c.json({})
  })
  parents.post('/catalogues', small, async c => c.json({ id: await library.addCatalogue(textOf((await body(c)).address)) }))
  parents.delete('/catalogues/:id', c => {
    library.removeCatalogue(c.req.param('id'))
    return c.json({})
  })
  parents.get('/catalogues/:id', async c => c.json({ games: await library.offers(c.req.param('id')) }))
  parents.get('/catalogues/:id/:game', async c => c.json(await library.try(c.req.param('id'), c.req.param('game'))))
  parents.post('/catalogues/:id/:game', async c => c.json({ id: await library.install(c.req.param('id'), c.req.param('game')) }))
  app.route('/parents', parents)

  /** Strangers see only the name, not which games the children play. */
  app.get('/catalogue', c => c.json(store.device(tokenOf(c)) ? library.catalogue() : { ...library.catalogue(), games: [], skills: {} }))

  return app
}
