import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { gamePage } from '../portal/src/page.ts'
import { checkInfo } from '../contract/info.ts'
import { loadSite, root } from '../tools/content.ts'
import { pack } from '../tools/pack.ts'
import { gameProblems } from '../tools/validate.ts'

const info = {
  sdk: 1, title: { en: 'A' }, description: { en: 'B' }, ages: [5, 7], skills: ['local-math.adding'], authors: ['me'], license: 'MIT',
  credits: [{ path: 'assets/', source: 'own' }],
}
const page = (body: string, head = '') => `<!DOCTYPE html>\n<html lang="en"><head>${head}</head><body>${body}</body></html>`

/** Writes a private site into a temporary folder. */
function site(files: Record<string, string | object>, settings: object = { content: ['.'] }) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'berek-test-'))
  const all = {
    'site.json': settings,
    'skills/local-math.adding.json': { title: { en: 'Adding' }, items: { '1p1': '1 + 1' } },
    'games/local-a/game.json': info,
    'games/local-a/index.html': page('<img src="assets/dot.svg">', '<link rel="stylesheet" href="src/style.css">') .replace('</body>', '<script type="module" src="src/main.js"></script></body>'),
    'games/local-a/src/main.js': `import { connect } from 'sdk'\nimport { plan } from 'kit'\nconst berek = await connect()\nconsole.log(plan([], {}), berek.asset('assets/data.json'))`,
    'games/local-a/src/style.css': 'body { background: url(../assets/dot.svg) }',
    'games/local-a/assets/dot.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>',
    'games/local-a/assets/data.json': { a: 1 },
    ...files,
  }
  for (const [name, content] of Object.entries(all)) {
    fs.mkdirSync(path.dirname(path.join(folder, name)), { recursive: true })
    fs.writeFileSync(path.join(folder, name), typeof content === 'string' ? content : JSON.stringify(content))
  }
  fs.copyFileSync(path.join(root, 'games/times-table-bridge/cover.webp'), path.join(folder, 'games/local-a/cover.webp'))
  return path.join(folder, 'site.json')
}
const problems = (files: Record<string, string | object>, settings?: object) => loadSite(site(files, settings)).problems.join('\n')

test('our own content is valid', () => {
  const own = loadSite()
  assert.deepEqual(own.problems, [])
  for (const game of own.games) assert.deepEqual(gameProblems(game), [], game.id)
})

test('a private site is valid, alone and together with our content', () => {
  assert.equal(problems({}), '')
  const both = loadSite(site({}, { content: [root, '.'] }))
  assert.deepEqual(both.problems, [])
  assert.ok(both.games.some(game => game.id === 'local-a') && both.games.some(game => game.id === 'times-table-bridge'))
})

test('mistakes in content are named', () => {
  assert.match(problems({ 'games/b/game.json': info, 'games/b/index.html': '' }), /must start with "local-"/)
  assert.match(problems({ 'games/local-a/game.json': { ...info, skills: ['math.none'] } }), /there is no skill "math.none"/)
  assert.match(problems({ 'games/local-a/game.json': { ...info, needs: ['room'] } }), /does not have/)
  assert.match(problems({ 'games/local-a/game.json': { ...info, languages: ['english'] } }), /"languages" must list/)
  assert.match(problems({ 'games/local-a.html': page('') }), /already a game "local-a"[^]*needs a <title>/)
  assert.match(problems({ 'games/local-a/game.json': '{' }), /JSON/)
  assert.match(problems({ 'skills/local-math.adding.json': { title: { en: 'A' }, items: { a: 'a' }, replaced: { b: 'c' } } }), /"b" is replaced by "c"/)
  assert.match(problems({}, { content: ['.', '.'] }), /already has a/)
  assert.match(problems({}, { content: ['.'], theme: 'dark' }), /unknown field "theme"/)
})

test('a private game needs only a title, and one of ours needs everything', () => {
  const check = (data: object, official: boolean, files: string[] = []) => {
    const found: string[] = []
    checkInfo(data as Record<string, unknown>, { skills: {}, files, complete: official }, text => found.push(text))
    return found.join('\n')
  }
  assert.equal(check({ title: { pl: 'A' } }, false, ['assets/a.png']), '')
  assert.match(check({ description: { en: 'A' } }, false), /"title"/)
  const missing = check({ title: { en: 'A' } }, true)
  for (const field of ['description', 'languages', 'ages', 'labels', 'authors', 'license', 'credits']) assert.match(missing, new RegExp(`"${field}"`))
  const full = { title: { en: 'A' }, description: { en: 'B' }, languages: ['en'], ages: [6, 99], labels: ['scary'], authors: ['me'], license: 'MIT', credits: [] }
  assert.equal(check(full, true), '')
  assert.equal(check({ ...full, languages: [] }, true), '')
  assert.match(check({ ...full, languages: ['pl'] }, true), /"title" has no text for "pl"/)
  assert.match(check(full, true, ['assets/a.png']), /no credit covers "assets\/a.png"/)
  assert.match(check({ ...full, labels: ['nice'] }, true), /"labels" may list only/)
})

test('one HTML file is a whole game', async () => {
  const html = '<!DOCTYPE html><html lang="pl"><title>Kropki</title><script>window.x = 1</script></html>'
  const loaded = loadSite(site({ 'games/local-dots.html': html }))
  assert.deepEqual(loaded.problems, [])
  const game = loaded.games.find(({ id }) => id === 'local-dots')!
  assert.deepEqual([game.info.title, game.info.languages, game.info.ages], [{ pl: 'Kropki' }, ['pl'], undefined])
  assert.deepEqual(gameProblems(game), [])
  assert.deepEqual(await pack(game), { format: 1, html, files: {} })
})

test('forbidden code is found', () => {
  const check = (code: string) => {
    const loaded = loadSite(site({ 'games/local-a/src/main.js': code }))
    return gameProblems(loaded.games[0]!).join('\n')
  }
  assert.equal(check('fetch(berek.asset("assets/a.json"))'), '')
  assert.match(check('localStorage.a = 1'), /main.js:1: browser storage/)
  assert.match(check('\nnew RTCPeerConnection()'), /main.js:2/)
  assert.match(check('const a = "https://example.org"'), /external addresses/)
  assert.match(check('x'.repeat(3000)), /not readable/)
})

test('a packed game holds everything except what the player adds', async () => {
  const loaded = loadSite(site({ 'games/local-a/index.html': page('<script>window.first = 1</script><img src="assets/dot.svg">') }))
  const packed = await pack(loaded.games[0]!)
  assert.ok(packed.html.includes('src="data:image/svg+xml;base64,'))
  assert.ok(!packed.html.includes('Content-Security-Policy') && !packed.html.includes('__berek'))
  const whole = gamePage({ ...packed, files: { 'a.txt': { type: '</script><script>bad()', data: '' } } }, { 's.a': ['x'] }, 'SDK', false)
  assert.ok(whole.indexOf('Content-Security-Policy') < whole.indexOf('SDK') && whole.indexOf('SDK') < whole.indexOf('window.first'))
  assert.ok(!whole.includes('<script>bad()'))
})

test('a file already inside the page is not packed twice', async () => {
  const loaded = loadSite(site({}))
  const { files } = await pack(loaded.games[0]!)
  assert.deepEqual(Object.keys(files), ['assets/data.json'])
})

test('games import only their own files, the SDK and the kit', async () => {
  const packs = (code: string) => {
    const loaded = loadSite(site({ 'games/local-a/src/main.js': code }))
    return pack(loaded.games[0]!)
  }
  await assert.rejects(packs(`import 'preact'`), /"preact" is not available/)
  await assert.rejects(packs(`import '../../../site.json'`), /not a file in the game folder/)
  await assert.rejects(packs(`import '/etc/hosts'`), /not available/)
  for (const name of ['src/a.mjs', 'src/a.jsx', 'src/a.JS', 'assets/a.cts', 'assets/a']) {
    const loaded = loadSite(site({ 'games/local-a/src/main.js': `import '../${name}'`, [`games/local-a/${name}`]: 'new WebSocket("")' }))
    await assert.rejects(pack(loaded.games[0]!), /must end in/, name)
  }
  for (const tag of ['<script src="src/a.json"></script>', '<script type="module" src="src/a.json"></script>', '<link rel="stylesheet" href="src/a.json">']) {
    const loaded = loadSite(site({ 'games/local-a/index.html': page(tag), 'games/local-a/src/a.json': 'new WebSocket("")' }))
    await assert.rejects(pack(loaded.games[0]!), /must end in/, tag)
  }
})
