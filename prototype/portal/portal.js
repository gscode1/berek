import { all, clear, get, mode, online, publish, published, put, savedVersion, saveOffline, validRecord } from './lib.js'

const $ = id => document.getElementById(id)
const say = text => { $('message').textContent = text }
const failed = results => Object.entries(results).filter(([, value]) => String(value).startsWith('FAIL'))

function element(tag, text, parent) {
  const node = document.createElement(tag)
  node.textContent = text
  parent.append(node)
  return node
}

async function show() {
  if (!await get('created')) await put({ id: 'created', data: `${new Date().toISOString()} in ${mode()}` })
  const records = await all()
  const save = records.find(record => record.id === 'save:test')
  const status = {
    Opened: mode(),
    Network: await online() ? 'online' : 'offline',
    'Portal works offline': navigator.serviceWorker?.controller ? 'yes' : 'not yet, reload once',
    'Game saved offline': await savedVersion('test').then(version => version ? `version ${version}` : 'no'),
    'Published version': published(),
    'Data first created': records.find(record => record.id === 'created').data,
    'Game starts saved': Number.isInteger(save?.data?.starts) ? save.data.starts : 0,
    'Data protected': await navigator.storage?.persisted?.() ? 'yes' : 'no',
  }
  $('status').replaceChildren()
  for (const [name, value] of Object.entries(status)) {
    element('dt', name, $('status'))
    element('dd', value, $('status'))
  }
  $('results').replaceChildren()
  for (const { id, data } of records.filter(record => record.id.startsWith('run:')).reverse()) {
    const box = element('details', '', $('results'))
    const bad = failed(data.results).length
    element('summary', `${bad ? '✗' : '✓'} ${data.game} v${data.version}, ${data.mode}, ${data.network}: ` +
      (bad ? `${bad} failed` : 'all passed'), box)
    for (const [name, value] of Object.entries(data.results)) element('p', `${name}: ${value}`, box)
    box.dataset.id = id
  }
  return { status, records }
}

const actions = {
  async offline() {
    await saveOffline('test', published())
    say('The test game is saved for offline.')
  },
  async persist() {
    const granted = await navigator.storage.persist()
    await put({ id: `persist:${mode()}`, data: granted })
    say(granted ? 'The browser will keep the data.' : 'The browser refused.')
  },
  async publish() {
    publish(2)
    say('Version 2 is published. The next start uses it.')
  },
  async download() {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(await backup())
    link.download = 'berek-backup.json'
    link.click()
    say('Check that the file was really saved.')
  },
  async share() {
    await navigator.share({ files: [await backup()] })
    say('Shared.')
  },
  async delete() {
    if (!confirm('Delete all test data on this device?')) return
    await clear()
    localStorage.clear()
    await caches.delete('games')
    say('Deleted.')
  },
  async send() {
    const { status, records } = await show()
    const runs = records.filter(record => !record.id.startsWith('save:'))
    // One request per record: the test server only keeps an access log.
    const parts = [{ status, agent: navigator.userAgent }, ...runs]
    for (const part of parts) {
      const response = await fetch(`report?${encodeURIComponent(JSON.stringify(part))}`, { cache: 'no-store' })
      if (response.status >= 500) throw new Error(`HTTP ${response.status}`)
    }
    say(`Sent ${parts.length} parts.`)
  },
}

const backup = async () =>
  new File([JSON.stringify({ format: 1, records: await all() })], 'berek-backup.json', { type: 'application/json' })

for (const [id, action] of Object.entries(actions)) {
  $(id).onclick = () => action().then(show).catch(error => say(`Failed: ${error.message}`))
}

$('import').onchange = async event => {
  try {
    const data = JSON.parse(await event.target.files[0].text())
    if (data?.format !== 1 || !Array.isArray(data.records)) throw new Error('not a Berek backup')
    if (!data.records.every(validRecord)) throw new Error('the backup is damaged')
    for (const { id, data: content } of data.records) await put({ id, data: content })
    say(`Imported ${data.records.length} records.`)
  } catch (error) {
    say(`Failed: ${error.message}`)
  }
  event.target.value = ''
  await show()
}

navigator.serviceWorker?.register('sw.js').then(() => navigator.serviceWorker.ready).then(show)
await show()
