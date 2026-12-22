import { render } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { CataloguePage } from './Catalogue.tsx'
import { loadCatalogue } from './packages.ts'
import { ParentArea } from './Parents.tsx'
import './portal.css'
import { profilesIn } from './profiles.ts'
import type { DataRecord } from './records.ts'
import { allRecords } from './store.ts'
import { language, t } from './text.ts'
import type { Catalogue } from './types.ts'

document.documentElement.lang = language

function App() {
  const [page, setPage] = useState(location.hash)
  const [catalogue, setCatalogue] = useState<Catalogue>()
  const [records, setRecords] = useState<DataRecord[]>()
  const [failed, setFailed] = useState(false)

  const reload = async () => setRecords(await allRecords())
  const load = () => {
    setFailed(false)
    Promise.all([loadCatalogue().then(setCatalogue), reload()]).catch(error => {
      console.error(error)
      setFailed(true)
    })
  }
  useEffect(() => {
    load()
    const follow = () => setPage(location.hash)
    follow() // it may have changed before this listener was added
    addEventListener('hashchange', follow)
    // Coming back from a game can restore this page from memory with old results.
    addEventListener('pageshow', event => event.persisted && load())
  }, [])
  useEffect(() => {
    if (catalogue) document.title = catalogue.name
  }, [catalogue])

  if (failed) return <main class="notice"><p>{t.failed}</p><button class="main" onClick={load}>{t.tryAgain}</button></main>
  if (!catalogue || !records) return <main class="notice"><p>{t.loading}</p></main>
  const props = { catalogue, records, profiles: profilesIn(records), reload }
  return page === '#parents' ? <ParentArea {...props} /> : <CataloguePage {...props} />
}

export interface PageProps {
  catalogue: Catalogue
  records: DataRecord[]
  profiles: ReturnType<typeof profilesIn>
  reload(): Promise<void>
}

render(<App />, document.getElementById('app')!)

if (import.meta.env.PROD) navigator.serviceWorker?.register('sw.js').catch(console.error)
