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

export async function buildContent(settingsFile: string | undefined): Promise<Content> {
  const site = loadSite(settingsFile)
  const files = new Map<string, Buffer>()
  const problems = [...site.problems]
  const add = (id: string, extension: string, content: Buffer) => {
    const version = hash(content)
    const name = `games/${id}.${version}.${extension}`
    files.set(name, content)
    return { name, version }
  }

  const games = await Promise.all(site.games.map(async game => {
    try {
      const packed = await pack(game)
      const content = Buffer.from(JSON.stringify(packed))
      if (content.length > MAX_BYTES) throw new Error(`${game.id}: packed it has ${(content.length / 1e6).toFixed(1)} MB, more than the limit of 5 MB`)
      const { sdk: _, ...info } = game.info
      const { name: file, version } = add(game.id, 'json', content)
      const cover = path.join(game.folder, 'cover.webp')
      return {
        id: game.id, version, ...info, bytes: content.length, file,
        ...(!game.file && fs.existsSync(cover) && { cover: add(game.id, 'webp', fs.readFileSync(cover)).name }),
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
