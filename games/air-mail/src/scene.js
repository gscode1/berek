// A plane above the clouds, and the stamps collected last.
const COLOURS = ['#d9573f', '#3d8b6e', '#3c6fb3', '#b2832a', '#7d57a8']

const escape = text => text.replace(/[&<]/g, sign => (sign === '&' ? '&amp;' : '&lt;'))

function stamp(name, place) {
  const colour = COLOURS[name.length % COLOURS.length]
  return `<g transform="translate(${100 + place * 200} 470) rotate(${(place % 2) * 6 - 3})">
    <rect x="-84" y="-52" width="168" height="104" fill="#fff" stroke="#fff" stroke-width="12" stroke-dasharray="7 7"/>
    <rect x="-74" y="-42" width="148" height="84" fill="${colour}"/>
    <path d="M-60 18h16v-24l12-12 12 12v24h10v-40l14-16 14 16v40h12v-20h18v20h12" fill="none" stroke="#ffffffaa" stroke-width="5" stroke-linejoin="round"/>
    <text y="37" text-anchor="middle" font-family="system-ui, sans-serif" font-weight="700" font-size="${name.length > 9 ? 19 : 23}" fill="#fff">${escape(name)}</text></g>`
}

export function drawScene(element, cities, arriving = false) {
  element.innerHTML = `<svg viewBox="0 0 1000 560" preserveAspectRatio="xMidYMax meet" xmlns="http://www.w3.org/2000/svg">
    <g fill="#fff" opacity=".85"><ellipse cx="170" cy="110" rx="100" ry="28"/><ellipse cx="220" cy="88" rx="60" ry="32"/><ellipse cx="840" cy="270" rx="110" ry="28"/><ellipse cx="790" cy="248" rx="60" ry="30"/><ellipse cx="330" cy="330" rx="120" ry="24"/></g>
    <g transform="translate(500 200)"><g class="${arriving ? 'plane' : ''}">
      <path d="M-170-10l-40-70h34l50 60z" fill="#c4452b"/><path d="M-190-10Q-60-62 110-46q80 10 90 44-20 34-100 36-190 10-290-44z" fill="#f4f6f8"/>
      <path d="M-184 0Q-60 44 196 6q-22 28-96 28-190 10-284-34z" fill="#d5dde3"/><path d="M118-42q50 6 66 26h-66z" fill="#7cc3e8"/>
      <g fill="#7cc3e8"><circle cx="70" cy="-20" r="11"/><circle cx="30" cy="-21" r="11"/><circle cx="-10" cy="-20" r="11"/><circle cx="-50" cy="-17" r="11"/></g>
      <path d="M40 8l-90 92h44L100 12z" fill="#c4452b"/>
    </g></g>
    ${cities.slice(-5).map(stamp).join('')}</svg>`
}
