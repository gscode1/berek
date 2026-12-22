// The start screen, the shop and the end screen.
import { CHAR, GLA, HAT, RVB, SHOP, kart, rider } from './characters.js'
import { $, esc, pick } from './helpers.js'
import { player, savePlayer } from './player.js'
import { face, paused, race, setMode, startRace, wordStatus } from './race.js'
import { sounds } from './sounds.js'
import { cap, say } from './voice.js'
import { COIN, WORDS, pic, starP, svg } from './words.js'

$('word').onclick = () => race?.gate && !paused && say(cap(race.gate.w) + '!')
const showWallet = () => document.querySelectorAll('.wal').forEach(e => (e.textContent = player.coins))
export function show(s) {
  setMode(s)
  for (const i of ['menu', 'shop', 'end']) $(i).hidden = i !== s
  $('hud').hidden = s !== 'race'
  $('learn').hidden = true
  $('toast').hidden = true
  $('word').hidden = true
  $('tip').hidden = true
  showWallet()
  if (s === 'menu') {
    menuWords()
  }
  if (s === 'shop') {
    drawShop()
    $('shop').scrollTop = 0
  }
}
const wordBtn = (w, h, n) =>
  `<button data-w="${esc(w)}" class="${h ? 'hard' : ''}${n ? ' new' : ''}">${pic(w)}${esc(w)}<small>${esc(WORDS[w].pl)}</small></button>`
const bindWords = el => el.querySelectorAll('[data-w]').forEach(b => (b.onclick = () => say(cap(b.dataset.w) + '!')))
async function menuWords() {
  const status = await wordStatus()
  const state = word => status[word]?.state ?? 'new'
  const order = { difficult: 0, new: 1, learning: 2, known: 3 }
  const words = Object.keys(WORDS)
    .sort((a, b) => order[state(a)] - order[state(b)])
    .slice(0, 4)
  $('mwords').innerHTML = words.map(word => wordBtn(word, state(word) === 'difficult', state(word) === 'new')).join('')
  bindWords($('mwords'))
}

const FACTS = [
  'Czy wiesz, że oczy renifera zmieniają zimą kolor ze złotego na niebieski?',
  'Płatek śniegu ma zwykle sześć ramion. Policz: one, two, three, four, five, six!',
  'Co mówi bałwan do bałwana? „Czujesz marchewkę?” Bo ma ją zamiast nosa!',
  'Dlaczego małpka wzięła banana na wyścig? Bo chciała jechać na pełnym gazie i z pełnym brzuchem!',
  'Dlaczego Mikołaj wchodzi przez komin? Bo renifery zjadły mu klucze!',
]
const star = on =>
  svg(
    '0 0 100 100',
    `<path d="${starP(50, 52, 46)}" fill="${on ? '#f3c969' : '#cfd8e8'}" stroke="${on ? '#c98a10' : '#b3bfd6'}" stroke-width="4"/>`,
  )

export function showEnd({ place, stars, coins, words }) {
  $('end').innerHTML = `
    <h1>${place === 1 ? 'Wygrana!' : `${place}. miejsce!`}</h1>
    ${place > 1 ? '<p class="p">Było blisko! Wygrywasz, gdy pomylisz się najwyżej raz.</p>' : ''}
    <div class="stars" role="img" aria-label="Gwiazdki: ${stars} z 3">${[1, 2, 3].map(i => star(i <= stars)).join('')}</div>
    <div class="winner">${svg(RVB, rider(true, 'joy', player))}</div>
    <div class="pill">${COIN}<span>+${coins}</span></div>
    <div class="btns"><button class="shopb" id="eshop">Do sklepiku</button><button class="go" id="eagain">Jeszcze raz!</button></div>
    <p class="p">Dotknij i powtórz na głos. Na żółto: słówka do poćwiczenia.</p>
    <div class="words">${words.map(({ word, missed }) => wordBtn(word, missed)).join('')}</div>
    <p class="fact">${esc(pick(FACTS))}</p>`
  bindWords($('end'))
  $('eshop').onclick = () => show('shop')
  $('eagain').onclick = startRace
  show('end')
  $('end').scrollTop = 0
}

for (const place of document.querySelectorAll('.ci')) place.innerHTML = COIN

const ICON = {
  hat: i => svg('70 -26 190 136', HAT[i]),
  glasses: i => svg('80 70 140 80', GLA[i]),
  kart: i => svg('10 160 280 170', kart(i, true)),
}
function drawShop() {
  $('cab').innerHTML = svg(RVB, rider(true, 'joy', player))
  $('i-char').innerHTML = Object.keys(CHAR)
    .map(
      k =>
        `<button data-c="${k}" class="${player.char === k ? 'on' : ''}">${face(k, CHAR[k].hat, '')}<span>${CHAR[k].pl}</span><span class="tag">${player.char === k ? 'Wybrana' : 'Wybierz'}</span></button>`,
    )
    .join('')
  $('i-char')
    .querySelectorAll('button')
    .forEach(
      b =>
        (b.onclick = () => {
          choose(b.dataset.c)
          $('smsg').textContent = CHAR[player.char].pl + ' (' + CHAR[player.char].en + ')'
          drawShop()
        }),
    )
  for (const k in SHOP) {
    $('i-' + k).innerHTML = SHOP[k]
      .map(i => {
        const own = player.owned.includes(k + ':' + i.id),
          on = player[k] === i.id
        return `<button data-k="${k}" data-i="${i.id}" class="${on ? 'on' : ''}">${ICON[k](i.id)}<span>${i.pl}</span><span class="tag">${on ? 'Założone' : own ? 'Załóż' : COIN + i.c}</span>${own ? '' : `<span class="save"><i style="width:${Math.min(100, (player.coins / i.c) * 100)}%"></i></span>`}</button>`
      })
      .join('')
    $('i-' + k)
      .querySelectorAll('button')
      .forEach(b => (b.onclick = () => buy(b.dataset.k, b.dataset.i)))
  }
  showWallet()
}
function choose(c) {
  player.char = c
  sounds.coin()
  say(CHAR[c].en + '!')
  savePlayer()
}
function stepChar(d) {
  const k = Object.keys(CHAR)
  choose(k[(k.indexOf(player.char) + d + k.length) % k.length])
}
$('prevc').onclick = () => stepChar(-1)
$('nextc').onclick = () => stepChar(1)
function buy(k, id) {
  const it = SHOP[k].find(i => i.id === id),
    key = k + ':' + id,
    own = player.owned.includes(key)
  if (!own && player.coins < it.c) {
    const missing = `Brakuje monet: ${it.c - player.coins}`
    $('smsg').textContent = `${missing}. Wygraj je w wyścigu!`
    // Next to the finger too, because the message above may be scrolled away.
    const button = $('i-' + k).querySelector(`[data-i="${id}"]`)
    button.querySelector('.tag').textContent = missing
    button.classList.remove('poor')
    void button.offsetWidth
    button.classList.add('poor')
    sounds.bonk()
    return
  }
  if (own && player[k] === id) {
    if (k === 'kart') return say(it.en + '!')
    player[k] = ''
    $('smsg').textContent = 'Zdjęte!'
  } else {
    if (!own) {
      player.owned.push(key)
      player.coins -= it.c
      sounds.turbo()
    } else sounds.coin()
    player[k] = id
    $('smsg').textContent = (own ? 'Założone: ' : 'Kupione: ') + it.pl + ' (' + it.en + ')'
    say(it.en + '!')
  }
  savePlayer()
  drawShop()
}
$('go').onclick = startRace
$('toshop').onclick = () => show('shop')
$('shopback').onclick = () => show('menu')
