import { useEffect, useState } from 'preact/hooks'
import { createBackup, joinProfiles, mergeBackup, readBackup, renewIds } from './backup.ts'
import type { Merge } from './backup.ts'
import { Confirm, Dialog } from './Dialog.tsx'
import { DailyLimit, Devices, PasswordForm } from './Family.tsx'
import { Games } from './Games.tsx'
import type { PageProps } from './main.tsx'
import { PlayerEditor } from './PlayerEditor.tsx'
import { skillProgress } from './progress.ts'
import type { ItemProgress } from './progress.ts'
import { playTime } from './playtime.ts'
import type { DataRecord, ProfileRecord, RoundRecord, SaveRecord } from './records.ts'
import { allRecords, deleteEverything, deleteProfile, device, now, putRecords } from './store.ts'
import { decide, disconnect, hasServer, lock } from './sync.ts'
import { language, languageName, localized, t } from './text.ts'
import type { Catalogue, Skill } from './types.ts'

export function ParentArea(props: PageProps) {
  const [open, setOpen] = useState(false)
  useEffect(() => () => void lock(), [])
  if (open) return <Overview {...props} />
  if (!hasServer()) return <AdultCheck onPass={() => setOpen(true)} />
  return (
    <main class="parents gate">
      <header><h1>{t.parents}</h1><a class="quiet" href="#">{t.back}</a></header>
      <PasswordForm onPass={() => setOpen(true)} />
    </main>
  )
}

const newDigits = () => Array.from({ length: 3 }, () => 1 + Math.floor(Math.random() * 9))

/** For a demo without a family server. Keeps young children from deleting data by accident. It is not a security feature. */
function AdultCheck({ onPass }: { onPass(): void }) {
  const [digits, setDigits] = useState(newDigits)
  const [value, setValue] = useState('')
  const [wrong, setWrong] = useState(false)
  const check = (event: Event) => {
    event.preventDefault()
    if (value.replace(/\D/g, '') === digits.join('')) return onPass()
    setWrong(true)
    setValue('')
    setDigits(newDigits())
  }
  return (
    <main class="parents gate">
      <header><h1>{t.adultCheck}</h1><a class="quiet" href="#">{t.back}</a></header>
      <form class="card" onSubmit={check}>
        <label>
          {t.adultQuestion}
          <span class="ask">{digits.map(digit => t.digits[digit]).join(', ')}</span>
          <input inputMode="numeric" autocomplete="off" value={value} onInput={event => setValue(event.currentTarget.value)} />
        </label>
        {wrong && <p role="alert">{t.adultWrong}</p>}
        <button class="main">{t.open}</button>
      </form>
    </main>
  )
}

/** With a server, a player is deleted on all devices, and only a parent session can do that. */
const removePlayer = (id: string) => (hasServer() ? decide([], [id]) : deleteProfile(id))

function Overview({ catalogue, records, profiles, outcome, reload, loadGames }: PageProps) {
  const [chosen, setChosen] = useState(device.get('profile'))
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [joining, setJoining] = useState(false)
  const profile = profiles.find(({ id }) => id === chosen) ?? profiles[0]
  const rounds = records.filter(record => record.kind === 'round' && record.profile === profile?.id) as RoundRecord[]
  const name = profile?.data.nickname || t.player
  const languages = [...new Set([...catalogue.languages, ...catalogue.games.flatMap(game => game.languages)])]
  const saveTitle = (save: SaveRecord) => {
    const owner = profiles.find(({ id }) => id === save.profile)?.data
    return `${owner?.picture ?? ''} ${owner?.nickname ?? ''} · ${titleOf(catalogue, save.data.game)}`
  }

  return (
    <main class="parents">
      <header><h1>{t.parents}</h1><a class="quiet" href="#">{t.back}</a></header>
      {profiles.length > 1 && (
        <div class="row">
          {profiles.map(({ id, data }) => (
            <button key={id} aria-pressed={id === profile?.id} onClick={() => setChosen(id)}>{data.picture} {data.nickname || t.player}</button>
          ))}
        </div>
      )}
      {rounds.length ? <Results catalogue={catalogue} rounds={rounds} /> : <p class="card">{t.nothingYet}</p>}
      <PlayTime catalogue={catalogue} records={records.filter(record => record.profile === profile?.id)} />
      {hasServer() && profile && <DailyLimit key={profile.id} profile={profile.id} records={records} reload={reload} />}
      {rounds.length > 0 && <Rounds catalogue={catalogue} rounds={rounds} reload={reload} />}
      {profile && (
        <>
          <h2>{profile.data.picture} {name}</h2>
          <div class="row">
            <button onClick={() => setEditing(true)}>{t.editPlayer}</button>
            {profiles.length > 1 && <button onClick={() => setJoining(true)}>{t.joinPlayers}</button>}
            <button class="danger" onClick={() => setDeleting(true)}>{t.deletePlayer}</button>
          </div>
        </>
      )}
      {hasServer() && <Games catalogue={catalogue} onChange={loadGames} />}
      <DeviceData records={records} saveTitle={saveTitle} reload={reload} />
      {hasServer() && <Devices outcome={outcome} reload={reload} />}
      <h2>{t.language}</h2>
      <div class="row">
        {catalogue.languages.map(code => (
          <button key={code} aria-pressed={code === (device.get('language') ?? language)} onClick={() => { device.set('language', code); location.reload() }}>{languageName(code)}</button>
        ))}
      </div>
      {device.get('child-language') && <p>{t.languageHint}</p>}
      <Licenses catalogue={catalogue} />
      {editing && <PlayerEditor profile={profile} languages={languages} onClose={() => setEditing(false)} onSaved={async () => { await reload(); setEditing(false) }} />}
      {joining && <Join profile={profile!} profiles={profiles} saveTitle={saveTitle} onClose={() => setJoining(false)} reload={reload} />}
      {deleting && (
        <Confirm text={hasServer() ? t.deletePlayerEverywhere(name) : t.deletePlayerSure(name)} onClose={() => setDeleting(false)} onConfirm={async () => {
          await removePlayer(profile!.id)
          await reload()
        }} />
      )}
    </main>
  )
}

function Results({ catalogue, rounds }: { catalogue: Catalogue; rounds: RoundRecord[] }) {
  const played = rounds.map(record => record.data)
  const skills = Object.entries(catalogue.skills)
    .map(([id, skill]) => ({ id, skill, progress: skillProgress(id, skill.replaced, played) }))
    .filter(({ progress }) => progress.length)
  const hard = skills
    .flatMap(({ id, skill, progress }) => progress.filter(item => item.state === 'difficult').map(item => ({ skillId: id, skill, ...item })))
    .sort((a, b) => b.recentMistakes - a.recentMistakes || (a.lastMistake < b.lastMistake ? 1 : -1))
  return (
    <>
      <h2>{t.hardest}</h2>
      {!hard.length && <p class="card">{t.nothingHard}</p>}
      <ol class="hard">
        {hard.slice(0, 5).map(item => <HardItem key={`${item.skillId}/${item.item}`} {...item} />)}
      </ol>
      {skills.map(({ id, skill, progress }) => <SkillCard key={id} skill={skill} progress={progress} />)}
      <details class="card"><summary>{t.howItWorks}</summary><p>{t.howItWorksText}</p></details>
    </>
  )
}

/** What parents see for an item. A wrong answer may also be something the child entered. */
const itemText = (skill: Skill, item: string) => {
  const text = skill.items[item] ?? item
  return typeof text === 'string' ? text : localized(text)
}
const commonMistakes = (skill: Skill, given: ItemProgress['given']) => given.slice(0, 2).map(([answer]) => itemText(skill, answer)).join(', ')

function HardItem({ skill, item, given, recentMistakes, recentRounds }: ItemProgress & { skill: Skill }) {
  const often = commonMistakes(skill, given)
  return (
    <li>
      <strong>{itemText(skill, item)}</strong>
      <small>{localized(skill.title)}: {t.wrongIn(recentMistakes, recentRounds)}{often && <>; {t.oftenSays}: {often}</>}</small>
    </li>
  )
}

const STATES = ['known', 'learning', 'difficult'] as const

function SkillCard({ skill, progress }: { skill: Skill; progress: ItemProgress[] }) {
  const total = Object.keys(skill.items).length
  const count = (state: ItemProgress['state']) => progress.filter(item => item.state === state).length
  const parts = [...STATES.map(state => [state, t[state], count(state)] as const), ['unseen', t.notSeen, total - progress.length] as const]
  const due = progress.filter(item => item.due).length
  const order = (item: ItemProgress) => ['difficult', 'learning', 'known'].indexOf(item.state)
  return (
    <section class="card" style="margin-top:14px">
      <h3>{localized(skill.title)}</h3>
      <div class="bar" aria-hidden="true">{parts.map(([state, , number]) => number > 0 && <i key={state} class={state} style={{ flex: number }} />)}</div>
      <div class="keys">
        {parts.map(([state, text, number]) => <span key={state} class={`key ${state}`}>{text}: {number}</span>)}
        {due > 0 && <span>{t.toReview}: {due}</span>}
      </div>
      <details>
        <summary>{t.showAll}</summary>
        <table>
          <tbody>
            {progress.toSorted((a, b) => order(a) - order(b) || b.recentMistakes - a.recentMistakes).map(item => (
              <tr key={item.item}>
                <th scope="row">{itemText(skill, item.item)}</th>
                <td><span class={`key ${item.state}`}>{t[item.state]}</span></td>
                <td>{item.due && t.toReview}</td>
                <td>{item.answers} {t.answers}{item.given.length > 0 && <small>{t.oftenSays}: {commonMistakes(skill, item.given)}</small>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  )
}

const titleOf = (catalogue: Catalogue, id: string) => {
  const game = catalogue.games.find(other => other.id === id)
  return game ? localized(game.title) : id
}

function PlayTime({ catalogue, records }: { catalogue: Catalogue; records: DataRecord[] }) {
  const games = playTime(records)
  if (!games.length) return null
  const minutes = (seconds: number) => `${Math.round(seconds / 60)} ${t.minutes}`
  const total = (span: 'today' | 'week' | 'month') => minutes(games.reduce((sum, game) => sum + game[span], 0))
  const date = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: 'UTC' })
  return (
    <>
      <h2>{t.playTime}</h2>
      <div class="card">
        <div class="time">
          <div>{t.today}<strong>{total('today')}</strong></div>
          <div>{t.last7}<strong>{total('week')}</strong></div>
          <div>{t.last30}<strong>{total('month')}</strong></div>
        </div>
        <table class="played">
          <thead><tr><th>{t.game}</th><th>{t.today}</th><th>{t.last7}</th><th>{t.lastPlayed}</th></tr></thead>
          <tbody>
            {games.map(({ game, today, week, lastDay }) => (
              <tr key={game}><th scope="row">{titleOf(catalogue, game)}</th><td>{minutes(today)}</td><td>{minutes(week)}</td><td>{date.format(lastDay * 86_400_000)}</td></tr>
            ))}
          </tbody>
        </table>
        <p>{t.playTimeText}</p>
      </div>
    </>
  )
}

function Rounds({ catalogue, rounds, reload }: { catalogue: Catalogue; rounds: RoundRecord[]; reload(): Promise<void> }) {
  const [shown, setShown] = useState(8)
  const time = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' })
  const newest = rounds.toSorted((a, b) => Date.parse(b.data.start) - Date.parse(a.data.start))
  return (
    <>
      <h2>{t.recentRounds}</h2>
      <div class="card">
        <p style="margin-top:0">{t.notMyChildHint}</p>
        {newest.slice(0, shown).map(record => {
          const { data } = record
          return (
            <div key={record.id} class={data.ignored ? 'round ignored' : 'round'}>
              <span>
                {time.format(new Date(data.start))}, {titleOf(catalogue, data.game)}
                {data.answers.length > 0 && <>, {t.correctOf(data.answers.filter(answer => answer.correct).length, data.answers.length)}</>}
                {!data.completed && <>, {t.unfinished}</>}
              </span>
              <label class="check">
                <input type="checkbox" checked={data.ignored} onChange={async event => {
                  await putRecords([{ ...record, updated: now(), data: { ...data, ignored: event.currentTarget.checked } }])
                  await reload()
                }} />
                {t.notMyChild}
              </label>
            </div>
          )
        })}
        {rounds.length > shown && <button class="quiet" onClick={() => setShown(shown + 30)}>{t.all}</button>}
      </div>
    </>
  )
}

function DeviceData({ records, saveTitle, reload }: { records: PageProps['records']; saveTitle(save: SaveRecord): string; reload(): Promise<void> }) {
  const [message, setMessage] = useState('')
  const [merge, setMerge] = useState<Merge>()
  const [deleting, setDeleting] = useState(false)
  const [kept, setKept] = useState<boolean>()
  const [refused, setRefused] = useState(false)
  if (kept === undefined) navigator.storage?.persisted?.().then(setKept, () => setKept(false))

  // Another tab may have played on since this page read the records.
  const download = async () => {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([JSON.stringify(createBackup(await allRecords()))], { type: 'application/json' }))
    link.download = `berek-${now().slice(0, 10)}.json`
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
  }
  const finish = async ({ changed }: Merge) => {
    setMerge(undefined)
    await putRecords(changed)
    await reload()
    setMessage(t.imported)
  }
  const restore = async (file: File) => {
    const backup = readBackup(await file.text())
    if (backup === 'damaged') return setMessage(t.importDamaged)
    if (backup === 'newer') return setMessage(t.importNewer)
    // The server remembers deleted players, so a restored one has to come back as a new player.
    const here = await allRecords()
    const result = mergeBackup(here, hasServer() ? renewIds(backup, here) : backup)
    if (result.conflicts.length) setMerge(result)
    else await finish(result)
  }

  return (
    <>
      <h2>{t.data}</h2>
      <div class="card">
        <p style="margin-top:0">{hasServer() ? t.dataTextServer : t.dataText}</p>
        <p role="status">{kept ? t.protected : refused ? t.protectRefused : t.notProtected}</p>
        <div class="row">
          <button onClick={download} disabled={!records.length}>{t.exportData}</button>
          <input type="file" accept="application/json,.json" hidden id="restore" onChange={event => {
            const file = event.currentTarget.files?.[0]
            event.currentTarget.value = ''
            if (file) void restore(file)
          }} />
          <button onClick={() => document.getElementById('restore')!.click()}>{t.importData}</button>
          {!kept && !refused && (
            <button onClick={async () => {
              const done = await navigator.storage?.persist?.() ?? false
              setKept(done)
              setRefused(!done)
            }}>{t.protect}</button>
          )}
          <button class="danger" disabled={!records.length} onClick={() => setDeleting(true)}>{t.deleteAll}</button>
        </div>
        {message && <p role="status">{message}</p>}
        <details><summary>{t.installTitle}</summary><p>{hasServer() ? t.installServer : t.installSteps}</p></details>
      </div>
      {merge && <ChooseSaves merge={merge} title={saveTitle} text={t.whichSave} names={[t.keepDevice, t.keepBackup]} onClose={() => setMerge(undefined)} onDone={finish} />}
      {deleting && <Confirm text={hasServer() ? t.deleteAllHere : t.deleteAllSure} onClose={() => setDeleting(false)} onConfirm={async () => { if (hasServer()) await disconnect(); await deleteEverything(); await reload() }} />}
    </>
  )
}

/** One child who has a player on two devices: moves everything from another player to this one. */
function Join({ profile, profiles, saveTitle, onClose, reload }: {
  profile: ProfileRecord; profiles: ProfileRecord[]; saveTitle(save: SaveRecord): string; onClose(): void; reload(): Promise<void>
}) {
  const [other, setOther] = useState<ProfileRecord>()
  const [merge, setMerge] = useState<Merge>()
  const choose = async (from: ProfileRecord) => {
    setMerge(joinProfiles(await allRecords(), from.id, profile.id))
    setOther(from)
  }
  const nameOf = ({ data }: ProfileRecord) => `${data.picture} ${data.nickname || t.player}`
  const finish = async ({ changed }: Merge) => {
    await putRecords(changed)
    await removePlayer(other!.id)
    await reload()
    onClose()
  }
  if (other && merge?.conflicts.length)
    return <ChooseSaves merge={merge} title={saveTitle} text={t.whichSaveJoin} names={[nameOf(profile), nameOf(other)]} onClose={onClose} onDone={finish} />
  if (other && merge)
    return <Confirm text={t.joinSure(nameOf(other), nameOf(profile))} action={t.join} onClose={onClose} onConfirm={() => finish(merge)} />
  return (
    <Dialog onClose={onClose}>
      <div class="stack">
        <h2>{t.joinPlayers}</h2>
        <p>{t.joinText(nameOf(profile))}</p>
        {profiles.filter(({ id }) => id !== profile.id).map(item => <button key={item.id} onClick={() => void choose(item)}>{nameOf(item)}</button>)}
        <button class="quiet" onClick={onClose}>{t.cancel}</button>
      </div>
    </Dialog>
  )
}

/** Asks about one saved game after the other. */
function ChooseSaves({ merge, title, text, names, onClose, onDone }: {
  merge: Merge; title(save: SaveRecord): string; text: string; names: [device: string, other: string]; onClose(): void; onDone(merge: Merge): Promise<void>
}) {
  const [conflict, ...rest] = merge.conflicts
  const [state, setState] = useState({ changed: merge.changed, conflict, rest })
  const time = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' })
  const choose = (backup: boolean) => {
    const changed = backup ? [...state.changed, { ...state.conflict!.other, updated: now() }] : state.changed
    const [next, ...others] = state.rest
    if (next) setState({ changed, conflict: next, rest: others })
    else void onDone({ changed, conflicts: [] })
  }
  return (
    <Dialog onClose={onClose}>
      <div class="stack">
        <h2>{title(state.conflict!.device)}</h2>
        <p>{text}</p>
        <button onClick={() => choose(false)}>{names[0]}, {time.format(new Date(state.conflict!.device.updated))}</button>
        <button onClick={() => choose(true)}>{names[1]}, {time.format(new Date(state.conflict!.other.updated))}</button>
        <button class="quiet" onClick={onClose}>{t.cancel}</button>
      </div>
    </Dialog>
  )
}

function Licenses({ catalogue }: { catalogue: Catalogue }) {
  return (
    <details class="card" style="margin-top:34px">
      <summary>{t.licenses}</summary>
      {catalogue.games.filter(game => game.authors.length || game.credits.length).map(game => (
        <section key={game.id}>
          <h3>{localized(game.title)}</h3>
          <p>{[...game.authors, game.license].filter(Boolean).join(', ')}</p>
          <ul>
            {game.credits.filter(credit => credit.source !== 'own').map(credit => (
              <li key={credit.path}>{credit.path}: {credit.author}, {credit.license}, {credit.source}</li>
            ))}
          </ul>
        </section>
      ))}
    </details>
  )
}
