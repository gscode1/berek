# Berek contract

Status, 2026-12-23: sections 1, 2, 4 and 5 work, except where they speak of adding, installing or refusing a game in the
browser. The catalogue in section 3 is **not built yet**. It says what games, catalogues and Berek can rely on from each
other. [authoring.md](authoring.md) shows how to make a game; [prd.md](prd.md) section 12 has the order of work.

There are three parts: the **game** (section 1), the **SDK** (section 2) and the **catalogue** (section 3).
Sections 4 to 6 are rules that all three share.

**Terms:** a *catalogue* is a published list of games to choose from. A *library* is the set of games one family has
installed on its own Berek.

## 1. Game

### What an author makes

Either of these is a complete game:

- **One HTML file** that contains everything it needs. Its `<title>` is the name of the game, in the language of
  `<html lang>`.
- **A folder** with `game.json`, `index.html` and, if needed, `src/`, `assets/`, `vendor/` and `cover.webp`.

Every game runs in the sandbox: no network, no browser storage, no dialogs, at most 5 MB packed.
A game does not have to use the SDK. Without it, the game can be played and its playing time is counted, but it has no
saved state, no learning progress, and no signal to stop its sound during a pause.

### game.json

Only `title` is always required.

```json
{
  "title": { "en": "Dinosaur shop", "pl": "Sklep z dinozaurami" },
  "description": { "en": "Count the coins and buy a dinosaur." },
  "languages": ["en", "pl"],
  "ages": [6, 9],
  "skills": ["math.addition"],
  "labels": [],
  "authors": ["octocat"],
  "license": "MIT",
  "credits": []
}
```

| Field | Meaning | If missing | In a catalogue |
|---|---|---|---|
| `title` | Text for each language | Not allowed | Required |
| `description` | One sentence for parents | Empty | Required |
| `languages` | Languages a child can play in, see section 4 | The languages of `title` | Required |
| `ages` | `[from, to]`. Use 99 if there is no upper age | Shown as "age not given" | Required |
| `skills` | Skills whose answers the game reports | None | Optional |
| `subject` | What a game teaches if it does not report answers, such as `math` | The subject of its skills, otherwise "Free play" | Optional |
| `labels` | What a parent should know, see below | Shown as "not rated", never as safe | Required, `[]` if none apply |
| `needs` | Abilities the game cannot work without | None | Optional |
| `sdk` | Main SDK version | 1 | Optional |
| `authors`, `license`, `credits` | Who made it, and the source of each media file and library | Empty | Required |

- **Labels:** `fighting`, `scary`, `gambling`, `bad-language`, `flashing`. Berek shows a label it does not know as written.
- **Needs:** no values exist yet. Live multiplayer will be the first.
- **Unknown fields:** Berek ignores them. The validator reports them, because they are usually typing mistakes.
- **Refused:** Berek does not install a game with a newer `sdk`, an unknown value in `needs`, or a skill it does not have,
  and says why.

### Packed game

What a catalogue publishes and Berek installs is one JSON file:

```json
{ "format": 1, "html": "<!DOCTYPE html>...", "files": { "assets/a.png": { "type": "image/png", "data": "<base64>" } } }
```

The file holds only the game. **Berek itself adds the security policy, the SDK, the game's id and its skills** each time
the game starts, and ignores anything the file says about them. A game from elsewhere can therefore not loosen the
sandbox or pretend to be another game. An own HTML file needs no packing step.

### Ids

| Game | Id in the library | Example |
|---|---|---|
| Official catalogue | `<game>` | `lantern-night` |
| Any other catalogue | `<catalogue>_<game>` | `smith_maze` |
| Added by the family | `local-<game>` | `local-dino-shop` |

- `<game>` has 1 to 40 lowercase letters, digits and hyphens. It never changes, because saves and results belong to it.
- Berek builds the full id. Authors and catalogues write only `<game>`, so games from two catalogues can never mix.
- A family's own game that is published later is a new game with its own progress.

## 2. SDK

Berek puts one global object, `Berek`, into every game:

```js
const berek = await Berek.connect()
```

In a folder game, `import { connect } from 'sdk'` gives the same function. The interface and its rules are in
[prd.md](prd.md) section 6.

- **The stable part is this interface.** The messages behind it are private, because Berek delivers both sides.
- Version 1 only gains optional parts. A game checks for one before using it: `if (berek.newPart)`.
- A breaking change gets a new `sdk` number. Berek continues to support version 1.
- Berek checks everything a game sends, whether or not it came through the SDK.
- **Pause and the end of playing time** are both the pause signal. After it, Berek may remove the game at any moment, so
  a game saves in `onPause`.

The kit is not part of the contract: the packer copies it into the game.

## 3. Catalogue

A catalogue is a folder of static files on any HTTPS host, such as GitHub Pages. It needs no server.
`catalogue.json` is at its address, and everything else is below it:

```json
{
  "format": 1,
  "id": "smith",
  "name": "Smith family games",
  "games": [
    {
      "id": "maze",
      "version": "9f2c41d07ab3",
      "file": "games/maze.51be0c9d2f66.json",
      "sha256": "<64 hexadecimal characters>",
      "bytes": 48210,
      "cover": "games/maze.77a0e1c4b2d9.webp",
      "info": { "title": { "en": "Maze" }, "...": "the rest of game.json" }
    }
  ],
  "skills": {}
}
```

- **`id`** has 2 to 20 lowercase letters, digits and hyphens, and never changes. The address may change; the id is what
  children's progress depends on. A copy of a catalogue needs its own id. `berek` and `local` are reserved.
- **`version`** identifies the content and has no order. A different version, or a different `sha256`, is an update.
- **`withdrawn`**, an optional text for each game, is the reason why it should no longer be used. The game stays listed.
- **`skills`** holds skill files by id. At first only the official catalogue defines skills; others use those or none.
- Unknown fields are ignored. A newer `format` is refused with a clear message.

### What Berek does with it

| Situation | Behaviour |
|---|---|
| Adding a catalogue | A parent enters its address. Nothing is installed. For any catalogue except the official one, Berek says that nobody at Berek has checked its games |
| Same id twice | Refused. If a catalogue has moved, the parent removes the old one first. Its games stay, and get updates from the new address |
| Trying a game | It runs in the same sandbox and nothing is recorded |
| Adding a game | The server downloads it, checks it and keeps its own copy. It continues to work if the catalogue disappears |
| Update | Only from the same catalogue, and only when a parent asks. Changed ages, labels and needs are shown first |
| Withdrawn | No longer offered. A family that has it sees the reason and decides |
| Missing from the list | The family's copy stays, without updates |

**Publishing:** `npm run catalogue -- --site my-site.json --out folder` checks the games and writes this folder. The
settings file needs an `id`. The prefix `local-` is left out of the published ids.

**Downloads:** HTTPS only (`http://localhost` for trying it), from below the catalogue's address, without redirects, with a time limit. Limits: 2 MB for
`catalogue.json`, 5 MB for a game, 1 MB for a cover. The size and `sha256` must match. The hash proves that the file is the
listed one, not that it is safe.

**What parents are told before adding an unchecked game:** its ages and labels are the author's own claims. It cannot see
the child's name or other games' data, but a malicious game could still contact another server.

## 4. Languages

Four different things, never mixed:

| What | Where |
|---|---|
| Language of Berek and of a game | The child's profile, or the device if the profile has none |
| Languages a game can be **played** in | `languages` in `game.json` |
| Language a game **teaches** | `language` in the skill file |
| Texts about a game or skill, for parents | `title`, `description` and skill items, by language |

- **`languages` lists what a child must understand to play.** `[]` means nothing has to be read or understood. A Polish
  game that teaches English words has `"languages": ["pl"]` and an English skill. A title may be translated into more
  languages than the game.
- **Codes** are BCP 47 tags in their usual form: `en`, `pl`, `pt-BR`, `zh-Hant`.
- **Choosing:** Berek tries the child's language, the device's choice, the browser's languages and then English. For each,
  it takes the same tag, otherwise the same language in the same script: `pt-PT` accepts `pt-BR`, but `zh-Hant` does not
  accept `zh-Hans`. If nothing fits, it takes the first language listed. Texts for parents are chosen the same way.
- **`berek.language`** is always one of the game's `languages`, or the child's language if the list is empty.
- **Item ids are never translated**, and results store only ids. A child can change language without losing progress.
- **Numbers and plurals:** games use the browser's `Intl`. There is no translation function in the SDK.
- **Convention for folder games:** texts in `src/texts/<language>.json` and recordings in `assets/voice/<language>/`, so
  that a translator does not need to touch code.
- The free corner for the pause button is at the top right in every language, also in those written from right to left.

Catalogues can be filtered by "playable in" and "teaches".

## 5. Skills

A skill file lists what can be practised; the format is in [prd.md](prd.md) section 5.

- An item id means the same thing in every game and is never removed or reused.
- Berek's own copy of a skill is the valid one. A game or another catalogue cannot change it.
- A family can add skills for its own games. Their ids start with `local-`.

## 6. Changing this contract

- `format` and `sdk` change only when something breaks. Everything else is added as an optional part.
- An addition needs two real uses, or one that cannot work without it.
- Not in version 1, on purpose: multiplayer, skills from other catalogues, private catalogues with a password, ratings, and
  search across catalogues that have not been added.
