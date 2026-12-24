# New zombies: proposal page (designer 2026-12-24)

Looks for the nine zombies of `docs/ideas/new-zombies/bestiary.md` (the Chained drawn twice: rope and dog, designer "Both"). Nothing here is in the game.

- `src/z/<id>.ts`: one module per zombie, exporting `zombie: Zombie` (contract in `src/lib.ts`). `src/example.ts` is a minimal one.
- `src/shot.mjs`: the working contact sheet, `node docs/art/new-zombies/src/shot.mjs <id> <looks|poses|actions|layers> <out.png> [look index]`.

- `src/build.mjs`: builds the page into `page/` (`node docs/art/new-zombies/src/build.mjs [id …]`; ids re-bake only those zombies, `none` only the page). Published at
  https://claude.ai/artifact/GYoUAqXAkQK6nLwWX6hcr3 (publish `index.html`, `app.js` and `atlas/*.webp`; the `.json` files are inside `app.js`).

## Brief for whoever draws

1. Read first: `.claude/skills/dead-city-model/SKILL.md` (all of it, it wins over this file), `src/lib.ts`, `src/stage.ts`, `src/example.ts`, `bestiary.md`; then for the
   quality bar `apps/client/src/render/city/commonzArt.ts`, `spitterArt.ts` and `bruteArt.ts` (the five looks and `artKit`).
2. **The driving idea is accepted by the designer** ("Ok" to the table in bestiary.md). Derive every element from it, and give the reason in `elements` (the keys are the `layer()` names).
3. **Three looks per zombie** (codes: two letters + `-A/-B/-C`). Same driving idea and same silhouette tell, but three really different people, clothes and
   details, so a pick means something. Not recolours.
4. **Draw better than the example**: it is a bench test with an egg for a torso. Real top-down anatomy: shoulders, shoulder blades, neck, hips or legs when the pose shows them, folds
   that follow the pull, a silhouette of its own. Compare against the Brute in the `looks` sheet: it must sit at that level of detail.
5. **It must read at 36 px per metre** (bottom right of the `looks` sheet), among Walkers, in under a second. If it doesn't, change the silhouette, not the details.
6. Poses: a 10-frame loop for moving (feet or arms really change between frames), and every state the zombie's behaviour needs (warning, attack, special state, one death pose). Name when each one shows.
7. Actions: goal first, then each part's job, then `stage()`, with the real numbers of bestiary.md. Cover: approach, the special behaviour from start to end, and how the players beat it.
   Everything faces where it goes. Tells first; release together; weak = dim. `stage()` is a pure function of `t` (no Math.random, no state).
8. Colours keep their meanings: red = danger; amber = usable event; yellow-green = acid / gas / infection; white = pick-ups and people. Don't use look-alikes of the four player colours (blue, orange, green, purple) as a tell.
9. Loop: draw, run all four sheets, LOOK at the pictures (Read the PNG), fix, repeat until you would put it in front of an art director. Check every look, every pose, the layer order, nothing cut off, no page errors.
   Expect several rounds. Say honestly in `notes` what is still weak or needs the game to change.
10. Touch only your own `src/z/<id>.ts` files (and `src/z/<id>-*.ts` helpers). If the bench (`lib.ts`, `stage.ts`, `refs.ts`, `sheet.ts`, `shot.mjs`) has a bug, report it; don't edit it. No git commands. Write pictures to your scratch folder only.
    Text in modules is read by the designer: plain, short English.
