// The race: questions, places, coins and movement. Nothing here draws the road.
import { plan, retry, shuffle, tone } from 'kit'
import { CHAR, head } from './characters.js'
import { $, calm, clamp, esc, pick } from './helpers.js'
import { berek, earn, player, savePlayer } from './player.js'
import { show, showEnd } from './screens.js'
import { sounds } from './sounds.js'
import { cardSpr } from './sprites.js'
import { FAR, HAZARDS, KINDS, dress, layout, props, turn } from './track.js'
import { cap, hush, say } from './voice.js'
import { WORDS, pic, svg } from './words.js'

const QUESTIONS = 10
const SKILLS = [...new Set(Object.values(WORDS).map(word => word.skill))]

export let mode = 'menu' // menu, shop, race or end
export let paused = false
export let round = null // the questions and answers of this race
export let race = null // everything that moves
export let speed = 0
export let distance = 0
export let storm = 0 // seconds of heavy snow left

export const setMode = next => (mode = next)

/** What the child already knows, for all words. */
export const wordStatus = async () => Object.assign({}, ...(await Promise.all(SKILLS.map(skill => berek.items(skill)))))

/** Three pictures: the right one and two of the same kind. Milk and water look alike, so they always meet. */
function choices(word) {
  const twin = { milk: 'water', water: 'milk' }[word]
  const others = shuffle(
    Object.keys(WORDS).filter(other => other !== word && other !== twin && WORDS[other].skill === WORDS[word].skill),
  )
  if (twin) others.unshift(twin)
  return shuffle([word, ...others.slice(0, 2)])
}

let starting = false
export async function startRace() {
  if (starting) return // a second tap
  starting = true
  const status = await wordStatus()
  starting = false
  round = {
    plan: plan(Object.keys(WORDS), status, { size: QUESTIONS, maxUnfinished: 6 }),
    i: 0,
    log: [],
    again: new Set(),
    got: 0,
    ...grid(),
  }
  race = freshRace()
  berek.startRound()
  show('race')
  faces()
  shown = placeOf()
  hud()
  Object.keys(WORDS).forEach(cardSpr) // loads the pictures before the first question
}

export function pause() {
  paused = true
  hush()
  savePlayer()
}

export function resume() {
  paused = false
  if (race?.gate) say(cap(race.gate.w) + '!')
}

export function steer(lane) {
  if (mode !== 'race' || paused) return
  race.lane = clamp(lane, -1, 1)
  race.touched = true
}

const freshRace = () => ({
  phase: 'count',
  t: 0,
  lane: 0,
  x: 0,
  vx: 0,
  lean: 0,
  gate: null,
  items: [],
  rivals: [
    ...round.ahead.map((id, i) => ({ id, l: i ? 1 : -1, x: i ? 1 : -1, z: 0.12, air: 0 })),
    ...round.behind.map((id, i) => ({ id, l: -1, x: -1, z: -0.75 - i * 0.1, air: 0 })),
  ],
  note: null,
  turbo: 0,
  spin: 0,
  slow: 0,
  drag: 0,
  puff: 0,
  boost: 0,
  chase: 0,
  air: 0,
  warn: false,
  face: 0,
  mood: 'joy',
  said: 0,
  beat: -1,
  parts: [],
  touched: false,
})
// ahead/behind: the rivals in front of and behind the child, nearest first.
// A right answer overtakes one rival, and after a wrong one a rival passes but stays close.
// The child is never last. Someone catches up after a long lead, so there is always a race.
const grid = () => {
  const o = shuffle(Object.keys(CHAR).filter(k => k !== player.char))
  return { ahead: o.slice(0, 2), behind: o.slice(2, 3), lead: 0 }
}
const placeOf = () => 1 + round.ahead.length
// At most one mistake can still win, 2 or 3 give second place at best, and more give third.
// front(): how many rivals certainly stay ahead.
const misses = () => round.log.filter(a => !a.ok).length
const front = () => {
  const m = misses()
  return m < 2 ? 0 : m < 4 ? 1 : 2
}
const WHO = Object.fromEntries(Object.entries(CHAR).map(([k, v]) => [k, v.who]))
function moveRivals(dt) {
  const racing = race.phase !== 'count' || race.t >= 3
  for (const v of race.rivals) {
    v.air = Math.max(0, v.air - dt)
    if (!racing) continue
    const a = round.ahead.indexOf(v.id),
      b = round.behind.indexOf(v.id),
      far = race.phase === 'gate' ? 2.2 : 1.5
    const goal =
      a >= 0 ? Math.max(0.95, far - race.chase) + a * 0.95 + (race.drag > 0 ? 0.4 : 0) : b === 0 ? -0.38 : -0.75 - b * 0.1
    v.z += clamp((goal - v.z) * 1.3, -1.5, 1.1) * dt
    const bad = l =>
      (Math.abs(v.z) < 0.8 && (l === race.lane || Math.abs(l - race.x) < 0.7)) ||
      race.items.some(i => HAZARDS[i.t] && !i.wide && Math.abs(i.l - l) < 0.6 && i.z > v.z - 0.4 && i.z < v.z + 2.6) ||
      race.rivals.some(o => o !== v && o.l === l && Math.abs(o.z - v.z) < 0.6)
    if (bad(v.l)) {
      const f = [-1, 0, 1].filter(l => !bad(l)).sort((p, q) => Math.abs(p - v.x) - Math.abs(q - v.x))
      if (f.length) v.l = f[0]
    }
    v.vx = (v.vx || 0) + ((v.l - v.x) * 42 - (v.vx || 0) * 13) * dt
    v.x += v.vx * dt
    if (
      v.air <= 0 &&
      race.items.some(
        i =>
          (HAZARDS[i.t] || i.t === 'ramp' || i.t === 'bigramp') &&
          (i.wide || Math.abs(i.l - v.x) < 0.6) &&
          i.z > v.z &&
          i.z < v.z + 0.5,
      )
    )
      v.air = AIR
  }
}
export const face = (ch, hat, gl) => svg('40 -20 220 220', head(ch, true, 'joy', hat, gl))
function faces() {
  $('order').innerHTML =
    `<div class="us" data-r="us">${face(player.char, player.hat, player.glasses)}</div>` +
    [...round.ahead, ...round.behind].map(k => `<div data-r="${k}">${face(k, CHAR[k].hat, '')}</div>`).join('')
}
let shown = 0
function hud() {
  const n = placeOf(),
    e = $('place')
  e.textContent = n + '. miejsce'
  e.classList.toggle('first', n === 1)
  if (n !== shown) {
    shown = n
    e.classList.remove('pop')
    void e.offsetWidth
    e.classList.add('pop')
  }
  ;[...round.ahead]
    .reverse()
    .concat('us', round.behind)
    .forEach((k, i) => {
      const d = $('order').querySelector(`[data-r="${k}"]`)
      if (d) d.style.transform = `translateY(${i * 46}px)`
    })
  $('coins').textContent = round.got
  $('bar').style.width = Math.min(100, (round.i / round.plan.length) * 100) + '%'
}
let toastT = 0
function toast(a, b, sec = 1.3) {
  const e = $('toast')
  e.innerHTML = esc(a) + (b ? `<small>${esc(b)}</small>` : '')
  e.hidden = false
  e.classList.remove('pop')
  void e.offsetWidth
  e.classList.add('pop')
  toastT = sec
}
function nextGate() {
  // After two questions in the lead a rival overtakes for a moment.
  race.chase = 0
  if (round.ahead.length < 2 && round.ahead.length === front() && round.lead >= 1 && round.i < round.plan.length - 1) {
    round.lead = 0
    round.ahead.unshift(round.behind.shift())
    hud()
  }
  const w = round.plan[round.i],
    o = choices(w)
  // The right picture is rarely in the lane the child is already in, because staying there shows nothing.
  if (o.indexOf(w) - 1 === race.lane && Math.random() < 0.75) {
    const j = pick([0, 1, 2].filter(k => k !== race.lane + 1)),
      i = race.lane + 1
    ;[o[i], o[j]] = [o[j], o[i]]
  }
  race.gate = { w, o, z: GZ }
  race.phase = 'gate'
  race.t = 0
  race.said = 1
  race.touched = false
  race.items = race.items.filter(i => i.z < 0)
  $('wtxt').textContent = w
  $('word').hidden = false
  $('tip').hidden = round.i > 1
  say(cap(w) + '!')
}
const GZ = 1.25
const gateTime = () => (round.i < 2 ? 8.5 : round.i < 6 ? 7.5 : 6.8)
function hit() {
  const { w, o } = race.gate
  const got = o[race.lane + 1]
  const ok = got === w
  const answer = { skill: WORDS[w].skill, item: w, correct: ok, choices: 3, given: got, task: 'hear-picture' }
  // Without steering, a right picture is luck.
  berek.answer(ok && !race.touched ? { ...answer, counts: false } : answer)
  round.log.push({ word: w, ok })
  race.gate = null
  race.phase = 'after'
  race.t = 0
  $('word').hidden = true
  $('tip').hidden = true
  if (ok) {
    round.got += 3
    earn(3)
    const last = round.i >= round.plan.length - 1,
      all = []
    while (round.ahead.length > front() && (last || !all.length)) {
      const v = round.ahead.shift()
      round.behind.unshift(v)
      all.push(v)
    }
    if (!all.length) round.lead++
    const passed = all[0]
    race.turbo = calm ? 0.6 : 1.9
    race.face = 1.9
    race.mood = pick(['joy', 'silly', 'joy'])
    sounds.turbo()
    burst('#f3c969')
    say('Yes! ' + cap(w) + '!')
    toast('Turbo!', w + ' = ' + WORDS[w].pl)
    race.note = passed
      ? { t: 1.5, a: placeOf() + '. miejsce!', b: 'Wyprzedzasz ' + all.map(v => WHO[v]).join(' i ') + '!' }
      : round.ahead.length
        ? { t: 1.5, a: 'Super!', b: 'Doganiasz ' + WHO[round.ahead[0]] + '!' }
        : { t: 1.5, a: 'Prowadzisz!', b: 'Tak trzymaj!' }
    if (!all.length && round.ahead.length) race.chase = 0.5
    race.dur = 3.5
    const kind = KINDS[round.i % KINDS.length]
    race.items.push(...layout(kind))
    race.warn = kind !== 'coins' && kind !== 'box'
  } else {
    round.lead = 0
    if (round.ahead.length < 2) {
      const v = round.behind.shift()
      if (v) round.ahead.unshift(v)
    }
    race.spin = calm ? 0 : 1.1
    race.drag = 2
    race.puff = 0
    tone(420, { at: 0.35, length: 1.1, volume: 0.1, slideTo: 110 })
    race.face = 2.6
    race.mood = 'dizzy'
    sounds.bonk()
    burst('#ffffff')
    race.dur = 4.6
    $('learn').innerHTML = pic(w) + esc(w) + `<small>${esc(WORDS[w].pl)}</small><small>Gokart zwalnia…</small>`
    $('learn').hidden = false
    setTimeout(() => mode === 'race' && say(cap(w) + '! ' + cap(w) + '!'), 500)
    if (!round.again.has(w)) {
      round.again.add(w)
      retry(round.plan, round.i)
    }
  }
  round.i++
  hud()
}
const SURP = [
  ['Snow!', 'Śnieg!'],
  ['A star!', 'Gwiazdka!'],
  ['A present!', 'Prezent!'],
  ['Merry Christmas!', 'Wesołych Świąt!'],
  ['Ho ho ho!', 'Tak się śmieje Mikołaj!'],
  ['Hello!', 'Cześć!'],
]
let surp = []
export const AIR = 1.2
export const lift = () => {
  const k = race.air / AIR
  return race.air > 0 ? 4 * k * (1 - k) * 0.85 : 0
}
function touch(i) {
  // in the air only the high coins, on the ground everything else
  if (HAZARDS[i.t]) return race.air <= 0
  if (i.up) return race.air > 0
  return race.air <= 0
}
function take(it) {
  if (it.t === 'ramp' || it.t === 'bigramp') {
    race.air = AIR
    race.face = 1.3
    race.mood = 'joy'
    tone(330, { length: 0.45, slideTo: 880 })
    toast('Jump!', 'Skacz!', 1.1)
    say('Jump!')
    return
  }
  if (HAZARDS[it.t]) {
    race.slow = 1.1
    race.turbo = 0
    race.face = 1.4
    race.mood = 'dizzy'
    sounds.bonk()
    burst('#dce7f5')
    toast('Oops!', 'Nic się nie stało!', 1.1)
    say('Oops!')
    return
  }
  if (it.t === 'coin') {
    race.boost = Math.min(1.4, race.boost + 0.7)
    race.chase = Math.min(0.7, race.chase + 0.12)
    round.got++
    earn(1)
    sounds.coin()
    burst('#f3c969', 4)
  } else {
    race.dur = Math.max(race.dur, race.t + 2.7)
    round.got += 5
    earn(5)
    sounds.coin()
    burst('#dd7480')
    if (!surp.length) surp = shuffle(SURP)
    const s = surp.pop()
    toast(s[0], s[1] + ' +5 monet', 2.4)
    say(s[0])
    race.face = 2.2
    race.mood = 'silly'
    if (s[0] === 'Snow!') storm = 5
  }
  hud()
}
function burst(c, n = 16) {
  if (calm) return
  for (let i = 0; i < n; i++)
    race.parts.push({
      x: race.x,
      y: -0.35,
      vx: (Math.random() - 0.5) * 2.6,
      vy: -1 - Math.random() * 2,
      c: Math.random() < 0.4 ? '#fff' : c,
      r: 0.03 + Math.random() * 0.05,
      t: 0.9,
    })
}

export function update(dt) {
  storm = Math.max(0, storm - dt)
  const base =
    mode === 'race'
      ? race.phase === 'count' && race.t < 3
        ? 0
        : race.turbo > 0
          ? 4.6
          : race.drag > 0
            ? 0.5
            : race.slow > 0
              ? 1.4
              : race.boost > 0
                ? 3.6
                : 2.8
      : mode === 'end'
        ? 1.2
        : 0.9
  speed += (base - speed) * Math.min(1, dt * (mode === 'race' && race.drag > 0 ? 5 : 2.2))
  distance += speed * dt
  for (const p of props) {
    p.z -= speed * dt
    if (p.z < -0.62) {
      p.z += FAR + 0.5
      dress(p, distance)
    }
  }
  if (toastT > 0 && (toastT -= dt) <= 0) $('toast').hidden = true
  if (mode !== 'race') return
  race.t += dt
  race.vx += ((race.lane - race.x) * 95 - race.vx * 18.5) * dt
  race.x += race.vx * dt
  for (const k of ['turbo', 'spin', 'slow', 'drag', 'boost', 'face', 'air']) race[k] = Math.max(0, race[k] - dt)
  race.lean += (clamp(race.vx * 0.075 + turn(distance) * speed * 0.16, -0.24, 0.24) - race.lean) * Math.min(1, dt * 7)
  if (!calm && speed > 2 && Math.abs(race.vx) > 1 && (race.dust = (race.dust || 0) - dt) <= 0) {
    race.dust = 0.05
    for (const d of [-0.33, 0.33])
      race.parts.push({
        x: race.x + d,
        y: -0.03,
        vx: -race.vx * 0.25 + (Math.random() - 0.5) * 0.4,
        vy: -0.5 - Math.random() * 0.6,
        c: '#e9eff9',
        r: 0.02 + Math.random() * 0.035,
        t: 0.45,
      })
  }
  race.parts = race.parts.filter(p => {
    p.t -= dt
    p.vy += 6 * dt
    p.x += p.vx * dt
    p.y += p.vy * dt
    return p.t > 0
  })
  race.items = race.items.filter(i => {
    const o = i.z
    i.z -= speed * dt
    if (o > 0 && i.z <= 0 && (i.wide || Math.abs(i.l - race.x) < 0.6) && touch(i)) {
      take(i)
      return i.t === 'ramp' || i.t === 'bigramp'
    }
    return i.z > -0.6
  })
  // after a wrong picture the kart is stuck in snow for 2 seconds
  if (race.drag > 0) {
    if ((race.puff -= dt) <= 0) {
      race.puff = 0.4
      burst('#e9eff9', 5)
    }
  } else if (race.puff) {
    race.puff = 0
    sounds.go()
  }
  moveRivals(dt)
  if (race.note && (race.note.t -= dt) <= 0) {
    toast(race.note.a, race.note.b, 1.1)
    race.note = null
  }
  if (race.phase === 'count') {
    const b = Math.floor(race.t)
    if (b !== race.beat) {
      race.beat = b
      if (b < 3) {
        const w = ['Three', 'Two', 'One'][b]
        toast(w, '', 0.95)
        say(w + '!')
        sounds.beep()
      } else if (b === 3) {
        toast('Go!', '', 0.9)
        say('Go!')
        sounds.go()
      }
    }
    if (race.t > 5) nextGate()
  } else if (race.phase === 'gate') {
    const T = gateTime()
    race.gate.z = GZ * (1 - race.t / T)
    if (race.said === 1 && race.t > T * 0.42) {
      race.said = 2
      say(cap(race.gate.w) + '!')
    }
    if (race.t >= T) hit()
  } else if (race.phase === 'after') {
    if (race.t > 2.9) $('learn').hidden = true
    if (race.warn && race.t > 2.7) {
      race.warn = false
      toast('Watch out!', 'Uwaga!', 1.4)
      say('Watch out!')
    }
    if (race.items.some(i => i.z > -0.3)) race.dur = Math.max(race.dur, race.t + 0.9)
    if (race.t > race.dur) {
      if (round.i < round.plan.length) nextGate()
      else {
        race.phase = 'finish'
        race.t = 0
        race.items = [{ t: 'finish', l: 0, z: 13 }]
        race.turbo = 2
      }
    }
  } else if (race.phase === 'finish' && race.t > 1.7 && race.items.every(i => i.z < 0.05)) finish()
}
function finish() {
  berek.endRound()
  const right = round.log.filter(answer => answer.ok).length / round.log.length
  earn(5)
  round.got += 5
  savePlayer()
  const place = placeOf()
  sounds.bells()
  setTimeout(() => mode === 'end' && say(place === 1 ? 'You win! Good job!' : 'Good job!'), 2700)
  const missed = new Set(round.log.filter(answer => !answer.ok).map(answer => answer.word))
  const words = [...new Set([...missed, ...round.log.map(answer => answer.word)])]
    .slice(0, 8)
    .map(word => ({ word, missed: missed.has(word) }))
  showEnd({ place, stars: right >= 0.9 ? 3 : right >= 0.6 ? 2 : 1, coins: round.got, words })
  race = round = null
}
