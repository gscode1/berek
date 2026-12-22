// Sound without audio files, and an audio context that survives a locked screen.

let context: AudioContext | undefined
/** When the context's clock was last looked at, and what it showed. */
let seen = { at: 0, clock: 0 }

const look = () => (seen = { at: performance.now(), clock: context!.currentTime })

/**
 * The shared audio context, running if the browser allows it. Call it from a tap the first time,
 * and again for every sound, because the context can be replaced.
 */
export function audio(): AudioContext {
  if (navigator.audioSession) navigator.audioSession.type = 'playback' // plays even when muted
  // After a locked screen iOS may report a running context whose clock stands still.
  if (context?.state === 'running' && performance.now() - seen.at > 500) {
    if (context.currentTime === seen.clock) {
      context.close().catch(() => {})
      context = undefined
    } else look()
  }
  context ??= new AudioContext()
  if (context.state !== 'running') {
    look()
    context.resume().catch(() => {})
  }
  return context
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden || !context) return
  const returning = context
  // Restarting the old context can work without a tap, which a new one always needs on iOS.
  returning.suspend().then(() => returning.resume()).then(look, () => {})
})
for (const tap of ['pointerdown', 'pointerup', 'click'])
  addEventListener(tap, () => context && audio(), { capture: true })

/** Plays one note. `at` and `length` are seconds; `slideTo` changes the pitch on the way. */
export function tone(
  hertz: number,
  { at = 0, length = 0.2, type = 'triangle', volume = 0.12, slideTo }: {
    at?: number; length?: number; type?: OscillatorType; volume?: number; slideTo?: number
  } = {},
): void {
  const output = audio()
  const start = output.currentTime + at
  const oscillator = output.createOscillator()
  const gain = output.createGain()
  oscillator.type = type
  oscillator.frequency.setValueAtTime(hertz, start)
  if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(slideTo, start + length)
  gain.gain.setValueAtTime(volume, start)
  gain.gain.exponentialRampToValueAtTime(0.001, start + length)
  oscillator.connect(gain).connect(output.destination)
  oscillator.start(start)
  oscillator.stop(start + length)
}

const notes = (list: [hertz: number, length: number][]) => {
  let at = 0
  for (const [hertz, length] of list) {
    tone(hertz, { at, length: length * 1.4 })
    at += length
  }
}

/** Short effects shared by games, so that right and wrong sound the same everywhere. */
export const sfx = {
  tap: () => tone(620, { length: 0.07, volume: 0.06 }),
  right: () => notes([[784, 0.09], [1047, 0.22]]),
  wrong: () => tone(300, { length: 0.35, slideTo: 150 }),
  win: () => notes([[523, 0.12], [659, 0.12], [784, 0.12], [1047, 0.4]]),
}
