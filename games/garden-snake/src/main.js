// The snake moves on a grid. Swipes and arrow keys turn it. The edges are open: it comes in on the other side.
import { connect } from 'sdk'
import { sfx, tone } from 'kit'

const STEPS = { 1: 330, 2: 220, 3: 140 } // milliseconds for one step
const LENGTH = 4
const $ = id => document.getElementById(id)
const canvas = $('garden')
const draw = canvas.getContext('2d')
const berek = await connect()
const best = { ...(berek.saved?.best ?? {}) }
let columns, rows, size, left, top
let snake = null
let paused = false
let timer

/** About 200 fields in the shape of the screen. A turned device keeps the running game, scaled. */
function measure() {
  const ratio = devicePixelRatio || 1
  canvas.width = innerWidth * ratio
  canvas.height = innerHeight * ratio
  canvas.style.cssText = `width:${innerWidth}px;height:${innerHeight}px`
  draw.setTransform(ratio, 0, 0, ratio, 0, 0)
  const height = innerHeight - 64
  if (!snake) {
    const field = Math.max(26, Math.sqrt((innerWidth * height) / 200))
    columns = Math.max(8, Math.floor(innerWidth / field))
    rows = Math.max(7, Math.floor(height / field))
  }
  size = Math.min(innerWidth / columns, height / rows)
  left = (innerWidth - size * columns) / 2
  top = 64 + (height - size * rows) / 2
  paint()
}

const same = (a, b) => a.x === b.x && a.y === b.y

function placeBerry() {
  const free = []
  for (let x = 0; x < columns; x++) for (let y = 0; y < rows; y++) if (!snake.body.some(part => same(part, { x, y }))) free.push({ x, y })
  snake.berry = free[Math.floor(Math.random() * free.length)]
}

function begin(speed) {
  sfx.tap()
  snake = null
  measure()
  const y = Math.floor(rows / 2)
  snake = { speed, points: 0, way: { x: 1, y: 0 }, turns: [], body: Array.from({ length: LENGTH }, (_, i) => ({ x: LENGTH - i, y })) }
  placeBerry()
  berek.startRound()
  $('start').hidden = true
  $('points').textContent = '0'
  paint()
  schedule()
}

function schedule() {
  clearTimeout(timer)
  if (snake && !paused) timer = setTimeout(step, STEPS[snake.speed])
}

function turn(x, y) {
  if (!snake) return
  // Two quick swipes make two turns, one in each step. Turning back into itself is ignored.
  const last = snake.turns.at(-1) ?? snake.way
  if (snake.turns.length < 2 && x !== -last.x && y !== -last.y) snake.turns.push({ x, y })
}

function step() {
  snake.way = snake.turns.shift() ?? snake.way
  const head = { x: (snake.body[0].x + snake.way.x + columns) % columns, y: (snake.body[0].y + snake.way.y + rows) % rows }
  const eats = snake.berry && same(head, snake.berry)
  // The last part moves away in the same step, unless the snake grows.
  if (snake.body.some((part, i) => same(part, head) && (eats || i < snake.body.length - 1))) return finish()
  snake.body.unshift(head)
  if (eats) {
    snake.points++
    $('points').textContent = snake.points
    tone(520 + Math.min(snake.points, 20) * 24, { length: 0.12 })
    placeBerry()
    if (!snake.berry) return finish()
  } else snake.body.pop()
  paint()
  schedule()
}

function finish() {
  const { speed, points } = snake
  const record = points > (best[speed] ?? 0)
  if (record) best[speed] = points
  berek.save({ best })
  berek.endRound()
  if (record) sfx.win()
  else sfx.wrong()
  snake.over = true
  paint()
  setTimeout(() => {
    snake = null
    showStart()
  }, 1100)
}

const centre = ({ x, y }) => [left + (x + 0.5) * size, top + (y + 0.5) * size]
function circle(x, y, radius, colour) {
  draw.fillStyle = colour
  draw.beginPath()
  draw.arc(x, y, radius, 0, 7)
  draw.fill()
}

function paint() {
  draw.clearRect(0, 0, innerWidth, innerHeight)
  for (let x = 0; x < columns; x++) for (let y = 0; y < rows; y++) {
    draw.fillStyle = (x + y) % 2 ? '#69b05c' : '#74bb66'
    draw.fillRect(left + x * size, top + y * size, size + 0.5, size + 0.5)
  }
  if (!snake) return
  if (snake.berry) {
    const [x, y] = centre(snake.berry)
    circle(x, y, size * 0.34, '#b3234b')
    circle(x - size * 0.1, y - size * 0.1, size * 0.08, '#ffd0dc')
    draw.fillStyle = '#2f6b35'
    draw.fillRect(x - size * 0.04, y - size * 0.48, size * 0.08, size * 0.2)
  }
  snake.body.toReversed().forEach((part, i) => {
    const [x, y] = centre(part)
    circle(x, y, size * 0.44, snake.over ? '#8d8d7a' : i % 2 ? '#ffd23f' : '#f2a516')
  })
  const [x, y] = centre(snake.body[0])
  const { x: wx, y: wy } = snake.way
  for (const side of [-1, 1]) {
    const ex = x + (wx * 0.14 + wy * side * 0.2) * size
    const ey = y + (wy * 0.14 + wx * side * 0.2) * size
    circle(ex, ey, size * 0.12, '#fff')
    circle(ex + wx * size * 0.04, ey + wy * size * 0.04, size * 0.06, '#222')
  }
}

function showStart() {
  $('points').textContent = ''
  for (const button of document.querySelectorAll('.speed')) {
    const speed = Number(button.dataset.speed)
    button.innerHTML = `<svg viewBox="0 0 60 24" width="66">${Array.from({ length: speed }, (_, i) => `<path d="M${30 - speed * 9 + i * 18} 2l14 10-14 10z" fill="currentColor"/>`).join('')}</svg><small>${best[speed] ? `★ ${best[speed]}` : ''}</small>`
    button.onclick = () => begin(speed)
  }
  $('start').hidden = false
  measure()
}

// A swipe turns as soon as the finger has moved a little, without lifting it.
let finger
addEventListener('pointerdown', event => (finger = { x: event.clientX, y: event.clientY }))
addEventListener('pointermove', event => {
  if (!finger) return
  const x = event.clientX - finger.x
  const y = event.clientY - finger.y
  if (Math.max(Math.abs(x), Math.abs(y)) < 22) return
  if (Math.abs(x) > Math.abs(y)) turn(Math.sign(x), 0)
  else turn(0, Math.sign(y))
  finger = { x: event.clientX, y: event.clientY }
})
for (const end of ['pointerup', 'pointercancel']) addEventListener(end, () => (finger = undefined))
const KEYS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
addEventListener('keydown', event => KEYS[event.key] && snake && (event.preventDefault(), turn(...KEYS[event.key])))
addEventListener('resize', measure)
berek.onPause(() => {
  paused = true
  clearTimeout(timer)
})
berek.onResume(() => {
  paused = false
  if (!snake?.over) schedule()
})
showStart()
