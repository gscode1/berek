// Backup files, and the rules for joining their records with the ones on this device.
import { isObject } from '../../sdk/protocol.ts'
import { isRecord } from './records.ts'
import type { DataRecord, PlayRecord, SaveRecord } from './records.ts'

export interface Backup {
  format: 1
  records: DataRecord[]
}

export const createBackup = (records: DataRecord[]): Backup => ({ format: 1, records })

/** The records of a backup file, or the reason why it cannot be used. */
export function readBackup(text: string): DataRecord[] | 'damaged' | 'newer' {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return 'damaged'
  }
  if (!isObject(data)) return 'damaged'
  if (typeof data.format === 'number' && data.format > 1) return 'newer'
  if (data.format !== 1 || !Array.isArray(data.records) || !data.records.every(isRecord)) return 'damaged'
  // Copies only the known fields of each record.
  const records = data.records.map(({ id, profile, kind, updated, data }) => ({ id, profile, kind, updated, data }) as DataRecord)
  const profiles = new Set(records.filter(record => record.kind === 'profile').map(record => record.id))
  // A limit is a decision, not a result: an old backup must not change it.
  return records.filter(record => profiles.has(record.profile) && record.kind !== 'limit')
}

export interface Merge {
  /** New or newer records, to be stored. */
  changed: DataRecord[]
  /** Saved games that differ. A parent chooses, because a newer time does not mean more progress. */
  conflicts: { device: SaveRecord; other: SaveRecord }[]
}

export function mergeBackup(device: DataRecord[], backup: DataRecord[]): Merge {
  const here = new Map(device.map(record => [record.id, record]))
  const result: Merge = { changed: [], conflicts: [] }
  for (const record of backup) {
    const current = here.get(record.id)
    if (current?.kind === 'save' && record.kind === 'save') {
      if (JSON.stringify(current.data.state) !== JSON.stringify(record.data.state)) result.conflicts.push({ device: current, other: record })
    } else if (!current || Date.parse(record.updated) > Date.parse(current.updated)) result.changed.push(record)
  }
  return result
}

/** Gives a new id to each player who is not on this device, and to everything that belongs to them. */
export function renewIds(backup: DataRecord[], device: DataRecord[]): DataRecord[] {
  const here = new Set(device.map(record => record.profile))
  const ids = new Map(backup.filter(record => record.kind === 'profile' && !here.has(record.id)).map(record => [record.id, crypto.randomUUID()]))
  return backup.map(record => {
    const profile = ids.get(record.profile)
    if (!profile) return record
    // Some ids start with the player, the others are free.
    const [, name] = record.id.split(':')
    return { ...record, profile, id: record.id === record.profile ? profile : name ? `${profile}:${name}` : crypto.randomUUID() } as DataRecord
  })
}

/** Moves the rounds, playing time and saved games of one player to another. The caller then deletes the first one. */
export function joinProfiles(records: DataRecord[], from: string, to: string): Merge {
  // Later than the stored version even if the clock of this device is slow, or the server would keep the old one.
  const later = (time: string) => new Date(Math.max(Date.now(), Date.parse(time) + 1)).toISOString()
  const here = new Map(records.filter(record => record.profile === to).map(record => [record.id, record]))
  const moved = records.filter(record => record.profile === from && record.kind !== 'profile' && record.kind !== 'limit').map(record => {
    const id = record.id.replace(`${from}:`, `${to}:`)
    const result = { ...record, id, profile: to, updated: later(record.updated) } as DataRecord
    const same = here.get(id)
    if (result.kind !== 'play' || same?.kind !== 'play') return result
    // Both players were used on one device on the same day.
    const games = { ...same.data.games }
    for (const [game, seconds] of Object.entries(result.data.games)) games[game] = (games[game] ?? 0) + seconds
    return { ...result, updated: later(same.updated > record.updated ? same.updated : record.updated), data: { ...result.data, games } } satisfies PlayRecord
  })
  return mergeBackup(records.filter(record => record.kind === 'save' && record.profile === to), moved)
}
