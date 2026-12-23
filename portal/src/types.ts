// Files written by the build and read by the portal.

/** Text by language code. */
export type Text = Record<string, string>

export interface Skill {
  title: Text
  /** Language being learned, for a vocabulary skill. */
  language?: string
  /** What parents see for each item id, the same in every language or one text for each. */
  items: Record<string, string | Text>
  /** Ids that proved wrong, and the ids to use instead. */
  replaced?: Record<string, string>
}

export interface Credit {
  path: string
  source: string
  author?: string
  license?: string
}

/** The contents of game.json, with defaults for what is missing. */
export interface GameInfo {
  sdk: number
  title: Text
  description: Text
  /** What a child must understand to play. Empty if nothing has to be read or understood. */
  languages: string[]
  /** 99 means no upper age. */
  ages?: [number, number]
  skills: string[]
  /** Only for a game that teaches something without reporting answers. */
  subject?: string
  /** What a parent should know. Missing means that nobody said. */
  labels?: string[]
  authors: string[]
  license: string
  credits: Credit[]
}

/** The contents of a packed file. It holds only the game: what it says about itself is never used. */
export interface PackedGame {
  format: number
  html: string
  /** Files that code asks for with asset(), by path. */
  files: Record<string, { type: string; data: string }>
}

export interface CatalogueGame extends Omit<GameInfo, 'sdk'> {
  id: string
  /** Hash of the packed file. */
  version: string
  /** Address of the packed file. Changes whenever the file changes. */
  file: string
  cover?: string
  bytes: number
}

export interface Catalogue {
  name: string
  languages: string[]
  /** Added by the family server when it delivers the catalogue. */
  server?: boolean
  games: CatalogueGame[]
  skills: Record<string, Skill>
}
