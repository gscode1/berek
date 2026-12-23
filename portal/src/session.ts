// One play session: turns the messages of an untrusted game into records.
import { answerProblem, isObject, MAX_ANSWERS, MAX_SAVE } from '../../sdk/protocol.ts'
import type { Answer, ItemStatus, PortalMessage, SkillItems } from '../../sdk/protocol.ts'
import { skillProgress } from './progress.ts'
import { localTime } from './records.ts'
import type { DataRecord, Round, RoundRecord, SaveRecord } from './records.ts'

const SAVE_INTERVAL = 1000
const MIN_SECONDS = 5 // a shorter round without answers is not worth storing
const MAX_ROUNDS = 200 // a game that starts more in one session is broken or hostile
const PAUSE_TIMEOUT = 500
const TICK = 15 // seconds between two writes of the playing time

interface Options {
  /** From the catalogue, never from the game itself. */
  info: { id: string; version: string; skills: SkillItems; /** Replaced item ids by skill. */ replaced: Record<string, Record<string, string>> }
  profile: string
  language: string
  send(message: PortalMessage): void
  put(record: DataRecord): Promise<unknown>
  /** Adds whole seconds of playing time. */
  addTime(seconds: number): Promise<unknown>
  load(): Promise<DataRecord[]>
  onConnect(): void
  onRoundEnd(): void
  /** The device refused to store something, for example because it is full. */
  onFailure(): void
}

export type Session = ReturnType<typeof createSession>

export function createSession({ info, profile, language, send, put, addTime, load, onConnect, onRoundEnd, onFailure }: Options) {
  let round: RoundRecord | undefined
  let rounds = 0
  let paused = false
  let playedSince = 0
  let unwritten = false // the round has changed since it was last stored
  let waitingSave: { json: string; calls: number[] } | undefined
  let lastSave = -Infinity
  let saveTimer: ReturnType<typeof setTimeout> | undefined
  let onPaused: (() => void) | undefined
  let writing: Promise<unknown> = Promise.resolve()
  let timer: ReturnType<typeof setInterval> | undefined
  let shownSince = 0
  let shown = 0 // seconds the game was visible and not paused, and not yet stored

  const base = () => ({ profile, updated: new Date().toISOString() })
  /** Tells whether the record was stored. */
  const write = (record: DataRecord) => store(() => put(record))
  const store = (action: () => Promise<unknown>): Promise<boolean> => {
    const written = writing.then(action).then(() => true, () => {
      onFailure()
      return false
    })
    writing = written
    return written
  }

  /** Playing time belongs to Berek and does not depend on what the game reports. */
  function countShown() {
    const time = performance.now()
    // A much longer step means that the device slept.
    if (timer && !paused) shown += Math.min((time - shownSince) / 1000, 2 * TICK)
    shownSince = time
    const seconds = Math.floor(shown)
    if (!seconds) return
    shown -= seconds
    void store(() => addTime(seconds))
  }

  function countTime() {
    const time = performance.now()
    if (round && !paused) {
      round.data.seconds += (time - playedSince) / 1000
      unwritten = true
    }
    playedSince = time
  }

  function storeRound() {
    if (!round) return
    countTime()
    // A tab in the background must not overwrite what a parent has changed in the meantime.
    if (!unwritten) return
    if (!round.data.answers.length && round.data.seconds < MIN_SECONDS) return
    unwritten = false
    void write(structuredClone({ ...round, ...base(), data: { ...round.data, seconds: Math.round(round.data.seconds) } }))
  }

  function closeRound(completed: boolean) {
    if (!round) return
    round.data.completed = completed
    unwritten ||= completed
    storeRound()
    round = undefined
    onRoundEnd()
  }

  /** Writes the newest waiting state. Older ones are skipped, because each replaces the one before. */
  function flushSave() {
    clearTimeout(saveTimer)
    saveTimer = undefined
    if (!waitingSave) return
    const { json, calls } = waitingSave
    waitingSave = undefined
    lastSave = performance.now()
    const record: SaveRecord = {
      ...base(), id: `${profile}:${info.id}`, kind: 'save', data: { game: info.id, version: info.version, state: JSON.parse(json) },
    }
    void write(record).then(stored => calls.forEach(call => send({ type: 'result', call, ...(!stored && { error: 'the device could not store the data' }) })))
  }

  const handlers: Record<string, (message: Record<string, unknown>) => unknown> = {
    async connect() {
      closeRound(false) // the game page was reloaded
      flushSave()
      await writing
      const save = (await load()).find(record => record.id === `${profile}:${info.id}`) as SaveRecord | undefined
      send({ type: 'connected', language, saved: save?.data.state ?? null })
      if (paused) send({ type: 'pause' })
      onConnect()
    },
    save({ call, json }) {
      if (!Number.isInteger(call) || typeof json !== 'string') return
      const refuse = (error: string) => send({ type: 'result', call: call as number, error })
      let normal: string
      try {
        // Measures the text as it will be written later: a number like 1e5 becomes longer.
        normal = json.length > MAX_SAVE ? json : JSON.stringify(JSON.parse(json))
      } catch {
        return refuse('save() needs JSON')
      }
      if (normal.length > MAX_SAVE) return refuse('save() accepts at most 1 MB')
      waitingSave = { json: normal, calls: [...(waitingSave?.calls ?? []), call as number].slice(-1000) }
      if (paused || performance.now() - lastSave >= SAVE_INTERVAL) flushSave()
      else saveTimer ??= setTimeout(flushSave, SAVE_INTERVAL)
    },
    async items({ call, skill }) {
      if (!Number.isInteger(call) || typeof skill !== 'string' || !Object.hasOwn(info.skills, skill)) return
      await writing
      const played = (await load()).filter(record => record.kind === 'round').map(record => record.data)
      const value: Record<string, ItemStatus> = {}
      for (const { item, state, due, missed } of skillProgress(skill, info.replaced[skill], played))
        if (info.skills[skill]!.includes(item)) value[item] = { state, due, missed }
      send({ type: 'result', call: call as number, value })
    },
    startRound() {
      closeRound(false)
      if (++rounds > MAX_ROUNDS) return
      const data: Round = {
        game: info.id, version: info.version, start: localTime(new Date()), seconds: 0, completed: false, ignored: false, answers: [],
      }
      playedSince = performance.now()
      round = { ...base(), id: crypto.randomUUID(), kind: 'round', data }
    },
    answer({ answer }) {
      if (!round || round.data.answers.length >= MAX_ANSWERS || answerProblem(answer, info.skills)) return
      // Copies only the known fields: the message can carry anything else.
      const { skill, item, correct, choices, given, task, counts } = answer as Answer
      round.data.answers.push({
        time: new Date().toISOString(), skill, item, correct, choices,
        ...(given !== undefined && { given }), ...(task !== undefined && { task }), ...(counts !== undefined && { counts }),
      })
      storeRound()
    },
    endRound: () => closeRound(true),
    paused: () => onPaused?.(),
  }

  return {
    /** The game is on the screen. */
    begin() {
      if (timer) return
      shownSince = performance.now()
      timer = setInterval(countShown, TICK * 1000)
    },
    inRound: () => round !== undefined,
    receive(message: unknown) {
      if (isObject(message) && typeof message.type === 'string' && Object.hasOwn(handlers, message.type)) void handlers[message.type]!(message)
    },
    /** Resolves when the game has stopped and what it saved while stopping is stored. */
    async pause() {
      if (!paused) {
        countTime()
        countShown()
        paused = true
        flushSave() // the page may be gone before the game answers
        const answered = new Promise<void>(resolve => (onPaused = resolve))
        send({ type: 'pause' })
        await Promise.race([answered, new Promise(resolve => setTimeout(resolve, PAUSE_TIMEOUT))])
      }
      flushSave()
      storeRound()
      await writing
    },
    resume() {
      if (!paused) return
      paused = false
      playedSince = shownSince = performance.now()
      send({ type: 'resume' })
    },
    async exit() {
      await this.pause()
      clearInterval(timer)
      closeRound(false)
      await writing
    },
  }
}
