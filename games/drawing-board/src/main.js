// Free drawing. The picture is kept, so a child can go on tomorrow.
import { connect } from 'sdk'
import { sfx } from 'kit'

const COLOURS = ['#22252e', '#e0453a', '#f28c28', '#f7cf3c', '#4aa651', '#3f7fd6', '#8a55c9', '#f08db8', '#8b5a34', '#ffffff']
const SIZES = [6, 16, 40]
const MIRRORS = [1, 2, 6] // copies of every line around the middle
const [WIDTH, HEIGHT] = [1200, 900]
const UNDO = 12

const $ = id => document.getElementById(id)
const sheet = $('sheet')
sheet.width = WIDTH
sheet.height = HEIGHT
const draw = sheet.getContext('2d', { willReadFrequently: true })
const berek = await connect()
const chosen = { colour: COLOURS[5], size: SIZES[1], mirror: 1 }
const before = [] // earlier pictures, newest last
const fingers = new Map()
let saving

function clear() {
  draw.fillStyle = '#fff'
  draw.fillRect(0, 0, WIDTH, HEIGHT)
}
clear()
if (typeof berek.saved?.picture === 'string' && berek.saved.picture.startsWith('data:image/')) {
  const image = new Image()
  image.src = berek.saved.picture
  await image.decode().then(() => draw.drawImage(image, 0, 0), () => {})
}

function remember() {
  before.push(draw.getImageData(0, 0, WIDTH, HEIGHT))
  if (before.length > UNDO) before.shift()
  showTools()
}
const save = () => {
  clearTimeout(saving)
  saving = undefined
  return berek.save({ picture: sheet.toDataURL('image/jpeg', 0.85) })
}
function saveSoon() {
  clearTimeout(saving)
  saving = setTimeout(save, 1500)
}

/** From the screen to the sheet, which is shown whole in the middle of its element. */
function place(event) {
  const box = sheet.getBoundingClientRect()
  const scale = Math.min(box.width / WIDTH, box.height / HEIGHT)
  return [
    (event.clientX - box.left - (box.width - WIDTH * scale) / 2) / scale,
    (event.clientY - box.top - (box.height - HEIGHT * scale) / 2) / scale,
  ]
}

function line([x1, y1], [x2, y2]) {
  draw.strokeStyle = chosen.colour
  draw.lineWidth = chosen.size
  draw.lineCap = 'round'
  const stroke = flip => {
    draw.beginPath()
    draw.moveTo(flip * (x1 - WIDTH / 2), y1 - HEIGHT / 2)
    draw.lineTo(flip * (x2 - WIDTH / 2), y2 - HEIGHT / 2)
    draw.stroke()
  }
  draw.save()
  draw.translate(WIDTH / 2, HEIGHT / 2)
  // Two copies are a mirror. Six are a snowflake: three turns, each with its mirror.
  for (let turn = 0; turn < Math.max(1, chosen.mirror / 2); turn++) {
    stroke(1)
    if (chosen.mirror > 1) stroke(-1)
    draw.rotate((4 * Math.PI) / chosen.mirror)
  }
  draw.restore()
}

sheet.addEventListener('pointerdown', event => {
  if (!fingers.size) remember()
  sheet.setPointerCapture(event.pointerId)
  const at = place(event)
  fingers.set(event.pointerId, at)
  line(at, at)
})
sheet.addEventListener('pointermove', event => {
  const last = fingers.get(event.pointerId)
  if (!last) return
  let from = last
  for (const step of event.getCoalescedEvents?.() ?? [event]) {
    const to = place(step)
    line(from, to)
    from = to
  }
  fingers.set(event.pointerId, from)
})
for (const end of ['pointerup', 'pointercancel']) sheet.addEventListener(end, event => {
  if (fingers.delete(event.pointerId) && !fingers.size) saveSoon()
})

const icon = path => `<svg viewBox="0 0 24 24" width="26" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`
const MIRROR_ICONS = {
  1: '<path d="M5 17Q9 5 12 12t7-5"/>',
  2: '<path d="M12 3v18" stroke-dasharray="2 4"/><path d="M8 7l-4 10h4zM16 7l4 10h-4z"/>',
  6: '<path d="M12 3v18M4 7.5l16 9M20 7.5l-16 9"/>',
}
function button(content, label, pressed, action, style = '') {
  const element = document.createElement('button')
  element.innerHTML = content
  element.ariaLabel = label
  if (pressed !== undefined) element.ariaPressed = String(pressed)
  element.style.cssText = style
  element.onclick = () => {
    sfx.tap()
    action()
    showTools()
  }
  return element
}
function showTools() {
  $('colours').replaceChildren(...COLOURS.map(colour => button('', colour, chosen.colour === colour, () => (chosen.colour = colour), `--colour:${colour}`)))
  const undo = button(icon('<path d="M9 5L4 10l5 5M4 10h10a5 5 0 0 1 0 10h-3"/>'), 'Undo', undefined, () => {
    draw.putImageData(before.pop(), 0, 0)
    saveSoon()
  })
  undo.disabled = !before.length
  $('more').replaceChildren(
    ...SIZES.map((size, i) => button(`<i style="width:${8 + i * 9}px;height:${8 + i * 9}px"></i>`, `${size}`, chosen.size === size, () => (chosen.size = size))),
    ...MIRRORS.map(mirror => button(icon(MIRROR_ICONS[mirror]), `Mirror ${mirror}`, chosen.mirror === mirror, () => (chosen.mirror = mirror))),
    undo,
    // An empty sheet can be undone like a line, so it does not ask.
    button(icon('<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5"/>'), 'New sheet', undefined, () => { remember(); clear(); saveSoon() }),
  )
}
berek.onPause(() => saving && save())
showTools()
