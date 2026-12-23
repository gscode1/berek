# Hosting Berek for your family

One server holds one family. It is one process and one SQLite file.

**Choose the address before children use it and keep it.** Browsers store data per address, so a new address starts empty.
**It must start with `https://`** (only `localhost` works without), see step 2.

## Start

**1. Run the server**, with [Docker](https://docs.docker.com/get-started/get-docker/):

```sh
docker run -d --name berek --restart unless-stopped -p 127.0.0.1:8080:8080 -v berek-data:/data ghcr.io/gscode1/berek:0.1.0
```

Or without Docker, in a copy of this repository with Node 24 or newer: `npm install`, `npm run build`, `npm run server`.

**2. Give it an `https://` address.** The server does not encrypt by itself. Two ways, on the same computer:

- **Only for your own devices, no domain needed:** [Tailscale](https://tailscale.com) on the server and on every device, then
  `tailscale serve --bg 8080`. It prints the address.
- **With a domain that points to the server:** [Caddy](https://caddyserver.com), which gets the certificate by itself:
  `caddy reverse-proxy --from berek.example.org --to localhost:8080`. If the internet can reach it, read "On the internet" below first.

**3. Open the address:**

1. Open Berek and choose the **parent PIN**, at least 4 digits. This device is now connected. Do it soon: until then, anyone who
   can open the address can choose it.
2. On every other device, open the same address once and enter the PIN, or a code from "For parents".
   After that, children play without a PIN.

| Variable | Meaning |
|---|---|
| `DATABASE` | The SQLite file, `berek.sqlite` if not set, `/data/berek.sqlite` in the container |
| `PORT` | 8080 if not set |
| `SITE` | Folder of the built site, `dist` if not set |
| `SETUP_CODE` | `on` asks for a code from the log on the first visit; off if not set |

- **On the internet:** set `SETUP_CODE=on` before the first start (`docker run -e SETUP_CODE=on ...`), so that choosing the PIN needs a code from the server's log
  (`docker logs berek`). Choose a long PIN.
- **Forgotten PIN:** `docker exec berek node server/main.ts reset`, or `npm run server -- reset` with the same `DATABASE`,
  prints a setup code. Open Berek with `#reset` at the end of the address.
- **Backup:** stop the server and copy its data: `docker stop berek`, `docker cp berek:/data ./berek-backup`, `docker start berek`.
  While it runs, use `sqlite3 berek.sqlite ".backup copy.sqlite"`, because a copy of the open file can be broken.
- **Who can see what:** anyone who can open the address can load the site and its games, but no players, results or saved
  games. So do not put a child's full name into a game, or keep the address inside your home network or VPN.
- **Limits:** the daily limit ends games in Berek. For everything else on the device, use Screen Time or Family Link.

**Demo without a server:** the contents of `dist/` also work on any HTTPS web host, below any path. Then everything stays
in one browser, and there is no PIN and no daily limit. If your host lets you choose, send `sw.js`,
`catalogue.json` and the HTML pages with `Cache-Control: no-cache`.

## Choosing games

Open "For parents". No command line is needed for any of this:

- **Add own game:** choose an HTML file or paste its code. **Try** it first; nothing is recorded. "New version" replaces the
  game and keeps results and saved games.
- **Add catalogue:** enter the address of games that somebody else publishes, then choose from its list.
- **Look for updates** shows what has changed. Nothing is updated by itself.
- **Remove** takes a game off all devices. Results stay.

**Making a game with an AI assistant:** describe your idea and add this to it:

> Write it as one HTML file with everything inside: no external scripts, fonts, pictures or links. It runs in a sandbox
> without network, localStorage, alert and prompt. Give it a `<title>` and `<html lang>`. It must work with touch, on a phone and a
> tablet. Keep the top right corner (64 by 64 pixels) free. Start sound only after a tap.

Then copy the code and paste it into "Add own game". [authoring.md](authoring.md) explains saved progress and learning results.

## Games built into your site

For games you develop in files, or with skills of your own. Keep them outside this repository, so that updates need no merging:

```text
my-berek/
  site.json
  games/local-my-game/
  games/local-dots.html          one file is a whole game, too
  skills/local-math.my-skill.json
```

```json
{ "name": "Our games", "languages": ["pl", "en"], "content": ["../berek", "."] }
```

- `content` lists folders with `games/` and `skills/`, relative to `site.json`. `../berek` is this repository; leave
  it out to publish only your own games.
- Private ids start with `local-`. In a skill id the subject follows: `local-math.my-skill`.
- `name` and `languages` are optional.

```sh
npm run build -- --site /path/to/my-berek/site.json --out /path/to/my-berek/dist
```

`dev`, `validate` and `cover` take `--site` too, and `browser` takes `--dist` with the output folder. See [authoring.md](authoring.md).

With Docker, use the finished `dist` folder instead of the one in the image: add `-v /path/to/my-berek/dist:/berek/dist:ro`
to the `docker run` command from above.

## Updating

Read [CHANGELOG.md](../CHANGELOG.md) first.

- **Docker:** `docker rm -f berek`, then the `docker run` command from above with the new version. The data stays in the volume
  `berek-data`.
- **Without Docker, or with games built into your site:** get the new version of this repository, run `npm install` and build again.
