// Find the pairs. No words, so it works in every language.
import { connect } from 'sdk'
import { sfx, shuffle } from 'kit'
import { PICTURES } from './pictures.js'

const DECKS = [6, 10, 15] // pairs
const $ = id => document.getElementById(id)
const berek = await connect()
/** The fewest turns for each deck. */
const best = { ...(berek.saved?.best ?? {}) }
let game

function show(name) {
  for (const id of ['start', 'table', 'end']) $(id).hidden = id !== name
}

function showStart() {
  game = undefined
  show('start')
  $('start').replaceChildren(...DECKS.map(pairs => {
    const button = document.createElement('button')
    const columns = Math.ceil(Math.sqrt(pairs * 2))
    button.dataset.pairs = pairs
    button.ariaLabel = `${pairs * 2}`
    button.innerHTML = `<span class="deck" style="grid-template-columns:repeat(${columns},auto)">${'<i></i>'.repeat(pairs * 2)}</span><span class="best">${best[pairs] ? `★ ${best[pairs]}` : ''}</span>`
    button.onclick = () => deal(pairs)
    return button
  }))
}

/** The largest square cards that fit, whatever the shape of the screen. */
function layout() {
  if (!game) return
  const count = game.cards.length
  const low = innerHeight <= 480
  const width = innerWidth - (low ? 100 : 28)
  const height = innerHeight - (low ? 28 : 86)
  let columns = 1
  let size = 0
  for (let c = 2; c <= count; c++) {
    const fits = Math.min((width - 8 * (c - 1)) / c, (height - 8 * (Math.ceil(count / c) - 1)) / Math.ceil(count / c), 150)
    if (fits > size) [columns, size] = [c, fits]
  }
  $('table').style.cssText = `--columns:${columns};--size:${Math.floor(size)}px;--gap:8px`
}

function deal(pairs) {
  sfx.tap()
  const cards = shuffle(shuffle(Object.keys(PICTURES)).slice(0, pairs).flatMap(name => [name, name]))
  game = { pairs, cards, open: [], found: 0, turns: 0 }
  berek.startRound()
  show('table')
  layout()
  $('table').replaceChildren(...cards.map((name, place) => {
    const card = document.createElement('button')
    card.className = 'card'
    card.ariaLabel = `${place + 1}`
    // The picture is added only when the card is open, so it cannot be seen through.
    card.innerHTML = '<span><i class="back"></i><i class="front"></i></span>'
    card.onclick = () => turn(card, name)
    return card
  }))
}

function close(cards) {
  for (const { card } of cards) card.classList.remove('open')
}

function turn(card, name) {
  if (card.classList.contains('open')) return
  // A child does not have to wait: the next tap closes a wrong pair.
  if (game.open.length === 2) {
    close(game.open)
    game.open = []
  }
  card.querySelector('.front').innerHTML = PICTURES[name]
  card.classList.add('open')
  game.open.push({ card, name })
  if (game.open.length < 2) return sfx.tap()
  game.turns++
  const pair = game.open
  if (pair[0].name === pair[1].name) {
    game.open = []
    game.found++
    for (const { card } of pair) card.classList.add('found')
    sfx.right()
    if (game.found === game.pairs) setTimeout(finish, 900)
    return
  }
  sfx.tap()
  setTimeout(() => {
    if (game?.open !== pair) return
    close(pair)
    game.open = []
  }, 1400)
}

function finish() {
  if (!game) return
  const { pairs, turns, cards } = game
  best[pairs] = Math.min(best[pairs] ?? Infinity, turns)
  berek.save({ best })
  berek.endRound()
  sfx.win()
  $('prize').innerHTML = [...new Set(cards)].map((name, i) => PICTURES[name].replace('<svg', `<svg style="animation-delay:${i * 0.06}s"`)).join('')
  show('end')
}

$('again').onclick = () => { sfx.tap(); showStart() }
addEventListener('resize', layout)
showStart()
