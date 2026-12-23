// The station: a large clock, and a train that grows.
const COLOURS = ['#3f7fb5', '#5aa469', '#e0a030', '#8a63b8']

function clock(time, explain) {
  const [hour, minutes] = time.split('.').map(Number)
  const hand = (degrees, length, width, colour) =>
    `<path d="M0 14V${-length}" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" transform="rotate(${degrees})"/>`
  const numbers = Array.from({ length: 12 }, (_, i) => {
    const angle = ((i + 1) * Math.PI) / 6
    return `<text x="${Math.sin(angle) * 122}" y="${-Math.cos(angle) * 122}" dy=".36em">${i + 1}</text>`
  }).join('')
  const ticks = Array.from({ length: 60 }, (_, i) => `<path d="M0-164V${i % 5 ? -158 : -150}" stroke="#3d2c25" stroke-width="${i % 5 ? 2 : 5}" transform="rotate(${i * 6})"/>`).join('')
  // After a mistake, the short hand gets the colour of the hour and the long one that of the minutes.
  return `<g transform="translate(500 205)"><circle r="186" fill="#6b4a3a"/><circle r="170" fill="#fffdf5"/>${ticks}
    <g font-family="system-ui, sans-serif" font-size="36" font-weight="700" text-anchor="middle" fill="#3d2c25">${numbers}</g>
    ${hand(hour * 30 + minutes / 2, 66, 15, explain ? '#c8372d' : '#3d2c25')}${hand(minutes * 6, 102, 9, explain ? '#2468b4' : '#3d2c25')}<circle r="10" fill="#3d2c25"/>
    ${explain ? `<g font-family="system-ui, sans-serif" font-size="64" font-weight="800" transform="translate(330 20)"><text text-anchor="end" x="0" fill="#c8372d">${hour}</text><text x="4" fill="#3d2c25">:</text><text x="28" fill="#2468b4">${String(minutes).padStart(2, '0')}</text></g>` : ''}</g>`
}

const wheels = '<g fill="#3d2c25"><circle cx="22" cy="62" r="13"/><circle cx="74" cy="62" r="13"/></g>'
const carriage = index => `<path d="M94 48h14" stroke="#3d2c25" stroke-width="6"/><rect width="96" height="56" rx="8" fill="${COLOURS[index % COLOURS.length]}"/><rect x="10" y="10" width="32" height="22" rx="4" fill="#fff4d6"/><rect x="54" y="10" width="32" height="22" rx="4" fill="#fff4d6"/>${wheels}`
const engine = `<path d="M0 0h44v-26h40V56H0z" fill="#d2452f" transform="scale(1 1)"/><path d="M84 12h34q10 0 10 14v30H84z" fill="#d2452f"/><rect x="50" y="-16" width="26" height="22" rx="4" fill="#fff4d6"/><path d="M100-14h18v26h-18z" fill="#3d2c25"/><g fill="#3d2c25"><circle cx="24" cy="60" r="15"/><circle cx="66" cy="60" r="15"/><circle cx="106" cy="62" r="12"/></g>`

export function drawScene(element, { time, carriages, fresh, explain, leaving }) {
  element.innerHTML = `<svg viewBox="0 0 1000 560" preserveAspectRatio="xMidYMax meet" xmlns="http://www.w3.org/2000/svg">
    <path d="M-900 400H1900V1200H-900z" fill="#b98d5e"/><path d="M490 380h20v60h-20z" fill="#6b4a3a"/>${clock(time, explain)}
    <path d="M-900 532H1900M-900 546H1900" stroke="#6b4a3a" stroke-width="6"/>
    <g class="${leaving ? 'leaving' : ''}">
      <g transform="translate(866 452)">${engine}</g>
      ${Array.from({ length: carriages }, (_, i) => `<g transform="translate(${758 - i * 108} 452)"><g class="${fresh && i === carriages - 1 ? 'fresh' : ''}">${carriage(i)}</g></g>`).join('')}
    </g></svg>`
}
