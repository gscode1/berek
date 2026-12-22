// The words with their pictures, drawn as SVG.
export const coinS = (x, y, r) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="#c98a10"/><circle cx="${x}" cy="${y - 1.5}" r="${r - 2}" fill="#f3c969"/><circle cx="${x}" cy="${y - 1.5}" r="${r * 0.55}" fill="none" stroke="#e6a91d" stroke-width="${r * 0.18}"/><path d="M${x - r * 0.55} ${y - r * 0.35}q${r * 0.2} ${-r * 0.35} ${r * 0.5} ${-r * 0.4}" stroke="#fff6c8" stroke-width="${r * 0.18}" fill="none" stroke-linecap="round"/>`
const bauble = (c, d) =>
  `<path d="M50 14q-9-12 0-12t0 12" fill="none" stroke="#c98a10" stroke-width="4"/><rect x="40" y="12" width="20" height="13" rx="3" fill="#f3c969"/><circle cx="50" cy="59" r="37" fill="${c}"/><path d="M85 48a37 37 0 0 1-62 37a42 42 0 0 0 62-37" fill="${d}"/><ellipse cx="36" cy="44" rx="8" ry="12" fill="#fff" opacity=".6" transform="rotate(35 36 44)"/>`
const SPOTS = {
  2: [
    [29, 50],
    [71, 50],
  ],
  3: [
    [50, 27],
    [27, 69],
    [73, 69],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [23, 25],
    [77, 25],
    [50, 50],
    [23, 75],
    [77, 75],
  ],
}
const num = n => SPOTS[n].map(p => coinS(p[0], p[1], n > 4 ? 19 : 21)).join('')
/** Everything the game can ask. The order is the order of learning, and each word is an item of its skill. */
export const WORDS = {
  apple: {
    skill: 'english.food',
    pl: 'jabłko',
    art: `<path d="M50 30C30 14 8 28 10 54c2 26 22 44 40 36c18 8 38-10 40-36C92 28 70 14 50 30z" fill="#d0505c"/><path d="M90 54c-2 26-22 44-40 36c-8 3-16 1-23-4c30 2 50-22 52-58c8 5 12 14 11 26z" fill="#a23a48"/><path d="M50 30q0-16 8-22" stroke="#7a421a" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M57 18q14-16 28-6q-10 16-28 6" fill="#3fae3f"/><ellipse cx="28" cy="46" rx="6" ry="11" fill="#fff" opacity=".6" transform="rotate(20 28 46)"/>`,
  },
  banana: {
    skill: 'english.food',
    pl: 'banan',
    art: `<path d="M20 12l11-4c2 34 22 52 58 54c6 2 6 10 0 14C50 96 8 66 20 12z" fill="#ffd60a"/><path d="M20 24C18 60 48 82 91 74C50 96 10 72 20 24z" fill="#e0a800"/><path d="M19 13l12-5l1 10l-12 4z" fill="#7a5a1a"/><path d="M89 62q9 6 0 14l-6-6z" fill="#7a5a1a"/>`,
  },
  milk: {
    skill: 'english.food',
    pl: 'mleko',
    art: `<path d="M37 6h26v16l11 18v50a6 6 0 0 1-6 6H32a6 6 0 0 1-6-6V40l11-18z" fill="#fff" stroke="#8797c4" stroke-width="4"/><path d="M62 40v52h6a4 4 0 0 0 4-4V41z" fill="#d8e2f7"/><rect x="34" y="3" width="32" height="13" rx="4" fill="#d0505c"/><path d="M33 54q8-10 16-2q10 2 5 11q-9 10-17 2q-8-3-4-11zM55 74q8-4 11 3q0 9-9 7q-7-4-2-10z" fill="#1d2340"/>`,
  },
  water: {
    skill: 'english.food',
    pl: 'woda',
    art: `<path d="M50 4C62 28 84 44 84 64a34 32 0 0 1-68 0C16 44 38 28 50 4z" fill="#2f9bff"/><path d="M84 62a34 32 0 0 1-58 24c30 4 48-14 44-46c8 8 14 14 14 22z" fill="#1567c8"/><path d="M29 62q0 16 14 20" stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round" opacity=".85"/>`,
  },
  red: { skill: 'english.colours', pl: 'czerwony', art: bauble('#ee2b3b', '#a8122a') },
  yellow: { skill: 'english.colours', pl: 'żółty', art: bauble('#ffd91a', '#d9a400') },
  green: { skill: 'english.colours', pl: 'zielony', art: bauble('#2fbf4f', '#14833a') },
  blue: { skill: 'english.colours', pl: 'niebieski', art: bauble('#2f7bff', '#1549ae') },
  two: { skill: 'english.numbers', pl: 'dwa', art: num(2) },
  three: { skill: 'english.numbers', pl: 'trzy', art: num(3) },
  four: { skill: 'english.numbers', pl: 'cztery', art: num(4) },
  five: { skill: 'english.numbers', pl: 'pięć', art: num(5) },
}
export const svg = (vb, inner, w, h) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}"${w ? ` width="${w}" height="${h}"` : ''}>${inner}</svg>`
export const pic = w => svg('0 0 100 100', WORDS[w].art)
export const COIN = svg('0 0 100 100', coinS(50, 50, 46))
export const starP = (x, y, r) => {
  let d = ''
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5,
      q = i % 2 ? r * 0.48 : r
    d += (i ? 'L' : 'M') + (x + Math.cos(a) * q).toFixed(1) + ' ' + (y + Math.sin(a) * q).toFixed(1)
  }
  return d + 'z'
}
