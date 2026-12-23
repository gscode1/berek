# Changelog

Numbers follow [semantic versioning](https://semver.org). A new major version can need changes to private games
or to `site.json`; the entry then says which.

## Unreleased

- First version: portal, SDK, game kit, packer, validator, three games, own content folders, optional sync server.
- A private game can be a single HTML file, and needs only a title. New fields: `languages`, `labels`, `subject`, `needs`.
- Berek measures playing time for every game.
- Each child can have an own language.
- The player adds the policy and SDK to a game, and trusts nothing a packed file says about itself.
- Devices and the server keep records of kinds they do not know. Update the server together with the portal.
