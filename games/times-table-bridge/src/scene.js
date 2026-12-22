// The river, the bridge and the animal on it.
import { animal } from './animals.js'

const LEFT = 190
const RIGHT = 810
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

/** Height of the bridge: it hangs a little lower in the middle. */
const deck = x => {
  const t = (x - LEFT) / (RIGHT - LEFT)
  return t <= 0 || t >= 1 ? 290 : 290 + 4 * t * (1 - t) * 26
}
const rope = (lift, width) => {
  let path = ''
  for (let x = LEFT; x <= RIGHT; x += 31) path += `${path ? 'L' : 'M'}${x} ${(deck(x) - lift).toFixed(1)}`
  return `<path d="${path}" fill="none" stroke="#8a6a43" stroke-width="${width}"/>`
}
const pine = (x, y, size) =>
  `<g transform="translate(${x} ${y}) scale(${size})"><path d="M-5 0h10v18h-10z" fill="#7a5233"/><path d="M0-86L30-34H-30z" fill="#4f9d69"/><path d="M0-62L38 4H-38z" fill="#3f8f5c"/></g>`
const cloud = (x, y, size) =>
  `<path transform="translate(${x} ${y}) scale(${size})" d="M-60 0a24 24 0 0 1 14-42a34 34 0 0 1 62-10a28 28 0 0 1 42 24a16 16 0 0 1 2 28z" fill="#fff" opacity=".85"/>`

const LAND = `
  ${cloud(270, 84, 0.9)}${cloud(690, 60, 1.15)}
  <path d="M-600 300Q-380 190 -160 250T300 236T640 246T1100 220T1600 300V330H-600z" fill="#9ccf9a"/>
  <path d="M-600 310H1600V900H-600z" fill="#4aa3cf"/>
  <path d="M230 372q26-12 52 0t52 0M520 410q26-12 52 0t52 0M610 356q20-9 40 0t40 0M340 452q26-12 52 0t52 0" fill="none" stroke="#a9dcf2" stroke-width="6" stroke-linecap="round"/>
  <path d="M-600 290H${LEFT}Q206 330 184 380T196 520V900H-600z" fill="#b98a5b"/>
  <path d="M1600 290H${RIGHT}Q794 330 816 380T804 520V900H1600z" fill="#b98a5b"/>
  <path d="M-600 276H176Q204 278 198 300Q176 322 150 304T96 306T40 304T-600 310z" fill="#5fae6c"/>
  <path d="M1600 276H824Q796 278 802 300Q824 322 850 304T904 306T960 304T1600 310z" fill="#5fae6c"/>
  ${pine(34, 262, 1)}${pine(-46, 268, 1.3)}${pine(962, 262, 1.1)}${pine(1050, 268, 1.35)}
  ${[LEFT, RIGHT].map(x => `<path d="M${x - 7} 206h14v92h-14z" fill="#8a5024"/>`).join('')}`

function plank(kind, index, count, fresh) {
  const width = (RIGHT - LEFT) / count
  const x = LEFT + index * width
  const y = (deck(x) + deck(x + width)) / 2
  const at = `transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"`
  if (kind === 'wood')
    return `<g ${at}><g class="${fresh ? 'new-plank' : ''}"><rect x="1.500" y="-8" width="${width - 3}" height="32" rx="6" fill="#8a5024"/><rect x="1.500" y="-8" width="${width - 3}" height="24" rx="6" fill="#d08a4a"/><path d="M9 0h${width - 20}M9 8h${width - 28}" stroke="#a9652f" stroke-width="2.500" stroke-linecap="round"/></g></g>`
  if (kind === 'rope')
    return `<g ${at}><path d="M1-8h15l-6 9 7 6-8 9H1zM${width - 1}-8h-15l7 8-8 7 6 9h10z" fill="#8a5024"/><path d="M4 0L${width - 4} 14M4 14L${width - 4} 0" stroke="#ffe3a3" stroke-width="5" stroke-linecap="round"/></g>`
  return `<g ${at}><rect x="4" y="-6" width="${width - 8}" height="26" rx="6" fill="none" stroke="#fff" stroke-width="2.500" stroke-dasharray="6 6" opacity=".8"/></g>`
}

/**
 * Draws the river. `planks` holds "wood", "rope" or "" for every part of the bridge,
 * and `walker` is the animal that wants to cross.
 */
export function createScene(element) {
  element.innerHTML = `<svg viewBox="0 0 1000 560" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">${LAND}
    <g id="bridge"></g><g class="animal"><g id="walker"></g><g id="sparks"></g></g>${rope(70, 5)}</svg>`
  const svg = element.firstElementChild
  const bridge = svg.querySelector('#bridge')
  const mover = svg.querySelector('.animal')
  const walker = svg.querySelector('#walker')

  // On a narrow screen the whole bridge matters more than filling the space.
  const fit = () => {
    const { width, height } = element.getBoundingClientRect()
    if (width && height) svg.setAttribute('viewBox', width / height < 1000 / 560 ? `50 ${300 - (520 * height) / width} 900 ${(900 * height) / width}` : '0 0 1000 560')
  }
  new ResizeObserver(fit).observe(element)

  let spot = 0
  function place(x) {
    mover.style.transform = `translate(${x}px, ${deck(x)}px)`
    if (x !== spot && !calm) {
      walker.classList.remove('hop')
      void walker.getBoundingClientRect()
      walker.classList.add('hop')
    }
    spot = x
  }

  return {
    draw(planks, walkerIndex, fresh = -1) {
      bridge.innerHTML = rope(-8, 7) + planks.map((kind, i) => plank(kind, i, planks.length, i === fresh)).join('')
      walker.innerHTML = animal(walkerIndex)
      walker.classList.remove('joy')
      svg.querySelector('#sparks').innerHTML = ''
    },
    /** Puts the animal on the last of `laid` parts, or on the near side before the first one. */
    stand(laid, count) {
      place(laid ? LEFT + ((laid - 0.5) * (RIGHT - LEFT)) / count : LEFT - 50)
    },
    cross: () => place(RIGHT + 58),
    /** Stars fly up around the animal, which hops for joy. */
    cheer() {
      if (calm) return
      const colours = ['#ffce5c', '#ff7b54', '#fff', '#8fd694']
      svg.querySelector('#sparks').innerHTML = Array.from({ length: 14 }, (_, i) => {
        const angle = Math.PI * (1.05 + (0.9 * i) / 13)
        const far = 110 + (i % 3) * 45
        return `<circle r="${7 + (i % 3) * 3}" cy="-50" fill="${colours[i % 4]}" class="spark" style="--x:${(Math.cos(angle) * far).toFixed(0)}px;--y:${(Math.sin(angle) * far).toFixed(0)}px"/>`
      }).join('')
      setTimeout(() => {
        walker.classList.remove('hop')
        walker.classList.add('joy')
      }, 600)
    },
  }
}
