// The SDK: everything a game can ask of the portal. It runs inside the game's sandbox.
import { answerProblem, isObject, MAX_SAVE, VERSION } from './protocol.ts'
import type { Answer, GameMessage, ItemStatus, PortalMessage, SkillItems } from './protocol.ts'

export type { Answer, ItemStatus }

export interface Portal {
  /** One of the languages in game.json. */
  language: string
  /** Last saved state, or null. */
  saved: unknown
  /** Stores JSON of at most 1 MB. */
  save(data: unknown): Promise<void>
  /** The items of a skill that were answered before. */
  items(skill: string): Promise<Record<string, ItemStatus>>
  /** Address of a file in assets/ or vendor/. */
  asset(path: string): string
  startRound(): void
  answer(answer: Answer): void
  endRound(): void
  onPause(callback: () => void): void
  onResume(callback: () => void): void
}

/** Written into the page by the packer. */
interface Packed {
  files: Record<string, { type: string; data: string }>
  skills: SkillItems
  languages: string[]
  /** True in the local preview, where mistakes throw instead of being ignored. */
  dev: boolean
}

declare global {
  interface Window {
    __berek: Packed
  }
}

const packed = window.__berek
const alone = window.parent === window
const urls: Record<string, string> = {}
const listeners = { pause: [] as (() => void)[], resume: [] as (() => void)[] }
const calls = new Map<number, { resolve(value: any): void; reject(error: Error): void }>()
let lastCall = 0
let inRound = false

function mistake(text: string) {
  if (packed.dev || alone) throw new Error(`Berek SDK: ${text}`)
  console.warn(`Berek SDK: ${text}`)
}

function asset(path: string) {
  if (!urls[path]) {
    const file = packed.files[path]
    if (!file) throw new Error(`Berek SDK: there is no file "${path}" in this game`)
    const bytes = Uint8Array.from(atob(file.data), character => character.charCodeAt(0))
    urls[path] = URL.createObjectURL(new Blob([bytes], { type: file.type }))
  }
  return urls[path]
}

const send = (message: GameMessage) => (alone ? standIn(message) : window.parent.postMessage(message, '*'))

function call<T>(message: { type: 'save'; json: string } | { type: 'items'; skill: string }) {
  return new Promise<T>((resolve, reject) => {
    calls.set(++lastCall, { resolve, reject })
    send({ ...message, call: lastCall })
  })
}

function receive(message: PortalMessage) {
  if (message.type === 'result') {
    const waiting = calls.get(message.call)
    calls.delete(message.call)
    if (message.error) waiting?.reject(new Error(`Berek SDK: ${message.error}`))
    else waiting?.resolve(message.value)
  }
  if (message.type === 'pause' || message.type === 'resume') {
    for (const listener of listeners[message.type]) listener()
    // Tells the portal that a save() made in onPause has been sent.
    if (message.type === 'pause') send({ type: 'paused' })
  }
}

/** Answers like the portal when the packed file is opened on its own. */
function standIn(message: GameMessage) {
  console.log('Berek SDK, no portal:', message)
  if (message.type === 'connect') start({ type: 'connected', language: packed.languages[0]!, saved: null })
  if (message.type === 'save') receive({ type: 'result', call: message.call })
  if (message.type === 'items') receive({ type: 'result', call: message.call, value: {} })
}

let start: (message: PortalMessage & { type: 'connected' }) => void
const portal = new Promise<Portal>(resolve => {
  start = ({ language, saved }) =>
    resolve({
      language,
      saved,
      asset,
      async save(data) {
        const json = JSON.stringify(data)
        if (json === undefined) throw new Error('Berek SDK: save() needs data that can be written as JSON')
        if (json.length > MAX_SAVE) throw new Error('Berek SDK: save() accepts at most 1 MB')
        await call<void>({ type: 'save', json })
      },
      async items(skill) {
        if (!Object.hasOwn(packed.skills, skill)) throw new Error(`Berek SDK: skill "${skill}" is not listed in game.json`)
        return call<Record<string, ItemStatus>>({ type: 'items', skill })
      },
      startRound() {
        inRound = true
        send({ type: 'startRound' })
      },
      answer(answer) {
        const problem = inRound ? answerProblem(answer, packed.skills) : 'answer() needs startRound() first'
        if (problem) return mistake(problem)
        send({ type: 'answer', answer })
      },
      endRound() {
        if (!inRound) return
        inRound = false
        send({ type: 'endRound' })
      },
      onPause: callback => void listeners.pause.push(callback),
      onResume: callback => void listeners.resume.push(callback),
    })
})

let connecting = false

/** Connects the game to the portal. Call it once the game is ready to be shown. */
export function connect(): Promise<Portal> {
  if (!connecting) {
    connecting = true
    addEventListener('message', event => {
      if (event.source !== window.parent || !isObject(event.data)) return
      const message = event.data as unknown as PortalMessage
      if (message.type === 'connected') start(message)
      else receive(message)
    })
    send({ type: 'connect', version: VERSION })
  }
  return portal
}
