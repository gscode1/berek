// Turns the content of a site into the files the portal reads: catalogue, packed games, covers.
import fs from 'node:fs'
import path from 'node:path'
import type { Catalogue } from '../portal/src/types.ts'
import { loadSite } from './content.ts'
import type { Site } from './content.ts'
import { hash, MAX_BYTES, pack } from './pack.ts'

export interface Content {
  site: Site
  catalogue: Catalogue
  /** Contents by address, for example "games/monkey-race.1a2b3c.json". */
  files: Map<string, Buffer>
  problems: string[]
}

export async function buildContent(settingsFile: string | undefined, { dev = false } = {}): Promise<Content> {
  const site = loadSite(settingsFile)
  const files = new Map<string, Buffer>()
  const problems = [...site.problems]
  const add = (id: string, extension: string, content: Buffer) => {
    const name = `games/${id}.${hash(content)}.${extension}`
    files.set(name, content)
    return name
  }

  const games = await Promise.all(site.games.map(async game => {
    try {
      const packed = await pack(game, site.skills, { dev })
      const content = Buffer.from(JSON.stringify(packed))
      if (content.length > MAX_BYTES) throw new Error(`${game.id}: packed it has ${(content.length / 1e6).toFixed(1)} MB, more than the limit of 5 MB`)
      const { sdk: _, ...info } = game.info
      return {
        id: game.id, version: packed.info.version, ...info, bytes: content.length,
        file: add(game.id, 'json', content), cover: add(game.id, 'webp', fs.readFileSync(path.join(game.folder, 'cover.webp'))),
      }
    } catch (error) {
      problems.push((error as Error).message)
    }
  }))

  const catalogue: Catalogue = {
    name: site.name, languages: site.languages, ...(site.sync && { sync: site.sync }),
    games: games.filter(game => game !== undefined), skills: site.skills,
  }
  files.set('catalogue.json', Buffer.from(JSON.stringify(catalogue)))
  return { site, catalogue, files, problems }
}

export const manifest = (name: string) => Buffer.from(JSON.stringify({
  name, short_name: name, start_url: './', scope: './', display: 'standalone', background_color: '#fff7e8', theme_color: '#1f2547',
  icons: [192, 512].map(size => ({ src: `icon-${size}.png`, sizes: `${size}x${size}`, type: 'image/png', purpose: 'any maskable' })),
}))
