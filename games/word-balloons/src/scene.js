// A basket that rises a little with every balloon.
const COLOURS = ['#e8536b', '#f2a03d', '#5aa9e6', '#7bc47f', '#a678de', '#f7cf3c']

function balloon(index, fresh) {
  const row = Math.floor(index / 5)
  const x = (index % 5 - 2) * 62 + (row % 2) * 28
  const y = -190 - row * 78 - (index % 2) * 16
  return `<path d="M${x} ${y + 40}Q${x / 2} ${y / 2} 0-20" fill="none" stroke="#6a5a72" stroke-width="2.5"/>
    <g transform="translate(${x} ${y})"><g class="${fresh ? 'fresh' : ''}"><ellipse rx="34" ry="41" fill="${COLOURS[index % COLOURS.length]}"/><ellipse cx="-11" cy="-14" rx="7" ry="11" fill="#ffffff88"/></g></g>`
}

export function drawScene(element, count, state = '') {
  element.innerHTML = `<svg viewBox="0 0 1000 560" preserveAspectRatio="xMidYMax meet" xmlns="http://www.w3.org/2000/svg">
    <g fill="#fff" opacity=".9"><ellipse cx="150" cy="130" rx="90" ry="28"/><ellipse cx="205" cy="108" rx="54" ry="30"/><ellipse cx="850" cy="210" rx="90" ry="26"/><ellipse cx="800" cy="190" rx="50" ry="28"/></g>
    <path d="M-900 520Q50 440 1000 520T1900 520V1200H-900z" fill="#8fce86"/>
    <g transform="translate(500 ${500 - Math.min(count, 10) * 4})"><g class="${state === 'flying' ? 'flying' : ''}">
      ${Array.from({ length: count }, (_, i) => balloon(i, state === 'fresh' && i === count - 1)).join('')}
      <circle cx="-14" cy="-22" r="17" fill="#c98f5a"/><circle cx="-28" cy="-36" r="7" fill="#c98f5a"/><circle cx="0" cy="-36" r="7" fill="#c98f5a"/><circle cx="-20" cy="-25" r="2.5"/><circle cx="-8" cy="-25" r="2.5"/><ellipse cx="-14" cy="-17" rx="5" ry="3.5" fill="#5d3a1c"/>
      <path d="M-46-14h92l-12 50h-68z" fill="#b9803f"/><path d="M-50-18h100v10H-50z" fill="#8a5a26"/><path d="M-40 4h80M-36 20h72" stroke="#8a5a26" stroke-width="4"/>
    </g></g></svg>`
}
