import { connect } from 'sdk'
import { plan, retry, sfx, shuffle } from 'kit'
import { drawScene } from './scene.js'

const SKILL = 'math.clock'
const SIZE = 8
const MAX_TRIES = 3 // of one question in a round

const TEXT = {
  en: { title: 'Station clock', go: 'All aboard!', question: 'What time is it?', next: 'Got it', again: 'Next train', done: 'The train is leaving!', trains: count => `Trains sent off: ${count}` },
  pl: { title: 'Zegar na stacji', go: 'Wsiadamy!', question: 'Która jest godzina?', next: 'Już wiem', again: 'Następny pociąg', done: 'Pociąg odjeżdża!', trains: count => `Wysłane pociągi: ${count}` },
}

const HOURS = Array.from({ length: 12 }, (_, i) => i + 1)
const MINUTES = ['00', '30', '15', '45'] // in the order children learn them
const ITEMS = MINUTES.flatMap(minutes => HOURS.map(hour => `${hour}.${minutes}`))
const label = item => item.replace('.', ':')

const $ = id => document.getElementById(id)
const wait = milliseconds => new Promise(done => setTimeout(done, milliseconds))
const berek = await connect()
const text = TEXT[berek.language]
document.documentElement.lang = berek.language
let round = null

function show(name) {
  for (const id of ['start', 'play', 'end']) $(id).hidden = id !== name
}

const progress = { trains: Number.isInteger(berek.saved?.trains) ? berek.saved.trains : 0 }

/** Times a child gets by mixing up the hands, taking the hour before or after, or the other half. */
function options(item) {
  const [hour, minutes] = item.split('.')
  const h = Number(hour)
  const swapped = `${Number(minutes) / 5 || 12}.${{ 3: '15', 6: '30', 9: '45' }[h] ?? '00'}`
  const wrong = [swapped, `${(h % 12) + 1}.${minutes}`, `${((h + 10) % 12) + 1}.${minutes}`, `${h}.${{ '00': '30', 30: '00', 15: '45', 45: '15' }[minutes]}`]
  const [first, ...rest] = [...new Set(wrong)].filter(other => other !== item)
  return [item, first, ...shuffle(rest).slice(0, 2)]
}

async function startRound() {
  sfx.tap()
  const status = await berek.items(SKILL)
  berek.startRound()
  round = { queue: plan(ITEMS, status, { size: SIZE }), index: 0, carriages: 0, tries: new Map() }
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
  round.current = { item, open: true }
  drawScene($('scene'), { time: item, carriages: round.carriages })
  $('question').textContent = text.question
  $('next').hidden = true
  showOptions(options(item), label, answer)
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
    round.carriages++
    drawScene($('scene'), { time: item, carriages: round.carriages, fresh: true })
    sfx.right()
    await wait(1200)
    return next()
  }
  button.className = 'wrong'
  sfx.wrong()
  if (round.tries.get(item) < MAX_TRIES) retry(round.queue, round.index)
  drawScene($('scene'), { time: item, carriages: round.carriages, explain: true })
  $('next').hidden = false
}

function next() {
  round.index++
  if (round.index < round.queue.length) return ask()
  berek.endRound()
  progress.trains++
  berek.save(progress)
  drawScene($('scene'), { time: round.current.item, carriages: round.carriages, leaving: true })
  round = null
  sfx.win()
  $('result').textContent = text.trains(progress.trains)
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
drawScene($('scene'), { time: '10.10', carriages: 3 })
show('start')
