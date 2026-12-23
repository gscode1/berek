import sdk from 'virtual:sdk'
import { loadCatalogue, loadGame, loadTrial } from './packages.ts'
import { choose } from '../../contract/language.ts'
import { timeLeft, verdict } from './limit.ts'
import { gamePage } from './page.ts'
import { currentProfile } from './profiles.ts'
import { createSession } from './session.ts'
import { addPlayTime, device, putPlayed, recordsOf, timeRecords } from './store.ts'
import { language, localized, t, wanted } from './text.ts'

const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const message = find('message')
const pause = find<HTMLButtonElement>('pause')
const notice = find('notice')
const menu = find<HTMLDialogElement>('menu')
const exit = find<HTMLAnchorElement>('exit')

document.documentElement.lang = language
message.textContent = t.loading
pause.ariaLabel = t.pause
find('paused').textContent = t.paused
find('continue').querySelector('span')!.textContent = t.goOn
exit.textContent = t.exit

function link(address: string, text: string) {
  const anchor = document.createElement('a')
  anchor.href = address
  anchor.textContent = text
  message.append(anchor)
}

function showTimeUp() {
  message.textContent = t.timeUp
  message.hidden = false
  link('./', t.exit)
  link('./#parents', t.moreTime)
}

async function start() {
  const query = new URLSearchParams(location.search)
  const id = query.get('game') ?? 'trial'
  // A parent looks at a game before adding it: nothing is recorded, and there is no player.
  const trial = query.has('try')
  const catalogue = trial ? undefined : await loadCatalogue()
  if (catalogue?.server && !device.get('token')) return location.replace('./')
  const { game, packed, version, skills } = catalogue ? await loadGame(id, catalogue) : await loadTrial()
  const profile = catalogue ? (await currentProfile()).id : '' // after the check, because it can create a player
  exit.hidden = trial
  const readLeft = async () => (trial ? null : timeLeft(await timeRecords(profile), profile))
  let left = await readLeft()
  if (verdict(left, false) === 'end') return showTimeUp()
  const items = Object.fromEntries(Object.entries(skills).map(([skill, data]) => [skill, Object.keys(data.items)]))
  document.title = localized(game.title)

  const frame = document.createElement('iframe')
  frame.sandbox.add('allow-scripts') // without allow-same-origin: the game must not reach the portal's data
  frame.allow = 'autoplay'
  frame.title = localized(game.title)

  const session = createSession({
    info: { id, version, skills: items, replaced: Object.fromEntries(Object.entries(skills).map(([skill, data]) => [skill, data.replaced ?? {}])) },
    profile,
    language: choose(wanted, game.languages) ?? wanted[0]!,
    send: data => frame.contentWindow?.postMessage(data, '*'),
    put: trial ? async () => {} : putPlayed,
    addTime: async seconds => {
      if (trial) return
      await addPlayTime(profile, id, seconds)
      await checkTime()
    },
    load: async () => (trial ? [] : recordsOf(profile)),
    onConnect: show,
    // The child still sees how the round went.
    onRoundEnd: () => left !== null && left <= 0 && setTimeout(finish, 10_000),
    onFailure: () => {
      message.textContent = t.storeFailed
      message.hidden = false
    },
  })

  let finished = false
  async function finish() {
    if (finished) return
    finished = true
    await session.exit() // the game saves in its pause signal
    frame.remove()
    if (menu.open) menu.close()
    pause.hidden = notice.hidden = true
    showTimeUp()
  }
  let told = ''
  async function checkTime() {
    left = await readLeft()
    const now = verdict(left, session.inRound())
    if (now === 'end') void finish()
    if (now === told) return
    told = now
    notice.hidden = now === 'play' || now === 'end'
    notice.textContent = now === 'warn' ? t.minutesLeft(Math.ceil(left! / 60)) : t.finishRound
    if (now === 'warn') setTimeout(() => told === 'warn' && (notice.hidden = true), 8000)
  }

  // A game without the SDK never connects, so a loaded page is enough.
  function show() {
    if (finished) return
    message.hidden = true
    session.begin()
    void checkTime()
  }
  frame.addEventListener('load', show, { once: true })

  addEventListener('message', event => {
    // The sandbox has no origin of its own, so the window itself is the identity check.
    if (event.source === frame.contentWindow) session.receive(event.data)
  })

  const stop = () => {
    if (!menu.open) menu.showModal()
    return session.pause()
  }
  pause.onclick = stop
  document.addEventListener('visibilitychange', () => document.hidden && void stop())
  addEventListener('pagehide', () => void session.pause())
  menu.onclose = () => {
    if (finished) return
    session.resume()
    frame.focus()
  }
  find('continue').onclick = () => menu.close()
  exit.onclick = async event => {
    event.preventDefault()
    await session.exit()
    location.replace(exit.href)
  }

  // Asks iOS to play sound even when the device is muted.
  if (navigator.audioSession) navigator.audioSession.type = 'playback'
  frame.srcdoc = gamePage(packed, items, sdk, import.meta.env.DEV)
  document.body.prepend(frame)
  pause.hidden = false
  frame.focus()
}

start().catch(error => {
  console.error(error)
  message.textContent = t.gameFailed
  link('./', t.exit)
})
