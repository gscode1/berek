import sdk from 'virtual:sdk'
import { loadGame } from './packages.ts'
import { gamePage } from './page.ts'
import { currentProfile } from './profiles.ts'
import { createSession } from './session.ts'
import { addPlayTime, putPlayed, recordsOf } from './store.ts'
import { language, localized, t, wanted } from './text.ts'
import { choose } from './language.ts'

const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const message = find('message')
const pause = find<HTMLButtonElement>('pause')
const menu = find<HTMLDialogElement>('menu')
const exit = find<HTMLAnchorElement>('exit')

document.documentElement.lang = language
message.textContent = t.loading
pause.ariaLabel = t.pause
find('paused').textContent = t.paused
find('continue').querySelector('span')!.textContent = t.goOn
exit.textContent = t.exit

async function start() {
  const id = new URLSearchParams(location.search).get('game') ?? ''
  const [{ game, packed, version, skills }, profile] = await Promise.all([loadGame(id), currentProfile()])
  const items = Object.fromEntries(Object.entries(skills).map(([skill, data]) => [skill, Object.keys(data.items)]))
  document.title = localized(game.title)

  const frame = document.createElement('iframe')
  frame.sandbox.add('allow-scripts') // without allow-same-origin: the game must not reach the portal's data
  frame.allow = 'autoplay'
  frame.title = localized(game.title)

  const session = createSession({
    info: { id, version, skills: items, replaced: Object.fromEntries(Object.entries(skills).map(([skill, data]) => [skill, data.replaced ?? {}])) },
    profile: profile.id,
    language: choose(wanted, game.languages) ?? wanted[0]!,
    send: data => frame.contentWindow?.postMessage(data, '*'),
    put: putPlayed,
    addTime: seconds => addPlayTime(profile.id, id, seconds),
    load: () => recordsOf(profile.id),
    onConnect: show,
    onFailure: () => {
      message.textContent = t.storeFailed
      message.hidden = false
    },
  })

  // A game without the SDK never connects, so a loaded page is enough.
  function show() {
    message.hidden = true
    session.begin()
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
  const back = document.createElement('a')
  back.href = './'
  back.textContent = t.exit
  message.append(back)
})
