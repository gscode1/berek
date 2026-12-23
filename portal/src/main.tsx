import { render } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { CataloguePage } from './Catalogue.tsx'
import { loadCatalogue } from './packages.ts'
import { ConnectPage } from './Family.tsx'
import { ParentArea } from './Parents.tsx'
import './portal.css'
import { playerIn, profilesIn } from './profiles.ts'
import type { DataRecord } from './records.ts'
import { allRecords, device } from './store.ts'
import { hasServer, isConnected, sync, useServer } from './sync.ts'
import type { Outcome } from './sync.ts'
import { language, t } from './text.ts'
import type { Catalogue } from './types.ts'

document.documentElement.lang = language

function App() {
  const [page, setPage] = useState(location.hash)
  const [catalogue, setCatalogue] = useState<Catalogue>()
  const [records, setRecords] = useState<DataRecord[]>()
  const [failed, setFailed] = useState(false)

  // The texts are chosen when the page loads, so a child with another language needs a new page.
  const show = (found: DataRecord[]) => {
    const own = playerIn(profilesIn(found))?.data.language
    if ((device.get('child-language') ?? undefined) === own) return setRecords(found)
    if (own) device.set('child-language', own)
    else device.remove('child-language')
    location.reload()
  }
  const [outcome, setOutcome] = useState<Outcome>()
  // Shows what is on the device at once, and again when the family server has answered.
  const reload = async () => {
    show(await allRecords())
    if (!isConnected()) return
    setOutcome(await sync())
    show(await allRecords())
  }
  const load = () => {
    setFailed(false)
    return loadCatalogue().then(found => {
      useServer(found.server === true)
      setCatalogue(found)
      return reload()
    }).catch(error => {
      console.error(error)
      setFailed(true)
    })
  }
  useEffect(() => {
    void load()
    const follow = () => setPage(location.hash)
    follow() // it may have changed before this listener was added
    addEventListener('hashchange', follow)
    // Coming back from a game can restore this page from memory with old results.
    addEventListener('pageshow', event => event.persisted && void load())
    const syncAgain = () => !document.hidden && isConnected() && void reload()
    document.addEventListener('visibilitychange', syncAgain)
    addEventListener('online', syncAgain)
  }, [])
  useEffect(() => {
    if (catalogue) document.title = catalogue.name
  }, [catalogue])

  if (!isSecureContext) return <main class="notice"><p>{t.needsHttps}</p></main>
  if (failed) return <main class="notice"><p>{t.failed}</p><button class="main" onClick={load}>{t.tryAgain}</button></main>
  if (!catalogue || !records) return <main class="notice"><p>{t.loading}</p></main>
  if (hasServer() && (!isConnected() || page === '#reset')) return <ConnectPage name={catalogue.name} onDone={load} />
  const props = { catalogue, records, profiles: profilesIn(records), outcome, reload, loadGames: load }
  return page === '#parents' ? <ParentArea {...props} /> : <CataloguePage {...props} />
}

export interface PageProps {
  catalogue: Catalogue
  records: DataRecord[]
  profiles: ReturnType<typeof profilesIn>
  /** How the last sync ended, if this device is connected. */
  outcome?: Outcome
  reload(): Promise<void>
  /** After a parent has changed the games. */
  loadGames(): Promise<void>
}

render(<App />, document.getElementById('app')!)

if (import.meta.env.PROD) navigator.serviceWorker?.register('sw.js').catch(console.error)
