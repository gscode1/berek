// Steering: tap a lane or a picture, swipe, or use the arrow keys.
import { CW, LW, S, X, Y, cv } from './draw.js'
import { clamp } from './helpers.js'
import { mode, race, steer } from './race.js'

let down = null
cv.addEventListener('pointerdown', e => {
  if (mode !== 'race') return
  const x = e.clientX,
    y = e.clientY
  let l = clamp(Math.floor((x / CW) * 3) - 1, -1, 1)
  if (race.gate) {
    const s = S(race.gate.z)
    if (y < Y(s) + 8 && y > Y(s) - LW() * s * 1.4) l = clamp(Math.round((x - X(0, s)) / (LW() * s)), -1, 1)
  }
  down = { x, l: race.lane }
  steer(l)
})
cv.addEventListener('pointerup', e => {
  if (down && Math.abs(e.clientX - down.x) > 45) steer(down.l + Math.sign(e.clientX - down.x))
  down = null
})
addEventListener('keydown', e => {
  if (mode !== 'race') return
  if (e.key === 'ArrowLeft') {
    steer(race.lane - 1)
    e.preventDefault()
  }
  if (e.key === 'ArrowRight') {
    steer(race.lane + 1)
    e.preventDefault()
  }
})
