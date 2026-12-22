// Builds the whole site as static files: npm run build -- [--site my-site.json] [--out folder]
import fs from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { build } from 'vite'
import { listFiles, root } from './content.ts'
import { hash } from './pack.ts'
import { buildContent, manifest } from './site.ts'
import { viteConfig } from './vite.ts'

const { values } = parseArgs({ options: { site: { type: 'string' }, out: { type: 'string', default: path.join(root, 'dist') } } })
const out = path.resolve(values.out)

const { catalogue, files, problems } = await buildContent(values.site)
if (problems.length) {
  console.error(problems.join('\n'))
  process.exit(1)
}

const config = viteConfig(catalogue.sync)
await build({ ...config, build: { ...config.build, outDir: out } })
fs.writeFileSync(path.join(out, 'manifest.webmanifest'), manifest(catalogue.name))

// Everything written so far belongs to the portal, and the service worker keeps it for offline use.
const shell = listFiles(out).filter(file => file !== 'sw.js' && !file.endsWith('.woff'))
const worker = fs.readFileSync(path.join(root, 'portal/sw.js'), 'utf8')
  .replace('__FILES__', JSON.stringify(['./', ...shell], null, 2))
const version = hash(worker, ...shell.map(file => fs.readFileSync(path.join(out, file))))
fs.writeFileSync(path.join(out, 'sw.js'), worker.replace('__VERSION__', version))

fs.mkdirSync(path.join(out, 'games'), { recursive: true })
for (const [name, content] of files) fs.writeFileSync(path.join(out, name), content)

for (const { id, bytes } of catalogue.games) console.log(`${id}: ${(bytes / 1e6).toFixed(2)} MB`)
console.log(`Portal ${version} with ${catalogue.games.length} games in ${path.relative(process.cwd(), out) || '.'}`)
