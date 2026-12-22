# AGENTS.md

Berek is an open, self-hostable portal of educational games for children. TypeScript, static files, no backend in version 1.

Status: milestone 0 in progress, a throwaway prototype in `prototype/`. `docs/prd.md` is the only spec: read it first and use its terms.

## Rules

- Primitives, not features: add a building block only when two real uses need it.
- A new game must not need a portal or backend change.
- Games are untrusted: keep the sandbox and policies in PRD section 4.
- Children's data stays on the device. No third-party requests, analytics or fonts.
- If code and the PRD disagree, fix one of them in the same change.
- Never delete or skip a failing test to get green.

## Git

- Branch from fresh `origin/main`; never commit to `main` directly.
- Small commits, one logical change each, imperative subjects.
- `local/` holds private drafts and is ignored. Never commit or quote it.
- The repo is public: no hostnames, cluster details, deployment files or other private infrastructure.
