// Publishes games for other families: npm run catalogue -- --site my-site.json --out folder
// The folder can be put on any HTTPS host. See section 3 of docs/contract.md.
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { readCatalogue } from '../contract/catalogue.ts'
import { checkInfo } from '../contract/info.ts'
import { listFiles } from './content.ts'
import { gameProblems } from './validate.ts'
import { buildContent } from './site.ts'

const { values } = parseArgs({ options: { site: { type: 'string' }, out: { type: 'string', default: 'catalogue' } } })
const { site, catalogue, files, problems } = await buildContent(values.site)
if (!site.id) problems.push('the site settings need an "id" for the catalogue, which never changes')

// Inside a catalogue, a game does not need the prefix of private content.
const publicId = (id: string) => id.replace(/^local-/, '')
const published = {
  format: 1, id: site.id, name: site.name, skills: {},
  games: catalogue.games.map(({ id, version, file, bytes, cover, ...info }) => {
    const game = site.games.find(game => game.id === id)!
    // The complete form is needed here, because other parents choose by it.
    checkInfo(info as unknown as Record<string, unknown>, { skills: site.skills, files: game.file ? undefined : listFiles(game.folder), complete: true }, text => problems.push(`${id}: ${text}`))
    problems.push(...gameProblems(game).map(problem => `${id}/${problem}`))
    return { id: publicId(id), version, file, sha256: crypto.createHash('sha256').update(files.get(file)!).digest('hex'), bytes, ...(cover && { cover }), info }
  }),
}
for (const skill of Object.keys(site.skills)) if (skill.startsWith('local-') && catalogue.games.some(game => game.skills.includes(skill)))
  problems.push(`the skill "${skill}" is your own; a published game can use only skills of Berek`)
if (!problems.length) for (const { id, problem } of readCatalogue(published, site.skills).games) if (problem) problems.push(`${id}: ${problem}`)
if (problems.length) {
  console.error(problems.map(problem => `✗ ${problem}`).join('\n'))
  process.exit(1)
}

fs.mkdirSync(path.join(values.out, 'games'), { recursive: true })
for (const [name, content] of files) if (name.startsWith('games/')) fs.writeFileSync(path.join(values.out, name), content)
fs.writeFileSync(path.join(values.out, 'catalogue.json'), JSON.stringify(published, null, 1))
console.log(`Catalogue "${site.id}" with ${published.games.length} games in ${values.out}`)
