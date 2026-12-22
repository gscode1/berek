import { useEffect, useState } from 'preact/hooks'
import { Dialog } from './Dialog.tsx'
import type { PageProps } from './main.tsx'
import { removeOffline, savedGames, saveOffline } from './packages.ts'
import { PlayerEditor } from './PlayerEditor.tsx'
import { device } from './store.ts'
import { language, languageName, localized, t } from './text.ts'
import type { CatalogueGame, Skill } from './types.ts'

/** The part of a skill id before the first dot, after the prefix for private skills. */
const subjectsOf = (game: CatalogueGame) => [...new Set(game.skills.map(skill => skill.replace(/^local-/, '').split('.')[0]!))]
const subjectName = (id: string) => (id ? t.subjects[id] ?? id[0]!.toUpperCase() + id.slice(1) : t.freePlay)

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

  const player = profiles.find(profile => profile.id === device.get('profile')) ?? profiles[0]
  const subjects = [...new Set(catalogue.games.flatMap(game => (game.skills.length ? subjectsOf(game) : [''])))]
  const speaks = (game: CatalogueGame) => Number(Object.hasOwn(game.title, language))
  const games = catalogue.games
    .filter(game => subject === undefined || (subject ? subjectsOf(game).includes(subject) : !game.skills.length))
    .filter(game => !age || (age >= game.ages[0] && age <= game.ages[1]))
    .sort((a, b) => speaks(b) - speaks(a))
  const from = Math.min(...catalogue.games.map(game => game.ages[0]))
  const to = Math.max(...catalogue.games.map(game => game.ages[1]))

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
            <p>{t.install}</p>
            <button onClick={() => { device.set('install-hint', 'seen'); setHint(false) }}>{t.close}</button>
          </aside>
        )}
        {!online && <p class="hint" role="status">{t.offline}</p>}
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
            <GameCard key={game.id} game={game} skills={catalogue.skills} saved={saved.has(game.id)} online={online} onSaved={refreshSaved} />
          ))}
        </ul>
      </main>
      <footer class="bottom"><a class="quiet" href="#parents">{t.parents}</a></footer>
      {choosing && <PlayerPicker profiles={profiles} current={player?.id} onClose={() => setChoosing(false)} reload={reload} />}
    </>
  )
}

function GameCard({ game, saved, online, onSaved }: {
  game: CatalogueGame; skills: Record<string, Skill>; saved: boolean; online: boolean; onSaved(): Promise<void>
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
        <img src={game.cover} alt="" width="640" height="360" />
        <h2>{localized(game.title)}</h2>
        <p>{localized(game.description)}</p>
      </a>
      <div class="facts">
        <span>{t.ages} {game.ages.join('–')}</span>
        {!Object.hasOwn(game.title, language) && <span>{Object.keys(game.title).map(languageName).join(', ')}</span>}
        {!playable && <span>{t.needsNetwork}</span>}
        <button aria-pressed={saved} disabled={busy || !online} onClick={toggle}>
          {busy ? t.saving : saved ? `✓ ${t.savedOffline}` : t.saveOffline}
        </button>
      </div>
      {failed && <p role="alert">{t.saveOfflineFailed}</p>}
    </li>
  )
}

function PlayerPicker({ profiles, current, onClose, reload }: {
  profiles: PageProps['profiles']; current?: string; onClose(): void; reload(): Promise<void>
}) {
  const [adding, setAdding] = useState(!profiles.length)
  const done = async () => {
    await reload()
    onClose()
  }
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
