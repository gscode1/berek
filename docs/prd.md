# Berek: PRD

Berek is Polish for the playground game of tag. It is an open portal of educational games for children.

Status, 2026-12-22: everything in versions 1.0, 1.1 and 2 is implemented and passes the automated checks. Tests with families, with outside authors and on a real iPad are still open; section 12 lists them.

## 1. Summary

A free, open-source website with educational games for children. Parents see what their child knows and what is difficult. Later, anyone can contribute a game by pull request, or host their own copy with their own games.

Progress and statistics stay on the device, and games work offline. A host can add the optional sync server, which gives parents accounts and the same data on every device. Live multiplayer stays possible.

Our own public copy uses the same build as any self-hosted copy.

### Principle: primitives, not features

The portal and backend offer a few small building blocks, and games combine them. A new game must not need a change in the portal or the backend. A building block is added only when two real uses need it.

### Users

| User | Needs |
|---|---|
| Child | Start a game quickly and play alone, on a tablet, phone or computer |
| Parent | See progress and difficulties; trust that the site is safe |
| Contributor, often with a coding agent | A clear game format, a local preview, and the same checks as CI |
| Maintainer | Merge good games with little manual work |
| Self-hoster | Run a private copy and add own games without a fork |

### Success

There is no analytics, so success is judged by a test with 5-10 families and by contributions:

- Children finish a round without help and want to play again.
- A parent finds the three most difficult items within a minute.
- **Children remember.** Of the items answered correctly at least once, we measure the share answered correctly on the first try after a break of 7 or more days, and of 30 or more days, against the guessing rate. Families share this by exporting a backup. It is an indicator, not proof.
- Someone outside the project adds a game using only the documentation.

## 2. Scope

| Version 1.0: families | Version 1.1: contributors and self-hosters | Version 2 | Later |
|---|---|---|---|
| Two polished games: maths and monkey race | `create-game` skill and documentation | Parent accounts, one-time login code | Live multiplayer |
| Game catalogue: subject, age, language | Outside contributions | Sync server: one container, optional | Classes and teachers |
| Several child profiles per device | Self-hosting with own games and skills | Account export and deletion | |
| Saved games, item states and reviews | 1-2 more games made by us | | |
| Offline play and home-screen install | | | |
| Parent area, backup export and import | | | |
| Game format, SDK, small game kit, packer, validator | | | |

Out of scope: ads, payments, chat, public rankings, contact with strangers, plugins, themes, roles, an admin panel, and adding games by URL in the browser.

**Waiting for a second real use:** pictures and recordings shared between games. For now they stay inside the monkey game. The second vocabulary game decides the design.

## 3. Requirements

### Playing (1.0)

- **R1.** A game starts without an account or any form.
- **R2.** A device can have several child profiles, each a nickname and a picture. They never leave the device, except in a backup the parent exports or when a parent signs in to sync.
- **R3.** A game can save its state at any time and continue from it.
- **R4.** The portal and any game marked "Save for offline" work without a connection. Updates apply the next time a game is opened, never during play.
- **R5.** The portal owns pause and exit, so they look the same in every game.

### Parents (1.0)

- **R6.** For each skill, items are shown as *difficult*, *learning* or *known*, with the number of answers behind each and whether a review is due. Difficult items are sorted by recent mistakes.
- **R7.** Common wrong answers, rounds and play time over 7 and 30 days.
- **R8.** A round can be marked "not my child". It is then ignored but not deleted.
- **R9.** Export, import and delete all data.
- **R10.** The parent area has a simple adult check. It stops young children deleting data by accident; it is not a security feature.
- **R11.** The portal explains that the browser may clear data, asks for persistent storage, and suggests backups and installing to the home screen. On iPhone and iPad the installed app may start with empty data, so the portal suggests installing before the first profile is created. If data already exists, it guides the parent through export, install and import.

### Contributing (commands in 1.0, skill in 1.1)

- **R12.** One command runs a game locally, with a live list of the answers it reports. One command runs every automated check.
- **R13.** A `create-game` skill guides coding agents and ends by running the validator.

### Self-hosting (1.1)

- **R14.** One command builds the whole site as static files that run on any HTTPS web host, without special headers.
- **R15.** The host lists content folders in one settings file. Each folder can hold `games/` and `skills/`: ours, their own, or both. The file and their folders live outside our code, so updating needs no fork.
- **R16.** The only settings, in `site.json`, are site name, interface languages and content folders. Version 2 adds the address of the sync server; the server has its own settings.
- **R17.** Private game and skill ids start with `local-`. We never use that prefix, so our updates cannot clash with them.
- **R18.** We publish numbered releases with a list of changes.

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
        | version 2, optional
   sync server (one container, SQLite)
```

- **Repository:** `portal/`, `sdk/`, `kit/`, `games/`, `skills/` (what children practise), `tools/` (packer, validator, build), `test/` and `docs/`. `agent-skills/` holds the `create-game` skill, and `server/` the optional sync server.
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
| Sync server, version 2 | TypeScript on Node, Hono, SQLite |

The Node version and SQLite library are chosen when version 2 starts.

### Layers

| Layer | Building blocks |
|---|---|
| Portal | item state and due date, answers, saves, pause and resume |
| Game kit, optional | plan a round, bring back a missed item, sound effects |
| Game | everything else: theme, rules, rewards, pictures, speech |

### Isolation

Games are untrusted code. Each runs as one file in a strict sandbox:

- **Loading:** `player.html` reads the packed game from the portal's cache and sets it as the iframe's `srcdoc`. The iframe must not load the game by URL, because a sandboxed frame bypasses the service worker and would fail offline.
- **Sandbox:** `sandbox="allow-scripts"`, without `allow-same-origin`. The game cannot reach the portal's data, another game's data or browser storage.
- **Policies:** the game inherits the content security policy of the page that opens it. Only `player.html` allows inline scripts; every other page forbids them. `player.html` stays small and never inserts text from games, profiles or imports as HTML. Policies are set with meta tags, so any static host works.
- **Network:** the game may read only `data:` and `blob:` addresses, which hold its own packed files. `frame-src 'none'` in the player stops a game from navigating its frame elsewhere.
- **Messages:** the player accepts messages only from the game's own window, and checks and limits every one. The game id and profile come from the player, never from a message. Each start uses a new iframe.

One domain is enough, which keeps self-hosting simple.

**Accepted risk:** the policy blocks normal requests and navigation, but WebRTC and connection hints can still contact another server and reveal an IP address. A game that hangs can also freeze the page in Safari. After a restart the portal opens the catalogue, not the last game. The validator catches plain cases, and human review covers the rest.

**Fallback:** one subdomain per game under the portal's domain. It needs wildcard DNS and certificates, so it is built only if milestone 0 fails on a real device. The game format and SDK would stay the same.

**Tested so far:** the blocking rules are part of the automated checks in desktop Chromium and WebKit. The milestone 0 prototype also passed on a real iPhone, and on a real iPad online and offline in a browser tab. Section 12 lists what is still untested.

## 5. Game package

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
- The SDK and kit are imported as `sdk` and `kit`. The packer includes them.
- Limits: 5 MB per packed game. No external requests.

```json
{
  "sdk": 1,
  "title": { "en": "Times table bridge", "pl": "Most z tabliczki mnożenia" },
  "description": {
    "en": "Work out the answer and build the bridge.",
    "pl": "Oblicz wynik i zbuduj most."
  },
  "ages": [7, 10],
  "skills": ["math.multiplication"],
  "authors": ["octocat"],
  "license": "MIT",
  "credits": [
    { "path": "assets/sounds/", "source": "https://example.org/sounds", "author": "Jane Doe", "license": "CC0-1.0" },
    { "path": "assets/images/", "source": "own" }
  ]
}
```

- `sdk` is the main SDK version the game was written for.
- `title` and `description` use the same language codes, which are the interface languages the game supports.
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
  language: string;                    // one of the languages in game.json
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
- **Language:** if the game does not support the portal's language, `language` is English, or else the first language in `game.json`.
- **Pause:** it is a signal. The game stops its sound and motion, has no pause or exit button of its own, and keeps the top-right 64x64 px clear.
- **Exit and hidden tab:** both send pause first. A `save()` called directly in that callback is kept. Exit closes an open round as incomplete.
- **Reconnecting:** if the game page reloads, `connect()` works again and any open round is closed.
- **Development:** a game always runs in the portal's player. `npm run dev` opens it there, repacks it on every reload, lists its answers, and turns invalid calls into errors.
- **Versions:** the stable contract is the set of messages between game and portal. Version 1 only gains optional features. After a breaking change, the packer builds each game with the SDK version named in its `game.json`, and the portal still accepts version 1 messages.

### What a game must report

A game reports facts and the portal calculates progress. "Known" then means the same in every game, and the formula can improve without changing any game.

| Parent sees | Comes from |
|---|---|
| Difficult, learning, known, review due | `item`, `correct`, `choices`, `counts`, and the time the portal adds |
| Common wrong answers | `given` |
| Rounds and play time | `startRound()` and `endRound()`, minus pauses |

- A game that lists skills must report every answer for them. The SDK rejects items that are not in the skill's list.
- A game with no right or wrong answers, such as drawing, uses `"skills": []`. It still reports rounds, and parents see only rounds and play time.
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

Everything is stored as records of one shape. Backups, and sync in version 2, use the same shape.

```ts
interface Backup {
  format: 1;
  records: DataRecord[];
}

interface DataRecord {
  id: string;        // UUID; for a save: "<profile>:<game>"
  profile: string;   // UUID; for a profile record: its own id
  kind: "profile" | "round" | "save";
  updated: string;   // UTC time
  data: unknown;
}
```

| Kind | Data |
|---|---|
| Profile | nickname, picture |
| Round | game, game version, start time with UTC offset, play time, completed, ignored, answers |
| Answer, inside a round | time, skill, item, correct, choices, given, task, counts |
| Save | game, game version, state |

- The game version is a hash of the game's folder, so an SDK update does not change it and results from a faulty version can be excluded.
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

## 10. Privacy

- Without an account, children's data stays on the device. There are no third-party scripts, fonts or analytics, and the software never contacts our servers from a self-hosted copy.
- Before accounts open to the public, we need a checked privacy policy and a GDPR check; `privacy.md` is a draft. Whoever runs a public copy is responsible for its users' data.

## 11. Keeping later versions possible

**Accounts and sync.** The SDK does not change. The server is optional, and the public site runs the same code as every self-hosted copy. It is one container with one SQLite file and has three building blocks:

| Block | What it does |
|---|---|
| Identity | Account, one-time login code, device session |
| Records | Stores and syncs the records from section 7 |
| Deletion | Removes an account and all its data at once |

- The server checks ownership, size and update time, but never interprets `data`. Statistics and reviews are calculated in the browser, so a new game needs no server change.
- The latest update wins. The server limits update times that lie in the future, so a device with a wrong clock cannot win forever.
- One request, `POST /sync`, sends the device's changes and returns what it has not seen yet, in pages. The server numbers every change of an account, and the device remembers the last number.
- Only profiles are deleted, with their rounds and saves. A deletion always wins over an update, and later records of a deleted profile are discarded.
- Because of that, on a site with sync a backup gets new ids for players the device does not have. Restoring it twice gives the same child twice, and a parent can join them.
- A player deleted while signed out is deleted only from that device. Signing in brings it back. A deletion made while signed in reaches the account even if the session ends before it was sent.
- One child may already have a profile on two devices. A parent can join them: rounds are combined and one save per game is chosen. A round that another device had not sent yet is lost.
- Sync runs on the catalogue page: when it opens or becomes visible, when the connection returns, and after a parent changes something. The player page never talks to the server, because a game would inherit that permission.
- There is no export on the server: a signed-in device holds everything, so its normal backup is the export.
- A mailed code has 8 digits, works for 15 minutes and only for the request that asked for it, with 5 tries. A session ends after a year without use.
- Email is optional. Without a mail server, the person running the site creates login codes from the command line. New accounts by email are off unless the host allows them.
- Playing without an account always remains possible.

**Live multiplayer.** Three rules in version 1 keep it open:

- The portal owns all networking, so a future `portal.room` and a matching server block can be added without opening the sandbox.
- Pause is a signal, so one child pausing need not stop the others.
- Every game version is identifiable, so players can be matched on the same one.

Everything else waits for the first multiplayer game. It will need private room codes and no free text.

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
| 7, needs a real test | Version 2: accounts and sync server | A child starts on a computer and continues on a phone, on the public site and on a self-hosted copy. Two existing profiles of one child can be joined |

The repository is public from the start. Outside games are invited with version 1.1.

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
| One person builds, reviews and supports everything | Families first, issue before PR, version 2 only if families ask for sync |
| The kit grows into a framework | Add a function only when two games need it |
| Self-hosting creates support work | Static files first, few settings, one database |
| Few outside contributions | Launch with our own games; make the skill and documentation part of the product |
| A malicious or wrong game is merged | Isolation, automated checks, human merge |
| The browser clears a child's progress | Home-screen install, persistent storage, backups, then accounts |

## 14. Decisions needed

| # | Question | Recommendation |
|---|---|---|
| 1 | Who merges games | You at first; add trusted maintainers later |
| 2 | First interface languages | Polish and English |

Decided on 2026-12-22:

- **Name:** Berek.
- **Licences:** MIT for code. CC0, CC BY or CC BY-SA for media. OFL for fonts.
- **Domain:** each host picks one before real use and keeps it. Changing it loses the data stored on devices.
- **Test device:** a real iPad. Android is covered by automated checks and a test family.
