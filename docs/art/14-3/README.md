# Screamer and Riot zombie: look proposals (Stories 14.3, 14.4)

Proposal code only; the game does not import it (its port: `apps/client/src/render/city/{screamerArt,riotArt}.ts`). **Picked (designer 2026-12-24, "SCA SCC, RZA RZC"): SC-A and SC-C for the Screamer, RZ-A and RZ-C for the Riot zombie**, both looks of each in the game as random variants. SC-B and RZ-B are not used.

- `src/takes.ts`: the drawings, with each model's driving idea and its layer order in the header.
- `shots.mts`: `npx tsx docs/art/14-3/shots.mts <outDir> [close|game|all]` bakes them with the characters' relight and takes close-ups and in-game stills.

- `plan.html`: the action plan and the skill's checks (sections 5, 6 and 8), approved by the designer 2026-12-24. Built by `node docs/art/14-3/src/build.mjs` (bakes the pictures and runs the checks in Chromium; exits 1 on a fault).
- `src/models.ts`: the four picked looks in every pose, with the faults fixed. **The build ports this file**, not `takes.ts` (the pick as shown).
- `src/plan.ts`: `planAt(type, look, action, t)`, the picture list, the layer order per pose and every number (agreed and proposed). The build's spec.
- `src/words.ts`, `src/page.ts`, `src/page.html`, `src/bake.ts`: the page.

- `game.mts`: `npx tsx docs/art/14-3/game.mts <outDir> [case,…]` stages both zombies in the real game and puts each still over the plan's picture of the same moment. `game/`: the best stills (sheets: game on top, plan below).

Not done: severed parts (every weapon plays the whole-body fall; fire chars it) and the sounds.
The Runner's race number (`commonzArt.ts › drawRunner2`) uses the same flipped text transform that came out mirrored here: check it when the pick is built.
