// Where a parent chooses the games: own files, catalogues, and updates.
import { useEffect, useState } from 'preact/hooks'
import type { Entry } from '../../contract/catalogue.ts'
import { fitting, isLanguage } from '../../contract/language.ts'
import type { LibraryGame } from '../../server/library.ts'
import type { FollowedCatalogue } from '../../server/store.ts'
import { agesText, subjectName, subjectsOf } from './Catalogue.tsx'
import { Confirm, Dialog } from './Dialog.tsx'
import { useAttempt } from './Family.tsx'
import { forgetTrial, prepareTrial } from './packages.ts'
import { askParent } from './sync.ts'
import { language, languageName, localized, t } from './text.ts'
import type { Catalogue, GameInfo, PackedGame } from './types.ts'

type Trial = Pick<GameInfo, 'title'> & Partial<GameInfo>
type Try = (packed: PackedGame, info: Trial) => Promise<void>

const labelsText = (labels?: string[]) => (!labels ? t.notRated : labels.map(label => t.labels[label] ?? label).join(', ') || t.nothingToWarn)

export function Games({ catalogue, onChange }: { catalogue: Catalogue; onChange(): Promise<void> }) {
  const [games, setGames] = useState<LibraryGame[]>([])
  const [catalogues, setCatalogues] = useState<FollowedCatalogue[]>([])
  const [adding, setAdding] = useState<{ replace?: LibraryGame }>()
  const [browsing, setBrowsing] = useState<FollowedCatalogue>()
  const [following, setFollowing] = useState(false)
  const [updating, setUpdating] = useState(false)
  const [removing, setRemoving] = useState<{ name: string; path: string; text(name: string): string }>()
  const [trying, setTrying] = useState(false)
  const { busy, attempt, status } = useAttempt()
  const refresh = async () => {
    const found = await askParent('GET', 'games')
    setGames(found.games as LibraryGame[])
    setCatalogues(found.catalogues as FollowedCatalogue[])
  }
  const changed = async () => {
    await refresh()
    await onChange()
  }
  useEffect(() => void attempt(refresh), [])
  const tryGame: Try = async (packed, info) => {
    await prepareTrial(packed, info, catalogue)
    setTrying(true)
  }
  const from = ({ source }: LibraryGame) => (!source ? t.builtIn : source === 'local' ? t.ownGame : catalogues.find(({ id }) => id === source)?.name ?? source)
  const shown = games.filter(game => !game.hidden)
  const hidden = games.filter(game => game.hidden)

  return (
    <>
      <h2>{t.games}</h2>
      <div class="card">
        {shown.map(game => (
          <div key={game.id} class="round">
            <span><strong>{localized(game.title)}</strong> {from(game)}</span>
            <span class="row">
              {game.source === 'local' && <button disabled={busy} onClick={() => setAdding({ replace: game })}>{t.newVersion}</button>}
              <button disabled={busy} onClick={() => setRemoving({ name: localized(game.title), path: `games/${game.id}`, text: t.removeGameSure })}>{t.remove}</button>
            </span>
          </div>
        ))}
        {hidden.length > 0 && (
          <details>
            <summary>{t.removedGames}</summary>
            {hidden.map(game => (
              <div key={game.id} class="round">
                <span>{localized(game.title)}</span>
                <button disabled={busy} onClick={() => attempt(async () => { await askParent('POST', `games/${game.id}/restore`, {}); await changed() })}>{t.bringBack}</button>
              </div>
            ))}
          </details>
        )}
        {status}
        <div class="row" style="margin-top:12px">
          <button onClick={() => setAdding({})}>{t.addOwnGame}</button>
          {catalogues.length > 0 && <button onClick={() => setUpdating(true)}>{t.lookForUpdates}</button>}
        </div>
      </div>
      <h3>{t.catalogues}</h3>
      <div class="card">
        {catalogues.map(item => (
          <div key={item.id} class="round">
            <span><strong>{item.name}</strong> {item.address}</span>
            <span class="row">
              <button onClick={() => setBrowsing(item)}>{t.chooseGames}</button>
              <button disabled={busy} onClick={() => setRemoving({ name: item.name, path: `catalogues/${item.id}`, text: t.removeCatalogueSure })}>{t.remove}</button>
            </span>
          </div>
        ))}
        {!catalogues.length && <p style="margin-top:0">{t.cataloguesText}</p>}
        <button onClick={() => setFollowing(true)}>{t.addCatalogue}</button>
      </div>

      {adding && <OwnGame replace={adding.replace} onTry={tryGame} onClose={() => setAdding(undefined)} onDone={async () => { await changed(); setAdding(undefined) }} />}
      {browsing && <Offers catalogue={browsing} games={games} onTry={tryGame} onChange={changed} onClose={() => setBrowsing(undefined)} />}
      {following && <AddCatalogue onClose={() => setFollowing(false)} onDone={async () => { await refresh(); setFollowing(false) }} />}
      {updating && <Updates catalogues={catalogues} games={games} onChange={changed} onClose={() => setUpdating(false)} />}
      {removing && (
        <Confirm text={removing.text(removing.name)} action={t.remove} onClose={() => setRemoving(undefined)} onConfirm={async () => {
          await askParent('DELETE', removing.path)
          await changed()
        }} />
      )}
      {trying && (
        <Dialog wide onClose={() => { setTrying(false); void forgetTrial() }}>
          <iframe class="trial" src="player.html?try" title={t.tryGame} />
          <form method="dialog"><button class="main">{t.endTrial}</button></form>
        </Dialog>
      )}
    </>
  )
}

/** A web page, or a packed game. The page itself says what it is called. */
function readGame(text: string): { packed: PackedGame; title: string; language: string } {
  const packed: PackedGame = text.trimStart().startsWith('{') ? JSON.parse(text) : { format: 1, html: text, files: {} }
  const page = new DOMParser().parseFromString(String(packed.html), 'text/html') // runs no scripts and loads nothing
  const { lang } = page.documentElement
  return { packed, title: page.title.trim(), language: isLanguage(lang) ? lang : language }
}

function OwnGame({ replace, onTry, onClose, onDone }: { replace?: LibraryGame; onTry: Try; onClose(): void; onDone(): Promise<void> }) {
  const [text, setText] = useState('')
  const [title, setTitle] = useState(replace ? localized(replace.title) : '')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [unreadable, setUnreadable] = useState(false)
  const { busy, attempt, status } = useAttempt()
  const choose = (content: string) => {
    setText(content)
    setUnreadable(false)
    try {
      if (!replace && content.trim()) setTitle(readGame(content).title || title)
    } catch {
      setUnreadable(true)
    }
  }
  const run = (action: (packed: PackedGame, info: Trial) => Promise<void>) => attempt(async () => {
    const { packed, language } = readGame(text)
    await action(packed, { title: { [language]: title }, ...(from && { ages: [Number(from), Number(to || 99)] as [number, number] }) })
  })
  return (
    <Dialog onClose={onClose}>
      <form onSubmit={event => {
        event.preventDefault()
        void run(async (packed, info) => {
          await askParent('POST', 'games', replace ? { id: replace.id, packed } : { packed, info })
          await onDone()
        })
      }}>
        <h2>{replace ? t.newVersion : t.addOwnGame}</h2>
        <p style="margin:0">{t.ownGameText}</p>
        <label>
          {t.gameFile}
          <input type="file" accept=".html,.htm,.json" onChange={async event => {
            const file = event.currentTarget.files?.[0]
            if (file) choose(await file.text())
          }} />
        </label>
        <label>
          {t.gameCode}
          <textarea rows={4} spellcheck={false} value={text.length > 100_000 ? `${text.slice(0, 1000)}…` : text} readOnly={text.length > 100_000} onInput={event => choose(event.currentTarget.value)} />
        </label>
        {!replace && (
          <>
            <label>{t.gameName}<input required maxLength={60} value={title} autocomplete="off" onInput={event => setTitle(event.currentTarget.value)} /></label>
            <div class="row">
              <label>{t.ageFrom}<input type="number" min={1} max={99} value={from} onInput={event => setFrom(event.currentTarget.value)} /></label>
              <label>{t.ageTo}<input type="number" min={from || 1} max={99} value={to} disabled={!from} onInput={event => setTo(event.currentTarget.value)} /></label>
            </div>
          </>
        )}
        {unreadable && <p role="alert">{t.gameUnreadable}</p>}
        {status}
        <div class="row">
          <button type="button" disabled={busy || unreadable || !text.trim()} onClick={() => run((packed, info) => onTry(packed, { ...info, title: { en: title || '?' } }))}>{t.tryGame}</button>
          <button class="main" disabled={busy || unreadable || !text.trim()}>{replace ? t.save : t.add}</button>
        </div>
        <button type="button" class="quiet" onClick={onClose}>{t.cancel}</button>
      </form>
    </Dialog>
  )
}

function AddCatalogue({ onClose, onDone }: { onClose(): void; onDone(): Promise<void> }) {
  const [address, setAddress] = useState('')
  const { busy, attempt, status } = useAttempt()
  return (
    <Dialog onClose={onClose}>
      <form onSubmit={event => {
        event.preventDefault()
        void attempt(async () => {
          await askParent('POST', 'catalogues', { address })
          await onDone()
        })
      }}>
        <h2>{t.addCatalogue}</h2>
        <p style="margin:0">{t.uncheckedText}</p>
        <label>{t.address}<input type="url" required placeholder="https://" value={address} autocomplete="off" onInput={event => setAddress(event.currentTarget.value)} /></label>
        {status}
        <button class="main" disabled={busy}>{t.add}</button>
        <button type="button" class="quiet" onClick={onClose}>{t.cancel}</button>
      </form>
    </Dialog>
  )
}

const offersOf = async (id: string) => (await askParent('GET', `catalogues/${id}`)).games as Entry[]

function Offers({ catalogue, games, onTry, onChange, onClose }: {
  catalogue: FollowedCatalogue; games: LibraryGame[]; onTry: Try; onChange(): Promise<void>; onClose(): void
}) {
  const [offers, setOffers] = useState<Entry[]>()
  const [age, setAge] = useState(0)
  const [subject, setSubject] = useState<string>()
  const [speech, setSpeech] = useState('')
  const [calm, setCalm] = useState(false)
  const { busy, attempt, status } = useAttempt()
  useEffect(() => void attempt(async () => setOffers(await offersOf(catalogue.id))), [])
  const subjects = [...new Set(offers?.flatMap(({ info }) => subjectsOf(info)))]
  const languages = [...new Set(offers?.flatMap(({ info }) => info.languages))]
  const shown = offers?.filter(({ info, withdrawn }) => !withdrawn &&
    (!age || !info.ages || (age >= info.ages[0] && age <= info.ages[1])) &&
    (subject === undefined || subjectsOf(info).includes(subject)) &&
    (!speech || !info.languages.length || fitting(speech, info.languages) !== undefined) &&
    (!calm || info.labels?.length === 0))
  const added = (id: string) => games.some(game => game.id === `${catalogue.id}_${id}`)
  return (
    <Dialog onClose={onClose}>
      <h2>{catalogue.name}</h2>
      <p>{t.uncheckedText}</p>
      <div class="row">
        <select aria-label={t.age} value={age} onChange={event => setAge(Number(event.currentTarget.value))}>
          <option value={0}>{t.anyAge}</option>
          {Array.from({ length: 18 }, (_, i) => i + 1).map(year => <option key={year} value={year}>{t.age}: {year}</option>)}
        </select>
        <select aria-label={t.subject} value={subject ?? '*'} onChange={event => setSubject(event.currentTarget.value === '*' ? undefined : event.currentTarget.value)}>
          <option value="*">{t.anySubject}</option>
          {subjects.map(id => <option key={id} value={id}>{subjectName(id)}</option>)}
        </select>
        <select aria-label={t.language} value={speech} onChange={event => setSpeech(event.currentTarget.value)}>
          <option value="">{t.anyLanguage}</option>
          {languages.map(code => <option key={code} value={code}>{languageName(code)}</option>)}
        </select>
        <label class="check"><input type="checkbox" checked={calm} onChange={event => setCalm(event.currentTarget.checked)} />{t.nothingToWarn}</label>
      </div>
      {!offers && !status && <p>{t.loading}</p>}
      {shown?.length === 0 && <p>{t.noGames}</p>}
      {shown?.map(({ id, info, problem }) => (
        <section key={id} class="card" style="margin-top:14px">
          <h3>{localized(info.title)}</h3>
          <p>{localized(info.description)}</p>
          {problem ? <p>{t.cannotUse} <span lang="en">{problem}</span></p> : (
            <>
              <p>{[agesText(info), subjectsOf(info).map(subjectName).join(', '), info.languages.map(languageName).join(', ') || t.noLanguage].join(' · ')}<br />{t.toKnow} {labelsText(info.labels)}</p>
              <div class="row">
                <button disabled={busy} onClick={() => attempt(async () => {
                  const { packed, info } = await askParent('GET', `catalogues/${catalogue.id}/${id}`)
                  await onTry(packed as PackedGame, info as GameInfo)
                })}>{t.tryGame}</button>
                {added(id) ? <strong>✓ {t.added}</strong> : (
                  <button disabled={busy} onClick={() => attempt(async () => { await askParent('POST', `catalogues/${catalogue.id}/${id}`, {}); await onChange() })}>{t.add}</button>
                )}
              </div>
            </>
          )}
        </section>
      ))}
      {status}
      <button class="quiet" onClick={onClose}>{t.close}</button>
    </Dialog>
  )
}

/** Changed games of all catalogues. Nothing is installed before the parent has seen the list. */
function Updates({ catalogues, games, onChange, onClose }: { catalogues: FollowedCatalogue[]; games: LibraryGame[]; onChange(): Promise<void>; onClose(): void }) {
  const [found, setFound] = useState<{ game: LibraryGame; entry: Entry }[]>()
  const [silent, setSilent] = useState<string[]>([])
  const { busy, attempt, status } = useAttempt()
  useEffect(() => void attempt(async () => {
    const used = catalogues.filter(({ id }) => games.some(game => game.source === id))
    const answers = await Promise.allSettled(used.map(({ id }) => offersOf(id)))
    setSilent(used.filter((_, n) => answers[n]!.status === 'rejected').map(({ name }) => name))
    setFound(answers.flatMap((answer, n) => (answer.status === 'rejected' ? [] : answer.value.flatMap(entry => {
      const game = games.find(({ id }) => id === `${used[n]!.id}_${entry.id}`)
      return game && (entry.withdrawn || entry.sha256 !== game.sha256) ? [{ game, entry }] : []
    }))))
  }), [])
  const ready = found?.filter(({ entry }) => !entry.withdrawn && !entry.problem) ?? []
  return (
    <Dialog onClose={onClose}>
      <h2>{t.lookForUpdates}</h2>
      {!found && !status && <p>{t.loading}</p>}
      {silent.length > 0 && <p role="alert">{t.noAnswer} {silent.join(', ')}</p>}
      {found?.length === 0 && !silent.length && <p>{t.noUpdates}</p>}
      {found?.map(({ game, entry }) => (
        <section key={game.id} class="card">
          <h3>{localized(game.title)}</h3>
          {entry.withdrawn ? <p>{t.withdrawn} {entry.withdrawn}</p> : entry.problem ? <p>{t.cannotUse} <span lang="en">{entry.problem}</span></p> : (
            <>
              {agesText(game) !== agesText(entry.info) && <p>{agesText(game)} → <strong>{agesText(entry.info)}</strong></p>}
              {labelsText(game.labels) !== labelsText(entry.info.labels) && <p>{t.toKnow} {labelsText(game.labels)} → <strong>{labelsText(entry.info.labels)}</strong></p>}
            </>
          )}
        </section>
      ))}
      {status}
      <div class="stack">
        {ready.length > 0 && (
          <button class="main" disabled={busy} onClick={() => attempt(async () => {
            for (const { game, entry } of ready) await askParent('POST', `catalogues/${game.source}/${entry.id}`, {})
            await onChange()
            onClose()
          })}>{t.updateAll(ready.length)}</button>
        )}
        <button onClick={onClose}>{t.close}</button>
      </div>
    </Dialog>
  )
}
