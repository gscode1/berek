// A real family server with a freshly built site, for the browser tests.
import { execFileSync, spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { root } from '../tools/content.ts'

export const PASSWORD = '2468'

export async function startFamily(port: number, settings: Record<string, string> = {}) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'berek-family-'))
  const site = path.join(folder, 'site')
  fs.writeFileSync(path.join(folder, 'site.json'), JSON.stringify({ name: 'Family', content: [root] }))
  execFileSync('node', [path.join(root, 'tools/build.ts'), '--site', path.join(folder, 'site.json'), '--out', site], { stdio: ['ignore', 'ignore', 'inherit'] })
  const env = { ...process.env, DATABASE: path.join(folder, 'berek.sqlite'), PORT: String(port), SITE: site, ...settings }
  const main = path.join(root, 'server/main.ts')
  const server = spawn('node', [main], { env, stdio: ['ignore', 'pipe', 'inherit'] })
  // The last line of the log: with a setup code, or with an invitation to choose the PIN.
  const setupCode = await new Promise<string>(done => server.stdout.on('data', text => {
    const line = /Open Berek and .*/.exec(String(text))?.[0]
    if (line) done(/setup code: (\S+)/.exec(line)?.[1] ?? '')
  }))
  return {
    folder, site, setupCode, url: `http://localhost:${port}/`,
    resetCode: () => execFileSync('node', [main, 'reset'], { env }).toString().split(' ')[0]!,
    async stop() {
      server.kill()
      await new Promise(done => server.once('exit', done))
      fs.rmSync(folder, { recursive: true })
    },
  }
}
