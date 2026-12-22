// Accounts and their records in one SQLite file. `data` is stored and never interpreted.
import { createHash, randomBytes, randomInt } from 'node:crypto'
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

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
const CODE_LIFE = 15 * MINUTE
const CODE_TRIES = 5
const MAILS_PER_HOUR = 10 // for one name
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // without I, O, 0 and 1
const SESSION_LIFE = 365 * DAY // since it was last used
const PAGE_BYTES = 4_000_000
const PAGE_RECORDS = 500
const ROW_BYTES = 200 // about what a row needs besides its data

const hash = (text: string) => createHash('sha256').update(text).digest('hex')

export function openStore(file: string, { quota = 100_000_000, clock = Date.now } = {}) {
  const db = new DatabaseSync(file)
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA secure_delete = ON;
    CREATE TABLE IF NOT EXISTS accounts (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, seq INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS codes (
      name TEXT NOT NULL, request TEXT, hash TEXT NOT NULL, created INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS sessions (
      hash TEXT PRIMARY KEY, account INTEGER NOT NULL REFERENCES accounts ON DELETE CASCADE, used INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS records (
      account INTEGER NOT NULL REFERENCES accounts ON DELETE CASCADE,
      id TEXT NOT NULL, profile TEXT NOT NULL, kind TEXT NOT NULL, updated TEXT NOT NULL, data TEXT NOT NULL, seq INTEGER NOT NULL,
      PRIMARY KEY (account, id)
    );
    CREATE INDEX IF NOT EXISTS records_by_seq ON records (account, seq);
    CREATE TABLE IF NOT EXISTS deleted (
      account INTEGER NOT NULL REFERENCES accounts ON DELETE CASCADE,
      profile TEXT NOT NULL, seq INTEGER NOT NULL,
      PRIMARY KEY (account, profile)
    );
  `)
  const sql = {
    account: db.prepare('SELECT id FROM accounts WHERE name = ?'),
    addAccount: db.prepare('INSERT INTO accounts (name) VALUES (?) ON CONFLICT DO NOTHING'),
    nextSeq: db.prepare('UPDATE accounts SET seq = seq + 1 WHERE id = ? RETURNING seq'),
    record: db.prepare('SELECT id, profile, kind, updated, data FROM records WHERE account = ? AND id = ?'),
    putRecord: db.prepare('INSERT OR REPLACE INTO records (account, id, profile, kind, updated, data, seq) VALUES (?, ?, ?, ?, ?, ?, ?)'),
    recordsAfter: db.prepare('SELECT id, profile, kind, updated, data, seq FROM records WHERE account = ? AND seq > ? ORDER BY seq'),
    size: db.prepare(`
      SELECT (SELECT coalesce(sum(length(CAST(data AS BLOB)) + ${ROW_BYTES}), 0) FROM records WHERE account = :account)
        + (SELECT count(*) * ${ROW_BYTES} FROM deleted WHERE account = :account) AS bytes`),
    touch: db.prepare('UPDATE records SET seq = ? WHERE account = ? AND id = ?'),
    hasProfile: db.prepare('SELECT 1 FROM records WHERE account = ? AND profile = ?'),
    isDeleted: db.prepare('SELECT 1 FROM deleted WHERE account = ? AND profile = ?'),
    deletedAfter: db.prepare('SELECT profile FROM deleted WHERE account = ? AND seq > ?'),
  }
  const accountId = (name: string) => sql.account.get(name)?.id as number | undefined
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
    hasAccount: (name: string) => accountId(name) !== undefined,

    /**
     * A new login code. A short one for mail belongs to the request that asked for it, so that nobody
     * else can use up its tries. A long one for the command line works anywhere and cannot be guessed.
     * Null when too many mails were asked for.
     */
    createCode(name: string, request?: string): string | null {
      const now = clock()
      db.prepare('DELETE FROM codes WHERE created < ?').run(now - 60 * MINUTE)
      const mails = db.prepare('SELECT count(*) AS count FROM codes WHERE name = ? AND request IS NOT NULL').get(name)!.count as number
      if (request && mails >= MAILS_PER_HOUR) return null
      const code = request
        ? String(randomInt(1e8)).padStart(8, '0')
        : Array.from({ length: 12 }, () => LETTERS[randomInt(LETTERS.length)]).join('')
      db.prepare('INSERT INTO codes (name, request, hash, created) VALUES (?, ?, ?, ?)').run(name, request ?? null, hash(`${name}:${code}`), now)
      return code
    },

    /** Exchanges a login code for a session token. The first login creates the account. */
    logIn(name: string, code: string, request = ''): string | null {
      const now = clock()
      const waiting = db.prepare('SELECT rowid, hash FROM codes WHERE name = ? AND (request = ? OR request IS NULL) AND tries < ? AND created > ?')
        .all(name, request, CODE_TRIES, now - CODE_LIFE)
      if (!waiting.some(row => row.hash === hash(`${name}:${code}`))) {
        db.prepare('UPDATE codes SET tries = tries + 1 WHERE name = ? AND request = ?').run(name, request)
        return null
      }
      db.prepare('DELETE FROM codes WHERE name = ? AND hash = ?').run(name, hash(`${name}:${code}`))
      sql.addAccount.run(name)
      const token = randomBytes(32).toString('base64url')
      db.prepare('INSERT INTO sessions (hash, account, used) VALUES (?, ?, ?)').run(hash(token), accountId(name)!, now)
      return token
    },

    /** The account of a session token. */
    session(token: string): number | null {
      const now = clock()
      const row = db.prepare('UPDATE sessions SET used = ? WHERE hash = ? AND used > ? RETURNING account').get(now, hash(token), now - SESSION_LIFE)
      return (row?.account as number | undefined) ?? null
    },
    logOut: (token: string) => void db.prepare('DELETE FROM sessions WHERE hash = ?').run(hash(token)),

    /** Stores the changes of one device, and returns what it has not seen since `since`. */
    sync(account: number, since: number, changes: Changes): (Changes & { seq: number; more: boolean }) {
      return transaction(() => {
        const now = new Date(clock()).toISOString()
        const unchanged = new Set<string>() // the device already has these exactly as they are stored
        const gone = new Set<string>() // deleted profiles the device still writes to
        const next = () => sql.nextSeq.get(account)!.seq as number
        for (const record of changes.records) {
          if (sql.isDeleted.get(account, record.profile)) {
            gone.add(record.profile)
            continue
          }
          // A device whose clock is ahead must not win forever.
          const early = Date.parse(record.updated) <= Date.parse(now)
          const updated = early ? record.updated : now
          const current = sql.record.get(account, record.id)
          const newer = current ? Date.parse(current.updated as string) - Date.parse(updated) : -1
          if (newer >= 0) {
            // The same time means the same record, as after signing in again. Otherwise the device has an
            // older version, and a new number sends it the current one, in pages like everything else.
            if (newer === 0 && early) unchanged.add(record.id)
            else sql.touch.run(next(), account, record.id)
            continue
          }
          sql.putRecord.run(account, record.id, record.profile, record.kind, updated, JSON.stringify(record.data), next())
          if (early) unchanged.add(record.id)
        }
        for (const profile of changes.deleted) {
          if (!sql.hasProfile.get(account, profile)) continue // no other device can know it
          db.prepare('INSERT OR REPLACE INTO deleted (account, profile, seq) VALUES (?, ?, ?)').run(account, profile, next())
          db.prepare('DELETE FROM records WHERE account = ? AND profile = ?').run(account, profile)
        }
        if ((sql.size.get({ account })!.bytes as number) > quota) throw new QuotaError()

        // Deletions first and all at once: they are few, and applying one twice changes nothing.
        const deleted = [...new Set([...sql.deletedAfter.all(account, since).map(row => row.profile as string), ...gone])]
        const records: StoredRecord[] = []
        let seq = since
        let bytes = 0
        let more = false
        for (const row of sql.recordsAfter.iterate(account, since)) {
          if (records.length >= PAGE_RECORDS || bytes > PAGE_BYTES) {
            more = true
            break
          }
          seq = row.seq as number
          if (unchanged.has(row.id as string)) continue
          records.push(toRecord(row))
          bytes += (row.data as string).length
        }
        if (!more) seq = db.prepare('SELECT seq FROM accounts WHERE id = ?').get(account)!.seq as number
        return { records, deleted, seq, more }
      })
    },

    /** Removes the account, its sessions and all its records. */
    deleteAccount: (account: number) => void db.prepare('DELETE FROM accounts WHERE id = ?').run(account),
  }
}

export class QuotaError extends Error {}
export type Store = ReturnType<typeof openStore>
