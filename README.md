# Berek

Open, self-hostable educational games for children. *Berek* is Polish for the game of tag.

- **Children** pick a game and play, without an account, even offline.
- **Parents** see what their child knows, what is difficult and what needs review.
- **Authors** build games from a few small building blocks, in any engine or none.
- **Data stays on the device,** unless you add the optional sync server. No ads, no tracking.

Status: everything planned works in automated tests, but no child has tested it yet.

## Try it

Needs Node 24 or newer.

```sh
npm install
npm run dev       # the portal and a preview of each game
npm run build     # the whole site as static files in dist/
npm run check     # every automated check; first run "npx playwright install chromium webkit"
```

## Read more

- [Make a game](docs/authoring.md), by hand or with a coding agent and the [create-game skill](agent-skills/create-game/SKILL.md)
- [Host your own copy](docs/self-hosting.md) with your own games
- [Design and requirements](docs/prd.md)

## License

Code is [MIT](LICENSE). Pictures, sounds and fonts keep the licence named in each game's `game.json`.
