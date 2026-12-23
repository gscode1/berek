// The author's page: a game in the real player, next to a live list of what it reports.
// It is served by `npm run dev` only and is not part of the published site.
import { playTime } from './playtime.ts'
import type { RoundRecord } from './records.ts'
import { allRecords, deleteEverything, device } from './store.ts'
import type { Catalogue } from './types.ts'

const find = (id: string) => document.getElementById(id)!
const frame = find('game') as HTMLIFrameElement
const game = new URLSearchParams(location.search).get('game')

const SIZES: [name: string, width: string, height: string][] = [
  ['Full', '100%', '100%'], ['Phone', '360px', '740px'], ['Phone, landscape', '740px', '360px'], ['Tablet', '768px', '1024px'],
]
for (const [name, width, height] of SIZES) {
  const button = document.createElement('button')
  button.textContent = name
  button.onclick = () => Object.assign(frame.style, { width, height })
  find('sizes').append(button)
}

async function open() {
  frame.src = `player.html?game=${game}`
  await new Promise(resolve => (frame.onload = resolve))
  const problems: string[] = await (await fetch('problems.json')).json()
  find('problems').textContent = problems.join('\n')
}
find('reload').onclick = open

const { languages, games }: Catalogue = await (await fetch('catalogue.json')).json()
for (const code of new Set([...languages, ...games.find(({ id }) => id === game)?.languages ?? []])) {
  const button = document.createElement('button')
  button.textContent = code
  button.onclick = () => {
    device.set('language', code)
    void open()
  }
  find('sizes').append(button)
}
find('clear').onclick = async () => {
  await deleteEverything()
  await open()
}

function line(text: string, className = '') {
  const item = document.createElement('li')
  item.textContent = text
  item.className = className
  return item
}

let shown = ''
setInterval(async () => {
  const records = await allRecords()
  find('time').textContent = `Playing time today: ${playTime(records).find(played => played.game === game)?.today ?? 0} s, written on pause and every 15 s`
  const rounds = records.filter((record): record is RoundRecord => record.kind === 'round' && record.data.game === game)
  const text = JSON.stringify(rounds)
  if (text === shown) return
  shown = text
  find('log').replaceChildren(...rounds.toSorted((a, b) => (a.data.start < b.data.start ? 1 : -1)).flatMap(({ data }) => [
    line(`${data.start.slice(11, 19)}, ${data.seconds} s, ${data.completed ? 'completed' : 'open or not completed'}`, 'round'),
    ...data.answers.toReversed().map(({ time: _, correct, ...answer }) =>
      line(`${correct ? '✓' : '✗'} ${Object.entries(answer).map(([key, value]) => `${key}: ${value}`).join(', ')}`, correct ? '' : 'wrong')),
  ]))
}, 500)

void open()
