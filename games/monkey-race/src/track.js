// The track: bends, things beside the road and things on it.
import { pick } from './helpers.js'

// Bends belong to places on the track, so they come from far away and straighten gently.
// way(d): how far the road has moved aside at distance d, in lanes. dir and turn are its slope and its bend.
export const way = d => 34 * Math.sin(d / 17) + 7 * Math.sin(d / 8.3 + 1.2)
export const dir = d => 2 * Math.cos(d / 17) + 0.843 * Math.cos(d / 8.3 + 1.2)
export const turn = d => -0.1176 * Math.sin(d / 17) - 0.1016 * Math.sin(d / 8.3 + 1.2)
export const FAR = 26
export const LAMP = 5.2
export const props = []
const TYPES = ['tree', 'pine', 'pine', 'snowman', 'cane', 'gift', 'tree', 'pine', 'drift', 'cabin', 'pine']
/** Gives something beside the road a new look. A sign stands on the outside of sharp bends. */
export function dress(p, distance) {
  const c = turn(distance + p.z)
  p.t = pick(TYPES)
  p.flip = 1
  p.off = 2.5 + Math.random() * 2.6
  if (p.t === 'cabin') p.off = 3.9 + Math.random()
  if (p.t === 'cane' || p.t === 'gift') p.off = 2.45 + Math.random() * 0.5
  if (Math.abs(c) > 0.12 && Math.sign(-c) === p.side && Math.random() < 0.7) {
    p.t = 'sign'
    p.off = 2.75
    p.flip = Math.sign(c)
  }
  return p
}
for (let i = 0; i < 34; i++) props.push(dress({ side: i % 2 ? 1 : -1, z: i * 0.78 }, 0))

// Coins start about 3 seconds ahead, so there is time to change lanes, and lead gently from lane to lane.
const FIRST = 13.5,
  STEP = 2
let lastL = -1
export const HAZARDS = { ball: 1, yeti: 1, lake: 1 }
/** What lies on the road after a question. One lane is always free or has a ramp. */
export function layout(k) {
  const m = pick([1, -1]),
    o = [],
    put = (t, l, z, x) => o.push({ t, l: l * m, z: FIRST + z, ...x }),
    air = (l, z) => [0.7, 1.5, 2.3].forEach(d => put('coin', l, z + d, { up: 1 }))
  if (k === 'jump') {
    put('coin', -1, 0)
    put('coin', -1, 2)
    put('ramp', -1, 4.2)
    air(-1, 4.2)
    put('yeti', -1, 5.9)
    put('ball', 0, 5.9)
    put('coin', 1, 5.9)
    put('coin', 0, 9.6)
    put('coin', 1, 11.4)
    return o
  }
  if (k === 'slalom') {
    put('ball', -1, 1.5)
    put('ball', 0, 1.5)
    put('coin', 1, 1.5)
    put('coin', 0, 4.2)
    put('ball', 1, 7)
    put('yeti', 0, 7)
    put('coin', -1, 7)
    put('coin', 0, 9.8)
    put('box', pick([0, 1]), 11.8)
    return o
  }
  if (k === 'lake') {
    put('coin', -1, 0.5)
    put('coin', 1, 0.5)
    put('bigramp', 0, 4.2, { wide: 1 })
    ;[-1, 0, 1].forEach(l => air(l, 4.2))
    put('lake', 0, 5, { wide: 1 })
    put('coin', 0, 9.6)
    return o
  }
  if (k === 'yeti') {
    put('yeti', 0, 2)
    put('coin', -1, 1)
    put('coin', -1, 2.6)
    put('coin', 1, 1)
    put('coin', 1, 2.6)
    put('ramp', 0, 7)
    air(0, 7)
    put('ball', 0, 8.7)
    put('ball', -1, 8.7)
    put('coin', 1, 8.7)
    put('box', 0, 12.4)
    return o
  }
  const L = [
    [[-1], [-1], [0], [0], [1], [1]], // across the road
    [[-1], [0], [1], [1], [0], [-1]], // wave
    [[-1, 1], [0], [-1, 1], [0], [-1, 1]], // chessboard
    [[-1], [-1, 0], [0], [0, 1], [1]], // steps
    [[0], [-1, 1], [-1, 1], [0]], // diamond
  ]
  let n
  do n = Math.floor(Math.random() * L.length)
  while (n === lastL)
  lastL = n
  L[n].forEach((q, i) => q.forEach(l => put('coin', l + (Math.random() - 0.5) * 0.3, i * STEP + (Math.random() - 0.5) * 0.5)))
  if (k === 'box') {
    const z = L[n].length * STEP + 1.2,
      a = pick(L[n][L[n].length - 1])
    put('box', a, z)
    put('box', pick([-1, 0, 1].filter(l => l !== a)), z + 0.7)
  }
  return o
}
export const KINDS = ['coins', 'jump', 'box', 'slalom', 'lake', 'box', 'yeti']
