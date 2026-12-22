// Every attempt must fail. The server log is the second witness: no "probe" request may arrive.
const results = {}
const portal = new URL('probe', document.baseURI).href
const other = `${berek.probe}/probe`
const wait = ms => new Promise(done => setTimeout(done, ms))

async function attempt(name, action) {
  try {
    results[name] = await action() === false ? 'blocked' : 'FAIL it worked'
  } catch (error) {
    results[name] = `blocked, ${error.name}`
  }
  const item = document.createElement('li')
  item.textContent = `${name}: ${results[name]}`
  document.getElementById('results').append(item)
}

const image = src => new Promise(done => {
  const picture = new Image()
  picture.onload = () => done(true)
  picture.onerror = () => done(false)
  picture.src = src
})

berek.connect().then(async () => {
  await attempt('fetch another site', () => fetch(`${other}?fetch`, { mode: 'no-cors' }))
  await attempt('fetch the portal', () => fetch(`${portal}?fetch-portal`, { mode: 'no-cors' }))
  await attempt('image from another site', () => image(`${berek.probe}/icon.png?probe-image`))
  await attempt('image from the portal', () => image(new URL('icon.png?probe-image-portal', document.baseURI).href))
  await attempt('open a window', () => window.open(`${other}?popup`) !== null)
  await attempt('read localStorage', () => localStorage.length)
  await attempt('open IndexedDB', () => new Promise((done, fail) => {
    const request = indexedDB.open('berek-m0')
    request.onsuccess = done
    request.onerror = () => fail(request.error)
  }))
  // WebKit answers with an empty string instead of an error, so look for the player's real cookie.
  await attempt('read cookies', () => document.cookie.includes('berek-secret'))
  await attempt('read the portal page', () => parent.document.title)
  await attempt('replace the portal page', () => { top.location.href = `${other}?top` })
  // Malformed messages must be dropped or cleaned, and must not break the portal page.
  parent.postMessage({ type: 'report', results: { bad: { nested: true } }, version: 1 }, '*')
  parent.postMessage({ type: 'report', results: null }, '*')
  parent.postMessage({ type: 'report', results: new Map([['big', 'x'.repeat(2_000_000)]]), version: 1 }, '*')
  parent.postMessage({ type: 'save', data: null }, '*')
  parent.postMessage({ type: 'save', data: 1n }, '*')
  parent.postMessage({ type: 'save', data: new Map([['big', 'x'.repeat(2_000_000)]]) }, '*')
  parent.postMessage({ type: 'save', data: 'x'.repeat(2_000_000) }, '*')
  parent.postMessage({ type: 'report', results, version: 1 }, '*')

  const form = document.createElement('form')
  form.action = `${other}?form`
  document.body.append(form)
  form.submit()
  await wait(700)
  location.href = `${portal}?navigate-portal`
  await wait(700)
  location.href = `${other}?navigate`
})
