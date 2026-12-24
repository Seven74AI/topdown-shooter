# Dead City model creation: building effects into the game

For the builder of a picked effect. The design rules are in `SKILL.md` and `fx.md`. Code and stories cite this section as
"FX 8".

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
  `matter` 9.19, `ambient` 9.20, `boss` 9.21, `status` 9.22, `shop` 9.7e.
- **Frame names:** `fx_<family>_<name>_<variant>`, lower-case snake case (`fx_gunfire_blood_pool_0`,
  `fx_fire_smoke_a`). The tool refuses any other name.
- **Crop metadata (9.15 B8):** each frame records `x, y, w, h` (in the atlas), `ox, oy` (where the crop starts in the
  page canvas) and `sw, sh` (the page canvas size). Draw a cropped frame with `cropOrigin(frame, out)` as its origin
  so it sits exactly where the uncropped picture would (additive sprites pay for every transparent pixel).
- **Drift check:** `tools/checks/fxAtlases.test.ts` fails when a page's drawing code (every file esbuild pulls in,
  minus `node_modules` and `packages/shared`) or the image changed without a rebuild. After any change to a picked
  look's code: `npm run art:fx` and commit the two files.
- **The per-run fallback (B2, B4):** the Boot scene downloads every atlas in the background. A view calls
  `fxAtlasReady(scene, family)` (`render/fx/fxAtlases.ts`, like `fxFrame`) ONCE, in its constructor, and keeps the answer for the whole run: true → the new look
  from `fx_<family>`; false → today's effect for the whole run (the image lands for the next run). Never swap a texture
  under pooled sprites mid-run, never show a blank effect. Today's FX code stays as the fallback; test both paths.
  The view also looks up its frames then (`fxFrame`, `cropOrigin`) and keeps them: never per event or per frame.
- **Caps and quality:** `fxLow()` (`render/fx/fxQuality.ts`) is the one `?fx=low` reader; `halfCap(cap)` from the
  same file halves a particle cap under it (views import this one; `fxKitCore.ts › halfCap(cap, low)` is the pure version). Rain / glow scale by `rainK()` / `glowK()` (Story 10.1 settings, read live, no reload). New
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
  modules and frames-only game modules, never a whole card module (it drags in every card and other families' files). A
  game file that several pages pull in sends every one of them to its tool after a change, even when no pixel moves:
  say so in the notes for the merge.
- **Pictures that are the game's own code stay game code (9.21 B1):** bake them at run time in slices of ≤ 6 ms at 4×
  CPU, with a 1-px read after each step so the canvas rasters then, not in one late flush (`groundDamageBake.ts`). A
  page that renders HUD text embeds the bundled face (`@fontsource` woff2 as a data URL) so the plates match the game.
