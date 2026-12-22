import { connect } from 'sdk'
import { plan, retry, sfx, shuffle } from 'kit'
import { HOUSES, drawScene } from './scene.js'

const SKILL = 'math.addition'
const LANTERNS = 10
const MAX_TRIES = 3 // of one question in a round

const TEXT = {
  en: {
    title: 'Lantern night', go: 'Light them!', help: 'Show', next: 'Got it', again: 'Next house', done: 'The lanterns are shining!',
    house: 'One more house has light.', full: 'The whole town is shining!',
  },
  pl: {
    title: 'Noc lampionów', go: 'Zapalaj!', help: 'Pokaż', next: 'Już wiem', again: 'Następny domek', done: 'Lampiony świecą!',
    house: 'Kolejny domek ma światło.', full: 'Całe miasteczko świeci!',
  },
}

// Small sums first, then doubles and sums with ten, and last the ones that go past ten.
const level = ([a, b]) => (a + b <= 5 ? 0 : a + b <= 10 ? 1 : a === b || b === 10 ? 2 : 3)
const PAIRS = Array.from({ length: 10 }, (_, i) => Array.from({ length: 10 - i }, (_, j) => [i + 1, i + 1 + j])).flat()
const ITEMS = PAIRS.sort((x, y) => level(x) - level(y) || x[0] + x[1] - y[0] - y[1]).map(([a, b]) => `${a}plus${b}`)

const $ = id => document.getElementById(id)
const wait = milliseconds => new Promise(done => setTimeout(done, milliseconds))

const berek = await connect()
const text = TEXT[berek.language]
document.documentElement.lang = berek.language
const progress = { houses: Number.isInteger(berek.saved?.houses) ? berek.saved.houses : 0 }
let round = null

function show(name) {
  for (const id of ['start', 'play', 'end']) $(id).hidden = id !== name
}

function showStart() {
  show('start')
  drawScene($('scene'), Array(LANTERNS).fill(''), progress.houses)
}

async function startRound() {
  sfx.tap()
  const status = await berek.items(SKILL)
  berek.startRound()
  round = {
    queue: plan(ITEMS, status, { size: LANTERNS }),
    index: 0,
    lanterns: Array(LANTERNS).fill(''),
    used: 0, // lanterns that have had their question
    dark: new Map(), // missed question -> its lanterns without light
    returning: new Set(), // questions that retry() added to the queue
    tries: new Map(),
  }
  show('play')
  ask()
}

/** Four numbers close to the answer, because far ones could be ruled out without adding. */
function options(sum) {
  const near = shuffle([-3, -2, -1, 1, 2, 3].map(step => sum + step).filter(number => number > 0 && number <= 20))
  return shuffle([sum, ...near.slice(0, 3)])
}

function ask() {
  const item = round.queue[round.index]
  const numbers = shuffle(item.split('plus').map(Number))
  const sum = numbers[0] + numbers[1]
  round.current = { item, numbers, sum, helped: false, open: true }
  drawScene($('scene'), round.lanterns, progress.houses)
  $('question').textContent = `${numbers[0]} + ${numbers[1]} = ?`
  $('frames').hidden = $('next').hidden = true
  $('help').hidden = $('options').hidden = false
  $('options').replaceChildren(...options(sum).map(number => {
    const button = Object.assign(document.createElement('button'), { textContent: number })
    button.onclick = () => answer(number, button)
    return button
  }))
}

/** Two frames of ten: the first number fills them, and the second goes on from there. */
function showFrames() {
  const { numbers: [first], sum } = round.current
  $('frames').innerHTML = [0, 10].filter(start => start < sum).map(start => `<div>${
    Array.from({ length: 10 }, (_, i) => `<i class="${start + i < first ? 'first' : start + i < sum ? 'second' : ''}"></i>`).join('')}</div>`).join('')
  $('frames').hidden = false
}

async function answer(number, button) {
  const { item, numbers, sum, helped, open } = round.current
  if (!open) return
  round.current.open = false
  const correct = number === sum
  round.tries.set(item, (round.tries.get(item) ?? 0) + 1)
  berek.answer({
    skill: SKILL, item, correct, choices: 4, task: 'pick',
    ...(!correct && { given: String(number) }),
    // Counting the dots is a good way to work it out, but it does not show that the child knows it.
    ...(correct && helped && { counts: false }),
  })

  // Every planned question has its own lantern. One that came back lights the lantern it left dark.
  const dark = round.dark.get(item) ?? []
  const lantern = round.returning.delete(item) ? dark[0] : round.used++
  round.lanterns[lantern] = correct ? 'on' : 'off'
  if (correct) {
    for (const other of dark) round.lanterns[other] = 'on'
    round.dark.delete(item)
  } else {
    round.dark.set(item, [...new Set([...dark, lantern])])
    const { length } = round.queue
    if (round.tries.get(item) < MAX_TRIES) retry(round.queue, round.index)
    if (round.queue.length > length) round.returning.add(item)
  }

  drawScene($('scene'), round.lanterns, progress.houses, lantern)
  $('question').textContent = `${numbers[0]} + ${numbers[1]} = ${sum}`
  $('help').hidden = true
  if (correct) {
    sfx.right()
    button.className = 'right'
    await wait(1000)
    next()
  } else {
    sfx.wrong()
    showFrames()
    $('options').hidden = true
    $('next').hidden = false
  }
}

function next() {
  round.index++
  if (round.index < round.queue.length) return ask()
  berek.endRound()
  progress.houses++
  berek.save(progress)
  drawScene($('scene'), round.lanterns, progress.houses)
  round = null
  sfx.win()
  $('result').textContent = progress.houses < HOUSES ? text.house : text.full
  show('end')
}

$('start').querySelector('h1').textContent = text.title
$('end').querySelector('h1').textContent = text.done
for (const id of ['go', 'help', 'next', 'again']) $(id).textContent = text[id]
$('go').onclick = startRound
$('again').onclick = () => { sfx.tap(); showStart() }
$('next').onclick = () => { sfx.tap(); next() }
$('help').onclick = () => {
  sfx.tap()
  round.current.helped = true
  showFrames()
  $('help').hidden = true
}
berek.onPause(() => document.body.classList.add('stopped'))
berek.onResume(() => document.body.classList.remove('stopped'))
showStart()
