// SVG pictures turned into canvases, which are fast to draw. A sprite is null until its picture has loaded.
import { ARMS, BODY, CHAR, RVB, head, kart, rider } from './characters.js'
import { player } from './player.js'
import { WORDS, coinS, starP, svg } from './words.js'

const cache = {}
function sprite(key, vb, inner, w) {
  if (cache[key]) return cache[key].c
  const [, , vw, vh] = vb.split(' ').map(Number),
    h = Math.round((w * vh) / vw),
    o = (cache[key] = { c: null }),
    im = new Image()
  im.onload = () => {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    c.getContext('2d').drawImage(im, 0, 0, w, h)
    o.c = c
  }
  im.src = 'data:image/svg+xml,' + encodeURIComponent(svg(vb, inner(), w, h))
  return null
}
export const kartSpr = front => sprite(['k', front, player.kart].join(), RVB, () => kart(player.kart, front), 420)
export const bodySpr = (front, mood) =>
  sprite(
    ['b', player.char, front, mood, player.hat, player.glasses].join(),
    RVB,
    () => BODY(player.char, front) + head(player.char, front, mood, player.hat, player.glasses),
    420,
  )
export const armSpr = () => sprite('arms' + player.char, RVB, () => ARMS(player.char), 420)
export const riderSpr = (front, mood) =>
  sprite(
    ['r', player.char, front, mood, player.hat, player.glasses, player.kart].join(),
    RVB,
    () => rider(front, mood, player),
    420,
  )
export const rivSpr = id =>
  sprite('riv' + id, RVB, () => BODY(id, false) + head(id, false, '-', CHAR[id].hat, '') + kart(id, false), 300)
export const cardSpr = w =>
  sprite(
    'card' + w,
    '0 0 200 250',
    () =>
      `<path d="M14 214h172q14 0 14 14M14 236h160q26 0 26-24" stroke="#c98a10" stroke-width="9" fill="none" stroke-linecap="round"/><path d="M50 214v20M150 214v20" stroke="#c98a10" stroke-width="9"/><rect x="16" y="168" width="168" height="48" rx="8" fill="#d0505c"/><path d="M184 176v32a8 8 0 0 1-8 8H24q-6 0-8-6q110 2 140-42h20a8 8 0 0 1 8 8" fill="#a23a48"/><rect x="88" y="168" width="24" height="48" fill="#f3c969"/><rect x="6" y="4" width="188" height="172" rx="28" fill="#c98a10"/><rect x="6" y="0" width="188" height="172" rx="28" fill="#f3c969"/><rect x="16" y="10" width="168" height="152" rx="20" fill="#eaf2ff"/><g transform="translate(34 20) scale(1.32)">${WORDS[w].art}</g>`,
    300,
  )
export const PROP = {
  tree: [
    '0 0 200 280',
    () =>
      `<rect x="86" y="230" width="28" height="44" fill="#6b3613"/><path d="M100 90L186 240H14z" fill="#148a55"/><path d="M100 90L186 240h-70q10-80-16-150" fill="#0c6440"/><path d="M100 46l66 116H34z" fill="#1a9e62"/><path d="M100 46l66 116h-54q8-60-12-116" fill="#0f7349"/><path d="M100 46l24 42q-24 14-48 0zM34 162l14-24q12 16 26 4q14 16 28 2q14 14 28 0q12 10 22-6l14 24z" fill="#fff"/><path d="${starP(100, 34, 28)}" fill="#f3c969"/><circle cx="66" cy="196" r="10" fill="#d0505c"/><circle cx="112" cy="210" r="10" fill="#f3c969"/><circle cx="148" cy="198" r="10" fill="#4db8ff"/><circle cx="96" cy="124" r="9" fill="#d0505c"/><circle cx="124" cy="112" r="8" fill="#4db8ff"/>`,
    1.5,
  ],
  pine: [
    '0 0 200 280',
    () =>
      `<rect x="88" y="236" width="24" height="40" fill="#5a2f16"/><path d="M100 10L176 244H24z" fill="#1d6b6a"/><path d="M100 10l76 234h-60q14-120-16-234" fill="#134b52"/><path d="M100 10l24 74q-24 18-48 0zM60 134l18-10l22 14l22-14l18 10l-6-20H66z" fill="#eef5ff"/>`,
    1.6,
  ],
  snowman: [
    '0 0 200 260',
    () =>
      `<path d="M46 140L8 104M154 140l38-36" stroke="#6b3613" stroke-width="8" stroke-linecap="round"/><circle cx="100" cy="196" r="60" fill="#fff"/><path d="M154 172a60 60 0 0 1-92 70q74 0 92-70" fill="#cfe0fb"/><circle cx="100" cy="102" r="42" fill="#fff"/><path d="M138 86a42 42 0 0 1-64 48q50 0 64-48" fill="#cfe0fb"/><circle cx="86" cy="94" r="6" fill="#1d2340"/><circle cx="114" cy="94" r="6" fill="#1d2340"/><path d="M100 102l-40 10l40 6z" fill="#ff7a1a"/><path d="M62 132q38 22 76 0l4 16q-42 22-84 0z" fill="#d0505c"/><rect x="54" y="54" width="92" height="12" rx="6" fill="#1d2340"/><rect x="70" y="6" width="60" height="52" rx="6" fill="#1d2340"/><circle cx="100" cy="180" r="6" fill="#1d2340"/><circle cx="100" cy="206" r="6" fill="#1d2340"/>`,
    1,
  ],
  cane: [
    '0 0 140 280',
    () =>
      `<path d="M46 272V74a34 34 0 0 1 68 0v18" stroke="#fff" stroke-width="28" fill="none" stroke-linecap="round"/><path d="M46 272V74a34 34 0 0 1 68 0v18" stroke="#d0505c" stroke-width="28" fill="none" stroke-dasharray="24 24"/>`,
    0.75,
  ],
  gift: [
    '0 0 200 200',
    () =>
      `<rect x="20" y="70" width="160" height="126" rx="10" fill="#8a7fc0"/><path d="M180 90v96a10 10 0 0 1-10 10H40q100-20 110-126h20a10 10 0 0 1 10 10" fill="#6a60a0"/><rect x="10" y="54" width="180" height="34" rx="9" fill="#a49ad2"/><rect x="84" y="54" width="32" height="142" fill="#f3c969"/><path d="M100 54Q50 50 54 24t46 30Q150 50 146 24t-46 30" fill="none" stroke="#f3c969" stroke-width="14"/>`,
    0.9,
  ],
  box: [
    '0 0 200 200',
    () =>
      `<rect x="14" y="62" width="172" height="132" rx="14" fill="#d0505c"/><path d="M186 80v100a14 14 0 0 1-14 14H40q104-26 116-132h16a14 14 0 0 1 14 14" fill="#a23a48"/><rect x="6" y="46" width="188" height="36" rx="11" fill="#dd7480"/><path d="M100 46Q50 44 52 18t48 28Q150 44 148 18t-48 28" fill="none" stroke="#f3c969" stroke-width="15"/><text x="100" y="172" font-family="'Baloo 2',sans-serif" font-weight="700" font-size="104" text-anchor="middle" fill="#fff">?</text>`,
    0.72,
  ],
  coin: ['0 0 100 100', () => coinS(50, 50, 46), 0.4],
  lamp: [
    '0 0 120 400',
    () =>
      `<ellipse cx="60" cy="388" rx="44" ry="12" fill="#eef2f8"/><path d="M60 388V92" stroke="#39466b" stroke-width="11" stroke-linecap="round"/><path d="M64 388V92" stroke="#55648d" stroke-width="3"/><path d="M36 40h48l8 56H28z" fill="#39466b"/><path d="M43 47h34l6 42H37z" fill="#ffe2a0"/><path d="M60 47h17l6 42H60z" fill="#f7cf80"/><path d="M26 40L60 12l34 28z" fill="#39466b"/><path d="M26 38q8-10 16-8q18-20 36 0q10-2 16 8q-34 8-68 0" fill="#eef2f8"/><path d="M44 118q16 14 32 0l-4 20l-12-10l-12 10z" fill="#c9515c"/><circle cx="60" cy="122" r="6" fill="#f3c969"/>`,
    0.52,
  ],
  cabin: [
    '0 0 320 270',
    () =>
      `<ellipse cx="160" cy="256" rx="150" ry="13" fill="#a9b9d3"/><path d="M48 128h224v126H48z" fill="#8a5a4a"/><path d="M200 128h72v126h-72z" fill="#74483c"/><path d="M48 152h224M48 178h224M48 204h224M48 230h224" stroke="#6b4136" stroke-width="4" opacity=".6"/><path d="M206 40h32v60h-32z" fill="#74483c"/><path d="M200 34h44v14h-44z" fill="#eef2f8"/><path d="M160 22L12 138q10 16 26 6L160 56l122 88q16 10 26-6z" fill="#eef2f8"/><path d="M160 22l148 116q-10 16-26 6L160 56z" fill="#cdd9ea"/><path d="M160 58l104 74H56z" fill="#9a6856"/><circle cx="160" cy="104" r="15" fill="#ffe2a0"/><rect x="72" y="162" width="52" height="46" rx="5" fill="#ffe2a0"/><path d="M98 162v46M72 185h52" stroke="#6b4136" stroke-width="5"/><rect x="208" y="162" width="44" height="46" rx="5" fill="#f7cf80"/><path d="M230 162v46M208 185h44" stroke="#5d382e" stroke-width="5"/><path d="M68 208h60v9H68zM204 208h52v9h-52z" fill="#eef2f8"/><path d="M142 254v-66q0-18 18-18t18 18v66z" fill="#5a7f6a"/><circle cx="160" cy="194" r="12" fill="none" stroke="#c9515c" stroke-width="6"/>`,
    2.3,
  ],
  drift: [
    '0 0 300 90',
    () =>
      `<path d="M4 88Q40 26 104 34Q150-4 214 40Q270 44 296 88z" fill="#e6ecf5"/><path d="M296 88Q270 44 214 40Q190 22 166 20Q206 52 176 88z" fill="#c3d0e3"/>`,
    1.9,
  ],
  sign: [
    '0 0 240 200',
    () =>
      `<path d="M50 90v104M190 90v104" stroke="#39466b" stroke-width="11"/><rect x="10" y="20" width="220" height="92" rx="14" fill="#c9515c"/><rect x="18" y="28" width="204" height="76" rx="9" fill="#eef2f8"/><path d="M42 40h26l26 26l-26 26H42l26-26zM102 40h26l26 26l-26 26h-26l26-26zM162 40h26l26 26l-26 26h-26l26-26z" fill="#c9515c"/><path d="M10 28q6-16 34-12q30-14 66 0q40-12 74 0q36-6 46 12q-110 10-220 0" fill="#fff"/>`,
    1.15,
  ],
  ramp: [
    '0 0 200 130',
    () =>
      `<path d="M8 128L38 34h124l30 94z" fill="#5aa7d6"/><path d="M162 34l30 94h-34L142 34z" fill="#3f86b5"/><path d="M34 34h132v-12H34z" fill="#e3edf8"/><path d="M62 112l38-26l38 26M68 82l32-22l32 22" stroke="#f3cf6b" stroke-width="13" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
    0.95,
  ],
  bigramp: [
    '0 0 620 130',
    () =>
      `<path d="M6 128L52 34h516l46 94z" fill="#5aa7d6"/><path d="M568 34l46 94h-40L540 34z" fill="#3f86b5"/><path d="M46 34h528v-12H46z" fill="#e3edf8"/>${[110, 310, 510].map(x => `<path d="M${x - 40} 112l40-26l40 26M${x - 34} 82l34-22l34 22" stroke="#f3cf6b" stroke-width="13" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`).join('')}`,
    3.1,
  ],
  ball: [
    '0 0 200 200',
    () =>
      `<circle cx="100" cy="102" r="94" fill="#e9eff9"/><path d="M190 76a94 94 0 0 1-150 98q120 4 150-98" fill="#b4c3e2"/><path d="M34 60q14-24 36-32M150 40q14 10 20 24" stroke="#b4c3e2" stroke-width="9" fill="none" stroke-linecap="round"/><circle cx="70" cy="96" r="17" fill="#fff"/><circle cx="130" cy="96" r="17" fill="#fff"/><circle cx="73" cy="100" r="9" fill="#2b3358"/><circle cx="127" cy="100" r="9" fill="#2b3358"/><path d="M46 68l38 16M154 68l-38 16" stroke="#2b3358" stroke-width="11" stroke-linecap="round"/><path d="M66 146q34-30 68 0z" fill="#2b3358"/><path d="M84 134l8 11l8-13l8 13l8-11" fill="#fff"/>`,
    0.86,
  ],
  yeti: [
    '0 0 240 270',
    () =>
      `<path d="M52 150Q4 130 14 66q18-12 30 4q2 40 34 52zM188 150q48-20 38-84q-18-12-30 4q-2 40-34 52z" fill="#6f9fc4"/><path d="M12 66l-4-20l14 10l6-18l10 18l12-8l-4 22zM228 66l4-20l-14 10l-6-18l-10 18l-12-8l4 22z" fill="#e9eff9"/><path d="M120 34c56 0 80 44 80 110l8 96l-26-12l-14 24l-24-16l-24 18l-24-18l-24 16l-14-24l-26 12l8-96C40 78 64 34 120 34z" fill="#8ab8d9"/><path d="M200 144l8 96l-26-12l-14 24l-24-16q40-90 18-190q38 24 38 98" fill="#6f9fc4"/><path d="M74 54Q48 40 56 8q22 8 40 32zM166 54q26-14 18-46q-22 8-40 32z" fill="#e8d9b0"/><path d="M70 92q50-34 100 0q12 70-50 72q-62-2-50-72z" fill="#d5e6f3"/><circle cx="98" cy="100" r="17" fill="#fff"/><circle cx="142" cy="100" r="17" fill="#fff"/><circle cx="101" cy="103" r="8" fill="#2b3358"/><circle cx="139" cy="103" r="8" fill="#2b3358"/><path d="M74 74l36 14M166 74l-36 14" stroke="#3d5f86" stroke-width="11" stroke-linecap="round"/><path d="M82 126h76q-2 34-38 34t-38-34z" fill="#5b2c4a"/><path d="M90 126h16l-8 17zM134 126h16l-8 17z" fill="#fff"/><path d="M104 152q16-12 32 0q-14 10-32 0" fill="#d98a9c"/>`,
    1.05,
  ],
  lake: [
    '0 0 640 190',
    () =>
      `<ellipse cx="320" cy="130" rx="316" ry="58" fill="#dce7f5"/><ellipse cx="320" cy="134" rx="292" ry="46" fill="#3f7fae"/><path d="M60 146q30-12 60 0t60 0M460 150q30-12 60 0t60 0" stroke="#7fb4d8" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M236 140Q230 34 320 28q90 6 84 112z" fill="#6c8fa8"/><path d="M404 140q6-106-84-112q50 40 40 112z" fill="#567890"/><path d="M256 86q64-44 128 0q8 50-6 54H262q-14-4-6-54z" fill="#5b2c4a"/><path d="M258 84l14 24l14-34l14 32l20-36l20 36l14-32l14 34l14-24q-64-44-124 0z" fill="#fff"/><circle cx="282" cy="54" r="12" fill="#fff"/><circle cx="358" cy="54" r="12" fill="#fff"/><circle cx="285" cy="57" r="6" fill="#2b3358"/><circle cx="355" cy="57" r="6" fill="#2b3358"/>`,
    3.15,
  ],
  finish: [
    '0 0 640 330',
    () => {
      let c = ''
      for (let i = 0; i < 16; i++)
        for (let j = 0; j < 3; j++)
          c += `<rect x="${40 + i * 35}" y="${34 + j * 28}" width="35" height="28" fill="${(i + j) % 2 ? '#fff' : '#1d2340'}"/>`
      return `<rect x="14" y="24" width="34" height="306" rx="10" fill="#d0505c"/><rect x="592" y="24" width="34" height="306" rx="10" fill="#d0505c"/><path d="M14 80l34-26M14 150l34-26M14 220l34-26M14 290l34-26M592 80l34-26M592 150l34-26M592 220l34-26M592 290l34-26" stroke="#fff" stroke-width="14"/>${c}<path d="M36 30q284-34 568 0l-4 16q-280-30-560 0z" fill="#fff"/><path d="${starP(320, 40, 40)}" fill="#f3c969"/>`
    },
    3.9,
  ],
}
export const propSpr = t => sprite('p' + t, PROP[t][0], PROP[t][1], PROP[t][2] > 3 ? 640 : t === 'coin' ? 100 : 240)
