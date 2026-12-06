# Story 9.23: Art tidy-up

Status: in-progress

<!-- Written 2026-12-06 with gds-create-story from the real code and the deferred-work items marked "Owner: art main
     session" (deferred-work.md › "From Story 9.4", items from 9.2 / 9.3 / 9.4 / 9.5). Designer pick "A" (2026-12-06):
     one story that clears them before the friend game nights (10.9). Mostly fixes, no new looks. A visual / tooling
     story: light review (one checker), except item 1's shader change (renders every sprite) and item 6's loader change
     (every background image), which the reviewer should exploit. -->

## Story

As the art main session,
I want the art leftovers from Stories 9.2–9.5 fixed or closed with evidence,
so that the friend game nights (10.9) see whole zombies, no wasted downloads on slow phones, no open "flaky" labels and no
sim near CI's 30 s limit.

## Acceptance Criteria

Each item ends as **fixed** (code + test + measurement), **measured and closed** (evidence, no code), or **still open**
(evidence + owner in `deferred-work.md`). No sim / net / balance / digest change. Every texture through
`addGeneratedTexture`; no per-frame allocation. Readability-sheet numbers for new stills: 330–339.

1. **Brute cut by straight edges** (9.4 review P1, still 323). Reproduce in Chromium; find the cause; fix it. If the fix
   changes how the Brute looks beyond removing the cut: stop and send before/after stills to the designer.
2. **Stage-4 upload frame at 4×** (9.2 R2-L1 check: 543 / 744 ms after the overlay-layer fix, 63 / 71 before). Measure on a
   release build (9.2's `sliceBake.cjs`, adapted); find the cause (GC? the stage-4 composite?); fix if cheap, else record.
3. **Canvas-renderer sliced-bake diff** (9.2 R2-L2). A deterministic repro (E8-A1) and the cause; fix, or close with
   evidence.
4. **Online gore leftovers** (9.5 re-review 2): RR2-N1 fixed (a blast kill in a fire keeps FxView's base pool and kill
   drops); RR2-N2 (accepted) documented in the code; RR2-N3 (doc comments in `ZombieView.ts`) checked against 9.10b.
5. **survivorPoseAlloc CI-only samples** (9.3; PR #74 made it an 8 KB bound): the root cause of the 0.6–1.3 KB attributed
   to `lookupLoop` on CI only, time-boxed to ~1 h; findings recorded.
6. **Slow-4G double download** (9.2): the background images' loader timeout becomes progress-aware, with a test; Slow 4G
   first load and the characters bake re-measured (median of 3 vs master).
7. **`tools/ci/timings.json`** refreshed from the latest master CI shards' `test-report-*` artifacts (AGENTS §2).
8. **Whole-run sims under the 30 s limit** (added by the main session 2026-12-06; deferred-work "CI margin: whole-run sims
   near the 30 s per-test limit"): fiveWaveSim Brute / Grenade Launcher, endlessSim, lootRunSim liveness (33–40 s on a
   slow runner) split per case (docs/ci.md), each sim's "something actually happened" asserts kept.

## Tasks / Subtasks

- [x] 1. Brute cut (AC 1): **fixed** (cause found, no look change, so no designer stop)
- [x] 2. Stage-4 upload frame (AC 2): **measured and closed**
- [x] 3. Canvas-renderer diff (AC 3): **measured and closed** (no repro in 29 runs; not labelled flaky)
- [x] 4. Gore leftovers (AC 4): RR2-N1 **fixed**, RR2-N2 **documented**, RR2-N3 **already fixed** (9.10b)
- [x] 5. Pose-alloc samples (AC 5): **reproduced on Node 26, cause narrowed, still open (bounded)**
- [x] 6. Slow-4G download (AC 6): **fixed** + measured
- [x] 7. timings.json (AC 7): **done**
- [x] 8. Sims split (AC 8): **done** (the deferred item is closed; the audio session updates deferred-work)
- [ ] gate:fast, test:changed, PR, CI green

## Dev Notes

### Code read for each item (current state → change → keep)

- **Item 1** — `main.ts` creates `Phaser.Game` (`Phaser.AUTO`, WebGL in practice). Phaser 4.2.1's batched quad shader
  (`BatchHandlerQuad` + `MakeGetTexture` → `GetTexture-glsl.js`) picks the sprite's texture unit with
  `if (outTexDatum == 0.0) … else if (outTexDatum == float(INDEX)) …` and draws **transparent** when nothing matches. The
  zombie sheets are one canvas texture per look (`chars_brute_a` …, strike sheets `*_x`), so a frame with zombies
  striking batches many textures and the Brute's sheet can sit on a high unit. Keep: every other shader addition, the
  canvas renderer, the art.
- **Item 4** — `FxView.handle` / `handlePhoto` on `zombie.killed`: `fireKill` → `burnt` → `killed`, blood only when not
  burnt; `ZombieDeathView.begin` settles a nameless kill's kind at its first update (blast > fire). Change: `begin` calls
  a new `fireBlast` hook when a blast wins over `inFire`; FxView lays `GunfireFx.blastKilled` (or the legacy splat).
- **Item 6** — `streetPropsAtlas.ts › loadStreetProps` and `fx/fxAtlases.ts › loadFxAtlases` queue each image on Boot's
  loader with `timeout: 12_000` and a fixed settle timer (timeout + 8 s). Phaser's `File.onError` (also the XHR's
  `ontimeout`) retries from zero while `retryAttempts` > 0 (`loaderMaxRetries` 2). Keep: the per-run switch (B2), the
  late-image drop, one warning per page, `cityMaterialsAtlas.ts` (a plain `Image`, untouched).
- **Item 2 / 3** — `CityView.startSlicedBake` / `stageSteps` / `update` (upload frame = `bakeMs` of the frame after the
  last slice), `bakeTiles.compositeSteps`, `downtownTake.downtownBaseSteps` (module state `S`, `PX`, `patCache`).

### Project rules applied

AGENTS §5 (`addGeneratedTexture`, no per-frame allocation, Phaser 4 checked in `node_modules/phaser`), §6 (own ports,
stop by PID), NR-1..3 (no storage, no URL, no protocol change: none touched).

## Dev Agent Record

### Agent Model Used

Claude (builder session story-9-23).

### Completion Notes List

All evidence and probes: `docs/art/9-23/README.md`, `docs/art/9-23/probes/`. Each deferred-work entry has its result.

1. **Brute cut: fixed.** Phaser 4.2.1's batched sprite shader picks the texture unit with `outTexDatum == float(INDEX)`
   and draws transparent when nothing matches. Where interpolation rounds, the sprite loses blocks. SwiftShader rounds
   per screen tile, so the edges are screen-aligned and come and go per frame, on sprites with a high unit: the Brute
   next to biting zombies whose strike sheets join the batch. `render/gfx/texSelectFix.ts` rewrites the chain to
   nearest-unit tests in every `ProgramManager` texture addition (`addAddition` / `replaceAddition` wrapped once in
   `main.ts`, before the game boots). Probe: master 12/240 cut frames, fixed 0/240; the Brute drawn alone 0/40; canvas
   renderer 0/40. Stills 330 (before) / 331 (after). Not verified: a real phone GPU (none here).
2. **Stage-4 upload frame: closed.** Release build at 4×: 73–93 ms (other stages 66–96), dev 74–94. 543 / 744 ms = a
   change frame. `bakeMs` is shared by every bake, and the probe's own stage-3 setup starts a one-shot bake (logged).
3. **Canvas-renderer diff: closed, no repro.** 29 runs, incl. the reviewer's sequence and the tree before R2-L1:
   ≤ 46 bytes, ≤ 2/255 (the accepted rounding). Not labelled flaky (E8-A1).
4. **Gore: RR2-N1 fixed.** `ZombieDeathView.begin` calls a new `fireBlast` hook when a blast wins over a fire for a
   nameless kill (the kill event held its blood back). `FxView` lays `GunfireFx.blastKilled` (base pool + kill drops),
   or the legacy splat. Test in `zombieGore.test.ts`. RR2-N2 written in `ZombieView.fireKill`'s doc. RR2-N3 was fixed in
   9.10b (the docs read correctly; the stale "(deferred RR2-N3)" tag is replaced).
5. **Pose alloc: still open, bounded.** Reproduced on Node 26.14 (5/29 runs, 400–1168 B); Node 22/24 never.
   `lookupLoop` stays TurboFan-optimized all window (no deopt; a forced one costs 131 KB). Each hit is one burst of 3–9
   objects (72–192 B) at the same point of the window: a one-off V8-internal allocation, not per call. The 8 KB bound
   stays. Not chased past the time box.
6. **Slow-4G double download: fixed.** Cause: Phaser retries a timed-out request from zero (`loaderMaxRetries` 2).
   `render/downloadWatch.ts`: no XHR timeout; a download fails only with no first byte in 45 s, a 12 s stall, 8 s
   undecoded, or 240 s in all. On failure: no retry, the loader is told, page timers (settles without Boot). Release,
   Slow 4G, median of 3: image requests 20 → 10; first visit → playable 7.80 → 7.78 s; characters baked 43.6 → 43.9 s
   (`load.cjs`; 43.8 → 43.1 s in the second probe).
7. **timings.json:** refreshed from master run 47549105481 (721 files).
8. **Sims split (E8-A8 generator pattern, docs/ci.md):** each long test's body is now a generator that yields after each
   run (or, for the endless run, at the first tick of waves 16 / 21 / 26). `it.each` parts resume it; the last part
   makes the old totals asserts, and every part checks the run reached exactly its own end. Same seeds, order and checks.
   fiveWaveSim: Brute 7 parts, Fire Axe / Chainsaw 5, Grenade Launcher 5, consumables 7 (its three modules load in a
   `beforeAll`). endlessSim (a): 4 parts. lootRunSim: liveness 2, B7 2. Locally (load 1–2) the slowest part is 6.2 s
   (CI on master had them at 12–16 s); all pass.

No sim, net, balance or digest change; no new texture; no per-frame allocation (the hook runs once per kill, the watch
once a second per download).

### File List

- `apps/client/src/render/gfx/texSelectFix.ts` (new), `apps/client/src/main.ts`, `tools/checks/texSelectFix.test.ts` (new)
- `apps/client/src/render/ZombieDeathView.ts`, `apps/client/src/render/GunfireFx.ts`, `apps/client/src/render/FxView.ts`,
  `apps/client/src/render/ZombieView.ts` (docs), `apps/client/src/render/zombieGore.test.ts`
- `apps/client/src/render/downloadWatch.ts` (new), `apps/client/src/render/downloadWatch.test.ts` (new),
  `apps/client/src/render/city/streetPropsAtlas.ts`, `apps/client/src/render/fx/fxAtlases.ts`,
  `apps/client/src/render/fx/fxAtlases.test.ts`
- `tools/ci/timings.json`
- `packages/shared/src/economy/fiveWaveSim.test.ts`, `packages/shared/src/economy/endlessSim.test.ts`,
  `packages/shared/src/loot/lootRunSim.test.ts` (item 8)
- `docs/art/9-23/**` (README, stills 330–331, probes), `_bmad-output/implementation-artifacts/deferred-work.md`, this file
