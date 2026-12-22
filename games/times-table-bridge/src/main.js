import { connect } from 'sdk'
import { plan, retry, sfx } from 'kit'
import { ANIMALS, portrait } from './animals.js'
import { createScene } from './scene.js'

const SKILL = 'math.multiplication'
const PARTS = 10
const MAX_TRIES = 3 // of one question in a round

const TEXT = {
  en: {
    title: 'Times table bridge', go: 'Build!', next: 'Got it', again: 'Next animal', help: 'Dots', ok: 'Done', erase: 'Erase',
    done: 'Across!', friend: 'A new friend has crossed the river.', back: 'Your friend is across again!',
    planks: count => `Planks right the first time: ${count} of ${PARTS}.`, practise: 'Worth another look:',
  },
  pl: {
    title: 'Most z tabliczki mnożenia', go: 'Buduj!', next: 'Już wiem', again: 'Następny zwierzak', help: 'Kropki', ok: 'Gotowe', erase: 'Usuń',
    done: 'Udało się!', friend: 'Masz nowego przyjaciela za rzeką.', back: 'Twój przyjaciel znów jest po drugiej stronie!',
    planks: count => `Dobrze za pierwszym razem: ${count} z ${PARTS}.`, practise: 'Warto powtórzyć:',
  },
}

// Tables in the order children usually learn them. A question is as easy as its easier number.
const ORDER = [2, 10, 5, 3, 4, 9, 6, 8, 7]
const ITEMS = ORDER.flatMap((a, i) => ORDER.slice(i).map(b => (a < b ? `${a}x${b}` : `${b}x${a}`)))

const $ = id => document.getElementById(id)
const wait = milliseconds => new Promise(done => setTimeout(done, milliseconds))

const berek = await connect()
const text = TEXT[berek.language]
document.documentElement.lang = berek.language
const progress = { crossed: Number.isInteger(berek.saved?.crossed) ? berek.saved.crossed : 0 }
const scene = createScene($('scene'))
let round = null

function show(name) {
  for (const id of ['start', 'play', 'end']) $(id).hidden = id !== name
}

function showStart() {
  show('start')
  $('friends').innerHTML = Array.from({ length: ANIMALS }, (_, i) => `<span class="${i < progress.crossed ? '' : 'later'}">${portrait(i)}</span>`).join('')
  scene.draw(Array(PARTS).fill(''), progress.crossed)
  scene.stand(0, PARTS)
}

async function startRound() {
  sfx.tap()
  const status = await berek.items(SKILL)
  berek.startRound()
  round = {
    queue: plan(ITEMS, status, { size: PARTS }),
    index: 0,
    planks: Array(PARTS).fill(''),
    laid: 0, // parts of the bridge that have had their first question
    repairs: new Map(), // missed question -> parts with a rope
    returning: new Set(), // questions that retry() added to the queue
    tries: new Map(),
    missed: new Set(),
  }
  show('play')
  ask()
}

function ask() {
  const item = round.queue[round.index]
  const factors = item.split('x').map(Number)
  if (Math.random() < 0.5) factors.reverse()
  round.current = { item, factors, product: factors[0] * factors[1], typed: '', helped: false, open: true }
  scene.draw(round.planks, progress.crossed)
  $('task').textContent = factors.join(' × ')
  $('answer').className = ''
  $('answer').textContent = ''
  $('help').hidden = true
  $('next').hidden = true
  $('keys').hidden = false
}

/** Rows of dots, in groups of five so they are quick to count. With sums it also shows the way to the answer. */
function dots([rows, columns], sums) {
  const x = i => 14 + i * 22 + (i >= 5 ? 9 : 0)
  const y = i => 14 + i * 22 + (i >= 5 ? 9 : 0)
  let inner = ''
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++)
      inner += `<circle cx="${x(column)}" cy="${y(row)}" r="8.500" fill="${(row < 5) === (column < 5) ? '#d9683c' : '#2f8f9d'}"/>`
    if (sums) inner += `<text x="${x(columns) + 26}" y="${y(row) + 7}" text-anchor="end" font-size="20" font-family="Baloo" font-weight="700" fill="${row === rows - 1 ? '#c0461d' : '#23364a'}">${(row + 1) * columns}</text>`
  }
  const width = x(columns) + (sums ? 32 : -6)
  const height = y(rows) - 6
  return `<svg viewBox="0 0 ${width} ${height}" style="--ratio:${width / height}" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`
}

function type(key) {
  const current = round?.current
  if (!current?.open) return
  if (key === 'ok') return current.typed ? check() : undefined
  if (key === 'help') {
    current.helped = true
    $('help').innerHTML = dots(current.factors, false)
    $('help').hidden = false
  } else if (key === 'erase') current.typed = current.typed.slice(0, -1)
  else if (current.typed.length < 3) current.typed = current.typed === '0' ? key : current.typed + key
  $('answer').textContent = current.typed
  sfx.tap()
}

async function check() {
  const { item, product, typed, helped } = round.current
  const correct = Number(typed) === product
  round.current.open = false
  const repeated = round.tries.has(item)
  round.tries.set(item, (round.tries.get(item) ?? 0) + 1)
  berek.answer({
    skill: SKILL, item, correct, choices: 0, task: 'type',
    ...(!correct && { given: typed }),
    // Counting dots is a good way to work it out, but it does not show that the child knows it.
    ...(correct && helped && { counts: false }),
  })

  // Every planned question adds the next part. One that came back repairs its rope.
  const ropes = round.repairs.get(item) ?? []
  const part = round.returning.delete(item) ? ropes[0] : round.laid++
  round.planks[part] = correct ? 'wood' : 'rope'
  if (correct) {
    for (const rope of ropes) round.planks[rope] = 'wood'
    round.repairs.delete(item)
  } else {
    round.repairs.set(item, [...new Set([...ropes, part])])
    round.missed.add(item)
    const length = round.queue.length
    if (round.tries.get(item) < MAX_TRIES) retry(round.queue, round.index)
    if (round.queue.length > length) round.returning.add(item)
  }

  scene.draw(round.planks, progress.crossed, correct ? part : -1)
  scene.stand(round.laid, PARTS)
  if (correct) {
    sfx.right()
    $('answer').className = 'right'
    await wait(repeated ? 1100 : 900)
    next()
  } else {
    sfx.wrong()
    $('answer').className = 'shown'
    $('answer').textContent = product
    $('help').innerHTML = dots(round.current.factors, true)
    $('help').hidden = false
    $('keys').hidden = true
    $('next').hidden = false
  }
}

function next() {
  round.index++
  if (round.index < round.queue.length) ask()
  else finish()
}

function finish() {
  berek.endRound()
  const isNew = progress.crossed < ANIMALS
  const first = PARTS - round.missed.size
  scene.cross()
  scene.cheer()
  sfx.win()
  show('end')
  $('result').textContent = `${isNew ? text.friend : text.back} ${text.planks(first)}`
  $('practise').replaceChildren(...(round.missed.size ? [text.practise] : []), ...[...round.missed].map(item => {
    const [a, b] = item.split('x')
    return Object.assign(document.createElement('span'), { textContent: `${a} × ${b} = ${a * b}` })
  }))
  progress.crossed++
  berek.save(progress)
  round = null
}

$('start').querySelector('h1').textContent = text.title
$('end').querySelector('h1').textContent = text.done
$('go').textContent = text.go
$('next').textContent = text.next
$('again').textContent = text.again
$('go').onclick = startRound
$('again').onclick = () => { sfx.tap(); showStart() }
$('next').onclick = () => { sfx.tap(); next() }

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'erase', '0', 'ok', 'help']
for (const key of KEYS) {
  const label = { erase: '⌫', ok: '✓', help: text.help }[key] ?? key
  const button = Object.assign(document.createElement('button'), { textContent: label, onclick: () => type(key) })
  if (key === 'help') button.style.gridColumn = '1 / -1'
  button.className = { help: 'hint' }[key] ?? key
  if (key === 'erase' || key === 'ok') button.ariaLabel = text[key]
  $('keys').append(button)
}
addEventListener('keydown', event => {
  if (/^\d$/.test(event.key)) type(event.key)
  if (event.key === 'Backspace') type('erase')
  if (event.key === 'Enter' && document.activeElement?.tagName !== 'BUTTON') (round?.current?.open ? type('ok') : undefined)
})

berek.onPause(() => document.body.classList.add('stopped'))
berek.onResume(() => document.body.classList.remove('stopped'))
showStart()
