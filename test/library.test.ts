import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { readCatalogue } from '../contract/catalogue.ts'
import type { Catalogue } from '../portal/src/types.ts'
import { createApp } from '../server/app.ts'
import { openLibrary, Problem } from '../server/library.ts'
import { openStore } from '../server/store.ts'
import { serve } from '../tools/serve.ts'

const builtIn = { id: 'maze', version: 'v', title: { en: 'Built in' }, description: {}, languages: [], skills: [], authors: [], license: '', credits: [], file: 'games/maze.v.json', bytes: 1 }
const SITE: Catalogue = { name: 'Home', languages: ['en'], games: [builtIn], skills: { 'math.addition': { title: { en: 'Adding' }, items: { '1+1': '1+1' } } } }
const packed = (text: string) => ({ format: 1, html: `<title>${text}</title>`, files: {} })
const info = { title: { en: 'Maze' }, ages: [4, 9], labels: ['scary'], skills: ['math.addition'] }

/** A catalogue on a real web server, whose files a test can change. */
async function publish(t: { after(action: () => unknown): void }, id = 'smith') {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'berek-catalogue-'))
  const { url, requests, close } = await serve(folder)
  t.after(async () => {
    await close()
    fs.rmSync(folder, { recursive: true })
  })
  const entry = (game: string, content: unknown, more: object = {}) => {
    const text = JSON.stringify(content)
    fs.writeFileSync(path.join(folder, `${game}.json`), text)
    return { id: game, version: 'v1', file: `${game}.json`, bytes: Buffer.byteLength(text), sha256: createHash('sha256').update(text).digest('hex'), info, ...more }
  }
  const write = (...games: object[]) => fs.writeFileSync(path.join(folder, 'catalogue.json'), JSON.stringify({ format: 1, id, name: 'Smith', games }))
  return { url, requests, folder, entry, write }
}
function start() {
  const store = openStore(':memory:')
  const library = openLibrary(store, () => SITE)
  return { store, library }
}
const ids = (library: ReturnType<typeof openLibrary>) => library.catalogue().games.map(game => game.id)

test('an own game gets a free id, and a new version keeps it', () => {
  const { library } = start()
  const id = library.addOwn({ packed: packed('one'), info: { title: { pl: 'Żółty Wąż!' } } })
  assert.equal(id, 'local-zolty-waz')
  assert.equal(library.addOwn({ packed: packed('other'), info: { title: { pl: 'Żółty wąż' } } }), 'local-zolty-waz-2')
  const before = library.catalogue().games.find(game => game.id === id)!
  assert.equal(library.addOwn({ id, packed: packed('two') }), id)
  const after = library.catalogue().games.find(game => game.id === id)!
  assert.notEqual(after.file, before.file)
  assert.deepEqual(after.title, before.title)
  assert.equal(library.file(before.file), null)
  assert.match(String(Buffer.from(library.file(after.file)!)), /two/)
  for (const wrong of [{}, { packed: { format: 2, html: 'x' }, info }, { packed: { format: 1, html: ' ' }, info }, { packed: packed('x'), info: {} }, { packed: packed('x'), info: { ...info, skills: ['math.none'] } },
    { packed: packed('x'), info: { ...info, subject: [['math']] } }, { packed: packed('x'), info: { ...info, credits: [{ path: 'a', source: 'b', author: 'c', license: [['MIT']] }] } }, { id: 'maze', packed: packed('x') }])
    assert.throws(() => library.addOwn(wrong), Problem)
})

test('a built-in game can be taken out and brought back', () => {
  const { library } = start()
  library.remove('maze')
  assert.deepEqual(ids(library), [])
  assert.deepEqual(library.games().map(game => game.hidden), [true])
  library.restore('maze')
  assert.deepEqual(ids(library), ['maze'])
})

test('a game from a catalogue is copied, and changes only when a parent installs it again', async t => {
  const { library } = start()
  const { url, folder, entry, write } = await publish(t)
  write(entry('maze', packed('one')))
  assert.equal(await library.addCatalogue(`${url}catalogue.json`), 'smith')
  assert.match(String(await library.addCatalogue(url).catch(error => error.message)), /already in the list/)
  assert.equal((await library.try('smith', 'maze')).packed.html, '<title>one</title>')
  assert.deepEqual(ids(library), ['maze'], 'trying adds nothing')
  assert.equal(await library.install('smith', 'maze'), 'smith_maze')
  assert.deepEqual(ids(library), ['smith_maze', 'maze'], 'the same name does not mix with a built-in game')

  const first = library.catalogue().games[0]!
  write(entry('maze', packed('two'), { version: 'v2', info: { ...info, labels: ['fighting'] } }))
  const [offer] = await library.offers('smith')
  assert.notEqual(offer!.sha256, library.games()[0]!.sha256)
  assert.equal(library.catalogue().games[0]!.file, first.file)
  await library.install('smith', 'maze')
  assert.deepEqual(library.catalogue().games[0]!.labels, ['fighting'])

  write(entry('maze', packed('two'), { withdrawn: 'It does not work any more' }))
  await library.offers('smith')
  await assert.rejects(library.install('smith', 'maze'), /does not work any more/)
  fs.rmSync(path.join(folder, 'catalogue.json'))
  library.removeCatalogue('smith')
  assert.deepEqual(ids(library), ['smith_maze', 'maze'], 'the copy stays')
})

test('a catalogue cannot deliver something else, or from somewhere else', async t => {
  const { library } = start()
  const { url, requests, folder, entry, write } = await publish(t)
  const good = entry('good', packed('good'))
  write({ ...good, id: 'hash', sha256: '0'.repeat(64) }, { ...good, id: 'size', bytes: good.bytes - 1 }, entry('text', 'no game'), { ...good, id: 'skill', info: { ...info, skills: ['math.none'] } },
    { ...good, id: 'sdk', info: { ...info, sdk: 2, ages: 'any', description: { en: {} } } }, { ...good, id: 'needs', info: { ...info, needs: ['room'] } }, { ...good, id: 'big', bytes: 6_000_000 },
    ...['https://other.example/x.json', '//other.example/x.json', '../x.json', '/x.json', 'a/../../x.json', 'x.json?a'].map((file, n) => ({ ...good, id: `file-${n}`, file })),
    { ...good, id: '../up' }, { ...good, id: 'title', info: { title: { en: {} } } }, {})
  await library.addCatalogue(url)
  const offers = await library.offers('smith')
  assert.deepEqual(offers.map(({ id, problem }) => [id, Boolean(problem)]), [['hash', false], ['size', false], ['text', false], ['skill', true], ['sdk', true], ['needs', true], ['big', true]])
  assert.deepEqual(offers.find(({ id }) => id === 'sdk')!.info.description, {}, 'nothing unchecked is shown')
  const before = requests.length
  for (const { id, problem } of offers) {
    await assert.rejects(library.install('smith', id), Problem)
    if (problem) assert.equal(requests.filter(address => address.includes(id)).length, 0)
  }
  assert.ok(requests.length > before)
  assert.deepEqual(ids(library), ['maze'])
  fs.writeFileSync(path.join(folder, 'catalogue.json'), JSON.stringify({ format: 1, id: 'other', name: 'Other', games: [good] }))
  await assert.rejects(library.offers('smith'), /different catalogue/)
  for (const address of ['http://example.com/', 'file:///etc/passwd', 'https://a:b@example.com/', 'https://example.com/?x', 'no address'])
    await assert.rejects(library.addCatalogue(address), Problem)
  for (const wrong of [null, {}, { format: 2 }, { format: 1, id: 'berek', name: 'x', games: [] }, { format: 1, id: 'x_y', name: 'x', games: [] }]) assert.throws(() => readCatalogue(wrong, {}))
})

test('only a parent changes the games, and a stranger does not see them', async () => {
  const { store, library } = start()
  const app = createApp(store, library)
  store.setPassword('correct horse')
  const device = store.addDevice('Tablet')
  const parent = store.addParent(store.device(device)!)
  const call = async (method: string, address: string, token: string, body?: object) => {
    const reply = await app.request(address, { method, headers: { Authorization: `Bearer ${token}` }, body: body && JSON.stringify(body) })
    return { status: reply.status, body: (await reply.json()) as any }
  }
  for (const [method, address] of [['GET', 'games'], ['POST', 'games'], ['DELETE', 'games/maze'], ['POST', 'games/maze/restore'], ['POST', 'catalogues'], ['GET', 'catalogues/x'], ['GET', 'catalogues/x/y'], ['POST', 'catalogues/x/y'], ['DELETE', 'catalogues/x']] as const)
    assert.equal((await call(method, `/parents/${address}`, device, method === 'POST' ? {} : undefined)).status, 403)
  assert.deepEqual((await call('POST', '/parents/games', parent, { packed: packed('x'), info })).body, { id: 'local-maze' })
  const refused = await call('POST', '/parents/games', parent, { packed: {}, info })
  assert.deepEqual([refused.status, refused.body.text], [422, 'this is not a packed game'])
  assert.deepEqual((await call('GET', '/catalogue', device)).body.games.map((game: any) => game.id), ['local-maze', 'maze'])
  assert.deepEqual((await call('GET', '/catalogue', '')).body, { name: 'Home', languages: ['en'], server: true, games: [], skills: {} })
})
