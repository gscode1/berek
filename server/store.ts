// One family in one SQLite file: its password, devices and records. `data` is stored and never interpreted.
import { createHash, randomBytes, randomInt, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'

export interface StoredRecord {
  id: string
  profile: string
  kind: string
  updated: string
  data: unknown
}

export interface Changes {
  records: StoredRecord[]
  /** Deleted profiles. A deletion always wins over records of that profile. */
  deleted: string[]
}

export interface Device {
  id: string
  name: string
  /** UTC time of the last request. */
  used: string
}

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // without I, O, 0 and 1
// Long enough that nobody can guess a code while it is valid.
const CODE_LENGTH = 10
const CODE_LIFE = { setup: DAY, connect: 15 * MINUTE }
const DEVICE_LIFE = 365 * DAY // since it was last used
const PARENT_LIFE = 15 * MINUTE // since it was last used
const PAGE_BYTES = 4_000_000
const PAGE_RECORDS = 500

const hash = (text: string) => createHash('sha256').update(text).digest('hex')

export function openStore(file: string, { clock = Date.now } = {}) {
  const db = new DatabaseSync(file)
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA secure_delete = ON;
    CREATE TABLE IF NOT EXISTS family (one INTEGER PRIMARY KEY CHECK (one = 1), password TEXT, seq INTEGER NOT NULL DEFAULT 0);
    INSERT OR IGNORE INTO family (one) VALUES (1);
    CREATE TABLE IF NOT EXISTS codes (hash TEXT PRIMARY KEY, kind TEXT NOT NULL, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS devices (id TEXT PRIMARY KEY, hash TEXT NOT NULL UNIQUE, name TEXT NOT NULL, used INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS parents (hash TEXT PRIMARY KEY, device TEXT NOT NULL REFERENCES devices ON DELETE CASCADE, used INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS records (
      id TEXT PRIMARY KEY, profile TEXT NOT NULL, kind TEXT NOT NULL, updated TEXT NOT NULL, data TEXT NOT NULL, seq INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS records_by_seq ON records (seq);
    CREATE TABLE IF NOT EXISTS deleted (profile TEXT PRIMARY KEY, seq INTEGER NOT NULL);
  `)
  const sql = {
    nextSeq: db.prepare('UPDATE family SET seq = seq + 1 RETURNING seq'),
    record: db.prepare('SELECT kind, updated FROM records WHERE id = ?'),
    putRecord: db.prepare('INSERT OR REPLACE INTO records (id, profile, kind, updated, data, seq) VALUES (?, ?, ?, ?, ?, ?)'),
    recordsAfter: db.prepare('SELECT id, profile, kind, updated, data, seq FROM records WHERE seq > ? ORDER BY seq'),
    touch: db.prepare('UPDATE records SET seq = ? WHERE id = ?'),
    hasProfile: db.prepare('SELECT 1 FROM records WHERE profile = ?'),
    isDeleted: db.prepare('SELECT 1 FROM deleted WHERE profile = ?'),
    deletedAfter: db.prepare('SELECT profile FROM deleted WHERE seq > ?'),
  }
  const next = () => sql.nextSeq.get()!.seq as number
  const toRecord = (row: Record<string, unknown>) =>
    ({ id: row.id, profile: row.profile, kind: row.kind, updated: row.updated, data: JSON.parse(row.data as string) }) as StoredRecord

  function transaction<T>(action: () => T): T {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = action()
      db.exec('COMMIT')
      return result
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }

  return {
    close: () => db.close(),
    isSetUp: () => db.prepare('SELECT password FROM family').get()!.password !== null,

    /** A setup code lets somebody choose the password; the newest one replaces the others. A connect code adds one device. */
    createCode(kind: keyof typeof CODE_LIFE): string {
      db.prepare('DELETE FROM codes WHERE expires < ? OR (kind = ? AND kind = ?)').run(clock(), kind, 'setup')
      const code = Array.from({ length: CODE_LENGTH }, () => LETTERS[randomInt(LETTERS.length)]).join('')
      db.prepare('INSERT INTO codes (hash, kind, expires) VALUES (?, ?, ?)').run(hash(code), kind, clock() + CODE_LIFE[kind])
      return code
    },
    /** Tells whether the code was valid. It works once. */
    useCode: (kind: keyof typeof CODE_LIFE, code: string): boolean =>
      db.prepare('DELETE FROM codes WHERE hash = ? AND kind = ? AND expires > ?').run(hash(code.replace(/[\s-]/g, '').toUpperCase()), kind, clock()).changes > 0,

    /** Also ends all parent sessions. */
    setPassword(password: string) {
      const salt = randomBytes(16)
      db.prepare('UPDATE family SET password = ?').run(`${salt.toString('hex')}:${scryptSync(password, salt, 32).toString('hex')}`)
      db.exec('DELETE FROM parents')
    },
    isPassword(password: string): boolean {
      const [salt, stored] = String(db.prepare('SELECT password FROM family').get()!.password ?? '').split(':')
      return Boolean(salt && stored) && timingSafeEqual(scryptSync(password, Buffer.from(salt!, 'hex'), 32), Buffer.from(stored!, 'hex'))
    },

    /** Connects a device and returns its token. */
    addDevice(name: string): string {
      const token = randomBytes(32).toString('base64url')
      db.prepare('INSERT INTO devices (id, hash, name, used) VALUES (?, ?, ?, ?)').run(randomUUID(), hash(token), name, clock())
      return token
    },
    /** The id of the device a token belongs to. */
    device(token: string): string | null {
      const row = db.prepare('UPDATE devices SET used = ? WHERE hash = ? AND used > ? RETURNING id').get(clock(), hash(token), clock() - DEVICE_LIFE)
      return (row?.id as string | undefined) ?? null
    },
    devices: (): Device[] => db.prepare('SELECT id, name, used FROM devices ORDER BY used DESC').all()
      .map(({ id, name, used }) => ({ id: id as string, name: name as string, used: new Date(used as number).toISOString() })),
    removeDevice: (id: string) => void db.prepare('DELETE FROM devices WHERE id = ?').run(id),

    /** Starts a parent session on a device and returns its token. */
    addParent(device: string): string {
      const token = randomBytes(32).toString('base64url')
      db.prepare('DELETE FROM parents WHERE used < ?').run(clock() - PARENT_LIFE)
      db.prepare('INSERT INTO parents (hash, device, used) VALUES (?, ?, ?)').run(hash(token), device, clock())
      return token
    },
    /** The device on which a parent session runs. */
    parent(token: string): string | null {
      const row = db.prepare('UPDATE parents SET used = ? WHERE hash = ? AND used > ? RETURNING device').get(clock(), hash(token), clock() - PARENT_LIFE)
      return (row?.device as string | undefined) ?? null
    },

    /** Stores what only a parent may decide. It replaces what was there, whatever the clock of the device says. */
    decide: ({ records, deleted }: Changes) => transaction(() => {
      for (const record of records)
        if (!sql.isDeleted.get(record.profile)) sql.putRecord.run(record.id, record.profile, record.kind, new Date(clock()).toISOString(), JSON.stringify(record.data), next())
      for (const profile of deleted) {
        if (!sql.hasProfile.get(profile)) continue // no other device can know it
        db.prepare('INSERT OR REPLACE INTO deleted (profile, seq) VALUES (?, ?)').run(profile, next())
        db.prepare('DELETE FROM records WHERE profile = ?').run(profile)
      }
    }),

    /** Stores the changes of one device, and returns what it has not seen since `since`. */
    sync: (since: number, changes: StoredRecord[]): Changes & { seq: number; more: boolean } => transaction(() => {
      const now = new Date(clock()).toISOString()
      const unchanged = new Set<string>() // the device already has these exactly as they are stored
      const gone = new Set<string>() // deleted profiles the device still writes to
      for (const record of changes) {
        if (sql.isDeleted.get(record.profile)) {
          gone.add(record.profile)
          continue
        }
        // A device whose clock is ahead must not win forever.
        const early = Date.parse(record.updated) <= Date.parse(now)
        const updated = early ? record.updated : now
        const current = sql.record.get(record.id)
        // A record never changes its kind. Otherwise a device could replace a limit without a parent.
        if (current && current.kind !== record.kind) {
          sql.touch.run(next(), record.id)
          continue
        }
        const newer = current ? Date.parse(current.updated as string) - Date.parse(updated) : -1
        if (newer >= 0) {
          // The same time means the same record, as after connecting again. Otherwise the device has an
          // older version, and a new number sends it the current one, in pages like everything else.
          if (newer === 0 && early) unchanged.add(record.id)
          else sql.touch.run(next(), record.id)
          continue
        }
        sql.putRecord.run(record.id, record.profile, record.kind, updated, JSON.stringify(record.data), next())
        if (early) unchanged.add(record.id)
      }

      // Deletions first and all at once: they are few, and applying one twice changes nothing.
      const deleted = [...new Set([...sql.deletedAfter.all(since).map(row => row.profile as string), ...gone])]
      const records: StoredRecord[] = []
      let seq = since
      let bytes = 0
      let more = false
      for (const row of sql.recordsAfter.iterate(since)) {
        if (records.length >= PAGE_RECORDS || bytes > PAGE_BYTES) {
          more = true
          break
        }
        seq = row.seq as number
        if (unchanged.has(row.id as string)) continue
        records.push(toRecord(row))
        bytes += (row.data as string).length
      }
      if (!more) seq = db.prepare('SELECT seq FROM family').get()!.seq as number
      return { records, deleted, seq, more }
    }),
  }
}

export type Store = ReturnType<typeof openStore>
