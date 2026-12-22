// All data on this device: records in IndexedDB, small choices in localStorage.
import type { DataRecord } from './records.ts'

const database = new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open('berek', 1)
  request.onupgradeneeded = () => request.result.createObjectStore('records', { keyPath: 'id' }).createIndex('profile', 'profile')
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})

async function transaction<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  const running = (await database).transaction('records', mode)
  return new Promise((resolve, reject) => {
    const request = action(running.objectStore('records'))
    // Waits for the whole transaction, so data is really stored when the promise resolves.
    running.oncomplete = () => resolve(request?.result as T)
    running.onabort = running.onerror = () => reject(running.error)
  })
}

export const getRecord = (id: string) => transaction<DataRecord | undefined>('readonly', store => store.get(id))
export const allRecords = () => transaction<DataRecord[]>('readonly', store => store.getAll())
export const recordsOf = (profile: string) => transaction<DataRecord[]>('readonly', store => store.index('profile').getAll(profile))
export const putRecords = (records: DataRecord[]) => transaction('readwrite', store => records.forEach(record => store.put(record)))
export const deleteRecords = (ids: string[]) => transaction('readwrite', store => ids.forEach(id => store.delete(id)))
export const deleteEverything = () => transaction('readwrite', store => store.clear())

/** Choices that belong to the device and are not part of a backup. */
export const device = {
  get: (name: 'profile' | 'language' | 'install-hint') => localStorage.getItem(`berek-${name}`),
  set: (name: 'profile' | 'language' | 'install-hint', value: string) => localStorage.setItem(`berek-${name}`, value),
}

export const now = () => new Date().toISOString()
