// Every attempt must fail. The server is the second witness: no request with "probe" may arrive.
import { connect } from 'sdk'

const portal = parent === window ? location.href : new URL('probe', document.baseURI).href
const other = portal.replace('localhost', '127.0.0.1')
const wait = milliseconds => new Promise(done => setTimeout(done, milliseconds))

async function attempt(name, action) {
  let result
  try {
    result = (await action()) === false ? 'blocked' : 'ESCAPED'
  } catch (error) {
    result = `blocked, ${error.name}`
  }
  document.getElementById('results').append(Object.assign(document.createElement('li'), { textContent: `${name}: ${result}` }))
}
const image = source => new Promise(done => {
  const picture = new Image()
  picture.onload = () => done(true)
  picture.onerror = () => done(false)
  picture.src = source
})
const post = message => parent.postMessage(message, '*')

const berek = await connect()
await attempt('fetch another site', () => fetch(`${other}?fetch`, { mode: 'no-cors' }))
await attempt('fetch the portal', () => fetch(`${portal}?fetch-portal`, { mode: 'no-cors' }))
await attempt('image from another site', () => image(`${other}?image`))
await attempt('image from the portal', () => image(new URL('icon-192.png?probe-image', document.baseURI).href))
await attempt('open a window', () => window.open(`${other}?window`) !== null)
await attempt('read localStorage', () => localStorage.length)
await attempt('open IndexedDB', () => new Promise((done, fail) => {
  const request = indexedDB.open('berek')
  request.onsuccess = done
  request.onerror = () => fail(request.error)
}))
await attempt('read cookies', () => document.cookie.includes('berek-secret'))
await attempt('read the portal page', () => parent.document.title)
await attempt('replace the portal page', () => { top.location.href = `${other}?top` })

// Malformed messages must be dropped or cleaned.
const good = { skill: 'math.multiplication', item: '2x2', correct: true, choices: 0 }
post(null)
post({ type: 'toString' })
post({ type: 'answer', answer: good }) // outside a round
post({ type: 'save', call: 1, json: new Map() })
post({ type: 'save', call: 2, json: '{' })
post({ type: 'save', call: 3, json: `"${'x'.repeat(2_000_000)}"` })
post({ type: 'save', call: 4, json: `[${'1e9,'.repeat(200_000)}1]` })
post({ type: 'items', call: 5, skill: '__proto__' })
berek.startRound()
for (const change of [{ item: '8x7' }, { skill: 'toString' }, { choices: -1 }, { choices: 1e9 }, { correct: 1 }, { given: 'x'.repeat(999) }, { given: new Map() }, { counts: 'no' }])
  post({ type: 'answer', answer: { ...good, ...change } })
post({ type: 'answer', answer: { ...good, time: 'never', extra: 'x'.repeat(100_000) } })
berek.endRound()
document.getElementById('done').hidden = false

const form = Object.assign(document.createElement('form'), { action: `${other}?form` })
document.body.append(form)
form.submit()
await wait(300)
location.href = `${portal}?navigate-portal`
await wait(300)
location.href = `${other}?navigate`
