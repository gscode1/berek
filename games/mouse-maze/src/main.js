// A new maze every time. The mouse follows the finger along the paths, or the arrow keys.
import { connect } from 'sdk'
import { sfx, shuffle, tone } from 'kit'

const WAYS = [[1, 0], [-1, 0], [0, 1], [0, -1]]
const MAZES_IN_ROUND = 5
const $ = id => document.getElementById(id)
const berek = await connect()
let level = Number.isInteger(berek.saved?.level) ? berek.saved.level : 1
let maze
let solved = 0
let paused = false

/** Digs a maze in which every place can be reached in exactly one way. */
function dig(columns, rows) {
  const open = Array.from({ length: columns * rows }, () => new Set()) // the neighbours without a wall between
  const seen = new Set([0])
  const path = [0]
  while (path.length) {
    const cell = path.at(-1)
    const [x, y] = [cell % columns, Math.floor(cell / columns)]
    const next = shuffle(WAYS).map(([dx, dy]) => [x + dx, y + dy])
      .find(([a, b]) => a >= 0 && b >= 0 && a < columns && b < rows && !seen.has(b * columns + a))
    if (!next) {
      path.pop()
      continue
    }
    const other = next[1] * columns + next[0]
    open[cell].add(other)
    open[other].add(cell)
    seen.add(other)
    path.push(other)
  }
  return open
}

function farthest(open) {
  const steps = new Map([[0, 0]])
  for (const [cell, count] of steps) for (const other of open[cell]) if (!steps.has(other)) steps.set(other, count + 1)
  return [...steps].reduce((a, b) => (b[1] > a[1] ? b : a))[0]
}

function build() {
  // Follows the shape of the screen, and stays large enough for a finger.
  const box = $('maze').getBoundingClientRect()
  const short = Math.min(3 + Math.ceil(level / 2), Math.max(4, Math.floor(Math.min(box.width, box.height) / 36)))
  const long = Math.min(Math.round((short * Math.max(box.width, box.height)) / Math.min(box.width, box.height)), short * 2)
  const [columns, rows] = box.width > box.height ? [long, short] : [short, long]
  const open = dig(columns, rows)
  maze = { columns, rows, open, mouse: 0, cheese: farthest(open), trail: [0], done: false }
  $('level').textContent = `★ ${level}`
  document.body.className = ''
  const centre = cell => [cell % columns * 10 + 5, Math.floor(cell / columns) * 10 + 5]
  let walls = `M0 0H${columns * 10}V${rows * 10}H0z`
  for (let cell = 0; cell < open.length; cell++) {
    const [x, y] = [cell % columns * 10, Math.floor(cell / columns) * 10]
    if (x < columns * 10 - 10 && !open[cell].has(cell + 1)) walls += `M${x + 10} ${y}v10`
    if (y < rows * 10 - 10 && !open[cell].has(cell + columns)) walls += `M${x} ${y + 10}h10`
  }
  const [cx, cy] = centre(maze.cheese)
  $('maze').innerHTML = `<svg viewBox="-1 -1 ${columns * 10 + 2} ${rows * 10 + 2}">
    <rect width="${columns * 10}" height="${rows * 10}" fill="#fbf3e2"/>
    <polyline id="trail" fill="none" stroke="#f3c9a0" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    <g transform="translate(${cx} ${cy})"><g id="cheese"><path d="M-3.5 2.5V-.5L3.5-3v5.5z" fill="#ffc933" stroke="#d99a12" stroke-width=".5" stroke-linejoin="round"/><circle cx="-1" cy="1" r=".8" fill="#d99a12"/><circle cx="1.8" cy="-.2" r=".7" fill="#d99a12"/></g></g>
    <path d="${walls}" fill="none" stroke="#7a5230" stroke-width="1.2" stroke-linecap="round"/>
    <g id="mouse"><path d="M-3 1q-2 2-1 2.5" stroke="#c98a94" stroke-width=".6" fill="none"/><ellipse cy=".8" rx="3" ry="2.3" fill="#8c8f9c"/><circle cx="-1.7" cy="-1.5" r="1.4" fill="#8c8f9c"/><circle cx="1.7" cy="-1.5" r="1.4" fill="#8c8f9c"/><circle cx="-1.7" cy="-1.5" r=".7" fill="#e8b4bd"/><circle cx="1.7" cy="-1.5" r=".7" fill="#e8b4bd"/><circle cx="-1" cy=".2" r=".4"/><circle cx="1" cy=".2" r=".4"/><circle cy="1.5" r=".5" fill="#d8697a"/></g></svg>`
  maze.centre = centre
  move(0)
}

function move(cell) {
  maze.mouse = cell
  // Going back shortens the trail, so it always shows the way from the start.
  const before = maze.trail.indexOf(cell)
  maze.trail = before >= 0 ? maze.trail.slice(0, before + 1) : [...maze.trail, cell]
  const [x, y] = maze.centre(cell)
  $('mouse').setAttribute('style', `transform: translate(${x}px, ${y}px)`)
  $('trail').setAttribute('points', maze.trail.map(place => maze.centre(place).join()).join(' '))
}

function go(dx, dy) {
  const next = maze.mouse + dx + dy * maze.columns
  if (paused || maze.done || !maze.open[maze.mouse].has(next)) return false
  move(next)
  if (next === maze.cheese) finish()
  return true
}

function finish() {
  maze.done = true
  document.body.className = 'home'
  level++
  berek.save({ level })
  if (++solved % MAZES_IN_ROUND) {
    sfx.right()
    setTimeout(build, 900)
    return
  }
  sfx.win()
  berek.endRound()
  setTimeout(() => ($('go').hidden = false), 900)
}

/** The mouse runs towards the finger as far as there is no wall. */
function follow(event) {
  if (!maze || maze.done || !$('go').hidden) return
  const place = $('maze').firstElementChild
  const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(place.getScreenCTM().inverse())
  for (let steps = 0; steps < 20; steps++) {
    const [x, y] = maze.centre(maze.mouse)
    const [dx, dy] = [point.x - x, point.y - y]
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 6) return
    const across = [Math.sign(dx), 0]
    const down = [0, Math.sign(dy)]
    const [first, second] = Math.abs(dx) > Math.abs(dy) ? [across, down] : [down, across]
    if (go(...first)) continue
    if (Math.min(Math.abs(dx), Math.abs(dy)) < 6 || !go(...second)) return
  }
}

let holding = false
addEventListener('pointerdown', event => { holding = true; follow(event) })
addEventListener('pointermove', event => holding && follow(event))
for (const end of ['pointerup', 'pointercancel']) addEventListener(end, () => (holding = false))
const KEYS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
addEventListener('keydown', event => {
  if (!KEYS[event.key] || !maze || !$('go').hidden) return
  event.preventDefault()
  if (!go(...KEYS[event.key]) && !maze.done) tone(180, { length: 0.05, volume: 0.05 })
})
$('go').onclick = () => {
  sfx.tap()
  berek.startRound()
  $('go').hidden = true
  build()
}
berek.onPause(() => (paused = true))
berek.onResume(() => (paused = false))
build()
