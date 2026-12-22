import { get, loadGame, mode, online, published, put } from './lib.js'

const GAMES = ['test', 'hostile']
const MAX_SAVE = 1_000_000
const game = new URLSearchParams(location.search).get('game')
const message = document.getElementById('message')
const run = `run:${new Date().toISOString()}`

const isObject = value => typeof value === 'object' && value !== null && !Array.isArray(value)

async function start() {
  if (!GAMES.includes(game)) throw new Error('unknown game')
  const started = performance.now()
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
      send({ type: 'connected', saved, source, loadMs: Math.round(performance.now() - started) })
      message.hidden = true
    },
    async save({ data }) {
      if (JSON.stringify(data).length > MAX_SAVE) return
      await put({ id: `save:${game}`, data })
    },
    async report({ results, version }) {
      if (!isObject(results) || JSON.stringify(results).length > 10_000) return
      await put({ id: run, data: { game, version: Number(version) || 1, mode: mode(), network, results } })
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
  document.body.append(frame)
}

start().catch(error => { message.textContent = `The game could not start: ${error.message}` })
