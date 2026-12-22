// A plain static server for the built site, as simple as the hosts Berek must run on.
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png',
  '.webp': 'image/webp', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8',
}

/** Serves a folder on localhost and lists the addresses that were asked for. */
export function serve(folder: string, port = 0): Promise<{ url: string; requests: string[]; close(): Promise<void> }> {
  const requests: string[] = []
  const server = http.createServer((request, response) => {
    requests.push(request.url ?? '')
    const name = path.normalize(decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname))
    const file = path.join(folder, name.endsWith('/') ? `${name}index.html` : name)
    fs.readFile(file, (error, content) => {
      if (error) return response.writeHead(404).end('Not found')
      response.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' }).end(content)
    })
  })
  return new Promise(resolve => server.listen(port, '127.0.0.1', () => {
    const address = server.address() as { port: number }
    resolve({
      url: `http://localhost:${address.port}/`,
      requests,
      close: () => new Promise(done => { server.close(() => done()); server.closeAllConnections() }),
    })
  }))
}
