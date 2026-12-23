# Screamer and Riot zombie: look proposals (Stories 14.3, 14.4)

Proposal code only; the game does not import it. Waiting for the designer's codes (SC-A/B/C, RZ-A/B/C).

- `src/takes.ts`: the drawings, with each model's driving idea and its layer order in the header.
- `shots.mts`: `npx tsx docs/art/14-3/shots.mts <outDir> [close|game|all]` bakes them with the characters' relight and takes close-ups and in-game stills.

Not done yet: the action plan, the walk loops, attack and death pictures (after the pick), and the sounds.
The Runner's race number (`commonzArt.ts › drawRunner2`) uses the same flipped text transform that came out mirrored here: check it when the pick is built.
