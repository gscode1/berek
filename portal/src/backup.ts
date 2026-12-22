// Backup files, and the rules for joining their records with the ones on this device.
import { isObject } from '../../sdk/protocol.ts'
import { isRecord } from './records.ts'
import type { DataRecord, SaveRecord } from './records.ts'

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
  return records.every(record => profiles.has(record.profile)) ? records : 'damaged'
}

export interface Merge {
  /** New or newer records, to be stored. */
  changed: DataRecord[]
  /** Saved games that differ. A parent chooses, because a newer time does not mean more progress. */
  conflicts: { device: SaveRecord; backup: SaveRecord }[]
}

export function mergeBackup(device: DataRecord[], backup: DataRecord[]): Merge {
  const here = new Map(device.map(record => [record.id, record]))
  const result: Merge = { changed: [], conflicts: [] }
  for (const record of backup) {
    const current = here.get(record.id)
    if (current?.kind === 'save' && record.kind === 'save') {
      if (JSON.stringify(current.data.state) !== JSON.stringify(record.data.state)) result.conflicts.push({ device: current, backup: record })
    } else if (!current || Date.parse(record.updated) > Date.parse(current.updated)) result.changed.push(record)
  }
  return result
}
