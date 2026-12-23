# Hosting your own copy

The site is a folder of static files. Any web host with HTTPS works, also below a path such as
`example.org/games/`. Children's data stays in their browsers.

**Choose the address before children use it and keep it.** Browsers store data per address, so a new address starts empty.

## Build

```sh
npm install
npm run build     # writes dist/
```

Publish everything in `dist/`. If your host lets you choose, send `sw.js`, `catalogue.json` and the HTML pages
with `Cache-Control: no-cache`.

## Your own games

Keep them outside this repository, so that updates need no merging:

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

**Updating:** get the new version of this repository, read [CHANGELOG.md](../CHANGELOG.md), run `npm install` and build again.

## Optional: accounts and sync

Without a server every device has its own data, and a backup file moves it. With the sync server the same players
appear on every device that signs in. One process and one SQLite file are enough. It needs Node 24 or newer.

Add `"sync": "./api"` to `site.json`, build, and let the server deliver both the site and the API:

```sh
SITE=/path/to/dist DATABASE=/path/to/berek.sqlite npm run server
```

| Variable | Meaning |
|---|---|
| `DATABASE` | The SQLite file, `berek.sqlite` if not set |
| `PORT` | 8080 if not set |
| `SITE` | Folder of the built site. Leave it out if another host delivers the site |
| `ORIGIN` | Only then: the origin of the site, such as `https://games.example.org`; `sync` is then the full address ending in `/api` |
| `SMTP_URL`, `MAIL_FROM` | Mail server for login codes, such as `smtps://user:password@mail.example.org` |
| `REGISTRATION` | `open` lets anyone with an email address create an account; otherwise only known accounts get mail |

Without a mail server, create login codes yourself. The first login creates the account:

```sh
DATABASE=/path/to/berek.sqlite npm run server -- code family
```

- Put the server behind HTTPS. It does not encrypt connections itself.
- With a mail server, limit how often one address may call `/api/code` in the proxy in front, for example to 10 an hour.
  Otherwise a stranger can use up the mails that one account may get.
- Back up the database with `sqlite3 berek.sqlite ".backup copy.sqlite"`, not by copying the open file.
- Whoever runs a public server is responsible for the data on it. See [privacy.md](privacy.md) for a draft policy.

A container needs no more than this:

```sh
docker build -t berek --build-arg SITE_FILE=site.json .
docker run -p 8080:8080 -v berek-data:/data berek
```
