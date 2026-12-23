// The connection to the family server. The device always has all data, so children can play without a connection.
import { isObject } from '../../sdk/protocol.ts'
import { isRecord } from './records.ts'
import type { DataRecord } from './records.ts'
import { allRecords, allUnsent, applySync, device, markAllUnsent } from './store.ts'

export type Outcome = 'done' | 'offline' | 'disconnected'
export interface ConnectedDevice { id: string; name: string; used: string; current: boolean }

const BATCH = 3_000_000 // bytes; the server accepts twice as much
const BATCH_RECORDS = 500

let server = false
/** Whether this site belongs to a family server. Without one, it is a demo that works on its own. */
export const useServer = (found: boolean) => (server = found)
export const hasServer = () => server
export const isConnected = () => Boolean(server && device.get('token'))

/** The token of the parent session. It is only in memory, so it ends with the page. */
let parent = ''
export const lock = () => (parent = '')

/** The server refused. 403: wrong password or code, or the parent session has ended. 422: `reason` says why. 429: too many tries. */
export class Refused extends Error {
  status: number
  reason?: string
  constructor(status: number, reason?: string) {
    super(`refused: ${reason ?? status}`)
    this.status = status
    this.reason = reason
  }
}

async function request(method: string, path: string, body?: object, token = device.get('token') ?? ''): Promise<Record<string, unknown>> {
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }
  const reply = await fetch(`api/${path}`, { method, headers, body: body && JSON.stringify(body) })
  if (reply.status >= 400 && reply.status < 500) throw new Refused(reply.status, (await reply.json().catch(() => ({}))).text)
  const data = await reply.json() // the login page of a public network fails here
  if (!reply.ok || !isObject(data)) throw new Error(`the server answered ${reply.status}`)
  return data
}

async function join(token: unknown) {
  if (typeof token !== 'string') throw new Error('the server sent no token')
  const before = device.get('token')
  await markAllUnsent()
  device.set('seen', '0')
  device.set('token', token)
  // After a reset, this device must not be in the list twice.
  if (before) await request('DELETE', 'device', undefined, before).catch(() => {})
}
function forget() {
  lock()
  device.remove('token')
  device.remove('seen')
}

/** Whether a parent has chosen a PIN, and whether choosing the first one needs a code from the log. */
export async function serverStatus() {
  const { setUp, setupCode } = await request('GET', 'status')
  return { setUp: setUp === true, setupCode: setupCode === true }
}
export async function setUp(code: string, password: string, name: string) {
  const data = await request('POST', 'setup', { code, password, name })
  await join(data.token)
  parent = String(data.parent)
}
export const connect = async (key: { code: string } | { password: string }, name: string) => join((await request('POST', 'connect', { ...key, name })).token)

export async function unlock(password: string) {
  parent = String((await request('POST', 'parent', { password })).parent)
}
/** Something only a parent session may do. */
export const askParent = (method: string, path: string, body?: object) => request(method, `parents/${path}`, body, parent)
export const connectedDevices = async () => (await askParent('GET', 'devices')).devices as ConnectedDevice[]
export const removeDevice = (id: string) => askParent('DELETE', `devices/${id}`)
export const connectCode = async () => String((await askParent('POST', 'code', {})).code)
export async function changePassword(password: string) {
  parent = String((await askParent('POST', 'password', { password })).parent)
}
/** This device leaves the family. Its data stays on the server. */
export async function disconnect() {
  await sync() // the server gets the last results
  await request('DELETE', 'device').catch(() => {}) // offline: a parent can remove it from another device
  forget()
}

async function send(records: DataRecord[], deleted: string[] = []) {
  const data = await request('POST', 'sync', { since: Number(device.get('seen') ?? 0), records, deleted, parent })
  if (!Array.isArray(data.records) || !Array.isArray(data.deleted) || !Number.isSafeInteger(data.seq)) throw new Error('the server sent no records')
  await applySync(records, { records: data.records.filter(isRecord), deleted: data.deleted.filter(id => typeof id === 'string') })
  device.set('seen', String(data.seq))
  return Boolean(data.more)
}

/** Exchanges changes with the server until neither side has more. */
async function exchange() {
  for (let more = true; more;) {
    const waiting = new Set((await allUnsent()).map(({ id }) => id))
    const records: DataRecord[] = []
    let size = 0
    let rest = false
    for (const record of waiting.size ? await allRecords() : []) {
      if (!waiting.has(record.id)) continue
      const { length } = new TextEncoder().encode(JSON.stringify(record))
      if (records.length && (size + length > BATCH || records.length >= BATCH_RECORDS)) {
        rest = true
        break
      }
      records.push(record)
      size += length
    }
    more = (await send(records)) || rest
  }
}

/** Only one tab talks to the server at a time. */
const alone = <T>(action: () => Promise<T>): Promise<T> => navigator.locks.request('berek-sync', action) as Promise<T>

export const sync = (): Promise<Outcome> => alone(async () => {
  if (!isConnected()) return 'disconnected'
  try {
    await exchange()
    return 'done'
  } catch (error) {
    if (error instanceof Refused && error.status === 401) {
      forget()
      return 'disconnected'
    }
    console.warn(error)
    return 'offline'
  }
})

/** Sends what only a parent may decide. It fails without a connection, so a parent never believes in a limit that is not there. */
export const decide = (records: DataRecord[], deleted: string[] = []) => alone(async () => {
  await exchange() // first, because joining two players moves the rounds before one player is deleted
  await send(records, deleted)
})
