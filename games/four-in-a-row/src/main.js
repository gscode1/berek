// Four in a row, against the computer on two levels, or for two at one device. No words.
import { connect } from 'sdk'
import { sfx, tone } from 'kit'
import { best, COLUMNS, free, ROWS, winner } from './rules.js'

// The stones differ in their sign as well as in their colour.
const STONES = {
  1: '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="19" fill="#d9483b"/><path d="M20 8l3.6 8 8.4 1-6.2 5.8 1.7 8.4L20 27l-7.5 4.2 1.7-8.4L8 17l8.4-1z" fill="#ffe3dc"/></svg>',
  2: '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="19" fill="#f2c02e"/><circle cx="20" cy="20" r="9" fill="none" stroke="#7a5a05" stroke-width="5"/></svg>',
}
const PERSON = '<svg viewBox="0 0 40 40"><circle cx="20" cy="13" r="9" fill="#4a3520"/><path d="M4 39q2-16 16-16t16 16z" fill="#4a3520"/></svg>'
const robot = level => `<svg viewBox="0 0 40 40"><path d="M20 2v8" stroke="#4a3520" stroke-width="3"/><circle cx="20" cy="4" r="3.5" fill="#4a3520"/><rect x="5" y="10" width="30" height="27" rx="7" fill="#4a3520"/><circle cx="14" cy="21" r="4" fill="#fff"/><circle cx="26" cy="21" r="4" fill="#fff"/>${
  Array.from({ length: level }, (_, i) => `<rect x="${20 - level * 4 + i * 8}" y="29" width="6" height="4" fill="#ffcf4a"/>`).join('')}</svg>`
const MODES = [{ id: 'easy', level: 1 }, { id: 'hard', level: 3 }, { id: 'two' }]

const $ = id => document.getElementById(id)
const berek = await connect()
const wins = { ...(berek.saved?.wins ?? {}) }
let game
let paused = false

function showStart() {
  $('start').hidden = false
  $('game').hidden = true
  $('start').replaceChildren(...MODES.map(mode => {
    const button = document.createElement('button')
    button.id = mode.id
    button.ariaLabel = mode.id
    button.innerHTML = `${PERSON}${mode.level ? robot(mode.level) : PERSON}<span class="wins">${wins[mode.id] ? `★ ${wins[mode.id]}` : ''}</span>`
    button.onclick = () => { sfx.tap(); begin(mode) }
    return button
  }))
}

function begin(mode) {
  // Who loses or is second begins the next game.
  game = { mode, cells: Array(COLUMNS * ROWS).fill(0), player: game?.mode === mode ? game.next : 1, over: false }
  game.next = 3 - game.player
  berek.startRound()
  $('start').hidden = true
  $('game').hidden = false
  $('again').hidden = true
  paint()
  think()
}

function paint(last, line = []) {
  $('turn').innerHTML = [1, 2].map(player => STONES[player].replace('<svg', `<svg class="${!game.over && game.player === player ? 'now' : ''}"`)).join('')
  $('board').replaceChildren(...Array.from({ length: COLUMNS }, (_, column) => {
    const button = document.createElement('button')
    button.ariaLabel = `${column + 1}`
    button.disabled = game.over
    button.innerHTML = Array.from({ length: ROWS }, (_, row) => {
      const cell = row * COLUMNS + column
      return `<i class="${cell === last ? 'new' : ''} ${line.includes(cell) ? 'won' : ''}" style="--fall:${row + 1}">${STONES[game.cells[cell]] ?? ''}</i>`
    }).join('')
    button.onclick = () => (game.player === 1 || !game.mode.level) && drop(column)
    return button
  }))
}

function drop(column) {
  const cell = free(game.cells, column)
  if (game.over || cell < 0) return
  game.cells[cell] = game.player
  tone(game.player === 1 ? 330 : 262, { length: 0.12 })
  const line = winner(game.cells)
  const full = game.cells.every(Boolean)
  if (line || full) return finish(cell, line)
  game.player = 3 - game.player
  paint(cell)
  think()
}

function think() {
  if (!game.mode.level || game.player !== 2) return
  const { cells } = game
  setTimeout(() => {
    if (paused || game.over || game.cells !== cells || game.player !== 2) return
    drop(best(cells, 2, game.mode.level))
  }, 700)
}

function finish(cell, line) {
  const won = line && (game.player === 1 || !game.mode.level)
  game.over = true
  if (line && game.mode.level && game.player === 1) {
    wins[game.mode.id] = (wins[game.mode.id] ?? 0) + 1
    berek.save({ wins })
  }
  paint(cell, line ?? [])
  berek.endRound()
  setTimeout(won ? sfx.win : sfx.tap, 350)
  setTimeout(() => ($('again').hidden = false), 1200)
}

$('again').onclick = () => {
  sfx.tap()
  begin(game.mode)
}
berek.onPause(() => {
  paused = true
  document.body.classList.add('stopped')
})
berek.onResume(() => {
  paused = false
  document.body.classList.remove('stopped')
  if (game && !game.over) think()
})
showStart()
