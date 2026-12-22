import { tone } from 'kit'

const old = (hertz, at, length, volume = 0.09) => tone(hertz, { at, length, type: 'square', volume }) // like an old video game
// Jingle Bells, a melody in the public domain
const BELLS = [
  [659, 1],
  [659, 1],
  [659, 2],
  [659, 1],
  [659, 1],
  [659, 2],
  [659, 1],
  [784, 1],
  [523, 1.5],
  [587, 0.5],
  [659, 3],
]

export const sounds = {
  coin() {
    old(988, 0, 0.08)
    old(1319, 0.08, 0.25)
  },
  turbo() {
    tone(220, { length: 0.5, type: 'sawtooth', volume: 0.07, slideTo: 1100 })
    old(988, 0.1, 0.08)
    old(1319, 0.2, 0.3)
  },
  bonk: () => tone(300, { length: 0.35, volume: 0.2, slideTo: 90 }),
  beep: () => old(523, 0, 0.2),
  go: () => old(1047, 0, 0.5),
  bells() {
    let at = 0
    for (const [hertz, beats] of BELLS) {
      old(hertz, at, beats * 0.2, 0.06)
      at += beats * 0.2
    }
  },
}
