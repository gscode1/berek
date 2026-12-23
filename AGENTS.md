# AGENTS.md

Berek is an open, self-hostable portal of educational games for children. TypeScript, static files, and an optional sync server.

`docs/prd.md` is the spec: read it first and use its terms. Parts marked **planned** do not work yet; `docs/contract.md` defines games, ids, languages and catalogues. To make a game, follow `agent-skills/create-game/SKILL.md`.

## Layout

- `sdk/` what a game can ask of the portal; `kit/` optional helpers for games
- `games/<id>/` and `skills/` content; games import only `sdk`, `kit` and their own files
- `portal/` catalogue, player and parent area (Preact); `portal/src/session.ts` checks every message from a game
- `server/` optional sync server (Hono, SQLite); `portal/src/sync.ts` is its client
- `tools/` packer, validator, build and dev server, run by Node without compiling
- `test/*.test.ts` unit tests; `test/portal.ts` and `test/sync.ts` the whole portal in real browsers

## Commands

`npm run dev`, `npm run check` (all checks), `npm test`, `npm run validate -- <game>`, `npm run browser -- <game>` (needs `npm run build`), `npm run cover -- <game>`.

## Rules

- Primitives, not features: add a building block only when two real uses need it.
- A new game must not need a portal or backend change.
- Games are untrusted: keep the sandbox and policies in PRD section 4.
- Children's data stays on the device, or on the sync server a parent signed in to. No third-party requests, analytics or fonts.
- If code and the PRD disagree, fix one of them in the same change.
- Never delete or skip a failing test to get green.

## Git

- Branch from fresh `origin/main`; never commit to `main` directly.
- Small commits, one logical change each, imperative subjects.
- `local/` holds private drafts and is ignored. Never commit or quote it.
- The repo is public: no hostnames, cluster details, deployment files or other private infrastructure.
