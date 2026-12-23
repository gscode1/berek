---
name: create-game
description: Create or change a game for Berek, the portal of educational games in this repository. Use when asked for a new game, a new skill to practise, or changes to a folder in games/.
---

# Create a Berek game

Read `docs/authoring.md` completely, then sections 1 and 4 of `docs/contract.md` and sections 5, 6 and 8 of `docs/prd.md`. Read the source of
`games/times-table-bridge` in this repository as an example. Do not change `portal/`, `sdk/` or `kit/` for a game.

## 1. Agree on the idea

Settle these before writing code, and ask only about what the request leaves open:

- **Who:** age range and interface languages.
- **What:** one skill. Reuse a file in `skills/` if one fits. Otherwise list all items; their ids are permanent.
- **How the child answers.** Answering is the main action of the game, not a question between bits of play.
- **What gets better** when the child answers well, and what a mistake costs: seconds, never earlier rewards.

Private games and skills have ids that start with `local-` and live outside this repository. The commands for them
are at the end of `docs/authoring.md`. A private game that teaches no skill can be one HTML file, `local-<name>.html`;
the steps about skills, answers and covers then do not apply.

## 2. Build

1. Write `game.json`, `index.html` and `src/`. Use HTML and SVG for calm games and canvas or Phaser for action.
2. Use `plan`, `retry` and `sfx` from the kit. Do not write your own history of answers: `items()` has it.
3. Report every answer: `choices` is the number of options shown, or 0 if the child produced the answer.
   Use `counts: false` for a correct answer that proves nothing, for example after help.
4. After a mistake show the correct answer, and bring the item back in the same round.
5. Draw your own pictures as SVG. Use no characters, names or music of existing brands. Credit every file.

## 3. Check

```sh
npm run cover -- <id> --tap "<start button>"
npm run validate -- <id>
npm run build && npm run browser -- <id> --shots <folder outside the repository>
npm run dev
```

Then play it with a browser tool in the preview, and look at screenshots at 360×740, 740×360 and 820×1180:

- [ ] a full round with right and wrong answers, and a second round
- [ ] the reported answers are complete and correct, and `given` names the wrong choice
- [ ] pause stops sound and movement, and reload brings the saved state back
- [ ] nothing is cut off, targets are at least 44 px, the top right 64×64 px are free
- [ ] a child who cannot read well knows what to do
- [ ] with `prefers-reduced-motion` nothing shakes or flashes
- [ ] facts, spelling and translations are correct

Finish only when the validator and the browser check pass. Report what you checked, and what only a child or a
real tablet can show.
