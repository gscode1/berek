import path from 'node:path'
import * as esbuild from 'esbuild'
import type { InlineConfig } from 'vite'
import { root } from './content.ts'

/** Gives the player the SDK as text, to put it into each game as the global `Berek`. */
const sdk = {
  name: 'sdk',
  resolveId: (id: string) => (id === 'virtual:sdk' ? '\0sdk' : undefined),
  async load(id: string) {
    if (id !== '\0sdk') return
    const { outputFiles } = await esbuild.build({
      entryPoints: [path.join(root, 'sdk/index.ts')], bundle: true, write: false, minify: true, format: 'iife', globalName: 'Berek', target: 'es2022',
    })
    return `export default ${JSON.stringify(outputFiles[0]!.text)}`
  },
}

export const viteConfig = (sync = ''): InlineConfig => ({
  configFile: false,
  root: path.join(root, 'portal'),
  base: './',
  logLevel: 'warn',
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  plugins: [sdk, { name: 'sync-address', transformIndexHtml: { order: 'pre', handler: html => html.replace(' __SYNC__', sync.startsWith('http') ? ` ${new URL(sync).origin}` : '') } }],
  build: {
    emptyOutDir: true,
    modulePreload: { polyfill: false },
    assetsInlineLimit: 0,
    rolldownOptions: { input: ['index.html', 'player.html'].map(page => path.join(root, 'portal', page)) },
  },
})
