<!-- Story file written by the 9.4 + 9.5 builder (session_01CgLgPVss3vPLwxC29QFdB2) from the real code and the approved page. -->

# Story 9.4: Zombie attack and death animations

Status: review

Epic 9 (photoreal art). Branch `story-9-4`. Same builder then does 9.5 (gore) on `story-9-5`.
Re-based 2026-11-26: the Behemoth part moved to 9.15 (done). Walk loops, breathing, glow, veins and drips are 9.13's.

## Story

As a player,
I want every zombie to attack and die visibly,
so that I can read the fight in the crowd and the dark.

## Designer decisions — the source of truth

`docs/art/photoreal-decisions.md` › "Picks for 9.2, 9.3, 9.4 + 9.5 (designer 2026-12-05)": every recommendation of the
9.4 + 9.5 page (claude.ai/artifact/KjfjZyxhY2uqdHNsXbttQF, version 2; code `docs/art/9-4-9-5/src/`) is picked:

- **AT-W, AT-R, AT-C, AT-P, AT-B**; the Bloater's swell as it is (AT-X kept).
- **DE-W-A** (Walker crumple), **DE-R-A** (Runner pitch + skid), **DE-C-A** (Crawler flatten), **DE-P-A** (Spitter: glow
  out first, then it folds), **DE-B-A** (Brute: knees, then falls like a tree, dust from under the chest), **DE-X**
  (Bloater: last swell frame 0.06 s, BX-G, the empty skin stays).
- **AN-A**: the strike plays when the bite lands (`player.damaged.sourceZombieId`; client only, no net change).
- **ZC-A**: the body fades 0.8 → 1.2 s after the kill, leaving the pool.
- **CAP-A**: `controls.json › fx.maxDeathAnims` 16 (`?fx=low` 8), `fx.maxGorePieces` 64 (low 32).
- Pitch falls go forward along the zombie's heading (no face-up art).
- Layer order: dying bodies 4.4, landed pieces 4.42, Brute fall dust 4.35, flying pieces 6.1 (9.5); zombie glow /
  sheen at each body's own depth (visual fix of the page's finding).
- Main session (Q1): the Bloater's empty skin also shows with "Blood only" (9.5's setting).

## Acceptance Criteria

1. Picks recorded, only the approved looks built (above; nothing else).
2. Walker, Runner, Crawler, Spitter, Bloater and Brute each have an attack animation and a death animation (≤ 0.8 s,
   then the ZC-A fade), keeping the picked looks and variants (Spitter P4; BR1–BR5 and BL1–BL5 random per zombie) and
   the telegraphs (Spitter rear-back with glowing mouth, Bloater swell, the Brute's 0.5 s wind-up, arms under the
   clothes) (FR82, FR84).
3. Death animations are client-only, pooled and capped (`controls.fx.maxDeathAnims`, `?fx=low` halves it); beyond the
   cap a zombie vanishes with its blood as before.
4. Silhouettes follow the readability rules (Brute wide, Bloater round, Crawler long and low, Runner thin and leaning,
   Spitter glowing mouth); a dying body never reads as a living one or a hazard (darkened, under the living, the
   Spitter's glow out first, faded by 1.2 s).
5. With 150 animated zombies and deaths at the cap, `?stress=150` stays within 2 FPS average and +1 ms p95 of master at
   1× and 4× CPU; the world digest is unchanged.

## Tasks / Subtasks

- [x] T1 Art: `render/city/zombieAnimArt.ts` (the page's rig and cut-outs, ported; the Brute cut by its own part
      drawing: `bruteArt.ts › setBrutePart`) and `render/city/zombieAnimFrames.ts` (the picked frames per type, density).
- [x] T2 Bake: the frames join the 9.13 character bake (`charactersFrames.ts`, the worker) on one extra sheet per look
      (`chars_<type>_<v>_x`), baked last; `charReady(frame)` publishes a picture once its sheet is uploaded.
- [x] T3 Timelines: `render/zombieAnimPlan.ts` (the page's `planAt`, picked takes: strikes, deaths, ZC-A).
- [x] T4 Strikes (AN-A): `ZombieView.strike` on `player.damaged` (tag zombie, source ≥ 0), `spitter.spat`, and the
      Brute's swing tick (its state leaves WINDUP); B19 crossfade with the picture it struck from.
- [x] T5 Deaths: `render/ZombieDeathView.ts` (pooled, CAP-A nearest the camera first, depth 4.4, ZC-A, the Spitter's
      glow fading, the Brute's fall dust at 4.35, the Bloater's skin piece at 4.42 for 15 s + 1.5 s); `ZombieView.killed`
      hands the dying zombie over; 9.16's blood direction (`GunfireFx.onKillDir`) pushes a crumple back onto its pool.
- [x] T6 Glow / sheen at each body's own depth (`ZombieView.FX_DZ`, replaces the 5.9 band).
- [x] T7 Caps: `controls.json › fx.maxDeathAnims` / `maxGorePieces` + schema; golden digest re-pinned.
- [x] T8 Tests, stills + readability 320–325, perf vs master, browser check.

## Dev Notes

### The code today (read before touching)

- `render/ZombieView.ts`: one pooled image per zombie slot, 9.13's walk crossfade (`top`), glow / sheen layers
  (additive), the windup / swell frames, the hit flashes; hides a slot's image the frame its zombie is gone.
- `render/city/charactersFrames.ts` / `charactersAtlas.ts` / `charactersBakeWorker.ts`: every relit character frame
  (`CharArt`), one sheet per look, baked in a worker, kept as pixels (restore-safe), published per sheet upload.
- `render/GunfireFx.ts` + `bloodFx.ts` (9.16): the kill's direction (`KillDirs`, `SawSwings`, pending kills resolved
  at the frame's end, `seededTurn`), the BL-G pool.
- Events: `zombie.killed { zombieId, x, y, weapon }`, `player.damaged { sourceZombieId, tag }` (zombie bites: source =
  the zombie's slot), `spitter.spat { zombieId }`, the Brute's swing = the tick its state leaves WINDUP. Online the
  mirror hides a killed zombie the frame its kill event drains (NetSimHost).

### Builder decisions (B-numbers; tell the reviewer)

See the Dev Agent Record below.

### Guardrails (AGENTS.md §5)

Textures through `addGeneratedTexture` (the new sheets are ordinary character sheets: `makeSheet`); no per-frame
allocation (typed arrays, pooled images, prebuilt frame names); render-only numbers in the view modules (no gameplay
number); Phaser 4 tint modes; client only (no net change, no netEvents kind, no protocol bump).

### Testing

`zombieAnimPlan.test.ts` (timelines), `zombieDeath.test.ts` (death view, cap, skin, dust, strikes, hand-over),
`city/zombieAnimArt.raster.test.ts` (every frame bakes inside its frame; dead Spitter has no glowing acid; the Brute's
parts are its whole picture). Stills: `docs/art/9-4/shots.cjs`. Perf: `tools/perf/fxCompare.cjs`.

### Notes for the merge

- `render/GunfireFx.ts`: 3 lines only (a public `onKillDir` callback field and its call at the top of `blood()`).
  Story 9.3 moves this file's light / smoke / sparks depths: no overlap in lines.
- `render/FxView.ts`: `zombie.killed` calls `zombies.killed(id)` first (both looks); new `player.damaged` and
  `spitter.spat` cases in `handle()`; `onKillDir` wired where `photo` is made.
- `render/ZombieView.ts`: strike / killed / killDir, `FX_DZ` (the `ZOMBIE_FX_DEPTH` export is gone), `caps` gains
  `deaths` / `pieces`.
- `render/city/bruteArt.ts`: `setBrutePart` (the whole drawing is unchanged with no part set: same pictures).
- `controls.json › fx`: `maxDeathAnims`, `maxGorePieces` (moves `balance.version`): `carCorner.test.ts` re-pinned.
  Any other story adding a key re-pins again.
- FX atlases `fire` / `matter` / `molotov` and `streetProps` list `bruteArt.ts` (and now `zombieAnimArt.ts`,
  `zombieAnimFrames.ts`) as sources: their `sourcesHash` re-made with `npm run art:fx` / `art:street-props` (images
  byte-identical: same `imageSha`). Every later change to those files re-runs both (9.5 will).
- Readability sheet / key 320–325. No netEvents kind. No protocol bump.

### References

- Page: `docs/art/9-4-9-5/compare.html`, code `docs/art/9-4-9-5/src/{bodies,plan,main}.ts`.
- `docs/art/photoreal-decisions.md` › "Picks for 9.2, 9.3, 9.4 + 9.5".
- 9.13 (`9-13-photoreal-characters-in-game.md`): the bake pipeline; 9.16: the blood and kill direction.

## Dev Agent Record

### Agent Model Used

Claude (builder session for 9.4 + 9.5).

### Debug Log References

- Browser (Playwright + preinstalled Chromium, own Vite port 5394, PID-only kills): first stills showed no bodies:
  the stills script's bake wait was an async predicate (a Promise counts as true at once: 9.16's `shots.cjs` has the
  same slip), so half the pictures were still baking. Fixed with a sync predicate on the module put on `window`.
- A kill made between two ticks (the stills script's direct damage) drains with the next tick, after the slot's
  image was hidden: `killed` also takes a zombie gone within the last 3 frames (B9).
- The Brute's fall dust drawn with the shot-dust frames showed dark squares over the pools at 1.2 m (their alpha
  reaches the cell edges): redrawn with BD-R's soft dust texture (`FX_DUST`) inside the death view (B7).
- The Crawler's strike reached its frame's edge at the page's 2.0 r: frame 2.3 r (raster test checks every look).

### Builder decisions (for the reviewer)

- **B1 Pipeline: the 9.13 worker relight** (the brief's choice). The attack / death pictures are ordinary `CharArt`
  frames (`pxPerR` per frame added to `CharArt`; `charBakeSteps` takes a density), baked by the same worker and
  fallback, kept as pixels (graphics restore repaints them), on one extra sheet per look (`chars_<type>_<v>_x`: the
  9.13 walk sheets are unchanged), appended last in the bake order (wave 1's set is unchanged). Bake in the browser:
  all 180 pictures (123 + 57 new) land in ~5 s in the worker (headless, after the city).
- **B2 Density (page recommendation kept):** strike pictures at the game's 34 px per radius (seen on a living zombie at
  full size); death pictures at half, 17 px per radius ≈ 49 px/m, above the 36 px/m the game shows (seen < 1 s).
  57 new frames on 20 new sheets: 3.5 MB of GPU memory (the 9.13 character sheets: 27.2 MB with them, +13 %),
  the same again as kept CPU pixels (restore-safe, 9.13 B18).
- **B3 Only the picked takes are baked** (DE-*-A; no take B frames, no cut / piece frames: 9.5 adds those).
- **B4 The Brute is cut by its own part drawing** (`setBrutePart`: arms with their sleeves, wrists, fists; BR5's wrist
  chain with the right arm; trunk with shoulders, trap, under-detail, BR1's shield; head), not boxes: the page's open
  finding (BR5 chain, a BR1 detail) is gone. The other types keep the page's box rig (their arms are inside the boxes:
  the page's inspector checked them). The raster test checks the four Brute parts are its whole picture.
- **B5 Strikes freeze the walk picture** while they play (≤ 0.45 s) and use the slot's crossfade layer; a strike is not
  restarted while it reaches or holds (a second bite in that time), a recovering one is; a walking type's glow / sheen
  are off during the strike (they belong to its walk picture), the Spitter's strike has its own glow layer (baked).
- **B6 The Crawler's haul** (0.06 m forward on its grip) eases back over 0.15 s after the strike (the page held it and
  looped; in the game the zombie's real position would snap back 6 cm).
- **B7 The Brute's fall dust** lives in the death view: 6 soft puffs (low 3) of the Behemoth's `FX_DUST` texture in a
  grey, under the body (4.35), fanned ahead from the chest's landing 0.9 m along its heading at 0.62 s.
- **B8 The kill direction** comes from 9.16's blood (`GunfireFx.onKillDir`, also for pending kills resolved at the
  frame's end): the crumple slides back along it. Without it (no photoreal FX) the body is pushed straight back from
  its facing. A pitch ignores it (it falls along its heading, the designer's pick).
- **B9 Hand-over:** a kill plays only for a zombie drawn this frame (or gone within 3 frames; never one the fog hid:
  unseen); the slot's image hides at once. Off-view kills (2 m margin) and looks whose pictures are not in yet vanish
  as before (counted: `deaths.skipped`). Full: a kill nearer the camera's centre takes the farthest one's entry.
- **B10 The Bloater** (DE-X) holds its look's `swell3` 0.06 s, then BX-G (unchanged) and its empty skin lies 0.15 m
  downrange from 0.1 s (fade in 0.06 s), in the piece pool (GL-A: 15 s, then sinks and fades 1.5 s; full pool: the
  oldest is reused).
- **B12 The dead Spitter's drool** (DE-P-A, the page's `drool` mark): a dark olive stain (BD-R's soft disc tinted, not
  additive: it never glows, never the AC-N zone), 0.17 m downrange of the body, growing 0.4 → 0.9 s to 0.45 × 0.26 m,
  at ground depth 1.3 (with the blood); it lies like the pieces (15 s + 1.5 s).
- **B11 Glow / sheen depth:** each zombie's additive layers sit at its body's depth + 0.002 (`FX_DZ`), above the
  crossfade picture (+0.001); the single 5.9 batch is gone (accepted cost: measured in the perf rows).

### Completion Notes List

- AC 1–4 built as picked; stills `docs/art/9-4/readability/320–325-{phone,small}.png` checked one by one in the browser
  (real kills, real bite events): every type falls its way, the dying lie under the living, the Spitter's glow is out
  before it folds, the Bloater leaves its skin, the strikes read as blows. Not shown as a still: the Brute's dust in
  motion (seen in 321 to its left).
- AC 5: `docs/perf/epic-9-fx.md` › "Story 9.4": within 2 FPS and p95 at or under master's in all four rows (1× / 4×,
  `?stress=150` and the dying firefight). The simulation is unchanged: removing the two new keys brings master's golden
  digest back (591920093).
- Tests: `zombieAnimPlan.test.ts` (9), `zombieDeath.test.ts` (11), `city/zombieAnimArt.raster.test.ts` (4); `gate:fast`
  green; `zombieCaps.test.ts` / `gunfireViews.test.ts` updated for the new caps and calls.
- Not verified: a real phone / GPU; the online path in a browser (the hand-over relies on NetSimHost hiding a killed
  zombie the frame its event drains, read from its code; a late event within 3 frames is covered, B9).

### File List

- apps/client/src/render/city/zombieAnimArt.ts (new)
- apps/client/src/render/city/zombieAnimFrames.ts (new)
- apps/client/src/render/zombieAnimPlan.ts (new)
- apps/client/src/render/ZombieDeathView.ts (new)
- apps/client/src/render/city/bruteArt.ts
- apps/client/src/render/city/charactersFrames.ts
- apps/client/src/render/city/charactersAtlas.ts
- apps/client/src/render/ZombieView.ts
- apps/client/src/render/FxView.ts
- apps/client/src/render/GunfireFx.ts
- packages/shared/src/config/balance/controls.json
- packages/shared/src/config/balanceSchema.ts
- packages/shared/src/zombies/carCorner.test.ts
- apps/client/src/render/fx/atlas/{fire,matter,molotov}.json, apps/client/src/render/city/streetProps.json (sources hash)
- apps/client/src/render/zombieAnimPlan.test.ts, zombieDeath.test.ts, city/zombieAnimArt.raster.test.ts (new)
- apps/client/src/render/gunfireViews.test.ts, zombieCaps.test.ts
- docs/art/9-4/ (shots.cjs, README.md, readability stills)
- docs/playtests/milestone-1/readability-sheet.md, readability-key.md (320–325)
- docs/perf/epic-9-fx.md (9.4 rows)
