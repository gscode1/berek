// Speaks English: a recording when the game has one, otherwise the voice of the device.
import { audio } from 'kit'
import { berek } from './player.js'

const PAUSE = 280 // milliseconds between sentences
let speaking = 0 // number of the current speech; an older one stops when it changes
let playing = null
const recordings = new Map()

const sentences = text => text.split(/(?<=[!?.])\s+/)

/** "Merry Christmas!" is assets/voice/merry-christmas.mp3. Null when there is no such file. */
function recording(sentence) {
  const name = sentence
    .toLowerCase()
    .replace(/[^a-z ]/g, '')
    .trim()
    .replaceAll(' ', '-')
  if (!recordings.has(name)) {
    let address
    try {
      address = berek.asset(`assets/voice/${name}.mp3`)
    } catch {} // not recorded yet
    recordings.set(
      name,
      address
        ? fetch(address)
            .then(file => file.arrayBuffer())
            .then(data => audio().decodeAudioData(data))
        : null,
    )
  }
  return recordings.get(name)
}

/** Good English voices sound very different from the poor ones that some devices offer first. */
function voice() {
  const vs = speechSynthesis.getVoices().filter(v => /^en[-_](US|GB)/i.test(v.lang))
  for (const r of [
    /natural|premium|enhanced|neural/i,
    /Google US English/i,
    /Samantha/i,
    /Jenny|Aria/i,
    /Google UK English Female/i,
    /Daniel/i,
    /Karen|Serena/i,
  ]) {
    const v = vs.find(v => r.test(v.name))
    if (v) return v
  }
  return vs.find(v => v.localService) || vs[0]
}

/** Slow and clear, with a pause after each sentence. */
function deviceVoice(text) {
  const best = voice()
  sentences(text).forEach((sentence, i) => {
    if (i) speechSynthesis.speak(Object.assign(new SpeechSynthesisUtterance(' '), { volume: 0, rate: 0.5 }))
    const speech = Object.assign(new SpeechSynthesisUtterance(sentence), { lang: 'en-US', rate: 0.65, pitch: 1.05 })
    if (best) speech.voice = best
    speechSynthesis.speak(speech)
  })
}

export function hush() {
  speaking++
  playing?.stop()
  playing = null
  globalThis.speechSynthesis?.cancel()
}

export async function say(text) {
  hush()
  const mine = speaking
  const recorded = sentences(text).map(recording)
  if (recorded.includes(null)) {
    if (globalThis.speechSynthesis) deviceVoice(text)
    return
  }
  for (const buffer of await Promise.all(recorded)) {
    if (mine !== speaking) return
    const source = (playing = audio().createBufferSource())
    source.buffer = buffer
    source.connect(audio().destination)
    source.start()
    await new Promise(done => (source.onended = done))
    await new Promise(done => setTimeout(done, PAUSE))
  }
}

export const cap = word => word[0].toUpperCase() + word.slice(1)
