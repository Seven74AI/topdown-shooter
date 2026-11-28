# Dead City model creation: effects (FX) and warnings

An addition to `SKILL.md` in this folder, for effects and the boss's warnings (photoreal group 5). It is kept in its
own file so it merges cleanly with Story 9.15's `SKILL.md` (PR #34). Everything in `SKILL.md` still applies. Read
"model" as "effect" and "pose" as "moment".

## FX 1. Picks (designer 2026-11-26)

- Group 5 = **FX** (picked "A: FX (Recommended)" over icons).
- **The Behemoth's warning art is in group 5** ("In. I'm curious to see how they would look like. So add them
  too."): slam countdown disc, throw ring, charge lane, CRASH mark, P1 warning display, ground damage.
- Picks: **take A for the cards up to the car fire** ("All A version. Blood A too."; later: "I didn't validate model
  after the car fire"). FS, BX, the matter family and the warnings are not reviewed yet. Two changes:
  - CS-A gets more blood ("id like more blood");
  - fire on cars is rethought ("The fire cant be a circle if the car is a rectangle. Circle may represent the heat.
    But flames in a perfect circle look weird"): FI-A is declined and FI-B is proposed.
- Decisions per element live in `docs/art/photoreal-decisions.md` › "FX (photoreal group 5)".

## FX 2. One idea for the whole family (applies SKILL.md section 1 to a group of effects)

**"Every effect is light or matter, and the street keeps the mark."**

- **Light** (muzzle flash, fire, blast flash, sparks, acid glow, warnings) is emitted:
  - added on top (ADD);
  - a white-hot core that cools to its colour by temperature;
  - a short light pool on the ground and on bodies nearby;
  - gone first.
- **Matter** (blood, bile, bits, chunks, smoke, dust, gas, acid, rain):
  - lit by the street's one key light from the upper left (cool tint);
  - solid bits cast a soft shadow down-right;
  - thrown away from its cause, falls and settles;
  - only acid and infection glow (yellow-green), never blood or smoke.
- **The mark** (scorch, blood, puddle, crater, cracks, wet patch) is what stays: matte, darker than the street, on the
  game's own lifetimes.
- **One clock per event:**
  - light peaks first (0–0.05 s);
  - matter flies (to ~0.4 s);
  - smoke and dust rise after;
  - the mark stays.
- **Colours keep their meaning:**
  - red = danger (warnings, zombies);
  - amber = your window (CRASH) and events;
  - yellow-green = acid / gas / infection;
  - blood is dark red-brown, never the warning red;
  - flame is amber-orange, kept apart from the warning red.
- **Warnings: readability first.** A take keeps what the warning tells, its size in metres, its timing and its colour.
  Check it at game size.

## FX 3. Method for an effects page

- **The "Now" column is the game's own paint code.**
  - `docs/art/photoreal-5/src/build.mjs` swaps `render/city/canvasTexture.ts` for a page shim (`textureShim.ts`).
  - The game's `ensure…()` builders, given a fake scene, then paint onto plain canvases, and the page cuts the frames
    out.
  - Shapes the views draw on the fly (FxView arcs, Graphics) are redrawn from the view code with the same numbers.
- **A look works like the game:** `bake()` makes its textures once, then `draw(t)` only composes sprites (position,
  scale, rotation, alpha, ADD).
  - No canvas or gradient is made while playing.
  - The sprite count per event and the texture memory are measured on the page against `controls.json › fx` and
    `?fx=low`.
- **Each element card holds:**
  - the brief;
  - how the game uses it now (files, numbers);
  - Now and the takes on the same night street, zoomed and at game size (36 px/m), playing, with stills at the key
    moments;
  - the action plan (lanes: light, core, matter, smoke, mark, game);
  - a decomposition drawer: textures, the frames the game shows and when, consecutive-frame diffs (identical frames
    flagged), the part inspector, peak sprites, performance.
- **Picks by code:** `${element}-A` / `-B` (MZ-A, EX1-B, SD-A …).

## FX 4. Goal first, per effect (designer 2026-11-26)

> "Just to be sure, did you really follow model and fix skill? Because it look like you didn't follow the concept of
> picking a goal: 'show player a car is burning + zone where they get damaged.' And then think of elements needed, and
> then how they compose with each other to attend the goal."

SKILL.md section 5 (goal first) applies to every effect, before any drawing. The group's shared idea (FX 2) is not a
goal; each effect needs its own. Write these on the card's brief, in this order:

1. **Goal:** what the player must read, in one sentence, from the game's rule. For example: "this car is burning" +
   "inside this circle you get hurt (2 m, 10/s in 0.5 s pulses)".
2. **Elements, each with one job toward the goal.** Name the read each element serves. An element with no job is
   cut.
3. **Composition:**
   - where each element may and may not appear (flames only on the fuel; the circle only from heat);
   - the brightness order;
   - one clock (flicker, damage tick);
   - what may cross the edge (smoke) and what may not (bright flame).
4. Only then draw. Check the composed result against the goal at game size.

Lessons:
- **A take that swaps pictures on today's emitter is not a rethink.** It inherits today's geometry and its mistakes.
  FI-A kept Story 4.11's ring of edge flames: flames in a perfect circle round a rectangular car.
- **Separate the read from the thing.**
  - A zone the game computes as a circle can be shown by a quality that really is round (heat on the ground, a light
    pool, a line).
  - The visible source keeps the real object's shape (the car, the pool).
- **Additive light saturates.** Many overlapping added flames clip to lemon yellow, which reads green next to orange.
  Use fewer, fainter flames where they stack, and darken the base under them (burnt-out cabin soot) so the added
  light reads amber.
- **A pick covers only what the designer looked at.** "All A" covered the cards up to the car fire, where the
  designer stopped reading ("I didn't validate model after the car fire"). When a reply could cover a whole page, ask
  how far it goes before recording it for every card.
- **Bodies under an effect are the game's current pictures** (designer 2026-11-28: "why it's showing the old
  zombies?"). The plain `atlas_characters` / `boss_atlas` frames are only the game's first-second fallback. Pages
  draw the relit characters (Story 9.13) and the relit Behemoth (9.15) through `docs/art/photoreal-5/src/relit.ts`:
  the game's own bake, run on the page as the asset gallery runs it. When a story changes how a model looks in play,
  the proposal pages that show it as context switch to the new picture.
  - **Draw a model's own play layers with it.** Since Story 9.15 the Behemoth's body is baked without eyes; the
    eyes are a separate additive layer. A body drawn without that layer has an empty face (designer 2026-11-28:
    "his head is bug"). `relit.ts › relitBoss` adds the eyes the way `BossView` places them. Compare a context body
    with the game's view before showing it.

## FX 5. Picks, round 2 (designer 2026-11-28)

- Kept: MZ-A, SG-G, TR-G, HT-G, BL-G, BT-G, CS-A, BF-G, EX1-G, EX2-A, FS-A, BX-G, RD-G, PD-G, RN-G, SD-A, CL-A, P1-G.
- New versions: ML-M, GR-R, MO-R, FI-R, AC-R, GA-M, EV-R, BD-R, TH-R, CR-R + ST (status icons), GD-R. The
  designer's words are in `docs/art/photoreal-decisions.md`.
- Lessons:
  - **Dust comes from where the force meets the ground** ("the dust come from the ground"), not from the hands in
    the air.
  - **One kind of mark per kind of damage.** The slam cracks and the crater were drawn by different code and read
    as two styles ("why slam cracks and craters are so different?").
  - **A mix (`-M`) keeps the picked take whole** and lays the other take's named part over it ("just superpose the
    A fog to G").

## FX 6. A revised take must change the design, not only the rendering (designer 2026-11-28)

> "I'm pretty sure you didn't follow our skills on how to create models and animation. Because how is it possible
> ACR ressemble exactly the other AC?"

AC-R kept AC-G's composition (a splat inside a glowing circle) and only re-shaded the pixels. When the designer says a
look is "not photoreal" or asks for a rethink:

1. **Start again from the goal**, with the game's numbers.
2. **Study the real thing first.** What does it look like in the world, and why (what made it, how it behaves over
   time)? Write down 3–5 observed traits before drawing.
3. **Derive the elements from those traits.** Each element has one job toward the goal.
4. **Don't reuse the earlier takes' shapes, textures or layout.** Put the new take beside them and check at game
   size that it reads as a different design. If it could be mistaken for an earlier take, it isn't done.
5. **Say in the note what is different in design** (shape, composition, motion), not only in rendering.

## FX 7. Final picks (designer 2026-11-28)

MZ-A, SG-G, TR-G, HT-G, BL-G, BT-G, ML-A, CS-A, BF-G, EX1-G, EX2-A (grey shock ring), GR-R, MO-R (game change: the
cone, clipped at walls), FI-R, FS-A, BX-G, AC-N, GA-M, EV-R, RD-G, PD-G, RN-G, BD-R, SD-A, TH-R (crater 6 m), CL-A,
CR-R, P1-G, GD-R, ST-A. The details and the designer's words are in `docs/art/photoreal-decisions.md`.

- **Tune for the game's street, not the page's** (designer 2026-11-28, FI-R → "B"). A light added over the street
  reads by its ratio to the street: the same glow that looked subtle on the page's brighter background (×1.16) read
  as a hard circle on the stage-3 night street (×2.2). Before calling a light "as picked", measure the inside / at the
  edge / outside rings in the game at the darkest stage it appears in, against the page, and show the designer a
  zoomed side-by-side crop: full game frames of different scenes hide the difference ("I don't see any difference").
  Also look for baked lights that stack under the new look (9.17: a warm disc to R in the city bake).


## FX 8. Into the game (Story 9.6, the foundation of 9.16–9.22)

How a picked effect look gets from the proposal page into the game. The looks themselves are built per family in
9.16–9.22; 9.6 changes nothing visible.

- **Offline atlases, one per family** (proposal Q1 A, B1). The family story writes ONE atlas page,
  `docs/art/photoreal-5/src/atlas/<family>.atlas.ts`: an ES module that imports the picked looks, **awaits their own
  `bake()`** (top-level await) and exports `export const frames: Record<string, HTMLCanvasElement>`. `npm run art:fx`
  (`tools/art/fx.ts`) finds the pages by glob (no list to edit), bundles each one like `build.mjs` (the game's
  `canvasTexture.ts` swapped for `textureShim.ts`, `?url` assets and Phaser stubbed), runs it in headless Chromium
  (blur filters work), crops every frame to its opaque pixels, packs them and writes
  `apps/client/src/render/fx/atlas/<family>.webp` (lossless) + `<family>.json`. It fails over 2048 × 2048 or 2 MB.
  `Math.random` is seeded on the page; the output is the same for the same Chromium.
- **Families** (CC-B4: a story never edits another family's page): `gunfire` 9.16, `fire` 9.17, `molotov` 9.18,
  `matter` 9.19, `ambient` 9.20, `boss` 9.21, `status` 9.22.
- **Frame names:** `fx_<family>_<name>_<variant>`, lower-case snake case (`fx_gunfire_blood_pool_0`,
  `fx_fire_smoke_a`). The tool refuses any other name.
- **Crop metadata (9.15 B8):** each frame records `x, y, w, h` (in the atlas), `ox, oy` (where the crop starts in the
  page canvas) and `sw, sh` (the page canvas size). Draw a cropped frame with `cropOrigin(frame, out)` as its origin
  so it sits exactly where the uncropped picture would (additive sprites pay for every transparent pixel).
- **Drift check:** `tools/checks/fxAtlases.test.ts` fails when a page's drawing code (every file esbuild pulls in,
  minus `node_modules` and `packages/shared`) or the image changed without a rebuild. After any change to a picked
  look's code: `npm run art:fx` and commit the two files.
- **The per-run fallback (B2, B4):** the Boot scene downloads every atlas in the background. A view calls
  `fxAtlasReady(scene, family)` ONCE, in its constructor, and keeps the answer for the whole run: true → the new look
  from `fx_<family>`; false → today's effect for the whole run (the image lands for the next run). Never swap a texture
  under pooled sprites mid-run, never show a blank effect. Today's FX code stays as the fallback; test both paths.
  The view also looks up its frames then (`fxFrame`, `cropOrigin`) and keeps them: never per event or per frame.
- **Caps and quality:** `fxLow()` (`render/fx/fxQuality.ts`) is the one `?fx=low` reader; `halfCap(cap)` halves a
  particle cap under it. Rain / glow scale by `rainK()` / `glowK()` (Story 10.1 settings, read live, no reload). New
  caps go in `controls.json › fx` with schema ranges (B5: a new key changes `balance.version`; re-pin the golden
  digests). Visual numbers (sizes, times, alphas) go in client config, not the balance JSON.
- **Pooled parts:** `SpritePool(scene, cap, texture, depth, blend)` (`render/fx/fxKit.ts`): no `Array.find`, no tween
  configs per event; animate by time in the view's `update`. `FX_WIND`, `KEY_LIGHT`, `BLOOD` (one palette) and
  `fxRand(seed)` (no `Math.random`) are in `fxKitCore.ts`.
- **Perf:** every family story runs `tools/perf/fxCompare.cjs` (master vs branch, `?stress=150` and
  `?stress=150&stressstage=3&stressfx=1`, 1× and 4×, 3 rounds) and appends its row to `docs/perf/epic-9-fx.md`.
  Budget: FPS within 2 of master, and p95 not more than one display-tick step (16.7 ms) above master's p95 spread
  (p95 moves in 16.7 ms steps; a sub-ms bar can't be measured).
- **Gallery:** `gallery/collect.ts` loads every FX atlas found and cuts its frames: nothing to add per family.
- **Keep a page's sources few (9.21):** the drift check hashes every file the page pulls in, so a page imports small bake
  modules (`telegraphs-tex.ts`, `telegraphs-art.ts`, `matter-r2-tex.ts`) and a frames-only game module
  (`bossWarnFrames.ts`), never a whole card module (`telegraphs.ts` drags every card and other families' files in).
  A game file that several pages pull in (`groundDamageArt.ts` via `relight.ts`: the street props atlas too) sends
  every one of them to its tool after a change, even when no pixel moves: say so in the notes for the merge.
- **Pictures that are the game's own code stay game code (9.21 B1):** the ground damage is baked at run time from
  `drawGroundDamage` in slices of ≤ 6 ms at 4× CPU (`groundDamageBake.ts`: a 1-px read after each step makes the
  canvas raster the step then, not in one late flush). A page that renders HUD text embeds the bundled face
  (`@fontsource` woff2 as a data URL) so the plates match the game.
