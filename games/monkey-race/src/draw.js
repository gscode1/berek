// Draws the road, the race and the start screen on the canvas.
import { $, calm, clamp } from './helpers.js'
import { AIR, distance, lift, mode, paused, race, speed, storm, update } from './race.js'
import { PROP, armSpr, bodySpr, cardSpr, kartSpr, propSpr, riderSpr, rivSpr } from './sprites.js'
import { FAR, LAMP, dir, props, turn, way } from './track.js'

export const cv = $('cv')
const cx = cv.getContext('2d')
export let CW = 0,
  CH = 0,
  D = 1,
  bg = null
export function resize() {
  D = Math.min(2, devicePixelRatio || 1)
  CW = innerWidth
  CH = innerHeight
  cv.width = CW * D
  cv.height = CH * D
  buildBg()
}
function buildBg() {
  const hy = HY(),
    w = Math.ceil(CW * 1.4),
    h = Math.ceil(hy + 6),
    c = document.createElement('canvas')
  c.width = w * D
  c.height = h * D
  const g = c.getContext('2d')
  g.scale(D, D)
  const lg = (y0, y1, ...st) => {
    const q = g.createLinearGradient(0, y0, 0, y1)
    st.forEach((k, i) => q.addColorStop(i / (st.length - 1), k))
    return q
  }
  g.fillStyle = lg(0, h, '#2f3d69', '#4d5f90', '#8a8fb6', '#dcb9b0')
  g.fillRect(0, 0, w, h)
  let r = 11
  const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647
  g.fillStyle = '#fff'
  for (let i = 0; i < 80; i++) {
    g.globalAlpha = 0.25 + rnd() * 0.6
    g.beginPath()
    g.arc(rnd() * w, rnd() * h * 0.55, 0.6 + rnd() * 1.4, 0, 7)
    g.fill()
  }
  // northern lights
  for (const [y0, am, col, al] of [
    [0.2, 0.07, '#8fd6bd', 0.3],
    [0.29, 0.06, '#9fb6e6', 0.26],
  ]) {
    for (let x = 0; x < w; x += 3) {
      const y = h * (y0 + am * Math.sin((x / w) * 7 + y0 * 20) + 0.03 * Math.sin((x / w) * 19)),
        len = h * (0.2 + 0.07 * Math.sin((x / w) * 11 + 1)),
        q = g.createLinearGradient(0, y - len, 0, y + h * 0.03)
      q.addColorStop(0, col + '00')
      q.addColorStop(0.8, col + 'ff')
      q.addColorStop(1, col + '00')
      g.globalAlpha = al * (0.55 + 0.45 * Math.sin((x / w) * 9 + 0.6))
      g.fillStyle = q
      g.fillRect(x, y - len, 3.3, len + h * 0.03)
    }
  }
  g.globalAlpha = 1
  const mx = w * 0.7,
    my = h * 0.4,
    mr = Math.min(46, h * 0.15),
    ha = g.createRadialGradient(mx, my, mr * 0.8, mx, my, mr * 3.4)
  ha.addColorStop(0, '#fff1cc66')
  ha.addColorStop(1, '#fff1cc00')
  g.fillStyle = ha
  g.fillRect(mx - mr * 4, my - mr * 4, mr * 8, mr * 8)
  g.fillStyle = '#f1e7ca'
  g.beginPath()
  g.arc(mx, my, mr, 0, 7)
  g.fill()
  g.fillStyle = '#dfd2ab'
  for (const [a, b, q] of [
    [-0.3, -0.2, 0.2],
    [0.3, 0.3, 0.26],
    [0.25, -0.4, 0.13],
  ]) {
    g.beginPath()
    g.arc(mx + a * mr, my + b * mr, q * mr, 0, 7)
    g.fill()
  }
  // mountains: a lit side, a side in shadow and a snow cap
  const range = (base, hi, st, lit, sh, cap, capS) => {
    for (let x = -st * 0.4; x < w + st; x += st * (0.62 + rnd() * 0.3)) {
      const ph = hi * (0.6 + rnd() * 0.4),
        a = st * (0.62 + rnd() * 0.2),
        y = base - ph,
        k = x + a * 0.12
      g.fillStyle = lit
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + a, base + 4)
      g.lineTo(x - a, base + 4)
      g.fill()
      g.fillStyle = sh
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(k, y + ph * 0.35)
      g.lineTo(x - a * 0.06, y + ph * 0.62)
      g.lineTo(x + a * 0.2, base + 4)
      g.lineTo(x - a, base + 4)
      g.fill()
      g.fillStyle = cap
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + a * 0.34, y + ph * 0.34)
      g.lineTo(x + a * 0.2, y + ph * 0.3)
      g.lineTo(x + a * 0.12, y + ph * 0.41)
      g.lineTo(k - a * 0.05, y + ph * 0.3)
      g.fill()
      g.fillStyle = capS
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(k - a * 0.05, y + ph * 0.3)
      g.lineTo(x - a * 0.1, y + ph * 0.4)
      g.lineTo(x - a * 0.2, y + ph * 0.29)
      g.lineTo(x - a * 0.33, y + ph * 0.33)
      g.fill()
    }
  }
  range(h * 0.95, h * 0.44, Math.max(150, w * 0.17), '#98a5cb', '#7f8db6', '#eef0f7', '#c6cfe4')
  g.fillStyle = lg(h * 0.6, h, '#dcb9b000', '#d9c3c955')
  g.fillRect(0, h * 0.6, w, h * 0.4)
  range(h, h * 0.27, Math.max(110, w * 0.12), '#8396bd', '#6c80aa', '#e6ebf5', '#b9c5dd')
  const roll = (y, am, f, ph, col) => {
    g.fillStyle = col
    g.beginPath()
    g.moveTo(0, h)
    for (let x = 0; x <= w + 8; x += 8) g.lineTo(x, y - am * Math.sin(x * f + ph) - am * 0.4 * Math.sin(x * f * 2.3 + ph))
    g.lineTo(w, h)
    g.fill()
  }
  roll(h * 0.92, h * 0.03, 0.012, 0, '#a9b8d4')
  const firs = (y, q0, q1, gap, cols) => {
      for (let x = 0; x < w; x += gap * (0.5 + rnd())) {
        const q = q0 + rnd() * (q1 - q0)
        g.fillStyle = pick2(cols)
        for (const [a, b, ww] of [
          [0, 0.5, 0.2],
          [0.25, 0.78, 0.28],
          [0.5, 1, 0.36],
        ]) {
          g.beginPath()
          g.moveTo(x, y - q + q * a)
          g.lineTo(x + q * ww, y - q + q * b)
          g.lineTo(x - q * ww, y - q + q * b)
          g.fill()
        }
      }
    },
    pick2 = a => a[Math.floor(rnd() * a.length)]
  firs(h * 0.94, 10, 20, 13, ['#7189ad', '#7c93b5'])
  roll(h * 0.965, h * 0.018, 0.017, 2, '#bccae0')
  for (const f of [0.12, 0.17, 0.225, 0.4, 0.46, 0.8, 0.86]) {
    const x = w * f,
      b = h * 0.975,
      q = 17 + rnd() * 8
    g.fillStyle = '#7a4b50'
    g.fillRect(x, b - q * 0.7, q * 1.25, q * 0.7)
    g.fillStyle = '#613a42'
    g.fillRect(x + q * 0.85, b - q * 0.7, q * 0.4, q * 0.7)
    g.fillStyle = '#eef2f8'
    g.beginPath()
    g.moveTo(x - 4, b - q * 0.62)
    g.lineTo(x + q * 0.62, b - q * 1.35)
    g.lineTo(x + q * 1.25 + 4, b - q * 0.62)
    g.fill()
    g.fillStyle = '#ffdf97'
    g.fillRect(x + q * 0.18, b - q * 0.48, q * 0.24, q * 0.26)
    g.fillRect(x + q * 0.55, b - q * 0.48, q * 0.24, q * 0.26)
  }
  firs(h, 18, 38, 34, ['#4a6488', '#55709a', '#41597c'])
  bg = { c, w, h }
  // the glow of lamps and headlights
  const gl = document.createElement('canvas')
  gl.width = gl.height = 128
  const q = gl.getContext('2d'),
    rg = q.createRadialGradient(64, 64, 2, 64, 64, 64)
  rg.addColorStop(0, '#ffe6aacc')
  rg.addColorStop(0.35, '#ffdc9455')
  rg.addColorStop(1, '#ffdc9400')
  q.fillStyle = rg
  q.fillRect(0, 0, 128, 128)
  glow = gl
}
let glow = null
const HY = () => CH * (CW > CH ? 0.37 : 0.38)
const GY = () => CH * (CW > CH ? 0.93 : 0.83)
export const LW = () => Math.min(CW * 0.3, CH * 0.27)
// The picture is drawn from distances: z is how far ahead of the kart, l is the lane (-1, 0, 1).
// dev: how far the road has turned aside at z. It is 0 at the kart.
const dev = z => way(distance + z) - way(distance) - dir(distance) * z
export const S = z => 1 / (1 + z)
export const X = (l, s) => CW / 2 + (l + dev(1 / s - 1)) * LW() * s
export const Y = s => HY() + (GY() - HY()) * s
function put(sp, l, s, wl, dy = 0, rot = 0, sx = 1) {
  if (!sp) return
  const w = wl * LW() * s,
    h = (w * sp.height) / sp.width
  cx.save()
  cx.translate(X(l, s), Y(s) + dy)
  if (rot) cx.rotate(rot)
  cx.scale(sx, 1)
  cx.drawImage(sp, -w / 2, -h, w, h)
  cx.restore()
}
function shadow(l, s, wl) {
  cx.fillStyle = '#1d234033'
  cx.beginPath()
  cx.ellipse(X(l, s), Y(s), (wl * LW() * s) / 2, wl * LW() * s * 0.09, 0, 0, 7)
  cx.fill()
}
/** A picture to choose. Far away it is larger than the road allows, because a child has to recognise it at once. */
function card(sp, l, s, wl, dy) {
  const lane = Math.max(LW() * s, Math.min(130, CW * 0.29, CH * 0.24)),
    x = clamp(X(0, s), lane * 1.5, CW - lane * 1.5) + l * lane,
    w = wl * lane,
    h = (w * sp.height) / sp.width
  cx.fillStyle = '#1d234033'
  cx.beginPath()
  cx.ellipse(x, Y(s), lane / 2, lane * 0.09, 0, 0, 7)
  cx.fill()
  cx.drawImage(sp, x - w / 2, Y(s) + dy - h, w, h)
}
/** A strip of road from z1 to z2 between l1 and l2, with enough points for a smooth curve. */
function ribbon(z1, z2, l1, l2, c) {
  const a = S(z1),
    b = S(z2),
    n = Math.max(1, Math.ceil(Math.log(a / b) * 12)),
    L = LW(),
    x = [],
    w = [],
    y = []
  for (let i = 0; i <= n; i++) {
    const s = a * Math.pow(b / a, i / n)
    x.push(CW / 2 + dev(1 / s - 1) * L * s)
    w.push(L * s)
    y.push(Y(s))
  }
  cx.fillStyle = c
  cx.beginPath()
  cx.moveTo(x[0] + l1 * w[0], y[0])
  for (let i = 1; i <= n; i++) cx.lineTo(x[i] + l1 * w[i], y[i])
  for (let i = n; i >= 0; i--) cx.lineTo(x[i] + l2 * w[i], y[i])
  cx.fill()
}
function draw(now) {
  cx.setTransform(D, 0, 0, D, 0, 0)

  cx.drawImage(bg.c, clamp(-CW * 0.2 - dir(distance) * CW * 0.055, -CW * 0.4, 0), 0, bg.w, bg.h)
  const hy = HY(),
    near = -0.46,
    end = 60
  const gr = cx.createLinearGradient(0, hy, 0, CH)
  gr.addColorStop(0, '#b9c7de')
  gr.addColorStop(0.35, '#c9d5e7')
  gr.addColorStop(1, '#dbe4f0')
  cx.fillStyle = gr
  cx.fillRect(0, hy, CW, CH - hy)
  // snowdrifts
  for (const d of [-1, 1]) {
    ribbon(near, end, d * 2.0, d * 2.5, '#b7c5dc')
    ribbon(near, end, d * 1.66, d * 2.12, '#edf1f8')
  }
  const rd = cx.createLinearGradient(0, hy, 0, CH)
  rd.addColorStop(0, '#a3aeca')
  rd.addColorStop(0.16, '#7e8caf')
  rd.addColorStop(1, '#5d6b8f')
  ribbon(near, end, -1.72, 1.72, '#dccfd3')
  // Long stripes: about 2 a second even in turbo. Flashing 3 times a second can trigger seizures.
  const L = 1.3,
    ph = distance % (2 * L)
  for (let n = 17; n >= -1; n--) {
    const z1 = n * L - ph,
      z2 = z1 + L
    if (((n % 2) + 2) % 2 && z2 > near) for (const d of [-1, 1]) ribbon(Math.max(z1, near), z2, d * 1.58, d * 1.72, '#c27a80')
  }
  ribbon(near, end, -1.58, 1.58, rd)
  for (const l of [-1, 0, 1]) for (const d of [-0.27, 0.27]) ribbon(near, 9, l + d - 0.07, l + d + 0.07, '#53618414') // tyre tracks
  for (const d of [-1, 1]) ribbon(near, end, d * 1.4, d * 1.58, '#e6ecf533') // frost
  for (let n = 17; n >= -1; n--) {
    const z1 = n * L - ph,
      z2 = z1 + L
    if (((n % 2) + 2) % 2 && z2 > near)
      for (const l of [-0.5, 0.5]) ribbon(Math.max(z1, near), z2, l - 0.028, l + 0.028, '#d3dcea')
  }
  const hz = cx.createLinearGradient(0, hy, 0, hy + (GY() - hy) * 0.16)
  hz.addColorStop(0, '#c3cde2ee')
  hz.addColorStop(1, '#c3cde200')
  cx.fillStyle = hz
  cx.fillRect(0, hy, CW, (GY() - hy) * 0.16)
  const lit = (l, s, w, dy, a) => {
    if (!glow) return
    const q = w * LW() * s
    cx.globalAlpha = a
    cx.drawImage(glow, X(l, s) - q / 2, Y(s) - dy * LW() * s - q / 2, q, q)
    cx.globalAlpha = 1
  }
  const fade = z => clamp((FAR - z) / 7, 0, 1)
  const list = props.map(p => ({
    z: p.z,
    f: () => {
      const s = S(p.z),
        w = PROP[p.t][2],
        l = p.side * p.off
      cx.globalAlpha = fade(p.z)
      if (p.t !== 'drift' && p.t !== 'cabin') shadow(l, s, w)
      cx.globalAlpha = fade(p.z)
      put(propSpr(p.t), l, s, w, 0, 0, p.flip || 1)
      cx.globalAlpha = 1
    },
  }))
  // lamps with strings of lights, which show where the road turns
  const BULB = ['#e58a8f', '#f3d58a', '#8fc3e0', '#9fd0ae'],
    TOP = 1.42
  for (let k = Math.floor((distance - 0.4) / LAMP); k * LAMP < distance + FAR; k++)
    for (const d of [-1, 1]) {
      const z = k * LAMP - distance,
        z2 = z + LAMP,
        l = d * 2.2
      if (z2 < FAR)
        list.push({
          z: z2 + 0.01,
          f: () => {
            const n = 9,
              a = Math.max(z, -0.5),
              pt = t => {
                const q = a + (z2 - a) * t,
                  u = (q - z) / LAMP,
                  s = S(q)
                return [X(l, s), Y(s) - (TOP - u * (1 - u) * 1.5) * LW() * s, s]
              }
            cx.globalAlpha = fade(z2)
            cx.strokeStyle = '#39466b'
            cx.lineWidth = Math.max(0.8, LW() * 0.012 * S(Math.max(z, 0)))
            cx.beginPath()
            for (let i = 0; i <= n; i++) {
              const q = pt(i / n)
              i ? cx.lineTo(q[0], q[1]) : cx.moveTo(q[0], q[1])
            }
            cx.stroke()
            for (let i = 0; i < 8; i++) {
              const u = (i + 0.5) / 8,
                q = z + LAMP * u
              if (q < -0.5) continue
              const s = S(q),
                x = X(l, s),
                y = Y(s) - (TOP - u * (1 - u) * 1.5) * LW() * s,
                radius = Math.max(1.2, LW() * 0.05 * s)
              cx.fillStyle = BULB[(i + k * 8) & 3]
              cx.beginPath()
              cx.ellipse(x, y + radius * 0.8, radius * 0.8, radius * 1.1, 0, 0, 7)
              cx.fill()
            }
            cx.globalAlpha = 1
          },
        })
      if (z > -0.5)
        list.push({
          z,
          f: () => {
            const s = S(z),
              a = fade(z)
            cx.save()
            cx.globalAlpha = a * 0.6
            cx.translate(X(l - d * 0.35, s), Y(s))
            cx.scale(1, 0.24)
            if (glow) cx.drawImage(glow, -LW() * s * 1.2, -LW() * s * 1.2, LW() * s * 2.4, LW() * s * 2.4)
            cx.restore()
            cx.globalAlpha = a
            put(propSpr('lamp'), l, s, PROP.lamp[2])
            cx.globalAlpha = 1
            lit(l, s, 1.5, 1.43, a * 0.85)
          },
        })
    }
  if (mode === 'race') {
    const g = race
    g.items.forEach(i =>
      list.push({
        z: i.z,
        f: () => {
          const s = S(i.z)
          if (i.t === 'coin' || i.t === 'box' || i.t === 'ball' || i.t === 'yeti') shadow(i.l, s, PROP[i.t][2])
          put(
            propSpr(i.t),
            i.l,
            s,
            PROP[i.t][2],
            i.t === 'coin' || i.t === 'box' ? -LW() * s * ((i.up ? 1 : 0.1) + 0.03 * Math.sin(now / 420)) : 0,
            0,
            i.t === 'coin' && !calm ? 0.8 + 0.2 * Math.cos(now / 450) : 1,
          )
        },
      }),
    )
    g.rivals.forEach(
      r =>
        r.z > -0.62 &&
        list.push({
          z: r.z,
          f: () => {
            const s = S(r.z),
              k = r.air / AIR
            shadow(r.x, s, 0.8)
            put(
              rivSpr(r.id),
              r.x,
              s,
              CW > CH ? 0.72 : 0.82,
              -3.4 * k * (1 - k) * LW() * s,
              clamp((r.vx || 0) * 0.07 + turn(distance + r.z) * speed * 0.12, -0.2, 0.2),
            )
          },
        }),
    )
    if (g.gate)
      g.gate.o.forEach((w, i) =>
        list.push({
          z: g.gate.z,
          f: () => {
            const s = S(g.gate.z),
              on = g.lane === i - 1,
              pop = Math.min(1, g.t * 3)
            card(cardSpr(w), i - 1, s, (on ? 0.99 : 0.9) * pop, calm ? 0 : Math.sin(now / 200 + i * 2) * 3)
          },
        }),
      )
    list.push({ z: 0, f: me })
  }
  list.sort((a, b) => b.z - a.z).forEach(o => o.f())
  function me() {
    const tilt = race.lean,
      sp = race.spin > 0 ? Math.cos(race.spin * 5.712) : 1
    if (glow && race.spin <= 0) {
      cx.save()
      cx.globalAlpha = 0.42
      cx.translate(X(race.x + race.lean * 0.8, 0.72), Y(0.72))
      cx.scale(1, 0.5)
      cx.drawImage(glow, -LW() * 0.62, -LW() * 0.62, LW() * 1.24, LW() * 1.24)
      cx.restore()
    }
    shadow(race.x, 1, 0.9)
    if ((race.turbo > 0 || race.boost > 0) && race.drag <= 0)
      for (const d of [-0.17, 0.17]) {
        const k = (race.turbo > 0 ? 0.22 : 0.12) + (calm ? 0 : Math.sin(now / 170 + d * 9) * 0.035),
          x = X(race.x + d, 1),
          y = Y(1) - LW() * (0.1 + lift())
        cx.fillStyle = '#ff7a1a'
        cx.beginPath()
        cx.ellipse(x, y + LW() * k * 0.6, LW() * 0.075, LW() * k, 0, 0, 7)
        cx.fill()
        cx.fillStyle = '#ffe45c'
        cx.beginPath()
        cx.ellipse(x, y + LW() * k * 0.4, LW() * 0.04, LW() * k * 0.6, 0, 0, 7)
        cx.fill()
      }
    const front = race.spin > 0 ? sp < 0 : race.face > 0 && race.spin <= 0
    const kw = CW > CH ? 0.8 : 0.95,
      up = -lift() * LW() + (speed > 1 && !calm ? Math.sin(now / 260) * 1.5 : 0),
      sq = race.spin > 0 ? Math.max(0.25, Math.abs(sp)) : 1 - Math.abs(tilt) * 0.35,
      side = tilt * 0.34
    // The driver leans more than the kart, and the wheels stay on the road.
    put(bodySpr(front, front ? race.mood : '-'), race.x + side, 1, kw, up, tilt * 1.15, sq)
    put(kartSpr(front), race.x, 1, kw, up, tilt * 0.5, sq)
    if (front) put(armSpr(), race.x + side * 0.5, 1, kw, up, tilt * 0.7, sq)
    race.parts.forEach(p => {
      cx.fillStyle = p.c
      cx.globalAlpha = Math.min(1, p.t * 2)
      cx.beginPath()
      cx.arc(X(p.x, 1), Y(1) + p.y * LW(), p.r * LW(), 0, 7)
      cx.fill()
    })
    cx.globalAlpha = 1
  }
  if (mode === 'menu') {
    // the driver on the start screen
    const side = CW > CH && CH <= 560,
      top = $('menu').querySelector('.top').getBoundingClientRect().bottom,
      bot = side ? CH - 8 : $('menu').querySelector('.low').getBoundingClientRect().top,
      mx = side ? CW * 0.21 : CW / 2,
      sp = riderSpr(true, Math.floor(now / 2600) % 3 === 1 ? 'silly' : 'joy')
    if (sp) {
      const h = Math.min(bot - top + 6, side ? CW * 0.4 : CW * 1.05, 430),
        w = (h * sp.width) / sp.height,
        y = bot - 4 + (calm ? 0 : Math.sin(now / 300) * 2)
      $('who').style.visibility = h > 60 ? '' : 'hidden'
      if (h > 60) {
        cx.fillStyle = '#1d234044'
        cx.beginPath()
        cx.ellipse(mx, y - h * 0.03, w * 0.46, h * 0.045, 0, 0, 7)
        cx.fill()
        cx.drawImage(sp, mx - w / 2, y - h, w, h)
      }
    }
  }
  if (!calm) {
    cx.fillStyle = '#ffffffcc'
    const n = storm > 0 ? 90 : 32
    while (flakes.length < 150)
      flakes.push({ x: Math.random(), y: Math.random(), r: 1 + Math.random() * 2.6, v: 0.035 + Math.random() * 0.05 })
    cx.beginPath()
    for (let i = 0; i < n; i++) {
      const f = flakes[i]
      f.y += f.v * 0.016 * (1 + speed * 0.18)
      f.x += (f.x - 0.5) * speed * 0.0006
      if (f.y > 1 || f.x < 0 || f.x > 1) {
        f.y = f.y > 1 ? 0 : Math.random() * 0.6
        f.x = Math.random()
      }
      const x = f.x * CW,
        y = f.y * CH
      cx.moveTo(x + f.r, y)
      cx.arc(x, y, f.r, 0, 7)
    }
    cx.fill()
  }
}
const flakes = []
let last = 0
export function loop(t) {
  const dt = Math.min(0.05, (t - last) / 1000 || 0)
  last = t
  if (!paused && mode !== 'shop' && mode !== 'end') {
    update(dt)
    draw(t)
  }
  requestAnimationFrame(loop)
}
