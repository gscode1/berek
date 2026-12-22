import { GAMES, get, loadGame, mode, online, published, put, validResults } from './lib.js'

const MAX_SAVE = 1_000_000
const MAX_RESULTS = 25_000
const game = new URLSearchParams(location.search).get('game')
const message = document.getElementById('message')
const run = `run:${new Date().toISOString()}`

const isObject = value => typeof value === 'object' && value !== null && !Array.isArray(value)

// Messages can carry types such as Map or Blob that JSON turns into {}. Keeping only what was
// measured stops them from slipping past the size limit.
function asJson(value, limit) {
  try {
    const json = JSON.stringify(value)
    return json?.length <= limit ? JSON.parse(json) : undefined
  } catch {
    return undefined
  }
}

async function start() {
  if (!GAMES.includes(game)) throw new Error('unknown game')
  let started = performance.now()
  let reported = {}
  const network = await online() ? 'online' : 'offline'
  const { html, source } = await loadGame(game, game === 'test' ? published() : 1)
  const frame = document.createElement('iframe')
  frame.sandbox = 'allow-scripts'
  frame.allow = 'autoplay'
  frame.title = 'Game'
  const send = data => frame.contentWindow.postMessage(data, '*')

  const handlers = {
    async connect() {
      const saved = (await get(`save:${game}`))?.data ?? null
      send({ type: 'connected', saved, source, loadMs: started && Math.round(performance.now() - started) })
      started = null // after a reload this would measure play time
      message.hidden = true
    },
    async save({ data }) {
      const clean = asJson(data, MAX_SAVE)
      if (clean !== undefined) await put({ id: `save:${game}`, data: clean })
    },
    async report({ results, version }) {
      const clean = asJson(results, MAX_RESULTS)
      // Results from before a reload stay part of the same run.
      if (!validResults(clean) || !validResults({ ...reported, ...clean })) return
      reported = { ...reported, ...clean }
      const data = { game, version: Number.isInteger(version) ? version : 1, mode: mode(), network, results: reported }
      await put({ id: run, data })
    },
  }

  addEventListener('message', event => {
    // The sandbox has no origin of its own, so the window itself is the identity check.
    if (event.source !== frame.contentWindow || !isObject(event.data)) return
    if (Object.hasOwn(handlers, event.data.type)) handlers[event.data.type](event.data)
  })
  document.addEventListener('visibilitychange', () => send({ type: document.hidden ? 'pause' : 'resume' }))

  // Bait for the hostile game.
  document.cookie = 'berek-secret=1; SameSite=Strict'
  frame.srcdoc = html
  // Asks iOS to play sound even when the device is muted.
  if (navigator.audioSession) navigator.audioSession.type = 'playback'
  document.body.append(frame)
}

start().catch(error => { message.textContent = `The game could not start: ${error.message}` })
