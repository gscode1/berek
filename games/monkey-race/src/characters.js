// Drivers, karts and clothes, drawn as SVG.
import { starP } from './words.js'

// A race gives about 90 coins: the cheapest things cost one to three races, the best many days.
export const SHOP = {
  hat: [
    { id: 'santa', pl: 'Czapka Mikołaja', en: 'Santa hat', c: 0 },
    { id: 'beanie', pl: 'Czapka zimowa', en: 'Blue hat', c: 60 },
    { id: 'elf', pl: 'Czapka elfa', en: 'Green hat', c: 250 },
    { id: 'crown', pl: 'Korona', en: 'A crown', c: 1200 },
  ],
  glasses: [
    { id: 'sun', pl: 'Ciemne okulary', en: 'Cool glasses', c: 100 },
    { id: 'star', pl: 'Gwiazdy', en: 'Star glasses', c: 350 },
    { id: 'nose', pl: 'Nos klauna', en: 'Red nose', c: 150 },
    { id: 'ski', pl: 'Gogle', en: 'Ski glasses', c: 600 },
  ],
  kart: [
    { id: 'red', pl: 'Czerwony', en: 'Red kart', c: 0 },
    { id: 'blue', pl: 'Lodowy', en: 'Blue kart', c: 450 },
    { id: 'banana', pl: 'Bananowy', en: 'Banana kart', c: 900 },
    { id: 'sleigh', pl: 'Złote sanie', en: "Santa's kart", c: 2000 },
  ],
}
export const HAT = {
  top: `<rect x="88" y="58" width="124" height="17" rx="8" fill="#2b3158"/><rect x="108" y="-8" width="84" height="70" rx="8" fill="#2b3158"/><path d="M176-8h8a8 8 0 0 1 8 8v58h-24q10-30 8-66" fill="#1d2340"/><rect x="108" y="38" width="84" height="16" fill="#d0505c"/>`,
  santa: `<path d="M90 72C92 14 160-12 206 22q30 22 36 62q-26-20-50-24z" fill="#d0505c"/><path d="M206 22q30 22 36 62q-20-16-40-22q14-18 4-40" fill="#a23a48"/><rect x="82" y="56" width="134" height="27" rx="13" fill="#fff"/><path d="M96 80h108q10-2 11-10q-60 10-130 4q4 6 11 6" fill="#cfe0fb"/><circle cx="242" cy="90" r="17" fill="#fff"/><path d="M257 82a17 17 0 0 1-26 21q20-2 26-21" fill="#cfe0fb"/>`,
  beanie: `<path d="M88 74Q90 14 150 14t62 60z" fill="#2f7bff"/><path d="M212 74Q210 24 168 16q24 26 18 58z" fill="#1549ae"/><path d="M92 50l16-12l16 12l16-12l16 12l16-12l16 12l16-10" stroke="#fff" stroke-width="7" fill="none"/><rect x="82" y="60" width="136" height="24" rx="12" fill="#cfe0fb"/><circle cx="150" cy="12" r="16" fill="#fff"/>`,
  elf: `<path d="M88 74Q120 30 178-8Q190 40 212 74z" fill="#4f9a75"/><path d="M178-8Q190 40 212 74h-34q8-40 0-82" fill="#377355"/><path d="M80 62l22 24l24-18l24 18l24-18l24 18l22-24l-16-8H96z" fill="#d0505c"/><circle cx="178" cy="-8" r="12" fill="#f3c969"/>`,
  crown: `<path d="M92 76L84 14l36 28l30-42l30 42l36-28l-8 62z" fill="#f3c969"/><path d="M208 76l8-62l-32 25l-6 37z" fill="#d99a00"/><rect x="90" y="64" width="120" height="17" rx="7" fill="#e6a91d"/><circle cx="150" cy="52" r="9" fill="#d0505c"/><circle cx="112" cy="58" r="6" fill="#2f7bff"/><circle cx="188" cy="58" r="6" fill="#2fbf4f"/>`,
}
export const GLA = {
  sun: `<path d="M92 98h116" stroke="#1d2340" stroke-width="7"/><rect x="100" y="92" width="44" height="32" rx="11" fill="#1d2340"/><rect x="156" y="92" width="44" height="32" rx="11" fill="#1d2340"/><path d="M108 100l12 0M164 100l12 0" stroke="#8fd3ff" stroke-width="5" stroke-linecap="round"/>`,
  star: `<path d="M136 108h28" stroke="#d0505c" stroke-width="7"/><path d="${starP(120, 108, 32)}${starP(180, 108, 32)}" fill="#d0505c"/><path d="${starP(120, 108, 20)}${starP(180, 108, 20)}" fill="#ffd91a"/>`,
  nose: `<circle cx="150" cy="128" r="17" fill="#d0505c"/><path d="M166 124a17 17 0 0 1-27 17q20 2 27-17" fill="#a23a48"/><circle cx="144" cy="121" r="5" fill="#fff"/>`,
  ski: `<path d="M84 106h132" stroke="#4f9a75" stroke-width="12"/><rect x="96" y="86" width="108" height="42" rx="20" fill="#fff"/><rect x="102" y="92" width="96" height="30" rx="15" fill="#ff8a3c"/><path d="M116 98l-6 16M130 98l-9 20" stroke="#ffe0a8" stroke-width="5" stroke-linecap="round"/>`,
}
// Every head has its centre at 150,110, so all hats and glasses fit everyone.
export const CHAR = {
  monkey: {
    pl: 'Małpka',
    en: 'Monkey',
    who: 'małpkę',
    c: '#9c5a28',
    d: '#7a421a',
    belly: '#f3c999',
    scarf: '#4f9a75',
    hat: 'santa',
  },
  deer: {
    pl: 'Renifer',
    en: 'Reindeer',
    who: 'renifera',
    c: '#b9793f',
    d: '#8f5628',
    belly: '#e6c49a',
    scarf: '#d0505c',
    hat: '',
  },
  sman: {
    pl: 'Bałwan',
    en: 'Snowman',
    who: 'bałwana',
    c: '#f4f7fc',
    d: '#c6d3e7',
    belly: '#ffffff',
    scarf: '#d0505c',
    hat: 'top',
    ew: '#d5e0ef',
  },
  pen: {
    pl: 'Pingwin',
    en: 'Penguin',
    who: 'pingwina',
    c: '#3f4870',
    d: '#2a3054',
    belly: '#ffffff',
    scarf: '#f3a03c',
    hat: 'beanie',
    ew: '#dbe4f0',
  },
  cat: { pl: 'Kotek', en: 'Cat', who: 'kotka', c: '#e39a56', d: '#bd7639', belly: '#f8e3c8', scarf: '#5b78b8', hat: 'elf' },
  dog: { pl: 'Piesek', en: 'Dog', who: 'pieska', c: '#dcbf93', d: '#b89a6c', belly: '#f6ead5', scarf: '#8a6fb0', hat: '' },
}
const BEHIND = {
  // behind the head: ears, antlers
  monkey: f =>
    `<circle cx="82" cy="112" r="27" fill="#9c5a28"/><circle cx="218" cy="112" r="27" fill="#7a421a"/>` +
    (f ? `<circle cx="82" cy="112" r="16" fill="#f3c999"/><circle cx="218" cy="112" r="16" fill="#dba877"/>` : ''),
  deer: f =>
    `<path d="M100 74Q58 54 56 4M66 42q-26 2-34-22M200 74Q242 54 244 4M234 42q26 2 34-22" stroke="#6b4a2c" stroke-width="13" fill="none" stroke-linecap="round"/><ellipse cx="72" cy="102" rx="32" ry="15" fill="#b9793f" transform="rotate(14 72 102)"/><ellipse cx="228" cy="102" rx="32" ry="15" fill="#8f5628" transform="rotate(-14 228 102)"/>` +
    (f
      ? `<ellipse cx="70" cy="102" rx="18" ry="7" fill="#e6c49a" transform="rotate(14 70 102)"/><ellipse cx="230" cy="102" rx="18" ry="7" fill="#d3ab7c" transform="rotate(-14 230 102)"/>`
      : ''),
  sman: () => '',
  pen: () =>
    `<path d="M104 236Q62 214 70 176q22 4 38 30z" fill="#3f4870"/><path d="M196 236q42-22 34-60q-22 4-38 30z" fill="#2a3054"/>`,
  cat: f =>
    `<path d="M82 106Q58 62 66 28q36 8 60 32z" fill="#e39a56"/><path d="M218 106q24-44 16-78q-36 8-60 32z" fill="#bd7639"/>` +
    (f
      ? `<path d="M84 88Q72 62 76 44q18 6 32 20z" fill="#f0b9a8"/><path d="M216 88q12-26 8-44q-18 6-32 20z" fill="#dd9f8e"/>`
      : ''),
  dog: () => '',
}
const muzzle = c => `<ellipse cx="150" cy="142" rx="43" ry="31" fill="${c}"/>`
const MASK = c => `<path d="M104 118q-4-42 46-32q50-10 46 32q-2 48-46 48t-46-48z" fill="${c}"/>`
const FRONT = {
  // muzzle
  monkey: () => MASK('#f3c999'),
  deer: () => muzzle('#e6c49a'),
  sman: () => '',
  pen: () => MASK('#ffffff'),
  cat: () =>
    `<path d="M136 50l5 22M150 47v26M164 50l-5 22" stroke="#bd7639" stroke-width="7" stroke-linecap="round"/>` +
    muzzle('#f8e3c8'),
  dog: () => `<ellipse cx="177" cy="104" rx="27" ry="30" fill="#a77d50"/>` + muzzle('#f6ead5'),
}
const NOSE = {
  monkey: `<ellipse cx="150" cy="127" rx="8" ry="5" fill="#6b3613"/>`,
  deer: `<circle cx="150" cy="124" r="14" fill="#d0505c"/><circle cx="145" cy="119" r="4" fill="#fff" opacity=".8"/>`,
  sman: `<path d="M144 117q34 2 62 15q-32 7-62 3q-9-9 0-18z" fill="#ee9440"/><path d="M144 135q30 4 62-3q-34-2-66-4q0 4 4 7z" fill="#cf7527"/>`,
  pen: `<path d="M126 120q24-12 48 0q-8 17-24 20q-16-3-24-20z" fill="#f3a03c"/><path d="M126 120q24 8 48 0q-8 17-24 20q-16-3-24-20z" fill="#d98524"/>`,
  cat: `<path d="M140 121h20l-10 11z" fill="#d9808a"/><path d="M104 134l-34-7M104 144l-34 5M196 134l34-7M196 144l34 5" stroke="#8a5a34" stroke-width="4" stroke-linecap="round"/>`,
  dog: `<ellipse cx="150" cy="125" rx="13" ry="9" fill="#2b2f4a"/><ellipse cx="146" cy="122" rx="4" ry="2.5" fill="#8b91b0"/>`,
}
const OVER = {
  dog: `<path d="M98 62Q58 60 54 106q0 44 24 48q24-6 22-50z" fill="#a77d50"/><path d="M202 62q40-2 44 44q0 44-24 48q-24-6-22-50z" fill="#86613a"/>`,
}
export function head(ch, front, mood, hat, gl) {
  const q = CHAR[ch],
    ew = q.ew || '#fff'
  let s =
    BEHIND[ch](front) +
    `<circle cx="150" cy="110" r="66" fill="${q.c}"/><path d="M212 88a66 66 0 0 1-104 73q78 8 104-73" fill="${q.d}"/>`
  if (front) {
    s += FRONT[ch]()
    const eye = (x, k) =>
      k === 'x'
        ? `<path d="M${x - 10} 98l20 20m0-20l-20 20" stroke="#1d2340" stroke-width="6" stroke-linecap="round"/>`
        : k === 'w'
          ? `<path d="M${x - 12} 110q12-14 24 0" stroke="#1d2340" stroke-width="6" fill="none" stroke-linecap="round"/>`
          : `<circle cx="${x}" cy="107" r="14" fill="${ew}"/><circle cx="${x + 2}" cy="109" r="8" fill="#1d2340"/><circle cx="${x + 5}" cy="105" r="3" fill="#fff"/>`
    s +=
      mood === 'dizzy'
        ? eye(126, 'x') + eye(174, 'x')
        : mood === 'silly'
          ? eye(126) + eye(174, 'w')
          : mood === 'joy'
            ? eye(126, 'w') + eye(174, 'w')
            : eye(126) + eye(174)
    s +=
      mood === 'dizzy'
        ? `<path d="M126 148q8-9 16 0t16 0t16 0" stroke="#6b3613" stroke-width="6" fill="none" stroke-linecap="round"/>`
        : mood === 'silly'
          ? `<path d="M124 140q26 18 52 0" stroke="#6b3613" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M146 148h24v12a12 12 0 0 1-24 0z" fill="#e87b8c"/>`
          : `<path d="M122 139h56q-4 24-28 24t-28-24z" fill="#6b2413"/><path d="M134 157q16-10 32 0q-14 11-32 0" fill="#e87b8c"/>`
    s += ch === 'sman' && gl === 'nose' ? '' : NOSE[ch]
    s +=
      `<ellipse cx="108" cy="132" rx="9" ry="6" fill="#f0908f" opacity=".7"/><ellipse cx="192" cy="132" rx="9" ry="6" fill="#f0908f" opacity=".7"/>` +
      (OVER[ch] || '') +
      (GLA[gl] || '')
  } else
    s +=
      (OVER[ch] || '') +
      (gl === 'ski'
        ? `<path d="M84 104q66 22 132 0" stroke="#4f9a75" stroke-width="12" fill="none"/>`
        : gl === 'sun' || gl === 'star'
          ? `<path d="M84 104h12M204 104h12" stroke="#1d2340" stroke-width="7"/>`
          : '')
  return s + (HAT[hat] || '')
}
const KC = {
  red: ['#d0505c', '#a23a48', '#f3c969'],
  blue: ['#4db8ff', '#1b6fc4', '#ffffff'],
  banana: ['#ffd60a', '#d99a00', '#7a421a'],
  sleigh: ['#b3152f', '#7a0c20', '#f3c969'],
  pen: ['#2f7bff', '#1549ae', '#fff'],
  deer: ['#4f9a75', '#377355', '#f3c969'],
  sman: ['#8a6fb0', '#66508a', '#fff'],
  monkey: ['#d0505c', '#a23a48', '#f3c969'],
  cat: ['#d9a441', '#b07f27', '#fff'],
  dog: ['#4fa3a3', '#357b7b', '#f3c969'],
}
export function kart(id, front) {
  const [a, b, c] = KC[id],
    sl = id === 'sleigh'
  let s = sl
    ? `<path d="M40 236v60q0 18 18 18h26M260 236v60q0 18-18 18h-26" stroke="#f3c969" stroke-width="13" fill="none" stroke-linecap="round"/><path d="M40 238q-22-4-16-24M260 238q22-4 16-24" stroke="#e6a91d" stroke-width="11" fill="none" stroke-linecap="round"/>`
    : `<rect x="18" y="232" width="56" height="86" rx="20" fill="#23264a"/><rect x="226" y="232" width="56" height="86" rx="20" fill="#23264a"/><path d="M28 254h36M28 274h36M28 294h36M236 254h36M236 274h36M236 294h36" stroke="#4a4f80" stroke-width="6"/><rect x="66" y="262" width="168" height="16" fill="#4a4f80"/>`
  s += `<path d="M72 216q78-24 156 0l12 66q2 24-22 24H82q-24 0-22-24z" fill="${a}"/><path d="M228 216l12 66q2 24-22 24H82q-15 0-20-10q100 6 140-20q12-26 6-66z" fill="${b}"/><path d="M80 226q70-20 140 0" stroke="#fff" stroke-width="6" fill="none" opacity=".55" stroke-linecap="round"/>`
  if (front)
    s += `<circle cx="94" cy="262" r="17" fill="#fff"/><circle cx="94" cy="262" r="10" fill="#ffe9a8"/><circle cx="206" cy="262" r="17" fill="#fff"/><circle cx="206" cy="262" r="10" fill="#ffe9a8"/><path d="${starP(150, 262, 27)}" fill="${c}"/><rect x="78" y="292" width="144" height="16" rx="8" fill="${c}"/>`
  else
    s += `<rect x="112" y="240" width="76" height="34" rx="9" fill="${c}"/><path d="${starP(150, 257, 15)}" fill="${a}"/><circle cx="98" cy="294" r="14" fill="#c4cce6"/><circle cx="98" cy="294" r="8" fill="#23264a"/><circle cx="202" cy="294" r="14" fill="#c4cce6"/><circle cx="202" cy="294" r="8" fill="#23264a"/>`
  if (id === 'banana')
    s += `<path d="M64 214q-22-20-16-44l12 2q2 26 34 38zM236 214q22-20 16-44l-12 2q-2 26-34 38z" fill="#ffd60a" stroke="#d99a00" stroke-width="4"/>`
  if (id === 'blue') s += `<path d="M70 306l8 16l8-16l8 22l9-22l9 14l8-14M180 306l8 14l9-14l9 22l8-22l8 16l8-16" fill="#dff1ff"/>`
  return s
}
export const BODY = (ch, front) => {
  const q = CHAR[ch]
  return (
    `<ellipse cx="150" cy="208" rx="50" ry="50" fill="${q.c}"/><path d="M196 190a50 50 0 0 1-60 66q50-6 60-66" fill="${q.d}"/>` +
    (front ? `<ellipse cx="150" cy="212" rx="28" ry="30" fill="${q.belly}"/>` : '') +
    `<path d="M112 174q38 24 76 0l6 16q-44 26-88 0z" fill="${q.scarf}"/>`
  )
}
export const ARMS = ch =>
  `<ellipse cx="150" cy="214" rx="34" ry="15" fill="none" stroke="#23264a" stroke-width="9"/><circle cx="116" cy="212" r="13" fill="${CHAR[ch].c}"/><circle cx="184" cy="212" r="13" fill="${CHAR[ch].d}"/>`
export const RVB = '0 -30 300 360'
export const rider = (front, mood, p) =>
  BODY(p.char, front) + head(p.char, front, mood, p.hat, p.glasses) + kart(p.kart, front) + (front ? ARMS(p.char) : '')
