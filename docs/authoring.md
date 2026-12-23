# Making a game

A game is one HTML file, or a folder with a web page. It runs in a sandbox and leaves playing time, profiles, pause and
offline play to the portal. If it teaches something, it also reports what the child answered.
[contract.md](contract.md) defines the format, [prd.md](prd.md) section 6 the SDK and section 8 the rules for content.

## Start

```sh
npm install
npx playwright install chromium webkit   # once, for covers and checks
npm run dev
```

`npm run dev` prints an address for each game. It shows the game in the real player next to a list of
the answers it reports, with buttons for screen sizes and languages. Reload the page after a change; there is
nothing to compile. Another port: `npm run dev -- --port 5190`.

A private game lives outside this repository, see [self-hosting.md](self-hosting.md) and the commands at the end.

## One HTML file

The quickest private game is a single file, for example `games/local-dots.html` next to your `site.json`. It must contain
everything it needs, and its `<title>` is the name of the game:

```html
<!DOCTYPE html>
<html lang="en">
<title>Dots</title>
<button>0</button>
<script>
  document.querySelector('button').onclick = event => event.target.textContent++
</script>
</html>
```

It works without the SDK. To save progress or stop sound during a pause, use the global `Berek`:

```js
const berek = await Berek.connect() // in a <script type="module">
let points = berek.saved?.points ?? 0
berek.onPause(() => berek.save({ points }))
```

A game that reports answers for a skill, or has pictures and sounds as files, needs a folder.

## A learning game

`games/my-game/game.json`. The fields are in section 1 of the [contract](contract.md); a private game needs only `title`:

```json
{
  "sdk": 1,
  "title": { "en": "My game" },
  "description": { "en": "Say whether the answer is right." },
  "languages": ["en"],
  "ages": [7, 10],
  "skills": ["math.multiplication"],
  "labels": [],
  "authors": ["your-name"],
  "license": "MIT",
  "credits": []
}
```

`index.html` needs `</body>` and one module script:

```html
<!DOCTYPE html>
<html lang="en">
<head><link rel="stylesheet" href="src/style.css"></head>
<body>
  <button id="go">Play</button>
  <p id="task"></p>
  <button id="yes" hidden>Yes</button>
  <button id="no" hidden>No</button>
  <script type="module" src="src/main.js"></script>
</body>
</html>
```

`src/main.js`, a whole round:

```js
import { connect } from 'sdk'
import { plan, retry, sfx } from 'kit'

const SKILL = 'math.multiplication'
const ITEMS = ['2x2', '2x3', '2x4', '2x5'] // easiest first
const $ = id => document.getElementById(id)
const berek = await connect()
let queue, index, shown

$('go').onclick = async () => {
  queue = plan(ITEMS, await berek.items(SKILL), { size: 6 })
  index = 0
  berek.startRound()
  ask()
}

function ask() {
  const [a, b] = queue[index].split('x').map(Number)
  shown = a * b + (Math.random() < 0.5 ? 0 : 1)
  $('task').textContent = `${a} × ${b} = ${shown}?`
  $('go').hidden = true
  $('yes').hidden = $('no').hidden = false
}

function answer(yes) {
  const item = queue[index]
  const [a, b] = item.split('x').map(Number)
  const correct = yes === (shown === a * b)
  berek.answer({ skill: SKILL, item, correct, choices: 2 })
  if (correct) sfx.right()
  else {
    sfx.wrong()
    retry(queue, index)
  }
  if (++index < queue.length) return ask()
  berek.endRound()
  $('task').textContent = 'Done!'
  $('yes').hidden = $('no').hidden = true
  $('go').hidden = false
}
$('yes').onclick = () => answer(true)
$('no').onclick = () => answer(false)
```

A real game also shows the right answer after a mistake. `games/times-table-bridge` is a good example to read.

## Things to know

- **Connecting:** `await connect()` comes first. It is needed only for the SDK: the game is shown when its page has loaded.
- **Items:** use the ids from `skills/<skill>.json`. `items()` returns only those the child has answered
  before, each as `{ state, due, missed }`. `given` is another item's id, or what the child entered.
- **Mistakes in calls:** in `npm run dev` a wrong call shows a red message and throws. On the built site it
  is ignored, so play a whole round in the preview and read the list of answers.
- **Languages:** `berek.language` is one of `languages` in `game.json`. Codes look like `en`, `pl` or `pt-BR`.
- **Playing time:** Berek measures it, so a game does nothing for it.
- **Pause:** stop sound and movement in `onPause`, go on in `onResume`. Keep the top right 64×64 px free.
- **Sound:** use `tone`, `sfx` or `audio()` from the kit, always after a tap. `audio()` returns the shared
  `AudioContext`; ask for it again before every sound, because it can be replaced after a locked screen.
- **Files:** HTML and CSS use normal relative paths. JavaScript calls `berek.asset('assets/a.png')`. A file
  that HTML or CSS already uses is available to JavaScript only if the code contains its full path.
- **Allowed places:** `index.html`, `game.json`, `cover.webp`, `README.md`, code in `src/`, media in `assets/`,
  libraries in `vendor/`. In this repository, everything in `assets/` and `vendor/` needs an entry in `credits`.
- **Libraries:** imports from npm do not work. Copy a library into `vendor/` with its licence text and import it
  by its relative path.
- **Not allowed:** external addresses (even in comments), browser storage, network calls, dialogs, `eval`.
- **A new skill:** add `skills/<subject>.<name>.json`, for a private one `local-<subject>.<name>.json`. Its item ids
  are permanent, so choose them with care. Parents see the texts:

  ```json
  {
    "title": { "en": "English: numbers", "pl": "Angielski: liczby" },
    "language": "en",
    "items": { "two": { "en": "two", "pl": "two (dwa)" }, "2x3": "2 × 3" }
  }
  ```

  A text can be the same for all languages, as in `2x3`. `language` is only for skills that teach a language.

### Kit

| Function | Use |
|---|---|
| `plan(items, status, { size, difficultShare, maxUnfinished })` | The questions of a round. `items` starts with the easiest. A new child gets at most `maxUnfinished` (8) different items, repeated to fill `size` (10) |
| `retry(queue, index, gap = 3)` | Asks the item at `index` again a few questions later. The queue gets longer and it returns `true`, unless the item is waiting there already |
| `shuffle(list)` | A mixed copy |
| `sfx.tap()`, `.right()`, `.wrong()`, `.win()` | Sounds that are the same in every game |
| `tone(hertz, { at, length, type, volume, slideTo })` | One note, times in seconds |
| `audio()` | The `AudioContext` for own recordings |

## Before a pull request

```sh
npm run cover -- my-game --tap "#go"   # makes cover.webp; needed before the first build
npm run validate -- my-game
npm run build
npm run browser -- my-game             # opens it in two browsers at four sizes
```

For a private game, name your site and an output folder. A private folder game can do without a cover, and a single
file cannot have one; the portal then shows the first letter of the title:

```sh
npm run cover -- local-my-game --site ../my-berek/site.json --tap "#go"
npm run validate -- local-my-game --site ../my-berek/site.json
npm run build -- --site ../my-berek/site.json --out ../my-berek/dist
npm run browser -- local-my-game --dist ../my-berek/dist
```

The browser check only opens the game; it cannot play. Play a round yourself on a phone-sized and a
tablet-sized screen, with mistakes, and check the reported answers.

For the public site, open an issue first and describe the game and any new skill. Private games need no permission.

## Publish for other families

Add an id that never changes to the settings file next to your games: `{ "name": "Smith games", "id": "smith" }`. Then:

```sh
npm run catalogue -- --site /path/to/my-games/site.json --out /path/to/output
```

It checks what other parents need to know, such as age, labels and licence. Put the output folder on any HTTPS host, for example
GitHub Pages, and give others its address. A published game cannot use skills of your own.
