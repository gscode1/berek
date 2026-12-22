const $ = id => document.getElementById(id)
const results = {}
let context
let melody

function record(name, value) {
  results[name] = value
  $('results').replaceChildren(...Object.entries(results).map(([key, text]) => {
    const item = document.createElement('li')
    item.textContent = `${key}: ${text}`
    item.className = String(text).startsWith('FAIL') ? 'fail' : ''
    return item
  }))
  parent.postMessage({ type: 'report', results, version: berek.version }, '*')
}

async function check(name, action) {
  const limit = new Promise((_, fail) => setTimeout(() => fail(new Error('no answer in 10 s')), 10_000))
  try {
    record(name, await Promise.race([action(), limit]) ?? 'ok')
  } catch (error) {
    record(name, `FAIL ${error.message}`)
  }
}

const expect = (condition, text) => { if (!condition) throw new Error(text) }

async function image(name) {
  const picture = new Image()
  picture.src = berek.asset(name)
  await picture.decode()
  return picture
}

const isColour = ([r, g], name) => name === 'red.png' ? r > 200 && g < 50 : g > 200 && r < 50

async function onCanvas(name) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 8, height: 8 })
  const pen = canvas.getContext('2d')
  pen.drawImage(await image(name), 0, 0, 8, 8)
  expect(isColour(pen.getImageData(4, 4, 1, 1).data, name), 'wrong colour')
}

async function onWebgl(name) {
  const gl = document.createElement('canvas').getContext('webgl')
  expect(gl, 'no WebGL')
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, await image(name))
  gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer())
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, gl.getParameter(gl.TEXTURE_BINDING_2D), 0)
  const pixel = new Uint8Array(4)
  gl.readPixels(4, 4, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
  expect(isColour(pixel, name), 'wrong colour')
}

async function font() {
  const face = await new FontFace('Bundled', `url(${berek.asset('font.woff2')})`).load()
  document.fonts.add(face)
  document.querySelector('h1').style.fontFamily = 'Bundled'
}

const phaser = () => new Promise((done, fail) => {
  new Phaser.Game({
    type: Phaser.AUTO, parent: 'phaser', width: 280, height: 100, backgroundColor: '#cfe0fb', banner: false,
    scene: {
      preload() {
        this.load.on('loaderror', file => fail(new Error(`could not load ${file.key}`)))
        this.load.image('red', berek.asset('red.png'))
        this.load.audio('melody', { url: berek.asset('melody.wav'), type: 'wav' })
      },
      create() {
        this.tweens.add({ targets: this.add.image(40, 50, 'red'), x: 240, duration: 1500, yoyo: true, repeat: -1 })
        this.cache.audio.exists('melody') ? done() : fail(new Error('sound missing'))
      },
    },
  })
})

// iOS stops the audio context when the screen locks, so every tap wakes it again.
const wake = () => context && context.state !== 'running' ? context.resume() : undefined

async function playBuffer(on) {
  const before = on.state
  if (on.state !== 'running') await on.resume()
  const source = on.createBufferSource()
  source.buffer = melody
  source.connect(on.destination)
  source.start()
  // A context can claim to run while its clock stands still.
  const clock = on.currentTime
  await new Promise(done => setTimeout(done, 400))
  return `${before} to ${on.state}, clock ${on.currentTime > clock ? 'moves' : 'STANDS STILL'}`
}

const ways = {
  'same context': () => playBuffer(context),
  'new context': async () => {
    await context.close().catch(() => {})
    context = new (window.AudioContext ?? window.webkitAudioContext)()
    return playBuffer(context)
  },
  'audio element': async () => {
    const audio = new Audio(berek.asset('melody.wav'))
    await audio.play()
    return 'playing'
  },
}

function soundRow(name, way) {
  const row = document.createElement('p')
  row.append(`${name}: `)
  const button = (text, action) =>
    row.append(Object.assign(document.createElement('button'), { textContent: text, onclick: action }))
  button('Play', async () => {
    try {
      record(`log, ${name}`, `${await ways[way]()}, session ${navigator.audioSession?.type ?? 'unknown'}`)
    } catch (error) {
      record(`log, ${name}`, `FAIL ${error.name} ${error.message}`.slice(0, 200))
    }
  })
  button('Heard it', () => record(`sound, ${name}`, 'heard'))
  button('Silence', () => record(`sound, ${name}`, 'FAIL not heard'))
  $('sounds').append(row)
}

soundRow('normal', 'same context')
for (const situation of ['muted', 'after locking']) {
  for (const way of Object.keys(ways)) soundRow(`${situation}, ${way}`, way)
}

berek.connect().then(({ saved, source, loadMs }) => {
  const starts = (saved?.starts ?? 0) + 1
  const reloaded = Boolean(saved?.reloading)
  berek.save({ starts })
  $('version').textContent = berek.version
  $('info').textContent = `Start number ${starts}, from ${source}, ${loadMs === null ? 'reloaded' : `ready in ${loadMs} ms`}.`

  $('start').onclick = async () => {
    const Context = window.AudioContext ?? window.webkitAudioContext
    context = new Context()
    // Without this, the iPad's silent switch also mutes games.
    if (navigator.audioSession) navigator.audioSession.type = 'playback'
    $('start').hidden = true
    $('game').hidden = false
    if (reloaded) record('reload', 'ok, saved data came back')
    else record('start', `${source}, ${loadMs} ms, start number ${starts}`)
    await check('sound unlocked by tap', async () => {
      await wake()
      expect(context.state === 'running', context.state)
    })
    await check('sound decoded', async () => {
      const bytes = await (await fetch(berek.asset('melody.wav'))).arrayBuffer()
      melody = await context.decodeAudioData(bytes)
    })
    for (const name of ['red.png', 'green.svg']) {
      await check(`${name} on canvas`, () => onCanvas(name))
      await check(`${name} in WebGL`, () => onWebgl(name))
    }
    await check('font', font)
    await check('Phaser image and sound', phaser)
    record(reloaded ? 'checks after reload' : 'checks', 'finished')
  }

  $('reload').onclick = () => {
    berek.save({ starts, reloading: true })
    setTimeout(() => location.reload(), 300)
  }
})

berek.onPause(() => context?.suspend())
berek.onResume(() => { if (context) wake()?.catch(() => {}) })
