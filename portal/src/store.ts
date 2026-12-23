// All data on this device: records in IndexedDB, small choices in localStorage.
import { localTime } from './records.ts'
import type { DataRecord, PlayRecord } from './records.ts'

/** What the sync server has not seen yet: a changed record, or a deleted profile. */
export interface Unsent {
  id: string
  /** The account a deleted profile has to be deleted from. */
  deletedFrom?: string
}

const wait = <T>(request: IDBRequest<T>) => new Promise<T>((resolve, reject) => {
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})

const opening = indexedDB.open('berek', 2)
opening.onupgradeneeded = ({ oldVersion }) => {
  if (oldVersion < 1) opening.result.createObjectStore('records', { keyPath: 'id' }).createIndex('profile', 'profile')
  opening.result.createObjectStore('unsent', { keyPath: 'id' })
}
const database = wait(opening)

async function transaction<T>(mode: IDBTransactionMode, action: (records: IDBObjectStore, unsent: IDBObjectStore) => T | Promise<T>): Promise<T> {
  const running = (await database).transaction(['records', 'unsent'], mode)
  // Waits for the whole transaction, so data is really stored when the promise resolves.
  const done = new Promise<void>((resolve, reject) => {
    running.oncomplete = () => resolve()
    running.onabort = running.onerror = () => reject(running.error)
  })
  const [result] = await Promise.all([action(running.objectStore('records'), running.objectStore('unsent')), done])
  return result
}

async function removeProfile(profile: string, records: IDBObjectStore, unsent: IDBObjectStore) {
  for (const key of await wait(records.index('profile').getAllKeys(profile))) {
    records.delete(key)
    unsent.delete(key)
  }
}

export const allRecords = () => transaction<DataRecord[]>('readonly', records => wait(records.getAll()))
export const recordsOf = (profile: string) => transaction<DataRecord[]>('readonly', records => wait(records.index('profile').getAll(profile)))
export const putRecords = (list: DataRecord[]) => transaction('readwrite', (records, unsent) => {
  for (const record of list) {
    records.put(record)
    unsent.put({ id: record.id })
  }
})
/** Stores what a game reports, unless the player was deleted in another tab. */
export const putPlayed = (record: DataRecord) => transaction('readwrite', async (records, unsent) => {
  if (!(await wait(records.get(record.profile)))) return
  const before = await wait<DataRecord | undefined>(records.get(record.id))
  // Only a parent decides this, perhaps while the game is still open.
  if (record.kind === 'round' && before?.kind === 'round') record.data.ignored = before.data.ignored
  records.put(record)
  unsent.put({ id: record.id })
})
/** Adds to the time a child has played a game today on this device. */
export const addPlayTime = (profile: string, game: string, seconds: number) => transaction('readwrite', async (records, unsent) => {
  if (!(await wait(records.get(profile)))) return
  const day = localTime(new Date()).slice(0, 10)
  const id = `${profile}:time.${deviceId()}.${day}`
  const games = { ...(await wait<PlayRecord | undefined>(records.get(id)))?.data.games }
  games[game] = (games[game] ?? 0) + seconds
  records.put({ id, profile, kind: 'play', updated: now(), data: { day, games } } satisfies PlayRecord)
  unsent.put({ id })
})
export const deleteProfile = (id: string) => transaction('readwrite', async (records, unsent) => {
  await removeProfile(id, records, unsent)
  // While signed out, a player is deleted from this device only.
  const account = device.get('token') && device.get('account')
  if (account) unsent.put({ id, deletedFrom: account })
})
export const deleteEverything = () => transaction('readwrite', (records, unsent) => {
  records.clear()
  unsent.clear()
})

export const allUnsent = () => transaction<Unsent[]>('readonly', (_, unsent) => wait(unsent.getAll()))
/** After signing in, the account has to get everything, and also deletions it did not get before the last session ended. */
export const markAllUnsent = (account: string) => transaction('readwrite', async (records, unsent) => {
  for (const { id, deletedFrom } of await wait<Unsent[]>(unsent.getAll())) if (deletedFrom !== account) unsent.delete(id)
  for (const id of await wait(records.getAllKeys())) unsent.put({ id })
})

/** Stores the answer of the sync server. Changes made here since the request was sent are kept. */
export const applySync = (sent: { records: DataRecord[]; deleted: string[] }, received: { records: DataRecord[]; deleted: string[] }) =>
  transaction('readwrite', async (records, unsent) => {
    for (const { id, updated } of sent.records) {
      const current = await wait<DataRecord | undefined>(records.get(id))
      if (current?.updated === updated) unsent.delete(id)
    }
    for (const id of sent.deleted) unsent.delete(id)
    for (const profile of received.deleted) await removeProfile(profile, records, unsent)
    for (const record of received.records) {
      const changedHere = await wait(unsent.get(record.id))
      const current = changedHere && (await wait<DataRecord | undefined>(records.get(record.id)))
      if (!current || Date.parse(current.updated) < Date.parse(record.updated)) records.put(record)
    }
  })

type Choice = 'profile' | 'language' | 'child-language' | 'install-hint' | 'account' | 'token' | 'seen' | 'id'
/** Choices that belong to the device and are not part of a backup. */
export const device = {
  get: (name: Choice) => localStorage.getItem(`berek-${name}`),
  set: (name: Choice, value: string) => localStorage.setItem(`berek-${name}`, value),
  remove: (name: Choice) => localStorage.removeItem(`berek-${name}`),
}

function deviceId() {
  if (!device.get('id')) device.set('id', crypto.randomUUID().slice(0, 8))
  return device.get('id')!
}

export const now = () => new Date().toISOString()
