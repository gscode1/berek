import path from 'node:path'
import type { InlineConfig } from 'vite'
import { root } from './content.ts'

export const viteConfig = (sync = ''): InlineConfig => ({
  configFile: false,
  root: path.join(root, 'portal'),
  base: './',
  logLevel: 'warn',
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  plugins: [{ name: 'sync-address', transformIndexHtml: { order: 'pre', handler: html => html.replace(' __SYNC__', sync.startsWith('http') ? ` ${new URL(sync).origin}` : '') } }],
  build: {
    emptyOutDir: true,
    modulePreload: { polyfill: false },
    assetsInlineLimit: 0,
    rolldownOptions: { input: ['index.html', 'player.html'].map(page => path.join(root, 'portal', page)) },
  },
})
