import { connect } from 'sdk'
import { plan, retry, sfx, shuffle } from 'kit'
import { picture, WORDS } from './words.js'
import { drawScene } from './scene.js'

const SIZE = 8
const MAX_TRIES = 3 // of one question in a round

const TEXT = {
  en: { title: 'Word balloons', go: 'Start', look: 'Remember this word', question: 'Which word is it?', next: 'Got it', again: 'Fly again', done: 'Up, up and away!', flights: count => `Flights: ${count}` },
  pl: { title: 'Słowa na balonach', go: 'Start', look: 'Zapamiętaj to słowo', question: 'Które to słowo?', next: 'Już wiem', again: 'Jeszcze raz', done: 'Lecimy!', flights: count => `Loty: ${count}` },
}
const ITEMS = Object.keys(WORDS)
const skillOf = word => `english.${WORDS[word]}`

const $ = id => document.getElementById(id)
const wait = milliseconds => new Promise(done => setTimeout(done, milliseconds))
const berek = await connect()
const text = TEXT[berek.language]
document.documentElement.lang = berek.language
let round = null

function show(name) {
  for (const id of ['start', 'play', 'end']) $(id).hidden = id !== name
}

const progress = { flights: Number.isInteger(berek.saved?.flights) ? berek.saved.flights : 0 }

async function startRound() {
  sfx.tap()
  const status = Object.assign({}, ...(await Promise.all([...new Set(ITEMS.map(skillOf))].map(skill => berek.items(skill)))))
  berek.startRound()
  round = { queue: plan(ITEMS, status, { size: SIZE, maxUnfinished: 4 }), index: 0, right: 0, tries: new Map(), shown: new Set(Object.keys(status)) }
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

/** A new item is shown first, and asked about two questions later. */
function introduce(item) {
  round.shown.add(item)
  round.queue.splice(Math.min(round.index + 3, round.queue.length), 0, item)
  drawQuestion(item, true)
  $('options').hidden = true
  $('next').hidden = false
}

function drawQuestion(item, withWord) {
  $('picture').innerHTML = picture(item)
  $('word').textContent = withWord ? item : ''
  $('hint').textContent = withWord ? text.look : text.question
  drawScene($('scene'), round.right)
}

function ask() {
  const item = round.queue[round.index]
  round.current = { item, open: true }
  if (!round.shown.has(item)) return introduce(item)
  drawQuestion(item, false)
  $('options').hidden = false
  $('next').hidden = true
  // Words of the same kind, so that the picture alone does not give the answer away.
  const others = shuffle(ITEMS.filter(word => word !== item && WORDS[word] === WORDS[item])).slice(0, 3)
  showOptions([item, ...others], String, answer)
}

async function answer(given, button) {
  const { item, open } = round.current
  if (!open) return
  round.current.open = false
  const correct = given === item
  round.tries.set(item, (round.tries.get(item) ?? 0) + 1)
  berek.answer({ skill: skillOf(item), item, correct, choices: 4, task: 'read', ...(!correct && { given }) })
  $('options').querySelector(`[data-option="${item}"]`).className = 'right'
  if (correct) {
    round.right++
    drawScene($('scene'), round.right, 'fresh')
    sfx.right()
    await wait(1100)
    return next()
  }
  button.className = 'wrong'
  sfx.wrong()
  if (round.tries.get(item) < MAX_TRIES) retry(round.queue, round.index)
  $('next').hidden = false
}

function next() {
  round.index++
  if (round.index < round.queue.length) return ask()
  berek.endRound()
  progress.flights++
  berek.save(progress)
  drawScene($('scene'), round.right, 'flying')
  round = null
  sfx.win()
  $('result').textContent = text.flights(progress.flights)
  show('end')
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
drawScene($('scene'), 5)
show('start')
