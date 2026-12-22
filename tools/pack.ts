// Turns a game folder into one HTML page that needs no network. It is published inside a JSON file:
// opened directly, an HTML file would run on the portal's own address, outside the sandbox.
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import * as esbuild from 'esbuild'
import type { PackedGame, PackedInfo } from '../portal/src/types.ts'
import { listFiles, root } from './content.ts'
import type { Site } from './content.ts'

export const MAX_BYTES = 5_000_000

// The player page has the same rules, but a packed game must be just as strict on its own.
const POLICY =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; " +
  "media-src data: blob:; font-src data: blob:; connect-src data: blob:; worker-src blob:; frame-src 'none'; form-action 'none'; base-uri 'none'"

const TYPES: Record<string, string> = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.wav': 'audio/wav', '.ogg': 'audio/ogg',
  '.woff2': 'font/woff2', '.json': 'application/json', '.txt': 'text/plain',
}
const typeOf = (file: string) => TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream'

const LIBRARIES: Record<string, string> = { sdk: path.join(root, 'sdk/index.ts'), kit: path.join(root, 'kit/index.ts') }

export const hash = (...parts: (string | Buffer)[]) => {
  const sum = crypto.createHash('sha256')
  for (const part of parts) sum.update(part).update('\0')
  return sum.digest('hex').slice(0, 12)
}

// Keeps code from closing its script element or starting an HTML comment in it.
const inScript = (code: string, type = '') => `<script${type}>${code.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--')}</script>`

export async function pack(game: Site['games'][number], skills: Site['skills'], { dev = false } = {}): Promise<PackedGame> {
  const { id, folder, info } = game
  const files = listFiles(folder)

  const resolve = (from: string, address: string) => {
    if (/^(https?:)?\/\//.test(address)) throw new Error(`${id}: "${address}" is an external address; put the file in assets/`)
    const file = path.resolve(from, address.replace(/[?#].*$/, ''))
    const name = path.relative(folder, file).split(path.sep).join('/')
    if (name.startsWith('..') || !files.includes(name)) throw new Error(`${id}: "${address}" is not a file in the game folder`)
    return name
  }
  // The validator reads files with these endings, so no code may hide in a file with another one.
  const ending = (name: string, ...allowed: string[]) => {
    if (!allowed.includes(path.extname(name))) throw new Error(`${id}: "${name}" must end in ${allowed.join(' or ')}`)
    return name
  }
  const read = (name: string) => fs.readFileSync(path.join(folder, name))
  const inlined = new Set<string>()
  const dataUrl = (name: string) => {
    inlined.add(name)
    return `data:${typeOf(name)};base64,${read(name).toString('base64')}`
  }

  // Games may import only their own files, the SDK and the kit, never something from node_modules.
  const ownFiles: esbuild.Plugin = {
    name: 'own-files',
    setup(build) {
      build.onResolve({ filter: /.*/ }, args => {
        try {
          if (Object.hasOwn(LIBRARIES, args.path)) return { path: LIBRARIES[args.path] }
          if (args.importer.startsWith(path.join(root, 'sdk')) || args.importer.startsWith(path.join(root, 'kit'))) return
          if (args.path.startsWith('data:')) return { external: true }
          if (!args.path.startsWith('.') && args.kind !== 'url-token' && args.kind !== 'entry-point')
            return { errors: [{ text: `"${args.path}" is not available; import "sdk", "kit" or a relative path` }] }
          const name = resolve(args.resolveDir, args.path)
          if (args.kind === 'url-token') return { path: dataUrl(name), external: true }
          return { path: path.join(folder, ending(name, '.js', '.ts', '.css', '.json')) }
        } catch (error) {
          return { errors: [{ text: (error as Error).message }] }
        }
      })
    },
  }
  const bundle = async (contents: string, loader: 'js' | 'css', from: string) => {
    const result = await esbuild.build({
      stdin: { contents, loader, resolveDir: path.join(folder, path.dirname(from)), sourcefile: path.basename(from) },
      bundle: true, write: false, format: 'esm', charset: 'utf8', target: 'es2022', logLevel: 'silent', plugins: [ownFiles],
    }).catch((failure: esbuild.BuildFailure) => {
      throw new Error(failure.errors.map(({ text, location }) => `${id}: ${location ? `${location.file.replace(/^.*?:/, '')}:${location.line}: ` : ''}${text.replace(`${id}: `, '')}`).join('\n'))
    })
    return result.outputFiles[0]!.text
  }

  let html = String(read('index.html'))
  const code: string[] = []
  const modules: string[] = []
  const replace = async (pattern: RegExp, action: (match: RegExpMatchArray) => string | Promise<string>) => {
    let result = ''
    let end = 0
    for (const match of html.matchAll(pattern)) {
      result += html.slice(end, match.index) + (await action(match))
      end = match.index + match[0].length
    }
    html = result + html.slice(end)
  }
  const attribute = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i'))?.slice(1).find(value => value !== undefined)

  await replace(/<script\b[^>]*>([\s\S]*?)<\/script>/gi, async match => {
    const tag = match[0].slice(0, match[0].indexOf('>') + 1)
    const source = attribute(tag, 'src')
    const name = source === undefined ? 'index.html' : ending(resolve(folder, source), '.js', '.ts')
    const text = source === undefined ? match[1]! : String(read(name))
    if (attribute(tag, 'type') !== 'module') {
      if (source !== undefined) inlined.add(name)
      code.push(text)
      return inScript(text)
    }
    if (modules.length) throw new Error(`${id}: use one module script, and import the other files from it`)
    const bundled = await bundle(text, 'js', name)
    code.push(bundled)
    modules.push(inScript(bundled, ' type="module"'))
    return ''
  })
  await replace(/<link\b[^>]*>/gi, async match => {
    if (attribute(match[0], 'rel') !== 'stylesheet') throw new Error(`${id}: index.html may link only stylesheets, not ${match[0]}`)
    const name = ending(resolve(folder, attribute(match[0], 'href') ?? ''), '.css')
    return `<style>${await bundle(String(read(name)), 'css', name)}</style>`
  })
  await replace(/(<style\b[^>]*>)([\s\S]*?)<\/style>/gi, async match =>
    match[2]!.includes('url(') && !match[2]!.includes('url(data:') ? `${match[1]}${await bundle(match[2]!, 'css', 'index.html')}</style>` : match[0])
  await replace(/<(?:img|source|audio|video|image|input)\b[^>]*>/gi, match =>
    match[0].replace(/(\s(?:src|poster|href)\s*=\s*)(["'])(?!data:|#)([^"']+)\2/gi, (_, start, quote, address) =>
      `${start}${quote}${dataUrl(resolve(folder, address))}${quote}`))

  // A file used only by HTML or CSS is already inside the page. JavaScript asks for the rest.
  const wanted = files.filter(file => /^(assets|vendor)\//.test(file) && (!inlined.has(file) || code.some(text => text.includes(file))))
  const packedInfo: PackedInfo = {
    id,
    version: hash(...files.flatMap(file => [file, read(file)])),
    title: info.title,
    languages: Object.keys(info.title),
    skills: Object.fromEntries(info.skills.map(skill => [skill, Object.keys(skills[skill]!.items)])),
    replaced: Object.fromEntries(info.skills.map(skill => [skill, skills[skill]!.replaced ?? {}])),
  }
  const runtime = {
    files: Object.fromEntries(wanted.map(file => [file, { type: typeOf(file), data: read(file).toString('base64') }])),
    skills: packedInfo.skills,
    languages: packedInfo.languages,
    dev,
  }

  // Our own start of the page comes before any markup of the game, so nothing can run ahead of the
  // policy. The HTML parser merges the game's own <html> and <head> tags into it.
  const start = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${POLICY}">` +
    inScript(`window.__berek = ${JSON.stringify(runtime)}`)
  if (!/<\/body>/i.test(html)) throw new Error(`${id}: index.html needs </body>`)
  html = html.replace(/<\/body>(?![\s\S]*<\/body>)/i, () => `${modules.join('')}\n</body>`)
  return { info: packedInfo, html: `${start}\n${html}` }
}
