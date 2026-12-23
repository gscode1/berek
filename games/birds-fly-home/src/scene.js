// A wire with the next bird, and the tree they fly to.
const COLOURS = ['#e8604c', '#f2a03d', '#5b8def', '#9b6bd3', '#3fa796']

const shape = colour => `<path d="M-15 4L-30 12l4-14z" fill="${colour}"/><ellipse rx="19" ry="15" fill="${colour}"/><circle cx="13" cy="-10" r="11" fill="${colour}"/><path d="M23-12l11 4-11 4z" fill="#f7c531"/><circle cx="16" cy="-12" r="2.5" fill="#222"/><path d="M-12-3q12 16 20 2-8-8-20-2z" fill="#ffffff66"/>`
export const bird = index => `<svg viewBox="-32 -24 68 42" xmlns="http://www.w3.org/2000/svg">${shape(COLOURS[index % COLOURS.length])}</svg>`

/**
 * `home` birds sit in the tree. Only one waits on the wire: more of them would look like the birds to count.
 * `fresh` lets the last one fly in.
 */
export function drawScene(element, home, { waiting = false, fresh = false } = {}) {
  const place = i => [690 + (i % 4) * 66 - (Math.floor(i / 4) % 2) * 28, 150 + Math.floor(i / 4) * 74]
  element.innerHTML = `<svg viewBox="0 0 1000 560" preserveAspectRatio="xMidYMax meet" xmlns="http://www.w3.org/2000/svg">
    <g fill="#fff" opacity=".8"><ellipse cx="180" cy="80" rx="80" ry="26"/><ellipse cx="230" cy="62" rx="50" ry="26"/><ellipse cx="520" cy="60" rx="70" ry="20"/></g>
    <path d="M-900 500Q200 440 1000 500T1900 500V1200H-900z" fill="#8cc97a"/>
    <path d="M760 520q24-120 10-240h60q-14 130 16 240z" fill="#8a5c38"/>
    <g fill="#4f9d5b"><circle cx="690" cy="230" r="110"/><circle cx="900" cy="230" r="110"/><circle cx="795" cy="160" r="140"/><circle cx="795" cy="290" r="110"/></g>
    <path d="M40 520V250M600 520V250" stroke="#7a5a40" stroke-width="16"/>
    <path d="M-400 262L40 262Q320 330 600 262" fill="none" stroke="#3b4a55" stroke-width="5"/>
    ${waiting ? `<g transform="translate(330 276) scale(1.6)">${shape(COLOURS[home % COLOURS.length])}</g>` : ''}
    ${Array.from({ length: home }, (_, i) => `<g transform="translate(${place(i).join(' ')})"><g class="${fresh && i === home - 1 ? 'fresh' : ''}">${shape(COLOURS[i % COLOURS.length])}</g></g>`).join('')}</svg>`
}
