// Animals drawn from one set of parts, standing on the point 0,0 and 150 units tall.

const KINDS = [
  { id: 'fox', fur: '#e8823a', belly: '#fff1dc', ears: 'pointed', inner: '#5a3420', tail: 'bushy' },
  { id: 'bear', fur: '#93613a', belly: '#e9c79c', ears: 'round', inner: '#e9c79c' },
  { id: 'rabbit', fur: '#c9c3cf', belly: '#ffffff', ears: 'long', inner: '#f3b9bd' },
  { id: 'frog', fur: '#62ad4b', belly: '#e2f3b9', ears: 'eyes', inner: '#62ad4b' },
  { id: 'cat', fur: '#5b6478', belly: '#dfe4ee', ears: 'pointed', inner: '#f0aeb4', tail: 'thin' },
  { id: 'pig', fur: '#f2a3ab', belly: '#fbd3d3', ears: 'floppy', inner: '#d97f8b' },
  { id: 'panda', fur: '#ffffff', belly: '#ffffff', ears: 'round', inner: '#30343f', patches: true },
  { id: 'mouse', fur: '#a99a8c', belly: '#f0e6da', ears: 'big', inner: '#f3b9bd', tail: 'thin' },
]
export const ANIMALS = KINDS.length

const both = draw => draw(-1) + draw(1)

const EARS = {
  pointed: ({ fur, inner }) => both(s => `<path d="M${s * 12} -128L${s * 36} -156L${s * 42} -108z" fill="${fur}"/><path d="M${s * 22} -128L${s * 34} -144L${s * 37} -118z" fill="${inner}"/>`),
  round: ({ fur, inner, patches }) => both(s => `<circle cx="${s * 32}" cy="-134" r="16" fill="${patches ? inner : fur}"/><circle cx="${s * 32}" cy="-134" r="8" fill="${inner}"/>`),
  long: ({ fur, inner }) => both(s => `<ellipse cx="${s * 17}" cy="-158" rx="11" ry="34" fill="${fur}" transform="rotate(${s * 9} ${s * 17} -130)"/><ellipse cx="${s * 17}" cy="-156" rx="5" ry="24" fill="${inner}" transform="rotate(${s * 9} ${s * 17} -130)"/>`),
  eyes: ({ fur }) => both(s => `<circle cx="${s * 22}" cy="-136" r="17" fill="${fur}"/>`),
  floppy: ({ inner }) => both(s => `<path d="M${s * 16} -136L${s * 46} -142Q${s * 48} -116 ${s * 34} -108z" fill="${inner}"/>`),
  big: ({ fur, inner }) => both(s => `<circle cx="${s * 36}" cy="-130" r="23" fill="${fur}"/><circle cx="${s * 36}" cy="-130" r="14" fill="${inner}"/>`),
}
const TAILS = {
  bushy: ({ fur, belly }) => `<path d="M-26 -30Q-78 -26 -70 -82Q-50 -62 -24 -52z" fill="${fur}"/><path d="M-70 -82Q-76 -62 -66 -48Q-58 -62 -56 -70z" fill="${belly}"/>`,
  thin: ({ fur }) => `<path d="M-26 -20Q-66 -14 -60 -58" fill="none" stroke="${fur}" stroke-width="9" stroke-linecap="round"/>`,
}

export function animal(index) {
  const kind = KINDS[index % KINDS.length]
  const { fur, belly, ears, tail, patches } = kind
  const limb = patches ? '#30343f' : fur
  const eyeY = ears === 'eyes' ? -138 : -108
  const eyeX = ears === 'eyes' ? 22 : 16
  return `${tail ? TAILS[tail](kind) : ''}
    ${both(s => `<ellipse cx="${s * 17}" cy="-7" rx="17" ry="9" fill="${limb}"/>`)}
    <ellipse cx="0" cy="-42" rx="34" ry="37" fill="${fur}"/><ellipse cx="0" cy="-38" rx="21" ry="25" fill="${belly}"/>
    ${both(s => `<ellipse cx="${s * 34}" cy="-48" rx="9" ry="19" fill="${limb}" transform="rotate(${s * -22} ${s * 34} -48)"/>`)}
    ${EARS[ears](kind)}
    <ellipse cx="0" cy="-104" rx="44" ry="37" fill="${fur}"/>
    ${patches ? both(s => `<ellipse cx="${s * 17}" cy="-107" rx="13" ry="14" fill="#30343f"/>`) : ''}
    <ellipse cx="0" cy="-90" rx="${ears === 'eyes' ? 34 : 22}" ry="15" fill="${belly}"/>
    ${both(s => `<circle cx="${s * eyeX}" cy="${eyeY}" r="8" fill="#fff"/><circle cx="${s * eyeX + 2}" cy="${eyeY}" r="5" fill="#23262f"/>`)}
    ${kind.id === 'pig' ? '<ellipse cx="0" cy="-96" rx="13" ry="9" fill="#d97f8b"/><circle cx="-4" cy="-96" r="2" fill="#8f434f"/><circle cx="4" cy="-96" r="2" fill="#8f434f"/>' : ears === 'eyes' ? '' : '<ellipse cx="0" cy="-98" rx="6" ry="4.500" fill="#23262f"/>'}
    <path d="M-10 -86Q0 -76 10 -86" fill="none" stroke="#23262f" stroke-width="3.500" stroke-linecap="round"/>`
}

export const portrait = index => `<svg viewBox="-60 -196 120 200" xmlns="http://www.w3.org/2000/svg">${animal(index)}</svg>`
