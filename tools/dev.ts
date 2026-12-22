// Local preview: npm run dev -- [--site my-site.json] [--port 5173]
// Games and skills are packed again on every reload of the page.
import { parseArgs } from 'node:util'
import { createServer } from 'vite'
import { buildContent, manifest } from './site.ts'
import type { Content } from './site.ts'
import { viteConfig } from './vite.ts'

const { values } = parseArgs({ options: { site: { type: 'string' }, port: { type: 'string', default: '5173' } } })
const TYPES: Record<string, string> = { json: 'application/json', webp: 'image/webp', webmanifest: 'application/manifest+json' }

let content: Content | undefined
let shown = ''
async function refresh() {
  content = await buildContent(values.site, { dev: true })
  const text = content.problems.join('\n')
  if (text !== shown) console.log(text || 'All problems are solved.')
  shown = text
  return content
}

const { catalogue } = await refresh()
const config = viteConfig(catalogue.sync)
const server = await createServer({
  ...config,
  server: { port: Number(values.port) },
  plugins: [...config.plugins!, {
    name: 'content',
    // Vite's live reload needs inline code, which the policy of the published page forbids.
    transformIndexHtml: (html, { path }) => path === '/index.html' ? html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '') : html,
    configureServer({ middlewares }) {
      middlewares.use(async (request, response, next) => {
        const name = new URL(request.url ?? '/', 'http://localhost').pathname.slice(1)
        const send = (type: string, body: Buffer) => response.setHeader('content-type', TYPES[type]!).end(body)
        if (name === 'manifest.webmanifest') return send('webmanifest', manifest(catalogue.name))
        if (name === 'problems.json') return send('json', Buffer.from(JSON.stringify(content?.problems)))
        if (name !== 'catalogue.json' && !name.startsWith('games/')) return next()
        const file = (name === 'catalogue.json' ? await refresh() : content)?.files.get(name)
        if (!file) return void response.writeHead(404).end()
        send(name.split('.').at(-1)!, file)
      })
    },
  }],
})
await server.listen()
const [address] = server.resolvedUrls!.local
console.log(`Portal: ${address}`)
for (const game of catalogue.games) console.log(`${game.id}: ${address}preview.html?game=${game.id}`)
