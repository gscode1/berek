// The connection to the optional sync server. The device always has all data, so everything works without it.
import { isObject } from '../../sdk/protocol.ts'
import { isRecord } from './records.ts'
import type { DataRecord } from './records.ts'
import { allRecords, allUnsent, applySync, device, markAllUnsent } from './store.ts'

export type Outcome = 'done' | 'offline' | 'signed-out' | 'full'

const BATCH = 3_000_000 // bytes; the server accepts twice as much
const BATCH_RECORDS = 500

// The number of the last change this device has seen is kept as "seen". Until 2026-12 it was called "since", and
// records of unknown kinds were dropped. The new name makes every device ask for everything once more.

let server = ''
export const useServer = (address: string) => (server = address)
export const hasServer = () => Boolean(server)
export const isSignedIn = () => Boolean(server && device.get('token'))

async function request(method: string, path: string, body: unknown = {}): Promise<{ status: number; data: Record<string, unknown> }> {
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${device.get('token') ?? ''}` }
  const reply = await fetch(new URL(path, `${new URL(server, document.baseURI).href.replace(/\/*$/, '')}/`), { method, headers, body: JSON.stringify(body) })
  const data = await reply.json().catch(() => ({}))
  return { status: reply.status, data: isObject(data) ? data : {} }
}

/** The server ties a mailed code to the request that asked for it. */
let codeRequest: unknown

/** Asks for a login code. Tells whether this server can send mail at all. */
export async function requestCode(name: string): Promise<boolean> {
  const { data } = await request('POST', 'code', { name })
  codeRequest = data.request
  return data.mail === true
}

export async function signIn(name: string, code: string): Promise<boolean> {
  const { status, data } = await request('POST', 'login', { name, code, request: codeRequest })
  if (status === 403) return false
  if (typeof data.token !== 'string') throw new Error(`login failed: ${status}`)
  device.set('token', data.token)
  device.set('account', name)
  device.set('seen', '0')
  await markAllUnsent(name)
  return true
}

function forget() {
  for (const name of ['token', 'account', 'seen'] as const) device.remove(name)
}

/** Ends the session. The data stays on the device and in the account. */
export async function signOut() {
  await sync() // the account gets the last results and deletions
  await request('POST', 'logout').catch(() => {}) // offline: the session ends on its own after a year
  forget()
}

/** Deletes everything on the server. The data stays on the device. */
export async function deleteAccount() {
  const { status } = await request('DELETE', 'account')
  if (status !== 200 && status !== 401) throw new Error(`deleting failed: ${status}`)
  forget()
}

/** Exchanges changes with the server until neither side has more. */
async function exchange(): Promise<Outcome> {
  while (isSignedIn()) {
    const token = device.get('token')
    const unsent = await allUnsent()
    const waiting = new Set(unsent.filter(({ deletedFrom }) => !deletedFrom).map(({ id }) => id))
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
    // Deletions go last, because joining two players first moves the rounds and then deletes one player.
    const deleted = rest ? [] : unsent.filter(({ deletedFrom }) => deletedFrom).map(({ id }) => id)
    const { status, data } = await request('POST', 'sync', { since: Number(device.get('seen') ?? 0), records, deleted })
    if (device.get('token') !== token) return 'signed-out' // signed out while waiting for the answer
    if (status === 401) {
      forget()
      return 'signed-out'
    }
    if (status === 413) return 'full'
    if (status !== 200 || !Array.isArray(data.records) || !Array.isArray(data.deleted) || !Number.isSafeInteger(data.seq)) throw new Error(`sync failed: ${status}`)
    await applySync({ records, deleted }, {
      records: data.records.filter(isRecord),
      deleted: data.deleted.filter(id => typeof id === 'string'),
    })
    device.set('seen', String(data.seq))
    if (!rest && !data.more) return 'done'
  }
  return 'signed-out'
}

/** Only one tab talks to the server at a time. */
export const sync = (): Promise<Outcome> => navigator.locks.request('berek-sync', () => exchange().catch(error => {
  console.warn(error)
  return 'offline' as const
}))
