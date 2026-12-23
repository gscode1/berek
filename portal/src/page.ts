// Builds the page a game runs in. Berek adds the policy, the SDK and the skills itself and trusts nothing
// the packed file says about them, because the file may come from somebody else.
import type { SkillItems } from '../../sdk/protocol.ts'
import type { PackedGame } from './types.ts'

const POLICY =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; " +
  "media-src data: blob:; font-src data: blob:; connect-src data: blob:; worker-src blob:; frame-src 'none'; form-action 'none'; base-uri 'none'"

/** JSON that cannot end the script element it stands in. */
const inScript = (value: unknown) => JSON.stringify(value).replaceAll('<', '\\u003c')

/** Our start comes before any markup of the game, so nothing can run ahead of the policy. The HTML parser
 *  merges the game's own <html> and <head> tags into it. */
export const gamePage = ({ html, files = {} }: PackedGame, skills: SkillItems, sdk: string, dev: boolean) =>
  `<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${POLICY}">` +
  `<script>window.__berek = ${inScript({ files, skills, dev })}\n${sdk}</script>\n${html}`
