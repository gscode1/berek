// The night sky with a string of lanterns, and the town that gets brighter with every round.
export const HOUSES = 12

const COLOURS = ['#ff7b6b', '#ffce5c', '#7ed6a5', '#c39bff', '#6cc4ff']
const WALLS = ['#3b4a86', '#46407e', '#345a80', '#51447a']

const sky = Array.from({ length: 40 }, (_, i) =>
  `<circle cx="${(i * 197) % 1000}" cy="${(i * 83) % 300}" r="${1.5 + (i % 3)}" fill="#fff" opacity="${0.35 + (i % 4) * 0.15}"/>`).join('')

function house(index, lit) {
  const width = 76
  const x = 12 + index * 82
  const height = 90 + ((index * 53) % 80)
  const top = 520 - height
  const wall = WALLS[index % WALLS.length]
  const roof = index % 3 === 1
    ? `<path d="M${x - 5} ${top}V${top - 16}h12v8h14v-8h12v8h14v-8h12v8h10v-8h12v16z" fill="#262c5c"/>`
    : `<path d="M${x - 7} ${top}L${x + width / 2} ${top - 48}L${x + width + 7} ${top}z" fill="#262c5c"/>`
  let windows = ''
  for (let y = top + 16; y < 480; y += 38)
    for (const side of [14, 44]) windows += `<rect x="${x + side}" y="${y}" width="18" height="22" rx="4" fill="${lit ? '#ffdf7e' : '#1c2350'}"/>`
  return `<g>${lit ? `<ellipse cx="${x + width / 2}" cy="${top + 50}" rx="66" ry="84" fill="#ffdf7e" opacity=".16"/>` : ''}<rect x="${x}" y="${top}" width="${width}" height="${height}" fill="${wall}"/>${roof}${windows}</g>`
}

/** Lanterns hang on two strings, so they stay large on a narrow screen. */
function place(index, count) {
  const inRow = Math.ceil(count / 2)
  const row = Math.floor(index / inRow)
  const t = ((index % inRow) + 0.5) / inRow
  return { x: 40 + t * 920, y: 60 + row * 140 + 4 * t * (1 - t) * 44 }
}

function lantern(state, index, count, fresh) {
  const { x, y } = place(index, count)
  const colour = COLOURS[index % COLOURS.length]
  const on = state === 'on'
  return `<g transform="translate(${x} ${y})"><g class="${fresh ? 'fresh' : ''}">
    ${on ? `<circle cy="42" r="66" fill="${colour}" opacity=".28"/>` : ''}
    <path d="M0-4V12" stroke="#c9d2ff" stroke-width="4"/>
    <ellipse cy="44" rx="35" ry="32" fill="${on ? colour : '#39437c'}" ${state === '' ? 'fill-opacity=".45"' : ''} stroke="${on ? '#fff3c4' : '#7c88c9'}" stroke-width="4" ${state === '' ? 'stroke-dasharray="7 8"' : ''}/>
    ${state ? `<path d="M-13 15q-9 29 0 58M13 15q9 29 0 58" fill="none" stroke="${on ? '#fff3c4' : '#7c88c9'}" stroke-width="3"/>` : ''}
    <path d="M-15 12h30M-15 76h30" stroke="${on ? '#fff3c4' : '#7c88c9'}" stroke-width="7" stroke-linecap="round"/></g></g>`
}

/** Draws `lanterns` ("on", "off" or "" for each) above a town where `lit` houses have light. */
export function drawScene(element, lanterns, lit, fresh = -1) {
  const string = row => {
    const y = 56 + row * 140
    return `<path d="M-300 ${y}H0Q500 ${y + 92} 1000 ${y}H1300" fill="none" stroke="#c9d2ff" stroke-width="4"/>`
  }
  element.innerHTML = `<svg viewBox="0 0 1000 560" preserveAspectRatio="xMidYMax meet" xmlns="http://www.w3.org/2000/svg">
    ${sky}${string(0)}${string(1)}
    ${Array.from({ length: HOUSES }, (_, i) => house(i, i < lit)).join('')}
    <path d="M-900 508H1900V900H-900z" fill="#1f3f4d"/>
    ${lanterns.map((state, i) => lantern(state, i, lanterns.length, i === fresh)).join('')}</svg>`
}
