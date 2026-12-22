// Packs each test game into one HTML file and writes the static site to dist/.
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import crypto from 'node:crypto'

const root = import.meta.dirname
const dist = path.join(root, 'dist')
const read = file => fs.readFileSync(path.join(root, file))
// A second origin that must never be reached by the hostile game.
const probe = process.env.PROBE_ORIGIN ?? 'http://127.0.0.1:8098'

function png(size, [r, g, b]) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data])
    const out = Buffer.alloc(body.length + 8)
    out.writeUInt32BE(data.length)
    body.copy(out, 4)
    out.writeUInt32BE(zlib.crc32(body), body.length + 4)
    return out
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(size, 0)
  head.writeUInt32BE(size, 4)
  head.set([8, 2], 8)
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(size * 3, Buffer.from([r, g, b]))])
  const pixels = zlib.deflateSync(Buffer.concat(Array(size).fill(row)))
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', head), chunk('IDAT', pixels), chunk('IEND', Buffer.alloc(0)),
  ])
}

function melody() {
  const rate = 22050
  const notes = [523, 659, 784, 1047]
  const length = Math.floor(rate * 0.35)
  const wav = Buffer.alloc(44 + notes.length * length * 2)
  wav.write('RIFF', 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate * 2, 28)
  wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34)
  wav.write('data', 36); wav.writeUInt32LE(wav.length - 44, 40)
  notes.forEach((hz, n) => {
    for (let i = 0; i < length; i++) {
      const fade = 1 - i / length
      wav.writeInt16LE(Math.sin(2 * Math.PI * hz * i / rate) * fade * 16000, 44 + (n * length + i) * 2)
    }
  })
  return wav
}

const policy = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; " +
  'img-src data: blob:; media-src data: blob:; font-src data: blob:; connect-src data: blob:'

// Keeps library code from closing the script element or starting an HTML comment in it.
const inline = code => String(code).replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')

function pack(id, { version, assets = {}, scripts = [] }) {
  const files = Object.fromEntries(Object.entries(assets).map(([name, [type, data]]) =>
    [name, { type, data: data.toString('base64') }]))
  const head = [
    `<meta http-equiv="Content-Security-Policy" content="${policy}">`,
    `<script>window.__berek = ${inline(JSON.stringify({ version, probe, files }))}</script>`,
    ...[read('sdk.js'), ...scripts].map(code => `<script>${inline(code)}</script>`),
  ].join('\n')
  const html = String(read(`games/${id}/index.html`))
    .replace('<!-- packed -->', () => head)
    .replace('<!-- main -->', () => `<script>${inline(read(`games/${id}/main.js`))}</script>`)
  fs.writeFileSync(path.join(dist, `games/${id}-${version}.html`), html)
  return html.length
}

fs.rmSync(dist, { recursive: true, force: true })
fs.mkdirSync(path.join(dist, 'games'), { recursive: true })
fs.cpSync(path.join(root, 'portal'), dist, { recursive: true })
fs.writeFileSync(path.join(dist, 'icon.png'), png(180, [208, 80, 92]))

const font = 'node_modules/@fontsource/baloo-2/files/baloo-2-latin-700-normal.woff2'
const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#00ff00"/></svg>'
for (const version of [1, 2]) {
  const size = pack('test', {
    version,
    scripts: [read('node_modules/phaser/dist/phaser.min.js')],
    assets: {
      'red.png': ['image/png', png(64, [255, 0, 0])],
      'green.svg': ['image/svg+xml', Buffer.from(svg)],
      'font.woff2': ['font/woff2', read(font)],
      'melody.wav': ['audio/wav', melody()],
      // Fills the package up to nearly 5 MB, the limit for a game.
      'padding.bin': ['application/octet-stream', crypto.randomBytes(2_350_000)],
    },
  })
  console.log(`test ${version}: ${(size / 1e6).toFixed(2)} MB`)
}
pack('hostile', { version: 1 })

// A new shell version whenever any portal file changes.
const shell = crypto.createHash('sha256')
for (const file of fs.readdirSync(path.join(root, 'portal')).sort()) shell.update(read(`portal/${file}`))
const sw = path.join(dist, 'sw.js')
fs.writeFileSync(sw, fs.readFileSync(sw, 'utf8').replace('SHELL_VERSION', shell.digest('hex').slice(0, 12)))
