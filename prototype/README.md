# Milestone 0 prototype

Throwaway code that tests whether a packed game can run in a strict sandbox, offline, on a real iPad. See section 12 of the [PRD](../docs/prd.md). It is deleted once milestone 1 replaces it.

- `npm install && npx playwright install chromium-headless-shell webkit`
- `npm test` runs every check that needs no real device.
- `npm start` serves the site on localhost.

A real device needs HTTPS. Set `PROBE_ORIGIN` when building to an address of your own that the hostile game must fail to reach, then look for `probe` in that server's log: there must be none.
