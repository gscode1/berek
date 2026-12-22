// Checks games without running them: npm run validate -- [game ...] [--site my-site.json]
import fs from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { listFiles, loadSite } from './content.ts'
import type { Site } from './content.ts'
import { buildContent } from './site.ts'

/** Plain cases of things a game must not do. The sandbox blocks most of them; review covers the rest. */
const FORBIDDEN: [pattern: RegExp, reason: string][] = [
  [/\b(localStorage|sessionStorage|indexedDB)\b/, 'browser storage is blocked; use save()'],
  [/\bdocument\.cookie\b/, 'cookies are blocked; use save()'],
  [/\b(RTCPeerConnection|webkitRTCPeerConnection|RTCDataChannel|WebTransport)\b/, 'games must not open connections'],
  [/\b(WebSocket|EventSource|XMLHttpRequest)\b|\bsendBeacon\b/, 'games must not use the network; use fetch(asset(path)) for own files'],
  [/rel\s*=\s*["']?(preconnect|dns-prefetch|prefetch|preload|prerender)/i, 'connection hints contact other servers'],
  [/http-equiv\s*=\s*["']?refresh/i, 'games must not navigate'],
  [/\b(window|self|globalThis)\.open\s*\(/, 'games must not open windows'],
  [/\b(parent|top|opener)\.postMessage\b/, 'only the SDK talks to the portal'],
  [/\beval\s*\(|\bnew\s+Function\s*\(/, 'code must not be built from text'],
  [/\b(alert|confirm|prompt)\s*\(/, 'dialogs are blocked in the sandbox'],
  [/\bhttps?:\/\/(?!www\.w3\.org\/)/, 'external addresses are not allowed; name sources in game.json'],
]
const MAX_LINE = 2000

/** Width and height of a WebP file. */
function webpSize(file: Buffer): [number, number] | null {
  if (file.toString('latin1', 0, 4) !== 'RIFF' || file.toString('latin1', 8, 12) !== 'WEBP') return null
  const kind = file.toString('latin1', 12, 16)
  if (kind === 'VP8 ') return [file.readUInt16LE(26) & 0x3fff, file.readUInt16LE(28) & 0x3fff]
  if (kind === 'VP8L') {
    const bits = file.readUInt32LE(21)
    return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1]
  }
  return kind === 'VP8X' ? [file.readUIntLE(24, 3) + 1, file.readUIntLE(27, 3) + 1] : null
}

export function gameProblems({ folder }: Site['games'][number]): string[] {
  const problems: string[] = []
  const files = listFiles(folder)
  const size = webpSize(fs.readFileSync(path.join(folder, 'cover.webp')))
  if (String(size) !== '640,360') problems.push(`cover.webp must be 640x360, not ${size ? size.join('x') : 'another format'}`)
  if (files.some(file => file.startsWith('vendor/')) && !files.some(file => /^vendor\/.*licen[cs]e/i.test(file)))
    problems.push('vendor/ needs the licence text of each library')
  for (const file of files) {
    // Only names that the scan below reads. The packer would also load .mjs, .jsx or .JS.
    if (!file.startsWith('vendor/') && /\.([cm][jt]s|[jt]sx)$/i.test(file)) problems.push(`${file}: use .js or .ts`)
    if (/\.(html|js|ts|css|svg)$/i.test(file) && !/\.(html|js|ts|css|svg)$/.test(file)) problems.push(`${file}: write the ending in small letters`)
    if (/^(src\/|[^/]+$)/.test(file) && !/\.(html|js|ts|css|svg|json|md|webp)$/.test(file)) problems.push(`${file}: code must be .js, .ts or .css`)
    if (!/^(index\.html|game\.json|cover\.webp|README\.md|(src|assets|vendor)\/.+)$/.test(file) && !/^[^/]+\.(js|ts|css)$/.test(file))
      problems.push(`${file}: keep code in src/, media in assets/ and libraries in vendor/`)
    if (file.startsWith('vendor/') || !/\.(html|js|ts|css|svg)$/.test(file)) continue
    fs.readFileSync(path.join(folder, file), 'utf8').split('\n').forEach((line, i) => {
      if (line.length > MAX_LINE) problems.push(`${file}:${i + 1}: a line of ${line.length} characters is not readable`)
      for (const [pattern, reason] of FORBIDDEN) if (pattern.test(line)) problems.push(`${file}:${i + 1}: ${reason}`)
    })
  }
  return problems
}

if (process.argv[1] === import.meta.filename) {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { site: { type: 'string' } } })
  const site = loadSite(values.site)
  for (const id of positionals) if (!site.games.some(game => game.id === id)) site.problems.push(`there is no valid game "${id}"`)
  const { problems } = await buildContent(values.site) // packs every game, so it finds missing files too
  const all = [...new Set([...site.problems, ...problems])]
  for (const game of site.games)
    if (!positionals.length || positionals.includes(game.id)) all.push(...gameProblems(game).map(problem => `games/${game.id}/${problem}`))
  if (all.length) {
    console.error(all.map(problem => `✗ ${problem}`).join('\n'))
    process.exit(1)
  }
  console.log(`✓ ${site.games.length} games and ${Object.keys(site.skills).length} skills are valid`)
}
