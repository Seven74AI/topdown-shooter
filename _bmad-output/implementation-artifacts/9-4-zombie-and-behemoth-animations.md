<!-- Story file written by the 9.4 + 9.5 builder (session_01CgLgPVss3vPLwxC29QFdB2) from the real code and the approved page. -->

# Story 9.4: Zombie attack and death animations

Status: done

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
- Story files written by hand from the page code and the real code (the content `gds-create-story` asks for);
  accepted by the main session (2026-12-05) without a re-run.
- Review fixes (2026-12-05): H1 e9588d6 (+ stills cc75ab3), M1 cdca7bb, L1 6ccccc9, L2 c2a2319, N1 fb174f4, N2 2975c8a;
  L3 measured (`docs/perf/epic-9-fx.md` › "Story 9.4 review L3"): p95 at or under master's at 1× and 4× with 45 s
  windows. P1 (the Brute cut by straight edges in 323) is the Brute art's own flat back at that angle plus the scene's
  darkness, pre-existing; the retaken 323 shows the Brute whole.
- Bake (the 9.13 way, `docs/perf/epic-9-fx.md` › "Stories 9.4 / 9.5: the bake's main-thread cost"): pump 5.2 ms
  (3.8–6.3) at 1×, one run 0.3 ms over the ≤ 6 ms max (noise: master's worst run 7.9 ms), 14.3 ms at 4× (master 3.9 / 15.0); one landing 3.4 ms; GPU sheets 27.2 MB (+3.5 MB on master's
  23.7, measured in the browser); first load 5.24 MB (unchanged).
- Tests: `zombieAnimPlan.test.ts` (9), `zombieDeath.test.ts` (14), `city/zombieAnimArt.raster.test.ts` (4); `gate:fast`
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

## Senior Developer Review (AI)

Reviewer: fresh agent (cloud session), 2026-12-05. Full three-layer `gds-code-review` (Blind Hunter, Edge Case Hunter,
Acceptance Auditor) on branch `review-9-4` = `origin/master` (9d62238) merged with `origin/story-9-4` (707b125): clean
merge, no conflict. **Verdict: CHANGES** (1 high, 1 medium tied to it, 3 low, 2 nits, 1 pre-existing).

### Findings

- **H1 (high): AT-P never plays: a Spitter's strike is refused every time.** `FxView.ts:147` calls
  `zombies.strike(id)` on `spitter.spat`, and `ZombieView.strike` returns at once while `windupSince[id] !== 0`
  (`ZombieView.ts:749`). The sim emits `spitter.spat` on the same tick the Spitter's state leaves WINDUP
  (`spit.ts` `spitterStep`: `z.state = CHASE` then `spawnSpit` → emit). The client drains events
  (`GameScene.ts:2311–2315`) **before** `zombieView.update` (`GameScene.ts:2441`), and only that update clears
  `windupSince`. So at every real spit the slot still reads as winding up and the strike is dropped. Probes:
  (a) unit test, a Spitter in WINDUP for 10 frames, then state → CHASE and `strike(id)` before `update`:
  `strikes` stays 0; (b) browser, solo dev build, a real Spitter spitting at the survivor through its own AI:
  `{"spats":1,"strikes":0}`. Bites (`{"bites":3,"strikes":3}`) and the Brute's real swing (`strikes: 1`) do play.
  Not caught because no test covers the Spitter strike (the Brute test sets state by hand inside `update`), still
  323 shows no Spitter, and 325 shows only the windup. Fix idea (builder's call): start the Spitter's strike like the
  Brute's, in `update` the tick its WINDUP ends (or let `strike` accept a Spitter whose windup the World already left),
  plus a test that drains `spitter.spat` before `update`, as the game does.
- **M1 (medium, latent until H1 is fixed): the Spitter's strike glow and sheen are drawn at the walk picture's size,
  not the strike picture's.** During a Spitter strike `layers()` runs (`ZombieView.ts:469`: only loop types skip it)
  and takes `img.frame.name` = `zx_spitter_?_strike`, then draws its glow and sheen with `setDisplaySize(sx, sy)`
  (`ZombieView.ts:564`, `:579`). `strikeStep` showed the body at `sx * k`, with `k = 2.6 / 2.35 ≈ 1.106` for the
  Spitter. So the glowing mouth (AT-P's whole cue) sits about 10 % inward of the drawn mouth for the 0.15 s hold. Draw
  both at the body's display size while it strikes.
- **L1 (low; matters for 9.5): the piece pool doesn't reuse the oldest piece and doesn't fade it early.**
  `PiecePool.lay` (`ZombieDeathView.ts:440`) takes `this.next` round-robin when full, which is not the oldest once
  slots have freed out of order. The reused piece also pops off at once: there is no early fade, despite the comment
  and GL-A ("the oldest fades early"). With only Bloater skins it's rare; with 9.5's 64 gore pieces, pieces will vanish
  in mid-view.
- **L2 (low): CAP-A replacement makes a farther body vanish mid-fall.** At the cap a nearer kill calls
  `this.end(far)` (`ZombieDeathView.ts:193`): the farther dying body disappears in one frame wherever it is in its
  fall. Not wrong by the pick ("nearest first"), but a fade (or taking the entry nearest its end) would avoid the pop.
  Worth the designer's eye in a dense firefight.
- **L3 (low): AC 5's p95 could not be confirmed for the dying firefight.** My rerun (below) is within 2 FPS in every
  row. `gunkill` p95, though, is one frame step (16.7 ms) above master at both 1× and 4×. With ~70–95 frames per
  window, p95 can't resolve +1 ms either way, and the builder's own table has equal p95. Not a blocker; a longer count
  window (`COUNT_MS`) would settle it.
- **N1 (nit):** the `DROOL` comment (`ZombieDeathView.ts:26`) says the stain grows to 0.32 × 0.18 m, but the constants
  (and B12) make 0.45 × 0.26 m.
- **N2 (nit):** a zombie killed mid-strike starts its death from the walk picture it struck from
  (`ZombieView.ts:861`): one frame snaps from the strike picture back to the walk picture. Hardly visible within 0.06 s.
- **P1 (pre-existing, not 9.4):** in still 323 (the builder's and my rerun) the Brute is cut by straight horizontal and
  vertical edges. The same scene **without** the strike cuts the walking Brute the same way, so it comes from the
  existing lighting / darkness, not from this story. In isolation all five Brute strike pictures draw whole (in the
  browser, and read back from the `_x` sheets: 75 frames, none touching its frame edge). It still makes 323 a poor
  AT-B still. Suggest a `deferred-work.md` entry with an owner.

### Verified (E8-A3: a diff citation or a probe per claim)

- Picks in the code: AT-W/R/C/B timings = page `plan.ts` (`STRIKE` in `zombieAnimPlan.ts`); AN-A on
  `player.damaged` (tag zombie, source ≥ 0); the Brute's strike on leaving WINDUP (`ZombieView.ts` near the windup
  block; browser probe); DE-W-A / DE-P-A crumple/fold with 0.22 m push-back, DE-R-A pitch + 0.35 m skid along the
  heading (ignores the kill direction; unit test), DE-C-A flatten, DE-B-A knees 0.3 s → tree by 0.65 s, dust at
  0.62 s, 0.9 m ahead, depth 4.35, DE-X swell3 0.06 s then the skin at 0.1 s, 0.15 m, 4.42, 15 s + 1.5 s;
  ZC-A 0.8 → 1.2 s; deaths reach the ground by ≤ 0.8 s (Brute `down` done at 0.77 s); depths 4.4 / 4.42 / 4.35
  (constants + tests); glow / sheen at `img.depth + FX_DZ` (`ZombieView.ts:563`, `:578`), the 5.9 band gone (no
  `ZOMBIE_FX_DEPTH` left); the Spitter's dying glow fades in 0.15 s before it moves. Telegraphs unchanged: no change to
  the windup/swell code paths, `strike` refused during a windup, a strike is cut when a windup starts.
- CAP-A: `fx.maxDeathAnims` 16 / `maxGorePieces` 64 in `controls.json` + schema; `?fx=low` halves both
  (`zombieCaps.test.ts`); beyond the cap, before the bake, or off view, `killed` leaves the slot alone and it vanishes
  with today's blood as before.
- Gameplay unchanged: the diff touches only client files plus `controls.json` / `balanceSchema.ts` / the golden pin.
  No sim, net, netEvents or protocol change. **Golden digest probe:** with both keys removed from the JSON **and** the
  schema, `carCorner` gives master's 591920093 again (JSON alone isn't enough: the schema defaults fill them in), so the
  re-pin to 3740404631 is legitimate.
- Online (read from code, not run in a browser): kill events and the horde kill queue both apply at the render tick
  (`hordeBuffer.killAt/sample`). `killed()` sees the zombie drawn last frame and plays from its pose, including a pose
  held past the interest filter (`pendingKillNetId`). A zombie dying out of view or under fog isn't drawn, so it's
  skipped. Slot reuse brings a new generation (`mirrorZombies` sets `generation` from the net id), so the new-zombie
  branch re-shows the slot. `player.damaged` / `spitter.spat` carry the slot (`zombieSlotOfNetId`), and H1 applies
  online too.
- §5: new sheets go through `makeSheet` (`noUnregisteredTextures` in the green run); typed arrays and pooled images,
  no per-frame allocation in `update` (one options object per Spitter death, at event time); `setBrutePart` is reset in
  a `finally`; `READY` is cleared on a lost-context re-bake (`rebakeCharsAfterCacheLoss`); the fallback/worker path
  uses the same `charFrameSteps` with `pxPerR`. Atlas JSONs: only `sourcesHash`/chromium change (images unchanged).
  timings.json: 3 measured entries for the new files is the documented fix for round-robin shard placement; sound.
- Browser (Playwright + preinstalled Chromium, own Vite port 5397 from a temp config under `.claude/worktrees/`, stopped
  by PID): all 20 `_x` sheets present, 75 frames whole; Walker/Runner/Crawler bites strike; the Brute's real swing
  strikes; five Brute looks strike whole; still 323 rerun; the Spitter's real spit doesn't strike (H1).
- Tests: `npm run test:changed` (vs origin/master, 3 workers): **531 files / 5855 tests passed**, 6 files / 52 tests
  skipped, 912 s.
- Perf rerun (`fxCompare.cjs`, release builds of master 9d62238 and the merge, `SCENES=stress,gunkill`, 2 rounds,
  4 cores, load 1.3–3.4: my idle Vite server was still up during round 1):

  | scene | CPU | master FPS / p95 | branch FPS / p95 |
  | --- | --- | --- | --- |
  | stress | 1× | 12.4 / 100.0 | 12.6 / 91.7 |
  | stress | 4× | 8.3 / 150.0 | 8.3 / 141.7 |
  | gunkill | 1× | 8.0 / 141.7 | 7.7 / 158.3 |
  | gunkill | 4× | 5.7 / 200.1 | 5.7 / 216.7 |

### Not verified

- The online path in a real browser (no server/docker stack run). The bake-landing long task ≤ 6 ms: on this
  software-GL box every frame is a long task (about 500 in 30 s in both builds, top 80–106 ms in both), so the bake
  can't be isolated. The 3.5 MB GPU claim (frame sizes match: 57 frames, the Spitter strike's glow and 8 sheen frames
  extra, but not measured). A real phone/GPU. `?fx=low` in the browser (unit tests only). Brute dust in motion
  (code + unit test only).

### Re-review 1 (narrow, fix commits only)

Reviewer: fresh agent (cloud session), 2026-12-05. Scope: e9588d6, cdca7bb, 6ccccc9, c2a2319, fb174f4, 2975c8a,
11f06d4 (and the stills cc75ab3), "try to exploit this"; no fresh full gate. Tree: branch `rereview-9-4` =
`origin/story-9-4` (11f06d4) merged with `origin/master` (171cc4d), clean merge. **Verdict: APPROVE** (no high or
medium; one low and two nits, all fit for the main session's check under the re-review cap).

#### Findings

- **RR1-L1 (low): the L2 guard doesn't protect a Bloater's skin.** `ZombieDeathView.ts:189` counts an entry as "on
  the ground" once `DEATH_S[type]` has passed. The Bloater's `DEATH_S` is 0.06 s (the swell picture's hold), but its
  DE-X skin is laid at `SKIN_AT_S` = 0.1 s. At the cap, a nearer kill between 0.06 s and 0.1 s takes the Bloater's
  entry, and its skin is never laid. Probe (cap 1, Bloater started at 1000 ms, Walker nearer at 1080 ms):
  `pieceCount` 0 afterwards. Nothing pops on screen (the body is already hidden after 0.06 s), but the skin is lost.
  The problem was there before L2 too (then any entry could be taken). Fix: for a Bloater, count it as down only once
  `skin[k] === 1` (or use `max(DEATH_S, SKIN_AT_S)`), plus one test.
- **RR1-N1 (nit, docs): the L3 bake note softens a "max" budget.** `docs/perf/epic-9-fx.md:381` says "median met",
  but 9.13 defines the budget as "main-thread **max** long task from the bake ≤ 6 ms at 1×". So 9.4's 6.3 ms run is,
  strictly, a 0.3 ms breach. It is not a 9.4 regression: master's own worst run under the same method and load is
  7.9 ms, master's median is 3.9 against 9.4's 5.2, and at 4× they are alike. At load 1.9–2.5 on software GL the run
  to run spread (3.0–7.9 on master) is larger than the margin. Say it plainly in the note ("one run 0.3 ms over;
  master's worst 1.9 ms over: noise at this load") rather than calling it met.
- **RR1-N2 (nit): the early fade uses a fixed "≤ 2 free" (`ZombieDeathView.ts:446`).** With a pool of 3 or fewer, a
  second piece starts its fade the moment it lands next to another one. The shipped values can't reach this (pieces
  64 / `?fx=low` 32, drool marks 16 / 8). It could only happen through a `controls.json` cap of 3 or less (the schema
  allows 0–256). No action needed. A threshold relative to the cap would remove it.

#### What held (E8-A3: a probe or a diff citation per claim)

- **H1 (e9588d6), "a spat during the windup is remembered and played the frame the windup ends":**
  `ZombieView.ts:763` (remember), `:446` (play at the windup end, then clear), `:395` (cleared for a new or
  reappearing zombie). Unit probes (scratch test, removed afterwards), all passed:
  - spat and kill in the same frame, then the same slot reused by a new generation that winds up and ends: 0 strikes
    (nothing stale);
  - spat drained, then the state stays WINDUP for 5 more frames (online lag), then ends: exactly 1 strike, and no
    second one on the next frame (two `strike()` calls in a row);
  - two spit cycles in a row: 1 strike each; a third windup with no spat: no strike;
  - spat, then the zombie gone for one frame (same generation) and back in WINDUP: cleared, 0 strikes;
  - a Brute bite (`player.damaged`) during the windup plus its windup end: 1 strike, not 2.
  
  If the windup ends while the zombie is under fog, or before its pictures are in, `strike()` returns at its visibility
  or ready check and the flag is cleared anyway. Online: `spitter.spat` drains at the render tick (`NetSimHost.ts:735`,
  stale ones dropped). The state leaving WINDUP comes a frame before the event or a frame after it, and either order
  plays one strike. A scene restart builds a new view, so a new array.
  **Browser** (solo dev build, the Spitter's own AI, the game's drain-then-update order): `spitter.spat` came while
  `windupSince` ≠ 0, and `strikes` went 0 → 1 that frame. Two frames later the body shows
  `chars_spitter_a_x/zx_spitter_a_strike`.
- **M1 (cdca7bb), "glow and sheen at the strike picture's size; layers read the view's own bookkeeping":**
  - `:476` scales by `STRIKE_K` only while `strikeOn`. `:562`/`:565` choose the picture and sheet: the strike
    picture on the `_x` sheet while it shows, else `shownPicture` on `zombieSheet(type, variant)`.
  - Checked against every place that changes the body's texture or frame (`:392`, `:435`, `:437`, `:443`, `:517`,
    `:531`, `:730`, `:748`, `:812`, `:817`, `:842`):
    - walk types: still the first walk picture, and no layers while striking;
    - Spitter and Brute windup frames: the same index formula (`shownGeneration` equals `generation` once shown);
    - Bloater swell frames: the same; `:730` uses generation 0, but the Bloater's base frame ignores the generation;
    - strike reach and recover phases: `strikeFrom` equals `shownPicture`.
  - Nothing stale after pooling: `variant`, `strikeOn` and `strikeWanted` are reset when a new zombie shows (`:390–396`).
  - Browser: before the strike, glow `chars_spitter_a/zombie_spitter_a_glow` at 1.662 m, the same as the body.
    During the strike, `chars_spitter_a_x/zx_spitter_a_strike_glow` at 1.838 m, the same as the body.
    `charFx("zx_spitter_a_strike")` = glow + sheen. Unit probe: after the strike, the glow goes back to the walk sheet's
    `zombie_spitter_a_glow`, at the body's size.
- **L1 (6ccccc9), "reuses the oldest; the oldest non-fading piece fades early with ≤ 2 free":**
  - "Oldest" means the smallest lay time (`at`), not the index, so wrap-around can't confuse it. With equal times,
    the lowest index wins.
  - The scans run only when a piece is laid (a kill or a stain), not every frame, and allocate nothing.
  - The piece being replaced is left out of the early fade.
  - `update` frees a piece 1.5 s after its fade time.
  - The builder's test passes.
- **L2 (c2a2319), "a falling body is never cut; a nearer kill takes only a farther body already down":** `:189`.
  The builder's test passes (all four falling → refused; at 0.75 s → the farthest is taken). See RR1-L1 for the
  Bloater gap.
- **N1 (fb174f4):** 0.45 × (0.45 · 0.57 = 0.26) m matches `DROOL`.
- **N2 (2975c8a), "killed mid-strike, the death starts from the strike picture":** `:877–879` (`_x` sheet, strike
  frame, side × `STRIKE_K`). The glow frame follows (`layerNames(strike).glow`).
  Browser: a Spitter killed while it held its strike starts dying at `chars_spitter_a_x/zx_spitter_a_strike`
  (1.820 m), with glow `zx_spitter_a_strike_glow` at the same size. It then reaches `zx_spitter_a_heap` and clears.
- **L3 (11f06d4), docs:**
  - Long-window p95 is at or under master's: 116.7 vs 133.3 at 1×, 175.1 vs 183.3 at 4×, with 288–477 frames per
    window. The 16.7 ms step argument is sound.
  - Bake: see RR1-N1.
  - Still 323 (retaken) shows the Spitter's glob in flight and the Brute whole.
- Tests run:
  - the touched and adjacent files (`zombieDeath`, `zombieCaps`, `fxQuality`, `gunfireViews`, `fogViews`,
    `charactersBakeWiring`, `zombieAnimPlan`, `noUnregisteredTextures`): 8 files / 55 tests passed;
  - `npm run typecheck` clean; eslint clean on the three touched source files.
- Browser setup: Playwright with the preinstalled Chromium, Vite on its own port 5461 (temp config merging
  `apps/client/vite.config.ts` with an `/api` proxy, under `.claude/worktrees/`), stopped by PID.

#### Not verified

- The online path in a real browser (read from code only).
- The bake and GPU numbers (not re-measured: docs only).
- A Brute killed mid-strike in the browser (unit-level only; the same code path as the Spitter's).
- A real phone or GPU.

### Re-review 2 (narrow: 15472c4, c29a505, 0e3f878)

Reviewer: the same fresh agent, 2026-12-05. Tree: `rereview-9-4` merged with `origin/story-9-4` at 07bdbd3, the
builder's merge of master 036c577 (Story 9.3). The merge left all four touched files byte-identical to their state at
0e3f878 (`git diff 0e3f878 07bdbd3` is empty for each), so the merge did not change the fix commits.
**Verdict: APPROVE for RR1-L1 and RR1-N1; CHANGES for 0e3f878 (RR2-M1).**

#### Findings

- **RR2-M1 (medium; CI gate, not story code): `voteHidesHud`'s boot now takes 27.9 s as one test, 2.1 s under the
  30 s per-test limit.**
  - Where: `tools/checks/voteHidesHud.test.ts`, "boots a solo run with the HUD up".
  - Evidence: the CI run on 0e3f878 (shard 1) is green but warns: "27.9 s (limit 30 s) … boots a solo run with the
    HUD up". Alone on an idle box (load 0.7) it takes 13.5 s.
  - So the commit moved the near-limit time from the hook check (30.0–30.5 s) into the per-test check (27.9 s). The
    margin is about 2 s, and the 2.5 s fixed wait inside the test is larger than that margin. One busier shard turns
    the gate red, which is the failure this commit set out to fix.
  - `docs/ci.md` asks to split a test once it passes 20 s (the warning) and to aim at about 8 s or less per test run
    alone.
  - Fix:
    - split the boot into two steps on the same page: step 1 opens `?solo` and waits for the Game scene; step 2 waits
      for the HUD, settles and pauses Game;
    - replace `waitForTimeout(2500)` with a condition where possible;
    - set a `booted` flag that the later tests check first, so a missed boot fails with a clear message (see RR2-N1).
- **RR2-N1 (nit): the error message when the boot didn't run is unclear.** Run alone with `-t "vote → Extract"`, the
  test fails, so it doesn't pass vacuously, but the error is `page.evaluate: TypeError: Cannot read properties of
  undefined (reading 'scene')`. A `booted` flag with `expect(booted, "the boot step must run first").toBe(true)` would
  name the cause.

#### What held

- **RR1-L1 (15472c4):** `ZombieDeathView.ts:190` skips a Bloater whose skin isn't laid yet. Probes (scratch tests,
  removed afterwards):
  - a kill swept in 1 ms steps from 0.06 to 0.13 s against a full pool of 1: refused for every kill before the skin
    lands, taken right after it, and the skin is always laid;
  - frozen frames (hidden tab, `start` drained before the waking `update` at t ≫ 0.1 s): refused that one frame,
    taken on the next once the skin is laid;
  - piece cap 0 and full fog: `skin[e]` is still set at 0.1 s (`lay` returns early for cap 0 and ignores fog), so the
    entry still counts as down;
  - a slot id reused mid-death: entries are per entry, not per slot, so the two deaths don't interfere and the skin
    is laid;
  - off-screen kills and looks without pictures never get an entry (`start` refuses them), so they can't hold a slot
    forever.

  The builder's test passes. `zombieDeath` and `zombieCaps`: 23 tests passed, including the probes.
- **RR1-N1 (c29a505):** the wording matches the measured numbers: a maximum, one 9.4 run at 6.3 ms (0.3 over),
  9.5's worst 5.8 ms, master's worst 7.9 ms, medians 3.9 vs 5.2, and noise rather than a regression.
- **0e3f878, except the timing:**
  - Story 9.7g's checks are unchanged (the same assertions in the two vote tests); the boot step adds an assertion
    that the HUD is active.
  - The run order holds: vitest runs a file's tests in order, and there is no `shuffle` or `concurrent` setting.
  - A failed boot (forced throw): all three tests fail, so nothing passes vacuously.
  - Without Chromium the skip path is the same as before (`if (!page) ctx.skip()`).
- CI on 07bdbd3: `static` and `release` were green, and the other jobs were still running when this was written.

#### Not verified

- CI on 07bdbd3 (still running when this was written).
- The boot test's time on a CI shard after the master merge.

### Main-session check after re-review 2 (re-review cap), 2026-12-05

- RR2-M1 (voteHidesHud boot inside the 30 s hook limit): landed on its own as PR #73 (938ba96), because master went red on it after the 9.3 merge. Diff read: test-only. The boot is split into two tests (6.8 s + 11.5 s on CI), uses the audio session's HUD-ready signal (d6dc20d) instead of the fixed 2.5 s wait, and the vote tests check a `booted` flag first (RR2-N1). story-9-4 took master's version of the file (no diff against master).
- PR #68 CI `gate` green on 3957df1 (master 938ba96 merged). Merged with a merge commit as 423c6a1.
