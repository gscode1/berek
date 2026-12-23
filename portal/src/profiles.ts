import type { DataRecord, Profile, ProfileRecord } from './records.ts'
import { allRecords, device, now, putRecords } from './store.ts'

export const PICTURES = ['🦊', '🐼', '🐸', '🦁', '🐰', '🐙', '🦄', '🐢', '🐝', '🦉', '🐬', '🦖']

export const profilesIn = (records: DataRecord[]) =>
  records.filter(record => record.kind === 'profile').sort((a, b) => (a.data.nickname < b.data.nickname ? -1 : 1))

/** The child who plays now, if there is one. */
export const playerIn = (profiles: ProfileRecord[]) => profiles.find(profile => profile.id === device.get('profile')) ?? profiles[0]

export async function createProfile(data: Profile): Promise<ProfileRecord> {
  const id = crypto.randomUUID()
  const record: ProfileRecord = { id, profile: id, kind: 'profile', updated: now(), data }
  await putRecords([record])
  device.set('profile', id)
  return record
}

/** The child who plays now. The first game creates a profile by itself, so nobody fills in a form. */
export async function currentProfile(): Promise<ProfileRecord> {
  return playerIn(profilesIn(await allRecords())) ??
    createProfile({ nickname: '', picture: PICTURES[Math.floor(Math.random() * PICTURES.length)]! })
}
