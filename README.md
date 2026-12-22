# Berek

Open, self-hostable educational games for children. *Berek* is Polish for the game of tag.

- **Children** pick a game and play, without an account, even offline.
- **Parents** see what their child knows, what is difficult and what needs review.
- **Authors** build games from a few small building blocks, in any engine or none.
- **Data stays on the device.** No ads, no tracking.

Status: version 1 works, but no child has tested it yet. The [product requirements](docs/prd.md) describe the design.

## Try it

Needs Node 24 or newer.

```sh
npm install
npm run dev       # the portal and a preview of each game
npm run build     # the whole site as static files in dist/
npm run check     # every automated check; first run "npx playwright install chromium webkit"
```

## License

Code is [MIT](LICENSE). Pictures, sounds and fonts keep the licence named in each game's `game.json`.
