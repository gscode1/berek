import { connect } from 'sdk'
import { plan, retry, sfx, shuffle } from 'kit'
import { COUNTRIES } from './countries.js'
import { drawScene } from './scene.js'

const SKILL = 'geography.capitals-of-europe'
const SIZE = 8
const MAX_TRIES = 3 // of one question in a round

const TEXT = {
  en: { title: 'Air mail', go: 'Take off', look: 'Remember this capital', question: 'The letter goes to the capital of', next: 'Got it', again: 'Next flight', done: 'All letters delivered!', stamps: (count, all) => `Stamps: ${count} of ${all}` },
  pl: { title: 'Poczta lotnicza', go: 'Startujemy', look: 'Zapamiętaj tę stolicę', question: 'List leci do stolicy kraju', next: 'Już wiem', again: 'Następny lot', done: 'Wszystkie listy dostarczone!', stamps: (count, all) => `Znaczki: ${count} z ${all}` },
}
const ITEMS = Object.keys(COUNTRIES) // best known first

const $ = id => document.getElementById(id)
const wait = milliseconds => new Promise(done => setTimeout(done, milliseconds))
const berek = await connect()
const text = TEXT[berek.language]
document.documentElement.lang = berek.language
let round = null

function show(name) {
  for (const id of ['start', 'play', 'end']) $(id).hidden = id !== name
}

const stamps = new Set(Array.isArray(berek.saved?.stamps) ? berek.saved.stamps.filter(item => COUNTRIES[item]) : [])
const country = item => COUNTRIES[item][berek.language][0]
const city = item => COUNTRIES[item][berek.language][1]

async function startRound() {
  sfx.tap()
  const status = await berek.items(SKILL)
  berek.startRound()
  round = { queue: plan(ITEMS, status, { size: SIZE, maxUnfinished: 4 }), index: 0, tries: new Map(), shown: new Set(Object.keys(status)) }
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

function drawQuestion(item, withCity) {
  $('country').textContent = country(item)
  $('city').textContent = withCity ? city(item) : ''
  $('hint').textContent = withCity ? text.look : text.question
  drawScene($('scene'), [...stamps].map(city))
}

function ask() {
  const item = round.queue[round.index]
  round.current = { item, open: true }
  if (!round.shown.has(item)) return introduce(item)
  drawQuestion(item, false)
  $('options').hidden = false
  $('next').hidden = true
  // Capitals from the same part of Europe are easier to mix up, and more interesting.
  const others = shuffle(ITEMS.filter(other => other !== item && COUNTRIES[other].part === COUNTRIES[item].part)).slice(0, 3)
  showOptions([item, ...others], city, answer)
}

async function answer(given, button) {
  const { item, open } = round.current
  if (!open) return
  round.current.open = false
  const correct = given === item
  round.tries.set(item, (round.tries.get(item) ?? 0) + 1)
  berek.answer({ skill: SKILL, item, correct, choices: 4, task: 'pick', ...(!correct && { given }) })
  $('options').querySelector(`[data-option="${item}"]`).className = 'right'
  if (correct) {
    stamps.delete(item) // the newest stamp is always the last one
    stamps.add(item)
    drawScene($('scene'), [...stamps].map(city), true)
    sfx.right()
    await wait(1300)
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
  berek.save({ stamps: [...stamps] })
  round = null
  sfx.win()
  $('result').textContent = text.stamps(stamps.size, ITEMS.length)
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
drawScene($('scene'), [...stamps].map(city))
show('start')
