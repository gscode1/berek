// Local static server. Records requests, so the test can see what a hostile game reached.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' }

export function serve(port) {
  const hits = []
  const server = http.createServer((req, res) => {
    hits.push(req.url)
    const name = new URL(req.url, 'http://x').pathname
    const file = path.join(import.meta.dirname, 'dist', path.normalize(name === '/' ? '/index.html' : name))
    fs.readFile(file, (error, body) => {
      if (error) return res.writeHead(404).end()
      res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' }).end(body)
    })
  })
  return new Promise(done => server.listen(port, '127.0.0.1', () => done({ server, hits })))
}

if (process.argv[1] === import.meta.filename) {
  await serve(8097)
  console.log('http://localhost:8097')
}
