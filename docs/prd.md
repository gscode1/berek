# Berek: PRD

Berek is Polish for the playground game of tag. It is an open-source, self-hosted game shelf that a family fills with the games it wants.

Status, 2026-12-23:

- **Built:** versions 1.0 and 1.1. They pass the automated checks. Tests with families, with outside authors and on a real iPad are still open; section 12 lists them.
- **Partly built:** version 3, the family server. Steps 9 to 11 of section 12 are done, and step 12 is started: any HTML game, playing time, a language for each child, the parent PIN, connected devices, daily limits, and choosing games in the browser. This replaces the accounts of version 2. The rest is marked **planned** and does not work yet. [contract.md](contract.md) defines the formats.

## 1. Summary

The goal: a parent runs Berek for the family and decides what is on it: games from one or more catalogues, and games the family made itself, for example with a coding agent. Learning is the most important use, but any game is welcome. Children play on a tablet, phone or computer, also offline. Parents see playing time, set a daily limit, and see what a child knows and finds difficult.

The strongest idea is the **family game workshop**: describe a game tonight, and your child plays it tonight. Catalogues give a family something to start with.

**One server for one family.** Daily limits on several devices, and adding games without a rebuild, both need a server, so the family server is the only setup for families. Someone who hosts for several families runs one copy for each. The same files on a plain web host, without the server, are a demo: they work on one device, with a simple adult check and without limits.

### Principle: primitives, not features

The portal and backend offer a few small building blocks, and games combine them. A new game must not need a change in the portal or the backend. A building block is added only when two real uses need it.

### Users

| User | Needs |
|---|---|
| Child | Start a game quickly and play alone, on a tablet, phone or computer |
| Parent | Choose games, set limits, see playing time and difficulties, and trust that it is safe |
| Author, often a parent with a coding agent | One HTML file is enough; a clear format, a preview and checks for more |
| Maintainer | Merge good games with little manual work |
| Host, at first a technical parent | One container, setup in the browser, updates without a fork |

### Success

There is no analytics, so success is judged by a test with 5-10 families and by contributions:

- Children finish a round without help and want to play again.
- A parent finds the three most difficult items within a minute.
- **Children remember.** Of the items answered correctly at least once, we measure the share answered correctly on the first try after a break of 7 or more days, and of 30 or more days, against the guessing rate. Families share this by exporting a backup. It is an indicator, not proof.
- Someone outside the project adds a game using only the documentation.
- **Workshop test:** five parents each make a game with their own agent in one evening. At least three of the children play it again the next day.

## 2. Scope

| Version 1.0: families | Version 1.1: contributors and self-hosters | Version 2 | Version 3: family server | Later |
|---|---|---|---|---|
| Two polished games: maths and monkey race | `create-game` skill and documentation | Accounts, replaced in version 3 | Parent PIN, connected devices (done) | Live multiplayer |
| Game catalogue: subject, age, language | Outside contributions | Sync server: one container, optional | Playing time for every game (done), daily limits (done) | Classes and teachers |
| Several child profiles per device | Self-hosting with own games and skills | | Adding games in the browser: own files and catalogues | Skills from other catalogues |
| Saved games, item states and reviews | 1-2 more games made by us | | One-file games, a language for each child | |
| Offline play and home-screen install | | | Ready-made container image | |
| Parent area, backup export and import | | | | |
| Game format, SDK, small game kit, packer, validator | | | | |

Out of scope: ads, payments, chat, public rankings, contact with strangers, plugins, themes, several families on one server, ratings, and controlling the device outside Berek.

**Waiting for a second real use:** pictures and recordings shared between games. For now they stay inside the monkey game. The second vocabulary game decides the design.

## 3. Requirements

### Playing (1.0)

- **R1.** On a connected device, a game starts without a PIN or any form.
- **R2.** A device can have several child profiles, each a nickname and a picture. They are only on the family's devices and server, and in backups a parent exports.
- **R3.** A game can save its state at any time and continue from it.
- **R4.** The portal and any game marked "Save for offline" work without a connection. Updates apply the next time a game is opened, never during play.
- **R5.** The portal owns pause and exit, so they look the same in every game.

### Parents (1.0)

- **R6.** For each skill, items are shown as *difficult*, *learning* or *known*, with the number of answers behind each and whether a review is due. Difficult items are sorted by recent mistakes.
- **R7.** Common wrong answers and recent rounds. Playing time is R22 and R27.
- **R8.** A round can be marked "not my child". It is then ignored but not deleted.
- **R9.** Export, import and delete all data.
- **R10.** The parent area needs the parent PIN (R20). The demo without a server has a simple adult check instead, which is not a security feature.
- **R11.** The portal explains that the browser may clear data, asks for persistent storage, and suggests backups and installing to the home screen. On iPhone and iPad the installed app may start with empty data, so the portal suggests installing before the first profile is created. If data already exists, it guides the parent through export, install and import.

### Contributing (commands in 1.0, skill in 1.1)

- **R12.** One command runs a game locally, with a live list of the answers it reports. One command runs every automated check.
- **R13.** A `create-game` skill guides coding agents and ends by running the validator.

### Self-hosting (1.1)

- **R14.** One command builds the whole site as static files that run on any HTTPS web host, without special headers.
- **R15.** The host lists content folders in one settings file. Each folder can hold `games/` and `skills/`: ours, their own, or both. The file and their folders live outside our code, so updating needs no fork.
- **R16.** The only settings, in `site.json`, are site name, interface languages, content folders, and an id for publishing a catalogue. The server has four settings of its own: database file, port, folder of the site, and whether the first visit needs a setup code.
- **R17.** Private game and skill ids start with `local-`. We never use that prefix, so our updates cannot clash with them.
- **R18.** We publish numbered releases with a list of changes.

### Family server (3)

All of these are built. Where they differ from the requirements above, these replace them.

**Setup and devices**

- **R19.** One container and one data folder serve one family. On the first visit the parent chooses a PIN of at least 4 digits. A server that strangers can reach can also ask for a setup code from its log (`SETUP_CODE=on`). For a forgotten PIN, a command prints a setup code.
- **R20.** A device is connected once, with the PIN or a short code from the parent area. After that children play without logging in. A connected device can only play, read the library and sync. Everything a parent decides needs the PIN: games, limits, deleting players and connecting devices. A parent session ends when the parent leaves the parent area, or after 15 minutes without use. It needs a connection to the server; playing does not.
- **R21.** Berek needs HTTPS and says so clearly when it is missing, instead of failing in part.

**Playing time**

- **R22.** Berek itself measures playing time, for every game and for each child, while the game is visible and not paused.
- **R23.** A parent can set minutes per day for each child. Berek adds up all connected devices, warns 5 minutes before the end, lets an open round finish for at most 3 minutes, gives the pause signal and closes the game with a friendly message.
- **R24.** A parent can give extra time for today, on the child's device with the PIN or from another device.
- **R25.** Once any child has a limit, switching to another player or adding one needs the PIN.
- **R26.** We promise "limits time in Berek", never "limits screen time". The parent area names Screen Time and Family Link for the rest. The known gaps are in section 11.
- **R27.** Parents see, for every game: minutes today and this week, and when it was last played. Berek does not collect location, contacts, typed text or anything outside Berek, and does not compare siblings.

**Games**

- **R28.** A parent adds a game in the browser: an own HTML file or packed game, also by pasting its code, or one from a catalogue. No rebuild and no command line.
- **R29.** Every game can be tried before it is added. Nothing is recorded.
- **R30.** A family can follow several catalogues. The games built into the site are there from the start; a parent can take them out and bring them back. Games are filtered by age, subject, language and labels.
- **R31.** Updates are installed only when a parent asks for them. One button updates everything.
- **R32.** Berek has no upper age: a parent may add games for themselves.
- **R33.** Each child can have an own language. Game languages and matching follow section 4 of the contract.

## 4. Architecture

```text
portal (static files)
+----------------------------------------------+
| catalogue, profiles, parent area             |
|                                              |
| player.html                                  |
|   +--------------------------------------+   |
|   | sandboxed iframe: one packed game    |   |
|   +--------------------------------------+   |
|                                              |
| IndexedDB: profiles, rounds, saves           |
+----------------------------------------------+
        |
   family server (one container, SQLite)
```

**How games arrive:**

```text
catalogues (static files anywhere)      own HTML file
            |                               |
            +------ a parent presses Add ---+
                            |
              family server (one container)
              library, limits, records, PIN
                            |
          connected devices: play, also offline, and sync
```

- The server keeps added games in its database, and lists them together with the games built into the site. Only connected devices get this list.
- It never runs a game or serves one as HTML. The rules for downloads are in section 3 of the contract. `contract/` holds the checks that the tools and the server share.
- To try a game, the parent area opens the player with a game that is not in the library. Nothing is recorded, and the parent session continues.
- Devices keep their cache and queue of unsent records, so offline play does not change.
- **Repository:** `portal/`, `sdk/`, `kit/`, `games/`, `skills/` (what children practise), `tools/` (packer, validator, build), `test/` and `docs/`. `agent-skills/` holds the `create-game` skill, and `server/` the family server.
- **Packer:** turns a game folder into one HTML page with its code and assets inside. The page is published inside a JSON file, never as `.html`, because opening it directly would run untrusted code as part of the portal.
- **Catalogue:** the build writes `catalogue.json`, which lists each game's metadata, package path and version. The portal knows games only through this file. Two games or two skills with the same id fail the build.

### Tech stack

TypeScript everywhere, so contributors need one language and the server can share record types and validation with the portal.

| Part | Choice |
|---|---|
| Portal | TypeScript, Vite, Preact, IndexedDB, service worker |
| SDK and game kit | TypeScript, no runtime dependencies |
| Games | JavaScript or TypeScript, the author's choice, with no build to configure |
| Packer and validator | TypeScript on Node, Playwright for browser checks |
| Family server | TypeScript on Node 24 or newer, Hono, the SQLite of Node |

### Layers

| Layer | Building blocks |
|---|---|
| Portal | item state and due date, answers, saves, pause and resume |
| Game kit, optional | plan a round, bring back a missed item, sound effects |
| Game | everything else: theme, rules, rewards, pictures, speech |

### Isolation

Games are untrusted code. Each runs as one page in a strict sandbox:

- **Trust:** a packed file holds only the game. The player adds the policy, the SDK and the skills before the game's first line, and takes everything else about it from the catalogue. The automated checks include a hostile file that did not go through our packer.

- **Loading:** `player.html` reads the packed game from the portal's cache and sets it as the iframe's `srcdoc`. The iframe must not load the game by URL, because a sandboxed frame bypasses the service worker and would fail offline.
- **Sandbox:** `sandbox="allow-scripts"`, without `allow-same-origin`. The game cannot reach the portal's data, another game's data or browser storage.
- **Policies:** the player puts a strict content security policy at the start of the game's page, and the game also inherits the one of `player.html`. Only `player.html` allows inline scripts; every other page forbids them. `player.html` stays small and never inserts text from games, profiles or imports as HTML. Policies are set with meta tags, so any static host works.
- **Network:** the game may read only `data:` and `blob:` addresses, which hold its own packed files. `frame-src 'none'` in the player stops a game from navigating its frame elsewhere.
- **Messages:** the player accepts messages only from the game's own window, and checks and limits every one. The game id and profile come from the player, never from a message. Each start uses a new iframe.

One domain is enough, which keeps self-hosting simple.

**Accepted risk:** the policy blocks normal requests and navigation, but WebRTC and connection hints can still contact another server and reveal an IP address. A game that hangs can also freeze the page in Safari. After a restart the portal opens the catalogue, not the last game. The validator catches plain cases, and human review covers the rest. Games from other catalogues have no such review, so parents are told this before adding one.

**Fallback:** one subdomain per game under the portal's domain. It needs wildcard DNS and certificates, so it is built only if milestone 0 fails on a real device. The game format and SDK would stay the same.

**Tested so far:** the blocking rules are part of the automated checks in desktop Chromium and WebKit. The milestone 0 prototype also passed on a real iPhone, and on a real iPad online and offline in a browser tab. Section 12 lists what is still untested.

## 5. Game package

Sections 1 and 4 of [contract.md](contract.md) define the format and every field. This section adds the rules for games in this repository. A private game needs only a title: `games/local-<name>.html` with a `<title>` is a whole game, and in a folder all fields of `game.json` except `title` may be missing.

```text
games/<id>/
  game.json     required
  index.html    required
  cover.webp    required, 640x360
  src/          code, if not in index.html
  assets/       images, audio, fonts
  vendor/       third-party libraries with their licence texts
```

- `<id>` is lowercase letters, digits and hyphens, at most 40 characters, and permanent.
- Code is readable, not minified, except in `vendor/`.
- Paths are relative. HTML and CSS refer to files normally; JavaScript gets a file's address from `asset()`.
- The SDK and kit are imported as `sdk` and `kit`. The packer includes the kit, and the player adds the SDK.
- Limits: 5 MB per packed game. No external requests.

```json
{
  "sdk": 1,
  "title": { "en": "Times table bridge", "pl": "Most z tabliczki mnożenia" },
  "description": {
    "en": "Work out the answer and build the bridge.",
    "pl": "Oblicz wynik i zbuduj most."
  },
  "languages": ["en", "pl"],
  "ages": [7, 10],
  "skills": ["math.multiplication"],
  "labels": [],
  "authors": ["octocat"],
  "license": "MIT",
  "credits": [
    { "path": "assets/sounds/", "source": "https://example.org/sounds", "author": "Jane Doe", "license": "CC0-1.0" },
    { "path": "assets/images/", "source": "own" }
  ]
}
```

- `sdk` is the main SDK version the game was written for.
- `languages` lists what a child must understand to play. `title` and `description` have a text for each of them, and may have more.
- `credits` covers every file in `assets/` and `vendor/`, by file or folder. The author's own work uses `"source": "own"`. AI-generated media names the tool as its source.

### Engines

The format does not require an engine. Recommendations:

| Game type | Use |
|---|---|
| Quiz, matching, drag and drop | HTML and SVG, no engine |
| New action game | Phaser 4: about 410 KB compressed, MIT, includes skills for coding agents |
| Existing game with its own drawing code | Keep that code |

### Skills and items

Each skill is one file that lists its items. For example, `skills/math.multiplication.json`, shortened:

```json
{
  "title": { "en": "Multiplication", "pl": "Mnożenie" },
  "items": { "6x7": "6 × 7", "7x7": "7 × 7", "7x8": "7 × 8" }
}
```

A vocabulary skill also names the language being learned:

```json
{
  "title": { "en": "English: food", "pl": "Angielski: jedzenie" },
  "language": "en",
  "items": { "milk": "milk", "water": "water" }
}
```

- An **item** is the one thing practised. The same id means the same thing in every game, so results can be combined.
- The list is the only source of valid ids: `8x7` is rejected because `7x8` is listed. The text next to an id is what parents see.
- Ids use lowercase letters, digits, dots and hyphens, and are permanent. If one proves wrong, the skill file maps it to its replacement: `"replaced": { "old-id": "new-id" }`. The portal applies this when it calculates and never changes stored answers.
- A skill too large to list, such as all sums to 1000, uses items like "adding with carry".
- The part before the first dot is the subject, used in the catalogue. After the `local-` prefix the same rule applies. Games without skills appear under "Free play".
- A contributor reuses a skill when one fits, or adds one in the same PR.

## 6. SDK and game kit

### SDK

```ts
function connect(): Promise<Portal>;

interface Portal {
  language: string;                    // one of the languages in game.json, or the child's if that list is empty
  saved: unknown;                      // last saved state, or null
  save(data: unknown): Promise<void>;  // JSON, at most 1 MB
  items(skill: string): Promise<Record<string, ItemStatus>>;  // items answered before
  asset(path: string): string;         // address of a file in the package
  startRound(): void;
  answer(a: Answer): void;
  endRound(): void;
  onPause(callback: () => void): void;
  onResume(callback: () => void): void;
}

interface ItemStatus {
  state: "difficult" | "learning" | "known";
  due: boolean;       // time to review it
  missed: boolean;    // wrong in the last round that asked it
}

interface Answer {
  skill: string;      // listed in game.json
  item: string;       // listed in the skill
  correct: boolean;
  choices: number;    // how many options were shown; 0 if the child produced the answer
  given?: string;     // the wrong answer: an item id if it is one, otherwise what the child entered
  task?: string;      // how it was asked, for example "hear-picture"
  counts?: boolean;   // default true
}
```

- **Answers:** report each attempt as it happens. Use `counts: false` for a correct answer that proves nothing: the answer was just shown, or the child did not act. Wrong answers count, unless the child had clearly left.
- **Choices:** required, so that a forgotten value cannot make lucky guesses look like knowledge.
- **Task:** optional and only stored for now. It lets us separate, for example, recognising a word from spelling it once two games practise the same skill differently.
- **Rounds:** `startRound()` closes any open round as incomplete. `endRound()` without a round does nothing. `answer()` outside a round is an error in development and is ignored in production.
- **Saving:** call `save()` at natural checkpoints. The portal limits how often it writes. Saves are separate for each profile and game, and may come from an older version of the game.
- **Browser storage:** games must not use it. The sandbox blocks it.
- **Assets:** `fetch(asset(path))` works, and so do engine loaders that use such addresses. Only external addresses are blocked.
- **Adapting:** `items()` lets a game practise what is difficult or due without keeping its own history. The portal reports facts; the game decides what to ask.
- **Language:** chosen by the rules in section 4 of the contract, starting with the child's own language.
- **Pause:** it is a signal. The game stops its sound and motion, has no pause or exit button of its own, and keeps the top-right 64x64 px clear.
- **Exit and hidden tab:** both send pause first. A `save()` called directly in that callback is kept. Exit closes an open round as incomplete.
- **Reconnecting:** if the game page reloads, `connect()` works again and any open round is closed.
- **Development:** a game always runs in the portal's player. `npm run dev` opens it there, repacks it on every reload, lists its answers, and turns invalid calls into errors.
- **Versions:** version 1 only gains optional features. Berek adds the SDK when a game starts, so the stable contract is the interface above and not the messages behind it. A game copy that a device saved before 2026-12-23 still brings its own SDK.

### What a game must report

A game reports facts and the portal calculates progress. "Known" then means the same in every game, and the formula can improve without changing any game.

| Parent sees | Comes from |
|---|---|
| Difficult, learning, known, review due | `item`, `correct`, `choices`, `counts`, and the time the portal adds |
| Common wrong answers | `given` |
| Rounds | `startRound()` and `endRound()` |
| Playing time | Nothing: Berek measures it, also for a game without the SDK |

- A game that lists skills must report every answer for them. The SDK rejects items that are not in the skill's list.
- A game with no right or wrong answers, such as drawing, uses `"skills": []`. It may report rounds, and parents see only rounds and playing time.
- Levels, coins and scores belong in `save()`. They are not shown to parents, because they cannot be compared between games.
- A game never reports a progress value of its own.

### Game kit

Optional functions for what most learning games repeat. A function enters the kit only when two games need it:

| Function | Purpose |
|---|---|
| `plan` | Choose the items for a round |
| `retry` | Bring a missed item back later in the same round |
| `shuffle` | Mix a list, for example the options to choose from |
| `sfx`, `tone` | Short sound effects and single notes without audio files |
| `audio` | One audio context that plays when muted and recovers after a locked screen |

`plan` follows what worked in the prototype:

- Start with a familiar item. With no history, start with the easiest items the game names.
- At most half of the round is difficult items; then come due items.
- Add new items only while fewer than 8 need work now: difficult, due, or missed in their last round. An item answered correctly waits for its review day and holds nothing up, so a strong child moves on the same day.
- Shuffle, and never ask the same item twice in a row.

Both limits are configuration. Speech and the game loop stay in the monkey game until a second game needs them.

## 7. Data

Everything is stored as records of one shape. Backups and sync use the same shape.

```ts
interface Backup {
  format: 1;
  records: DataRecord[];
}

interface DataRecord {
  id: string;        // UUID; for a save "<profile>:<game>", for playing time "<profile>:time.<device>.<day>", for a limit "<profile>:time.limit"
  profile: string;   // UUID; for a profile record: its own id
  kind: string;      // "profile", "round", "save", "play" or "limit"; an unknown kind is kept as it is
  updated: string;   // UTC time
  data: unknown;
}
```

| Kind | Data |
|---|---|
| Profile | nickname, picture, optional language |
| Round | game, game version, start time with UTC offset, play time, completed, ignored, answers |
| Answer, inside a round | time, skill, item, correct, choices, given, task, counts |
| Save | game, game version, state |
| Play | day, seconds for each game. One record for each child, device and day, written only by that device |
| Limit | minutes per day or none, extra minutes and their day. Only a parent session can write it |

- The game version is a hash of the packed file, so an SDK update does not change it and results from a faulty version can be excluded.
- Playing time is the sum of all play records of a child. Because each device writes only its own record, devices cannot overwrite each other's time. For days before Berek measured it, the length of the rounds is used.
- The time left today is calculated from the limit and all play records, so it also works without a connection. A backup never brings a limit back, and joining two players keeps the limit of the one who stays.
- Devices and the server keep records of an unknown kind, so that a newer version can add one.
- Game ids may contain one `_`, see the contract.
- **Import:** records are matched by id and the latest update wins. If two saves differ, the parent chooses which to keep. A backup in a newer format is refused with a clear message.
- **Delete:** really removes the records, so a backup can restore them. Deleting a profile also deletes its rounds and saves.

### Item state

Calculated from the answers that count, never stored. The first rule that fits applies:

| State | Rule |
|---|---|
| known | Enough evidence, on at least 2 local days, since the last mistake, or since the start if there was none |
| difficult | Answered wrongly in at least 2 of the last 5 rounds with an answer to it that counts |
| learning | Everything else, including items whose answers so far do not count |

- **Evidence:** a correct answer adds 1, or `1 - 1/choices` when the child picked from options. "Enough" is 2.5. That means 3 correct answers without options, 4 with three options, or 5 with two.
- **Once per round:** only the first counted answer for an item in a round adds evidence. Otherwise, repeats within a round would make a word look known that is forgotten by the next day.
- **One slip:** a mistake on a known item resets its evidence and makes it "learning", not "difficult".

### Reviews

- The first correct answer makes the item due the next day. Each correct answer given when it is due moves it to the next interval: 1, 3, 7, 14, then 30 days. Days are local calendar days, counted from the answer.
- Only the first counted answer in a round can move the date forward. A correct answer before the due date does not change it. A mistake makes the item due the next day.
- An item whose answers so far do not count is due the next day.
- A known item that is due stays known, and the parent sees that it needs a review.

The thresholds and intervals are configuration, because they come from testing with one child and from simple simulations. Since all answers are kept, the method can be replaced later without losing history.

## 8. Content rules

These rules are for games in the official catalogue. Each family and each other catalogue decides for itself; the sandbox and the pause corner apply to every game.

Required:

- Every game starts with a tap inside the game before any sound or question. On iPhone and iPad, a tap in the portal does not turn on the game's sound.
- Playable by touch, in portrait and landscape, from 360 px wide. Touch targets are at least 44x44 px.
- Understandable without adult help or long text.
- After a mistake, the correct answer is shown.
- No flashing at 3 or more times per second. `prefers-reduced-motion` is respected.
- Colour is never the only clue, except when teaching colours.
- No ads, purchases, external links, chat or requests for names or other personal data.
- No pressure: no penalty for a break, no expiring rewards, no random paid boxes.
- No characters, names or music from existing brands, and no lookalikes.
- Nothing for adults only (18+). Ages and labels are honest and checked in review.
- Speech that is essential to the game is recorded audio, because device voices may not work offline.

Recommended, mostly learned from the prototype:

- Answering is the main game action, not a question between bits of play.
- Doing well in the game depends on answering well.
- A mistake costs seconds, and the child stays in contention.
- Give time to think: about 3 seconds or more after the options appear, or no timer.
- Rounds take about 3 minutes, with 10-12 items. Missed items return later in the round.
- Start with something familiar. Show and say a new item before asking about it.
- Spoken prompts can be replayed.
- Wrong options are plausible, and the correct position is random.
- Never take rewards away.

## 9. Contribution flow (1.1)

1. The author opens an issue describing the game and any new skill, and waits for a yes.
2. The author creates the game, by hand or with the `create-game` skill, and runs the checks locally.
3. CI validates and packs the game, then opens it in Chromium and WebKit at phone and tablet sizes. It fails on errors, blocked requests, or a game that never connects.
4. A maintainer reads the code, plays a round, checks the list of reported answers, and merges.

- CI cannot tell whether a game reports its answers correctly. The maintainer's round is that check.
- The maintainer can run a coding agent locally to review facts, age fit, licences and suspicious code. It reads the PR without running it, and its result is advice only.
- We accept only languages a maintainer can read. Others can be self-hosted.
- PR code runs in CI without secrets or write access.

**Catalogues.** `npm run catalogue` publishes games as static files for other families. **Planned:** this repository becomes the official catalogue, and CI publishes it after a merge. It stays small and hand-picked, and we do not promise to review everything. Anyone can publish an own catalogue from an own repository with the same command, without asking us. A form for sending a game without Git, and a template repository, wait until someone needs them.

## 10. Privacy

- Children's data is on the family's devices and its own server, or in the demo only on the device. There are no third-party scripts, fonts or analytics, and the software never contacts our servers from a self-hosted copy. The only exception is that the family's server, never a child's device, reads the catalogues it follows when a parent opens them. The request contains nothing about the family.
- There are no public accounts. Anyone who can open the address can read the site and the games built into it. The list of games a family has added is only for connected devices, like players, results and saved games. The file of an added game has an address that cannot be guessed, but is not protected otherwise.

## 11. Keeping later versions possible

**The family server.** The SDK does not know about it. It is one container with one SQLite file for one family, and has three building blocks:

| Block | What it does |
|---|---|
| Identity | One PIN, connected devices, short parent sessions |
| Records | Stores and syncs the records from section 7 |
| Decisions | Limits and deleted players, which only a parent session can send |

- The server delivers the site and adds `"server": true` to `catalogue.json`. That is how the portal knows it has a family server; there is no setting for it.
- The server checks tokens, form, size and update time, but never interprets `data`. Statistics, reviews and the time left are calculated in the browser, so a new game needs no server change.
- The latest update wins. The server limits update times that lie in the future, so a device with a wrong clock cannot win forever. Decisions get the server's time.
- One request, `POST /sync`, sends the device's changes and returns what it has not seen yet, in pages. The server numbers every change, and the device remembers the last number.
- A decision is sent at once and fails visibly without a connection, so a parent never believes in a limit that is not there.
- Only profiles are deleted, with everything that belongs to them. A deletion always wins over an update, and later records of a deleted profile are discarded.
- Because of that, a backup gets new ids for players the device does not have. Restoring it twice gives the same child twice, and a parent can join them.
- One child may have two profiles. A parent can join them: rounds and playing time are combined and one save per game is chosen. A round that another device had not sent yet is lost.
- Sync runs on the catalogue page: when it opens or becomes visible, when the connection returns, and after a parent changes something. The player page does not sync, so a limit changed during a game counts from the next one.
- There is no export on the server: a connected device holds everything, so its normal backup is the export.
- **PIN:** at least 4 digits, because a family types it often and most servers are only in the home network. The database keeps it as a scrypt hash. Until a PIN is chosen, anyone who can open the address can choose it. After 10 wrong tries in 15 minutes there is a pause, counted for each device and once for all strangers together, so strangers cannot lock out a connected device.
- **Codes:** 10 letters and digits, so they cannot be guessed. A connect code works once for 15 minutes, a setup code once for a day.
- A device stays connected until it is removed or has not been used for a year. A new PIN changes nothing about connected devices.

Known gaps of the daily limit, which the parent area states openly:

- It ends games in Berek. It cannot stop another app, website or browser.
- Two devices used at the same moment, or without a connection, can each use up what was left when the game was opened.
- The device measures the time and applies the limit. A child who changes its clock offline, or its data with developer tools, can win time and report too little to the server. Berek does not try to prevent it. The limit itself can only be changed by a parent session.

**Live multiplayer.** Three rules in version 1 keep it open:

- The portal owns all networking, so a future `portal.room` and a matching server block can be added without opening the sandbox.
- Pause is a signal, so one child pausing need not stop the others.
- Every game version is identifiable, so players can be matched on the same one.

Everything else waits for the first multiplayer game. It will use `needs` from the contract, connect only devices of the same server, and have no free text.

## 12. Milestones

| # | Result | Done when |
|---|---|---|
| 0, partly tested | Prototype of `player.html` with a sandboxed game | All tests below pass on a real iPad, and those that can be automated pass in Chromium with Android screen sizes |
| 1, done | SDK, packer, validator, minimal portal with one default profile, item states and reviews, and the maths game | The game passes all checks, its results are saved, and item states match worked examples |
| 2, needs recordings | Monkey game ported, offline and install, game kit extracted | A full round works offline on a tablet with recorded voices |
| 3, needs playtest | Profile picker and first playtest | 2-3 children finish rounds of both games without help and want to play again. If not, the games are fixed or replaced before milestone 4 |
| 4, needs a parent's test | Parent area and backup | A parent finds the three most difficult items within a minute, and a backup restores a deleted profile |
| 5, needs families | Family test, then public launch of 1.0 | 5-10 families have used it for at least 8 weeks, at least one of them on a real Android device, memory after 7 and 30 days is measured, and the main problems are fixed |
| 6, needs an outside author | Version 1.1: `create-game` skill, documentation, own content folders, 1-2 more games | A person outside the project adds a game, and hosts a copy with a private game and skill, without help |
| 7, replaced by step 10 | Version 2: accounts and sync server | A child starts on a computer and continues on a phone. Two existing profiles of one child can be joined |

The repository is public from the start. Outside games are invited with version 1.1.

### Version 3

Each step is useful by itself, so we can stop after any of them.

| # | Result | Done when |
|---|---|---|
| 8, done | Contract and this PRD agreed | The draft is reviewed and the open questions in section 14 are answered |
| 9, done | One-file games, playing time for every game, the player adds policy and SDK, `languages` and a language for each child | A plain HTML file plays and its time is counted. A hostile packed game cannot read or change another game's save. All three existing games still pass |
| 10, done | Parent PIN, connected devices, daily limits | A limit holds across two devices, "15 more minutes" works, and a connected device cannot change a limit through the server |
| 11, needs the workshop test | Adding games in the browser: first an own file, then catalogues | A parent adds an own game and one from a second catalogue without a command line, and the workshop test in section 1 passes |
| 12, started: 12 games and a tested image are ready, the webxdc experiment is done, publishing the image and the test with a parent are open | Ready-made image, about 12 games in the official catalogue | A technical parent outside the project has it running within an hour, using only the documentation |

**Experiment within step 12:** [webxdc](https://webxdc.org) is an open format for small offline web apps, with about 80 games in its public list. We try three of them. If most need no changes by hand, Berek accepts the format; if not, we drop it. Each game still needs a suitable licence and a check for children.

**Result on 2026-12-23:** one automatic conversion (supply `webxdc.js` and `localStorage`, put all files into one page) was tried on three games, compared with their originals:

| Game | In Berek | For children |
|---|---|---|
| Musa's Quest | Runs like the original | English text only, no saved game |
| Dog Spinner | Runs like the original | Its handle is off the screen on a phone, 3.9 MB |
| Crashdown | Does not run: it needs `eval`, which the sandbox forbids | - |

So the format works technically, but none of the three is ready for the official catalogue. Decision: Berek builds no importer for now. A parent can already add any game that is one HTML file.

### Milestone 0 results

- **Passed on real devices:** 3, 5, 6, 7 and the export in 8. Test 1 passed offline in an iPad browser tab.
- **Failed on the iPad:** sound with the silent switch on and after locking, in the first version of the test. The kit's `audio()` contains the fix; it is not yet confirmed on a device. Persistent storage was refused in the browser.
- **Open:** the home-screen app (1, 8, 9), restarting the device (1), and an update during play (10), which passes in the automated checks.

### Milestone 0 tests

Run on the iPad, in the browser and from the home screen. We have no Android device, so Android stays unproven until a family tries it, ideally at the start of the family test:

1. Save a game for offline, force-quit, switch to airplane mode, start again and play. Repeat after restarting the device.
2. A package near 5 MB opens in acceptable time without a crash.
3. PNG and SVG images from `asset()` draw to canvas and WebGL. A bundled font appears.
4. A recorded voice plays after the first tap in the game, with the silent switch on, and after locking and unlocking the screen.
5. A small Phaser 4 scene loads an image and a sound with its own loader.
6. Save, then reload the game: it reconnects and its state returns.
7. A hostile game cannot use the network, open or navigate to another page, or read the portal's data.
8. Create data in Safari, then install: record what the installed app contains. Export and import a backup there.
9. Record whether persistent storage is granted in the browser and in the installed app.
10. Publish a new game version during play: the open session does not change, and the next opening uses the new version.

### Maths game

Untimed, in HTML and SVG, and the child enters or builds the answer. It is deliberately unlike the monkey race, so that the two games test the format from both sides.

### Lantern night

Adding up to 20, for ages 5-7. The child picks one of four close numbers, and two frames of ten show the working on request and after a mistake. It needs almost no reading.

### Monkey game port

- **Changes:** saving, results and hard words use the SDK; question planning, retries and notes use the kit. Fonts are bundled. Its own pause button and player-name field are removed. The drawing code, words, pictures and speech code stay in the game.
- **Still needed:** the voice recordings. Until they exist the game uses the voice of the device, which breaks a content rule in section 8.
- **Dropped in version 1:** the "lesson done" feature, because it shows one child's words for that day and a public package cannot contain them.

## 13. Risks

| Risk | Response |
|---|---|
| Offline play, sound or isolation fails on a real device | Test first in milestone 0, with a fallback design described |
| Something fails only on real Android devices | Automated Chromium checks from milestone 0, a family with an Android device before launch |
| Children do not enjoy the games | Playtest before building the parent area, and fix or replace the games |
| Games entertain but do not teach | Measure memory after 7 and 30 days, not play time |
| One person builds, reviews and supports everything | Families first, issue before PR, a small official catalogue, own catalogues for everything else |
| Installing is too hard for most parents, above all HTTPS | Aim at technical parents first; one image, setup in the browser, tested instructions for a few ways to get HTTPS |
| Too few good games to choose from | Make about 12 before promoting catalogues; try webxdc |
| A chat product makes and shares games more easily | Berek's reasons are the child's home screen, offline play, limits, saves and progress |
| Parents trust the daily limit more than they should | State the gaps, link to the device's own controls |
| The kit grows into a framework | Add a function only when two games need it |
| Self-hosting creates support work | One container, one data folder, few settings |
| Few outside contributions | Launch with our own games; make the skill and documentation part of the product |
| A malicious or wrong game is merged, or comes from another catalogue | Isolation, automated checks and human merge; a clear notice for unchecked games |
| The browser clears a child's progress | Home-screen install, persistent storage, backups, the family server |

## 14. Decisions needed

| # | Question | Recommendation |
|---|---|---|
| 1 | Who merges games | You at first; add trusted maintainers later |
| 2 | First interface languages | Polish and English |
| 3 | Labels in the contract: `fighting`, `scary`, `gambling`, `bad-language`, `flashing` | Start with these five |
| 4 | Does a child need the PIN to switch to a sibling without a limit? | Yes, once any child has a limit |

Decided on 2026-12-23:

- **One server for each family.** The build without a server stays only for demos and development.
- **The family game workshop is the core,** and catalogues supply games to start with.
- **Any number of catalogues,** published as static files. Not npm.
- **No upper age.** The official catalogue has nothing for adults only.

Decided on 2026-12-22:

- **Name:** Berek.
- **Licences:** MIT for code. CC0, CC BY or CC BY-SA for media. OFL for fonts.
- **Domain:** each host picks one before real use and keeps it. Changing it loses the data stored on devices.
- **Test device:** a real iPad. Android is covered by automated checks and a test family.
