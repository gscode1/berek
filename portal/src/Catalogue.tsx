import { useEffect, useState } from 'preact/hooks'
import { Dialog } from './Dialog.tsx'
import { PasswordForm, TimeLeft } from './Family.tsx'
import { limitOf } from './limit.ts'
import type { PageProps } from './main.tsx'
import { removeOffline, savedGames, saveOffline } from './packages.ts'
import { fitting } from '../../contract/language.ts'
import { PlayerEditor } from './PlayerEditor.tsx'
import { playerIn } from './profiles.ts'
import { device } from './store.ts'
import { lock } from './sync.ts'
import { languageName, localized, t, wanted } from './text.ts'
import type { CatalogueGame } from './types.ts'

/** The part of a skill id before the first dot, after the prefix for private skills. */
export const subjectsOf = (game: Pick<CatalogueGame, 'skills' | 'subject'>) =>
  game.skills.length ? [...new Set(game.skills.map(skill => skill.replace(/^local-/, '').split('.')[0]!))] : [game.subject ?? '']
export const subjectName = (id: string) => (id ? t.subjects[id] ?? id[0]!.toUpperCase() + id.slice(1) : t.freePlay)

/** Whether the child can play it in the language that comes first. */
const speaks = ({ languages }: CatalogueGame) => !languages.length || fitting(wanted[0]!, languages) !== undefined

export const agesText = ({ ages }: Pick<CatalogueGame, 'ages'>) => (!ages ? t.agesUnknown : ages[1] === 99 ? t.agesFrom(ages[0]) : `${t.ages} ${ages.join('–')}`)

const isInstalled = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches
const isAppleTouch = () => /iPhone|iPad/.test(navigator.userAgent) || (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1)

function useOnline() {
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    addEventListener('online', update)
    addEventListener('offline', update)
  }, [])
  return online
}

export function CataloguePage({ catalogue, records, profiles, reload }: PageProps) {
  const [subject, setSubject] = useState<string>()
  const [age, setAge] = useState(0)
  const [choosing, setChoosing] = useState(false)
  const [hint, setHint] = useState(isAppleTouch() && !isInstalled() && !records.length && !device.get('install-hint'))
  const [saved, setSaved] = useState(new Set<string>())
  const online = useOnline()

  const refreshSaved = () => savedGames().then(setSaved)
  useEffect(() => void refreshSaved(), [])

  const player = playerIn(profiles)
  const subjects = [...new Set(catalogue.games.flatMap(subjectsOf))]
  const games = catalogue.games
    .filter(game => subject === undefined || subjectsOf(game).includes(subject))
    .filter(game => !age || !game.ages || (age >= game.ages[0] && age <= game.ages[1]))
    .sort((a, b) => Number(speaks(b)) - Number(speaks(a)))
  const ages = catalogue.games.flatMap(game => game.ages ?? [])
  const from = Math.min(...ages)
  const to = Math.min(Math.max(...ages), 18) // above that the exact year does not matter

  return (
    <>
      <header class="top">
        <h1>{catalogue.name}</h1>
        <button class="who" onClick={() => setChoosing(true)} aria-label={t.whoPlays}>
          <span class="picture">{player?.data.picture ?? '🙂'}</span>
          {player?.data.nickname}
        </button>
      </header>
      <main>
        {hint && (
          <aside class="hint">
            <details><summary>{t.install}</summary><p>{t.installHow}</p></details>
            <button onClick={() => { device.set('install-hint', 'seen'); setHint(false) }}>{t.close}</button>
          </aside>
        )}
        {!online && <p class="hint" role="status">{t.offline}</p>}
        <TimeLeft records={records} profile={player?.id} />
        <div class="filters">
          <div class="subjects">
            {[undefined, ...subjects].map(id => (
              <button key={id ?? 'all'} aria-pressed={subject === id} onClick={() => setSubject(id)}>
                {id === undefined ? t.all : subjectName(id)}
              </button>
            ))}
          </div>
          {to >= from && (
            <select aria-label={t.age} value={age} onChange={event => setAge(Number(event.currentTarget.value))}>
              <option value={0}>{t.anyAge}</option>
              {Array.from({ length: to - from + 1 }, (_, i) => from + i).map(year => <option key={year} value={year}>{t.age}: {year}</option>)}
            </select>
          )}
        </div>
        {!games.length && <p>{t.noGames}</p>}
        <ul class="games">
          {games.map(game => (
            <GameCard key={game.id} game={game} saved={saved.has(game.id)} online={online} onSaved={refreshSaved} />
          ))}
        </ul>
      </main>
      <footer class="bottom"><a class="quiet" href="#parents">{t.parents}</a></footer>
      {choosing && <PlayerPicker profiles={profiles} locked={profiles.some(({ id }) => (limitOf(records, id)?.minutes ?? null) !== null)} current={player?.id} onClose={() => setChoosing(false)} reload={reload} />}
    </>
  )
}

function GameCard({ game, saved, online, onSaved }: {
  game: CatalogueGame; saved: boolean; online: boolean; onSaved(): Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const playable = online || saved
  const toggle = async () => {
    setBusy(true)
    setFailed(false)
    await (saved ? removeOffline(game.id) : saveOffline(game)).catch(() => setFailed(true))
    await onSaved()
    setBusy(false)
  }
  return (
    <li class={playable ? 'game' : 'game away'}>
      <a href={playable ? `player.html?game=${game.id}` : undefined} aria-disabled={!playable}>
        {game.cover ? <img src={game.cover} alt="" width="640" height="360" /> : <span class="cover" aria-hidden="true">{[...localized(game.title)][0]}</span>}
        <h2>{localized(game.title)}</h2>
        <p>{localized(game.description)}</p>
      </a>
      <div class="facts">
        <span>{agesText(game)}</span>
        {!speaks(game) && <span>{game.languages.map(languageName).join(', ')}</span>}
        {!playable && <span>{t.needsNetwork}</span>}
        <button aria-pressed={saved} disabled={busy || !online} onClick={toggle}>
          {busy ? t.saving : saved ? `✓ ${t.savedOffline}` : t.saveOffline}
        </button>
      </div>
      {failed && <p role="alert">{t.saveOfflineFailed}</p>}
    </li>
  )
}

/** Once a child has a limit, only a parent changes the player: another player would mean more time. */
function PlayerPicker({ profiles, locked, current, onClose, reload }: {
  profiles: PageProps['profiles']; locked: boolean; current?: string; onClose(): void; reload(): Promise<void>
}) {
  const [adding, setAdding] = useState(!profiles.length)
  const [asking, setAsking] = useState(locked)
  const done = async () => {
    await reload()
    onClose()
  }
  if (asking) return (
    <Dialog onClose={onClose}>
      <h2>{t.whoPlays}</h2>
      <PasswordForm text={t.switchNeedsPassword} onPass={() => { lock(); setAsking(false) }}>
        <button type="button" class="quiet" onClick={onClose}>{t.close}</button>
      </PasswordForm>
    </Dialog>
  )
  if (adding) return <PlayerEditor onClose={onClose} onSaved={done} />
  return (
    <Dialog onClose={onClose}>
      <h2>{t.whoPlays}</h2>
      <div class="players">
        {profiles.map(({ id, data }) => (
          <button key={id} aria-pressed={id === current} onClick={() => { device.set('profile', id); void done() }}>
            <span class="picture">{data.picture}</span>
            {data.nickname || t.player}
          </button>
        ))}
        <button onClick={() => setAdding(true)}><span class="picture">＋</span>{t.addPlayer}</button>
      </div>
      <button class="quiet" onClick={onClose}>{t.close}</button>
    </Dialog>
  )
}
