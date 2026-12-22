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

/** The contents of game.json. */
export interface GameInfo {
  sdk: number
  title: Text
  description: Text
  ages: [number, number]
  skills: string[]
  authors: string[]
  license: string
  credits: Credit[]
}

/** What the player needs to run a game. */
export interface PackedInfo {
  id: string
  /** Hash of the game's folder. An SDK update does not change it. */
  version: string
  title: Text
  languages: string[]
  /** Item ids by skill id. */
  skills: Record<string, string[]>
  /** By skill id: item ids that proved wrong, and their replacements. */
  replaced: Record<string, Record<string, string>>
}

/** The contents of a packed file. */
export interface PackedGame {
  info: PackedInfo
  html: string
}

export interface CatalogueGame extends Omit<GameInfo, 'sdk'> {
  id: string
  version: string
  /** Address of the packed file. Changes whenever the file changes. */
  file: string
  cover: string
  bytes: number
}

export interface Catalogue {
  name: string
  languages: string[]
  /** Address of the optional sync server. */
  sync?: string
  games: CatalogueGame[]
  skills: Record<string, Skill>
}
