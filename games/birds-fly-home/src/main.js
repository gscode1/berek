import { connect } from 'sdk'
import { plan, retry, sfx, shuffle } from 'kit'
import { bird, drawScene } from './scene.js'

const SKILL = 'math.subtraction'
const SIZE = 10
const MAX_TRIES = 3 // of one question in a round

const TEXT = {
  en: { title: 'Birds fly home', go: 'Start', help: 'Show the birds', next: 'Got it', again: 'Next flock', done: 'All birds are home!', flocks: count => `Flocks at home: ${count}` },
  pl: { title: 'Ptaki lecą do domu', go: 'Start', help: 'Pokaż ptaki', next: 'Już wiem', again: 'Następne stado', done: 'Wszystkie ptaki są w domu!', flocks: count => `Stada w domu: ${count}` },
}

// Within five and ten first, then the ones that go below ten.
const level = ([a, b]) => (a <= 5 ? 0 : a <= 10 ? (b <= 2 ? 1 : 2) : 3)
const PAIRS = []
for (let a = 2; a <= 18; a++) for (let b = Math.max(1, a - 9); b < Math.min(a, 10); b++) PAIRS.push([a, b])
const ITEMS = PAIRS.sort((x, y) => level(x) - level(y) || x[0] - y[0] || x[1] - y[1]).map(([a, b]) => `${a}minus${b}`)

const $ = id => document.getElementById(id)
const wait = milliseconds => new Promise(done => setTimeout(done, milliseconds))
const berek = await connect()
const text = TEXT[berek.language]
document.documentElement.lang = berek.language
let round = null

function show(name) {
  for (const id of ['start', 'play', 'end']) $(id).hidden = id !== name
}

const progress = { flocks: Number.isInteger(berek.saved?.flocks) ? berek.saved.flocks : 0 }

async function startRound() {
  sfx.tap()
  const status = await berek.items(SKILL)
  berek.startRound()
  round = { queue: plan(ITEMS, status, { size: SIZE }), index: 0, home: 0, tries: new Map() }
  show('play')
  ask()
}

function showOptions(options, label, choose) {
  $('options').replaceChildren(...shuffle(options).map(option => {
    const button = Object.assign(document.createElement('button'), { textContent: label(option) })
    button.dataset.option = option
    button.onclick = () => choose(option, button)
    return button
  }))
}

function ask() {
  const item = round.queue[round.index]
  const [a, b] = item.split('minus').map(Number)
  round.current = { item, a, b, helped: false, open: true }
  drawScene($('scene'), round.home, { waiting: true })
  $('question').textContent = `${a} − ${b} = ?`
  $('birds').hidden = $('next').hidden = true
  $('help').hidden = $('options').hidden = false
  // Close numbers, because far ones could be ruled out without counting.
  const near = shuffle([-2, -1, 1, 2, 3].map(step => a - b + step).filter(number => number >= 0))
  showOptions([a - b, ...near.slice(0, 3)], String, answer)
}

/** All birds in rows of ten, and the ones that leave are crossed out. */
function showBirds() {
  const { a, b } = round.current
  $('birds').innerHTML = Array.from({ length: a }, (_, i) => `<i class="${i < a - b ? '' : 'gone'}">${bird(i)}</i>`).join('')
  $('birds').hidden = false
  $('help').hidden = true
}

async function answer(number, button) {
  const { item, a, b, helped, open } = round.current
  if (!open) return
  round.current.open = false
  const correct = number === a - b
  round.tries.set(item, (round.tries.get(item) ?? 0) + 1)
  berek.answer({
    skill: SKILL, item, correct, choices: 4, task: 'pick',
    ...(!correct && { given: String(number) }),
    // Counting the birds is a good way to work it out, but it does not show that the child knows it.
    ...(correct && helped && { counts: false }),
  })
  $('question').textContent = `${a} − ${b} = ${a - b}`
  if (correct) {
    round.home++
    drawScene($('scene'), round.home, { fresh: true })
    $('help').hidden = true
    sfx.right()
    button.className = 'right'
    await wait(1100)
    return next()
  }
  sfx.wrong()
  if (round.tries.get(item) < MAX_TRIES) retry(round.queue, round.index)
  showBirds()
  $('options').hidden = true
  $('next').hidden = false
}

function next() {
  round.index++
  if (round.index < round.queue.length) return ask()
  berek.endRound()
  progress.flocks++
  berek.save(progress)
  round = null
  sfx.win()
  $('result').textContent = text.flocks(progress.flocks)
  show('end')
}

$('help').textContent = text.help
$('help').onclick = () => {
  sfx.tap()
  round.current.helped = true
  showBirds()
}
$('start').querySelector('h1').textContent = text.title
$('end').querySelector('h1').textContent = text.done
$('go').textContent = text.go
$('next').textContent = text.next
$('again').textContent = text.again
$('go').onclick = $('again').onclick = startRound
$('next').onclick = () => { sfx.tap(); next() }
berek.onPause(() => document.body.classList.add('stopped'))
berek.onResume(() => document.body.classList.remove('stopped'))
drawScene($('scene'), 0, { waiting: true })
show('start')
