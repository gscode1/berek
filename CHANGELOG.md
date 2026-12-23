# Changelog

Numbers follow [semantic versioning](https://semver.org). A new major version can need changes to private games
or to `site.json`; the entry then says which.

## Unreleased

- First version: portal, SDK, game kit, packer, validator, three games, own content folders.
- A private game can be a single HTML file, and needs only a title. New fields: `languages`, `labels`, `subject`, `needs`.
- Berek measures playing time for every game.
- Each child can have an own language.
- The player adds the policy and SDK to a game, and trusts nothing a packed file says about itself.
- One server for one family: a parent password, connected devices, and a daily limit for each child.
- Parents add games in the browser: own files or code, and games from catalogues. `npm run catalogue` publishes one.
- Devices and the server keep records of kinds they do not know.
