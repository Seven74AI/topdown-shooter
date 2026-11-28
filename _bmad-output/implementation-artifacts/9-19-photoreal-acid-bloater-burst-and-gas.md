# Story 9.19: Photoreal acid, Bloater burst and gas

Status: done

<!-- Written 2026-11-28 with gds-create-story from the real code and the approved group-5 cards AC-N, BX-G, GA-M
     (docs/art/photoreal-5/src/matter-ac-n*.ts, fire-g.ts BX-G, matter.ts GA-M, matter-g*.ts GA-G). Correct-course:
     sprint-change-proposal-2026-11-28-photoreal-fx.md. After 9.6. -->

## Story

As a player,
I want Spitter acid, the Bloater's burst and its gas cloud in the approved look,
so that I see a glob coming and exactly where not to stand, and for how long.

## Designer decisions — the source of truth

- **AC-N** (built per FX 6 after "AC are not photoreal" and "how is it possible ACR ressemble exactly the other AC?");
  "ACN is good but the circle is way to clean try to make it blend a bit more" → the wet patch thins unevenly from
  0.5–0.8 R to R, some outer plates stay dry, the charred mark fades the same way; **only the acid in the cracks ends at
  exactly R**. Picked with the recommendations ("I'll follow your reco"): **Q1** 0.24 m crack plates; **Q2** each froth bead
  on its own 0.4 s cycle; **Q3** the acid runs out to 1 m in 0.11 s; **Q4** puddles stop turning (2 lit variants) and the
  skid is baked in 8 headings (+260 KB); the glob may turn.
- **BX-G**: one front, blast reach = gas zone; both rings cut; bile matte (BX-B's glow not taken).
- **GA-M** ("just superpose the A fog to G"); "Reco": **GA-A's fog at full strength**.
- **Proposal Q5 (open, recommendation followed):** the blackout copy of the cloud is GA-G's rim at the hazard ghost
  strength (no ring).

## Acceptance Criteria

Textures from the `matter` atlas (9.6); pooled sprites; deterministic; no allocation per frame; today's look as the
per-run fallback; **no sim number changed** (spit 15 dmg at 9 m/s up to 6 m; puddle r 1 m, 3 s, 2 HP per 0.4 s per body;
Bloater blast 2.5 m, 30 to players; gas 2.5 m, 4 s, slow 30 % + 0.25 s).

1. **AC-N glob in flight.** A thick glowing lump wobbling (stretched along the flight then squashed, 0.2 s per wobble;
   4 frames 40², may turn), the brightest thing on screen, no strings; its own small green light running on the street
   under it, tighter and brighter as it comes down, landing with it (replaces the black-dot shadow, AcidView
   `SHADOW_M 0.28` at 0.35). 3 sprites in flight.
2. **AC-N splash and zone.** On `acid.splashed`: a skid (the glob's body, a ridge at the front, a thin tail back toward
   the Spitter, tongues into the nearest cracks), inside 0.45 m, baked in **8 headings** (Q4), its 0.15 s flare; the acid
   runs into the asphalt's crazed net (0.24 m plates, Q1) out to **exactly 1 m in 0.11 s** (Q3: the glob's speed; the sim
   damages the whole 1 m from the splash tick, so the outer cracks light 0.06 s late: accepted on the card); the cracks
   glow steadily from 0.11 s to 3.00 s, brightest at the crossings; a wet, darker, glossier sheet between them that
   **thins unevenly from 0.5–0.8 R to R with some dry outer plates** (the blended edge); pale froth beads at the crossings
   each swelling and bursting **on its own 0.4 s cycle** (Q2; never a puddle-wide pulse: the damage clock is per body,
   `spit.ts › acidTicks`); thin pale vapour strands off the skid and crossings leaning downwind (`fxKit.FX_WIND`), the only
   thing allowed past R. **No pool, no glowing fill, no ring, no splash drops.** Puddles do not turn (2 unturned lit
   variants; today `id × 1.3`).
3. **AC-N end.** At 3 s: the cracks go out in 0.08 s, the froth collapses, the skid is gone in 0.25 s, the vapour dies
   in 0.4 s, a charred black crazed scar fades over 0.6 s (blended like the wet sheet). Fixes today's pop (alpha
   `min(1, (3 − age) / 0.6 + 0.35)` still 0.35 at its last frame, AcidView.ts ~:99) and the turning highlight.
4. **AC-N caps.** Per puddle ≤ 14 sprites (10 with `?fx=low`); froth and vapour only on the **8 nearest puddles**
   (5 sprites on the others); no large additive quad (the zone is a normal-blend picture; the only ADD is the skid glow
   0.8 × 0.46 m and, in flight, the glob's bloom and light). New cap `fx.maxAcidFroth` 8 (puddles with froth; low 4).
5. **AC-N blackout.** The ghost above the darkness (`aboveDarkness(…, "hazard")` at `hazardGhostFor`, 0.1) is the zone
   picture (the net shows in the dark as the zone); the charred mark has no ghost. Fog hides globs (today's rule).
6. **BX-G burst.** Goal: "it popped HERE (2.5 m blast), and this 2.5 m cloud slows you for 4 s: stay out until it
   clears". A short yellow-green flash 0.1 s (the only light); the gas thrown out to R in 0.1 s (16 rim puffs) = the
   blast's reach, becoming the cloud's rolled rim (GA-M's, AC 7); 12 bile drops (round in flight, with shadows; today the
   flat splat picture flies) landing inside R as matte splats with darker rims that leave with the cloud; 3 cloth scraps
   in the Bloater's colours fluttering down. **The shock ring and the gas edge ring are cut** (BloaterView `SHOCK`,
   `GAS_EDGE`). Draw order: splats under the cloud, drops and scraps over it. Peak ≈ 46 sprites, 1 ADD; `?fx=low` 8 puffs,
   6 drops, 2 scraps (≈ 26). **The Bloater pool honours `?fx=low`** (today GameScene passes `maxBloaterParticles` as is).
   The fuse rings while swelling stay as today (not on the page).
7. **GA-M cloud.** Goal: "the exact edge of the slow zone, the body of a dense rolling cloud, and an end you can trust".
   GA-G whole: a rolling rim whose outside face is exactly 2.5 m (lit on its faces toward the key light, shadowed
   down-right), full size from the burst (fades in over 0.1 s), a thin inside; **GA-A's two fog layers at full strength**
   (alphas 0.62 / 0.38, turning +0.05 / −0.08 rad/s) drawn **under** G's front and scaled to 0.96 R / 0.9 R so no fog
   passes the edge, on G's clock (in over 0.4 s, thin over 3.6–4.0 s); the rim breaks at exactly 4.0 s and its wisps drift
   out by 4.2 s (only then may gas cross R). No ring, no glow. 6 sprites per cloud (G's 2 rims + 2 inside + A's 2 fog),
   peak 10 at the break-up (4 wisps with low); normal blend only. Cap `blasts.maxGasClouds` 24 unchanged.
8. **GA-M blackout** (Q5): the copy above the darkness is G's rim texture at the hazard ghost alpha, no ring.
9. **HUD glow** (`bloaterFx.inCloud`, GameScene :2472) and every gameplay read unchanged.
10. **Perf.** `?stress=150&wavemix=walker,spitter,bloater` with 32 puddles and 24 clouds at the caps within 2 FPS and +1 ms
    p95 of master at 1× and 4× CPU; memory added recorded (AC-N ≈ 580 KB + skid headings 260 KB; GA-M ≈ 700 KB; BX-G gas
    body 256 KB).

## Tasks / Subtasks

- [x] T1 `docs/art/photoreal-5/src/atlas/matter.atlas.ts` (AC-N without the 2 run-out frames: −415 KB; skid × 8 headings;
  BX-G; GA-M); `npm run art:fx`.
- [x] T2 AcidView + acidFx (AC 1–5): flight light, skid by heading, zone, froth phases, vapour, scar; caps.
- [x] T3 BloaterView + bloaterFx (AC 6): flash, gas front = rim, drops with shadows, scraps; rings cut; `fxLow()`.
- [x] T4 GA-M (AC 7, 8) in BloaterView.
- [x] T5 Tests, gallery, readability sheet 178–183, stills `docs/art/9-19/`, perf.

## Dev Notes

### The code today (read before touching)

- **`render/AcidView.ts`** (113): depths PUDDLE 1.55, GLOB 11.5, GLOB_SHADOW 1.56; GLOB_M 0.45, LOB_GROW 0.7,
  LOB_LIFT_M 0.35, SHADOW_M 0.28 at 0.35; PUDDLE_FADE_IN_S 0.12 / OUT_S 0.6 (the pop bug ~:99); `atlas_fx` frames
  `fx_spit_glob_01` 48 px, `fx_acid_puddle_01/02` 128 px (`city/spitterArt.ts`), shadow = `FX_GLOW` tinted black;
  puddle size 2 × `puddleRadiusM`; rotation id × 1.3; `darkGhost` copies; `fog` hides globs.
- **`render/acidFx.ts`** (160, pure): `AcidFx(maxGlobs 24, maxPuddles 32, speed 9, puddleS 3)`; `spitter.spat`
  {spitId, x, y, toX, toY, ageS}, `acid.splashed` {puddleId, x, y, ageS}; `globProgress`; oldest replaced.
  The splash heading = spat (x, y) → (toX, toY) (keep per spit id for the skid's heading).
- **`render/BloaterView.ts`** (198): depths SPLAT 1.58, CLOUD 6.6, RING 6.7, AIR 11.6; CLOUD_ALPHA 0.42 / 0.22,
  CLOUD_SPIN 0.05 (and −0.08 on the second), PUFF_TINT 0xb9c65e, SCRAP_TINTS, FUSE_* (keep), SHOCK 0xe4f0a0, GAS_EDGE
  0xcde178 at 0.45; `atlas_fx` frames `FX_GAS_CLOUDS` (160 px), `FX_EXPLOSION_BLOATER`, `FX_BILE_SPLATS`,
  `FX_CLOTH_SCRAP`, `FX_GLOW`; pools `maxGasClouds` 24, `maxBloaterParticles` 240, `maxFuseRings` 16; ghosts.
- **`render/bloaterFx.ts`** (282, pure): BURST_DROPS 14, SCRAPS 5, PUFFS 8; FLASH 0.14 s, RING 0.1 s + fade 0.6 s,
  CLOUD fade in 0.25 / out 1 s; GRAVITY 9; `bloater.burst` {x, y, chain, ageS}; `inCloud` (HUD). **GA-M changes the
  clock** (in 0.1 / 0.4 s, thin 3.6–4.0 s, break at 4.0 s): `cloudAlpha` / `inCloud` must keep `inCloud` exactly the
  sim's 4 s (the HUD glow is a gameplay read: test).
- **`city/bloaterFxArt.ts`** (144): today's draw functions (fallback).
- Wiring GameScene.ts:895-903 (construction), :2273 / :2278 (events), :2398-2411 (updates, `hazardGhostFor`).
- Tests: `acidFx.test.ts`, `bloaterFx.test.ts`, `fog/fogViews.test.ts`, `darkness/darknessView.test.ts`,
  `NetSimHost.acid.test.ts`, `NetSimHost.bloater.test.ts`.
- Rain is drawn above the puddles today (CityView RAIN_DEPTH 11.8); 9.20 moves it under: nothing to do here.

### Builder decisions (B-numbers; tell the reviewer)

- **B1 Skid headings**: 8 baked headings (45° apart), the nearest picked from the spit's direction.
- **B2 Froth phases**: each bead's phase from a seeded hash of (puddle id, bead index).
- **B3 Two clocks for the cloud**: the look's clock (GA-M) vs the sim's 4 s for `inCloud`; tested apart.
- **B4 New cap** `fx.maxAcidFroth` 8 (+ schema; `balance.version` changes: re-pin goldens).

### Guardrails (AGENTS.md §5)

As 9.6. No sim change. Fog / blackout rules kept. `fxLow()` for every halving.

### Testing

- Pure: AC-N net cut at exactly R (no crack pixel past R; the wet sheet's alpha at R ≤ the card's), froth phases
  distinct, light steady 0.11–3.00 s, off by 3.08 s; skid heading pick; BX-G rim at R at 0.1 s, nothing past R while live;
  GA-M fog ≤ 0.96 R, `inCloud` true for exactly the sim's 4 s; `?fx=low` counts.
- Browser: spitters and bloaters at stage 3 and in a blackout; stills of glob / splash / zone / end, burst / cloud /
  break-up beside the cards.

### Notes for the merge

- **Touches:** `render/AcidView.ts`, `render/acidFx.ts`, `render/BloaterView.ts`, `render/bloaterFx.ts`,
  `render/fx/atlas/matter.*`, `docs/art/photoreal-5/src/atlas/matter.atlas.ts`, `controls.json` + schema (keep-both),
  `scenes/GameScene.ts` (low cap, one line), tests, gallery, readability sheet, perf doc.
- **Overlaps:** none with other stories' view files (9.20 owns CityView's rain; 9.17 owns explosions; the Bloater's
  shake / sound in GameScene untouched).
- **Net kinds:** 94–95 (none expected). **Readability sheet:** 178–183.

### References

- `docs/art/photoreal-decisions.md` (AC-N, AC-N blend, Q1–Q4, GA-M, BX-G); `docs/art/photoreal-5/src/matter-ac-n.ts`,
  `matter-ac-n-tex.ts`, `matter.ts` (GA-M, with GA-A), `matter-g.ts` / `matter-g-tex.ts` (GA-G), `matter-tex.ts`,
  `fire-g.ts` (BX-G); `.claude/skills/dead-city-model/fx.md` FX 5–6.

## Dev Agent Record

### Agent Model Used

Claude (builder session, gds-dev-story), 2026-11-28.

### Debug Log References

- `npm run art:fx -- matter`: 54 frames, 2048 × 441, 794 KB lossless WebP (GPU copy ≈ 3.6 MB RGBA), rendered in 1.1 s
  (52 frames / 608 KB before B13's two pre-blended cloud frames).
- `docs/art/9-19/shots.cjs` (Playwright, Chromium, 844 × 390 DPR 2, own Vite port 5391): sprite counts per still are
  printed by the script (AC-N peak 14 per puddle, 10 with `?fx=low`; burst peak 53 = 46 burst + 6 cloud + 1 flash
  counted in the cloud; 21 while the cloud holds with its splats and scraps; 10 at the break-up).
- Console: no page errors. The only console errors were `502 /api/account/session` (no game server behind the dev
  Vite in this setup) and, in the fallback scene, the deliberately blocked `matter.webp`.

### Builder decisions (B-numbers, for the reviewer)

- **B1** Skid: 8 baked headings (`matter-ac-n-tex.ts › acnSkidAt`: the skid's field turned, then lit with the fixed
  key light), the nearest picked from the spit's direction (`acidLook.ts › skidHeading`). A splash without a seen spit
  (lost to interest filtering) skids along +x. The skid is scaled uniformly while it spreads (the card stretched it
  along x; the frames are turned, so a non-uniform scale would skew them).
- **B2** Froth phases: `acidHash(puddle id, bead, 1)`; 6 beads (3 low) at the zone variant's strongest crossings.
  The crossings are kept as numbers in `acidLook.ts › ACID_FROTH_SPOTS`; `tools/checks/acidFrothSpots.test.ts` keeps
  them equal to the atlas page's own crack net.
- **B3** Two clocks. The look's: `AcidFx.lookTailS` (0.6 s, the scar) on separate look slots (`lookId/X/Y/StartS/EndS/
  Dir`, 2 × maxPuddles) and `BloaterFx.look.tailS` (0.2 s, the rim's break-up). The gameplay reads are untouched:
  `puddleId` still frees at exactly `puddleS` (Story 9.22's `AcidPuddles` reads it), and `inCloud` now uses
  `cloudLive` = [burst, burst + gasS). Edge change: today `inCloud` was false at t = 0 exactly (the fade-in alpha was
  0 there); it is now true from the burst tick, the sim's own start. Tested with a 0.005 s sweep.
- **B4** New cap `controls.json › fx.maxAcidFroth` 8 (schema 0–64), halved by `?fx=low`. `balance.version` changes:
  `carCorner.test.ts` golden re-pinned (master's 3587660913 comes back without the keys; with B13's key: 591920093).
- **B5** The run-out (Q3) without its two atlas frames: the zone grows from 0.35 R to exactly R in R / speed (0.11 s),
  centred to grow out of the impact point. It never exceeds 2 R.
- **B6** A puddle the server's pool replaced (at the cap) starts its end at once (`lookEndS` = the replacement time).
- **B7** BX-G's own "gas body" texture is not shipped (−256 KB): GA-M's six layers are the cloud (AC 7), so the
  card's body would be a seventh layer under it.
- **B8** BX-G's 16 rim puffs fly out to R in 0.1 s and fade by 0.4 s while GA-G's rim fades in (0.1 s): "becoming the
  cloud's rolled rim". The card kept them at 0.5 for the whole life, on top of a cloud GA-M now draws.
- **B9** BX-G drops (`BloaterFx.burstInside`): ballistic, landing at 0.3–0.9 R in 0.3–0.6 s from 0.3 m up (round
  bile in flight with its shadow, a matte splat on landing). Scraps drift with air drag (3 /s) to ≈ 0.4–0.8 R and
  flutter down from 1.2 m. Splats and landed scraps clear with the cloud's inside (3.6–4.0 s).
- **B10** Additive lights (glob bloom and street light, skid glow, burst flash) scale by the Story 10.1 glow setting
  (`glowK()`).
- **B11** Froth / vapour: 8 shared groups (6 beads + 3 vapour each), given every frame to the 8 puddles nearest the
  camera centre (`AcidView.update(nowS, camX, camY)`). Burst puffs and break-up wisps share one pool of
  min(maxClouds, 8) × 16 images.
- **B13** Gas cheap tier + cull (perf, AC 10; like 9.18's `coneMaxFull`): new cap `controls.json › fx.maxGasFull` 4
  (low 2). The on-screen clouds nearest the camera centre get GA-M's six turning layers; the others draw two
  pre-blended quads (`fx_matter_gasbody_0` = G's inside ×2 + A's fog a / b at their alphas and rest turns;
  `fx_matter_gasrim_0` = G's front ×2), turning together slowly, on the same clocks (body = the fog clock, rim = the
  front clock); a cloud wholly off screen draws no layer. Measured first without it: 24 clouds × 6 full-size 5 m
  layers in view cost ≈ 2 FPS at 1× (3.3 vs 5.4) on the cap scene. The blackout ghost is the same in both tiers.
- **B12** Perf: `tools/perf/fxCompare.cjs` gains a `matter` scene (32 puddles, 24 clouds, 8 spits kept live in view
  through the views' own event path; works on master too).
- **Fog / blackout:** fog hides the glob, its bloom and its light (today's rule); the acid ghost is the zone picture at
  `darkGhost` (the mark has none); the gas ghost is G's rim (Q5). The fuse rings stay; the shock and gas edge rings are
  cut only in the new look (the fallback is today's, unchanged).

### Completion Notes List

- AC 1–9 implemented in `AcidView` / `BloaterView` (new look) with today's look as the per-run fallback
  (`fxAtlasReady(scene, "matter")` once, at creation). Both paths tested on a fake scene (`matterLook.test.ts`, 25
  tests) plus the existing fallback tests (`darknessView`, `fogViews`, `acidFx`, `bloaterFx`, NetSimHost acid/bloater).
- The wet sheet's blended edge and the cracks' exact cut at R are the atlas page's own pixels (`acnZone`: the crack
  coverage `clamp((R − r) / px + 0.5)`; the sheet thins from 0.5–0.8 R). Not decoded in a unit test (no WebP decoder
  in the repo); seen in the zoomed stills.
- `GameScene`: the Bloater pool takes `halfCap(maxBloaterParticles)`; AcidView gets the cap, the spit speed and the
  camera centre.
- Readability sheet 178–183 and key rows added. Stills: `docs/art/9-19/` (game size and zoomed).
- **Not verified:** a real phone / GPU; online play against a real server (the event path is the same `handle`).

### File List

- apps/client/src/render/AcidView.ts, acidFx.ts, acidLook.ts (new), BloaterView.ts, bloaterFx.ts, gasLook.ts (new),
  matterLook.test.ts (new), fx/frameImage.ts (new), fx/atlas/matter.json + matter.webp (new)
- apps/client/src/scenes/GameScene.ts
- packages/shared/src/config/balance/controls.json, balanceSchema.ts; packages/shared/src/zombies/carCorner.test.ts
- docs/art/photoreal-5/src/atlas/matter.atlas.ts (new), docs/art/photoreal-5/src/matter-ac-n-tex.ts (acnSkidAt)
- tools/checks/acidFrothSpots.test.ts (new), tools/perf/fxCompare.cjs
- docs/art/9-19/* (stills, shots.cjs), docs/playtests/milestone-1/readability-sheet.md, readability-key.md,
  docs/perf/epic-9-fx.md

### Notes for the merge

- **Touches:** as listed; `controls.json` + schema (keep-both with any other new `fx` key); `carCorner.test.ts`
  golden (re-pin again if another story changes `balance.version`); `tools/perf/fxCompare.cjs` (one new scene,
  keep-both).
- **Drift risk:** the `matter` page imports `fire-kit.ts` / `fire-gkit.ts` (BX-G's puffs, flash, bile, scraps) and,
  through them, many game art files. If 9.17 changes any of them, `tools/checks/fxAtlases.test.ts` fails for `matter`
  after the merge even with no pixel change: run `npm run art:fx -- matter` and commit the two files.
- Net kinds: none used (94–95 free). Readability sheet: 178–183. No `NET_PROTOCOL_VERSION` bump (NR-3 n/a); no saved
  data (NR-1); no new browser API (NR-2).

## Senior Developer Review (AI)

Review of PR #56 (fresh session, 2026-11-28): **APPROVED**, 3 lows + 1 nit. Fixes in `3f82738` (minimal; each has a
test that fails on the pre-fix code and passes after: checked by reverting the two view files).

- **LOW 1, B13 tier flip-flop at a tie** (`BloaterView.ts` nearest-4 pick, no hysteresis; repro: 6 clouds at (0,0),
  (−3.5,2), (3.5,−2), (−7,0), (7,0), (0,−9.5), camera ±2 cm a frame → 21 flips in 60 frames). Fix: clouds are ranked
  by distance less `GAS_FULL_HYSTERESIS_M` (1 m) for last frame's full ones, so a challenger must be > 1 m closer to
  take a slot. Test: the reviewer's repro → 0 flips; a challenger 6 m closer still takes the slot. Behaviour change:
  narrow re-review requested.
- **LOW 2, a fading scar could hold a froth group** (`AcidView.ts` ranking). Fix: a look slot whose end is
  ≥ `ACID_VAPOUR_END_S` (0.4 s, the last of its froth and vapour) behind takes no group. Test: 8 near puddles end; at
  +0.45 s their scars still show and the far live puddle has its froth.
- **LOW 3, the cull margin was smaller than the break-up wisps** (0.5 m vs wisps ≈ 1.4 m past R). Fix:
  `GAS_CULL_MARGIN_M` 1.5 m. Test: a cloud 1.2 m past the view edge + R shows its wisps at 4.1 s.
- **NIT, B9 splat edge up to R + 1.6 cm:** left as is (reviewer: "Leave it").
- Stills of the two tiers for the designer: `docs/art/9-19/tiers-5-near-1-far.png` (6 clouds: the 4 nearest full,
  2 cheap), `tier-full-zoom.png`, `tier-cheap-zoom.png` and `tier-full-vs-cheap-zoom.png` (side by side, × 2).
- **Re-review of 3f82738:** clean apart from one new LOW created by the fix. A pool slot that a new burst refilled
  (replaced at the cap, or ended and refilled before the next pick) inherited the old cloud's `wasFull` bonus. Fix:
  the pick keeps each slot's last-seen `cloudStartS` (allocated once) and clears `wasFull` when it changed. Test: the
  reviewer's repro (low, 24 slots, slot 0 replaced at 4.9 m with 22 nearer clouds) fails on the previous head and
  passes now. Comment nit fixed: the wisps are up to 1.4 m wide. Checked by the main session under the re-review cap.

### Main session (2026-11-28)

- Light review: APPROVED, with 3 lows, all fixed in 3f82738.
- Narrow re-review of 3f82738: clean, except one new low (a reused cloud slot inherited the old cloud's `wasFull` bonus).
- That low was fixed in 41228b0 and checked by the main session under the re-review cap:
  - the `seenStart` reset runs before the ranking line, in the same loop, so a new burst never gets the old bonus;
  - the array is allocated once;
  - matterLook + bloaterFx + acidFx pass (3 files, 40 tests).
- The designer was shown the B13 tier stills (docs/art/9-19/tier-*.png), for information.
- PR #56 CI green on 41228b0; merged with a merge commit (d54e726).
