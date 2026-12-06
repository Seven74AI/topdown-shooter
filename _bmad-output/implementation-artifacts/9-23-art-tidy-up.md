# Story 9.23: Art tidy-up

Status: done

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
- [x] gate:fast, test:changed, PR, CI green
- [x] Review fixes (M1, L1, L2, L3, N2, N3)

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
## Senior Developer Review (AI)

**Reviewer:** fresh cloud session (gds-code-review, three layers: Blind Hunter, Edge Case Hunter, Acceptance Auditor),
2026-12-06. **Tree:** `story-9-23` @ e6f9ceb merged with `origin/master` (already up to date; merge-base 88ba49c).
**Verdict: CHANGES REQUESTED** (1 medium, 3 low, 3 nits).

**Gate on the merged tree:** `gate:fast` green (typecheck, lint, unit 633 files / 6073 tests passed, `release:check`
passed). Touched slow tests (fiveWaveSim, endlessSim, lootRunSim, downloadWatch, zombieGore, texSelectFix, fxAtlases):
100/100 passed, slowest part 6.2 s (load 1.9–2.7, 3 workers).

### Findings

**M1 (medium, PLAUSIBLE: read from Phaser 4.2.1's source, no browser repro) · `downloadWatch.endDownload` reports a
second load result for a file that already downloaded.** The decode rule (`decodeMs`) fires after the bytes are all in,
when Phaser has already run `File.onLoad` → `loader.nextFile(file, true)` (counted it complete, moved it to `queue`,
started the `Image` decode). `File.resetXHR` (node_modules/phaser/src/loader/File.js:291–298) only clears the handlers;
it never nulls `xhrLoader`, so `endDownload`'s `if (xhr) file.onError?.()` still runs. `File.onError` (File.js:401–413)
with `retryAttempts` 0 calls `loader.nextFile(file, false)` a second time: `totalFailed++` on top of `totalComplete`,
`FILE_LOAD_ERROR` for a file that downloaded, `fileProcessComplete` drops it from `queue` and, when it was the last
file, runs `loadComplete`, which `destroy()`s it (`loader = null`). **Failure scenario:** a slow phone, mid characters
bake, Boot's background loader with only the 1.1 MB `fire.webp` left: its bytes finish, the decode takes over 8 s
(the main thread is busy), the watch fails it → `loadComplete` runs early and destroys the file → the decode then
finishes → `ImageFile` `onload` → `File.onProcessComplete` → `this.loader.fileProcessComplete` throws `TypeError`
(null loader) in an image callback, which `clientLog` records as a page error. If other files are still in flight
instead, the late decode runs `addToCache` (dropped by the late-image handler, fine) and `loadComplete` can fire twice.
**Fix (one line):** call `file.onError()` only while the request is in flight (Phaser `file.state ===
Phaser.Loader.FILE_LOADING`, or the file is still in `loader.inflight`). Past the download, just `fail()` (the
`addtexture` handler already drops a late image). Add a test case for "ended after its bytes are in: the loader is not
told again".

**L1 (low) · a download whose size can't be read is failed at 45 s while it is still moving.** Phaser sets
`bytesLoaded` / `bytesTotal` only when `event.lengthComputable` (File.js:426–435). A response without `Content-Length`
(chunked, or a CDN / the tunnel streaming a cache miss) keeps `bytesLoaded` at −1, so `downloadFailed` sees "no first
byte" and ends the request at `firstByteMs` even while bytes flow. **Failure scenario:** Slow 4G, the FX atlases land
at 32–36 s with a readable size (README item 6); on a slower line without `Content-Length` they are aborted at 45 s and
the run keeps the drawn effects. Not a regression against master's 12 s clock, but the story's claim is "fails only
when it stops moving". **Fix:** count progress from the XHR itself (e.g. wrap `file.onProgress` to record
`event.loaded` whatever `lengthComputable` says), or document the limit.

**L2 (low) · a Phaser retry after a network error is held to the first attempt's high-water mark.** `XHR onerror` still
retries (`retryAttempts` stays 2 until the watch ends a file), and the retry's `bytesLoaded` restarts from 0, but
`downloadFailed` counts a move only when `bytes > p.bytes`. **Failure scenario:** the line drops at 900 KB of
`fire.webp` (1.1 MB); Phaser retries; the retry needs ~20 s on Slow 4G to pass 900 KB, so the stall rule ends it at
12 s although it is moving. **Fix:** in `downloadFailed`, treat `bytes < p.bytes` as a restart (`p.bytes = bytes;
p.movedMs = now; p.doneMs = -1`), with a unit case.

**L3 (low, latent) · the same exact float test is left in `GetTexRes`.** `node_modules/phaser/src/renderer/webgl/shaders/
src/GetTexRes.glsl:16` picks a texture's resolution with `if (texId == float(i))` and returns `vec2(0)` when nothing
matches. It is disabled unless a batch uses `texRes` (TileSprite wrap / clamp frames, `smoothPixelArt`, lighting).
`apps/client/src` uses none of them today (grep: no `tileSprite`, `smoothPixelArt`, `setLighting`), so no effect now.
**Failure scenario:** a later story adds a TileSprite or turns on `smoothPixelArt`; the same SwiftShader rounding then
gives fragments a zero resolution (blocks sampled wrong). **Fix:** round that loop too (`abs(texId - float(i)) < 0.5`)
in `roundedAddition` (tag `TEXRES`), or write the limit into `texSelectFix.ts`'s doc.

**N1 (nit) · deferred-work "CI margin: whole-run sims near the 30 s per-test limit" is not marked resolved** though task
8 says the item is closed ("the audio session updates deferred-work"). Its owner line (main session) is still there,
so nothing is ownerless; mark it resolved at the merge.

**N2 (nit) · a filtered run of one sim part fails with a misleading message.** `vitest -t "liveness.*part 2 of 2"`
fails with "the runs reached this part's end: expected false to be true" (probe run). It fails closed (no false green),
so no risk. The Brute / melee / launcher / loot generators are created at collection time, endless / consumables in part
1: one style would read better.

**N3 (nit) · `fireBlast` reads the zombie's radius from the slot at the death's first update** (`GunfireFx.radiusOf(id,
world)`), a frame after the kill; a slot reused in that frame gives the new zombie's radius (pool size only). The death
view knows `d.type`; passing it would be exact.

### Checked and fine (E8-A3: each claim with a citation or probe)

- **Item 1 · texSelectFix covers every texture chain.** Every batched program gets its additions through
  `ProgramManager.addAddition` (BatchHandler.js:193–198, ShaderQuad.js:104–107) or `replaceAddition`
  (BatchHandlerQuad.js:259, 379, 513). `currentConfig.additions` is written nowhere else (ProgramManager.js:265, 341,
  364). Quad, TileSprite and Strip all use `MakeGetTexture` (one shared chain, `GetTexture.glsl`); text and render
  textures draw through the quad handler; Graphics (`TriFlat`) samples no texture. No custom pipeline in
  `apps/client/src/render/**`. Program keys are built from addition names (ShaderProgramFactory.js:117–136), so the copies
  add no compiles; patching the prototype once costs nothing per frame. Canvas renderer: the prototype is never used.
- **Probe (real Chromium, SwiftShader, standalone Phaser 4.2.1, 200 sprites over 20 canvas textures + text + a render
  texture):** unpatched draws whole half-quads transparent (48 642 px differ, all dropouts: the patched still is whole);
  a 2-texture scene is pixel-identical with and without the fix (no look change where ids are exact). Compiled shaders:
  2 exact → 2 rounded, 0 exact left. After `WEBGL_lose_context` lose + restore: 4 more programs compiled, all rounded,
  0 exact. Texture ids at the range edges: in range the nearest unit is picked; past `count - 0.5` the last case misses
  and draws transparent, as before (no wrong-unit pick).
- **Item 4 · RR2-N1:** diff `ZombieDeathView.ts` (`slotOf`, the `kind === "blast" && inFire` hook before `goreBlood`),
  `FxView.ts` constructor hook, `GunfireFx.blastKilled`; test `zombieGore.test.ts` covers in-fire blast, fire only,
  blast outside a fire, burning. `onKillDir` from the late `blood` is guarded by `slotFrame === frameNo`
  (ZombieDeathView.ts:319–326), harmless. RR2-N2 doc in `fireKill`, RR2-N3 tag replaced: in the diff.
- **Item 6 · "no XHR timeout, no retry on failure, settles without Boot":** `timeout: 0` overrides the global
  (MergeXHRSettings copies any defined value), `endDownload` sets `retryAttempts = 0` before `onError` (no retry), the
  watch runs on `setTimeout` and stops once `settled()` (no leak), and a file not found (`loaderFile` undefined) still
  fails at `firstByteMs`. NR-2: no URL or origin is built.
- **Item 8 · sims:** same seeds, loops and asserts (diff: only `yield`s and wrappers added); each part asserts it reached
  exactly its own end (`done === (part === last)`), the last part makes the totals asserts; a part run out of order or
  alone fails (probes above), never passes falsely. No retries or shuffle in `vitest.config.ts`. Slowest part 6.2 s.
- **Items 2, 3, 5, 7:** README tables and probes support "closed" (2: the 543/744 ms was a change-frame read of the
  shared `bakeMs`; 3: 29 runs with only accepted rounding, not labelled flaky; 5: open, bounded, owner and repro recipe
  kept in deferred-work); 7: `timings.json` refreshed (valid JSON, 721 files).
- **Not verified here:** a real phone GPU (none); M1 and L1/L2 in a browser (reasoned from Phaser's source, unit-level
  scenarios given above).

### Review fixes (builder, 2026-12-06)

| Finding | Commit | Fix | Proof |
| --- | --- | --- | --- |
| M1 | edac7c2 | `endDownload` tells the loader (`onError`) only while the file's request is in flight (`state === FILE_LOADING`, Phaser 4's 11). Past its download (loaded / decoding / complete) the watch only fails it, and the late-image handler drops a late landing. | `downloadWatch.test.ts` "review M1" (states 12 / 14 / 17: not told; 11: told once), failing before the fix |
| L1 | edac7c2 | The watch wraps the file's `onProgress` (Phaser binds it to the XHR at each `load`) and reads every event's `loaded`, `lengthComputable` or not; Phaser's handler still runs. | "review L1": 90 s of chunked progress not failed, then a stall fails it; failing before the fix |
| L2 | edac7c2 | `downloadFailed` treats fewer bytes than before as a new attempt (`attemptMs`, used by the first-byte rule); the watch also wraps `load` so a retry reads as 0 bytes at once (Phaser keeps the old `bytesLoaded` until new bytes come). | "review L2" (pure, and through a wrapped `load` + `onProgress`): a slower retry under the old high-water mark isn't failed; a stalled retry still is |
| L3 | 125d80e | `roundedTexSelect` also rounds `GetTexRes`'s `if (texId == float(i))` → `abs(texId - float(i)) < 0.5` (tag `TEXRES`). | `tools/checks/texSelectFix.test.ts` "review L3" on Phaser's own `MakeGetTexRes` |
| N2 | 72feb5f | Every split sim (fiveWaveSim ×5, endlessSim, lootRunSim ×2) makes its run in part 1. A part run alone fails with "run every part, in order: each part resumes the run part 1 started …". | probe: `-t "liveness.*part 2 of 2"` → that message; the three files 58/58 |
| N3 | c150a70 | `fireBlast` passes the entry's own radius (`r[e]`, from `d.radiusM` at the kill); `GunfireFx.blastKilled(id, x, y, radiusM, dx, dy)`. | `zombieGore.test.ts` asserts the Walker's 0.35 m |
| N1 | (main session) | Marked at the done commit. | — |

Browser check after the fixes (release build, Slow 4G, `?solo`, `docs/art/9-23/probes/slow4gDownloads.cjs`): 10 image requests (one each, none aborted), the same landing times (fire 34.1 s), characters baked 43.5–43.9 s, no "did not load" warning and no page error.

### Re-review 1 (narrow, fix commits 125d80e, edac7c2, c150a70, 72feb5f; head 0611eb0), 2026-12-06

**Verdict: APPROVED.** No new finding above nit. Touched tests on the merged tree: 7 files / 105 tests passed
(downloadWatch, texSelectFix, zombieGore, fxAtlases, fiveWaveSim, endlessSim, lootRunSim).

Exploit attempts:
- **M1 (state gate):** `FILE_LOADING = 11` matches Phaser 4.2.1 (`loader/const.js:79`). Probe: `endDownload` in
  `FILE_PROCESSING` (14) and `FILE_PENDING` (10) calls no `onError`; in `FILE_LOADING` exactly once, `retryAttempts` 0.
  A retry in progress is `FILE_LOADING` again (`File.onError` → `this.load()`, File.js:409), so it is ended and reported
  once. An abort during decode now just fails the slot; the late image is dropped by the `addtexture` handler. A file
  ended while still `FILE_PENDING` is not aborted: the loader downloads it later and the late image is dropped (nit:
  wasted bytes, only after 45 s queued; nothing hangs: the loader's own queue still completes).
- **L1/L2 wrappers:** `XHRLoader` binds `file.onProgress` / `onLoad` / `onError` at each request (XHRLoader.js:90–93), and
  both the loader's start (`LoaderPlugin.js:1008`) and the retry call `file.load()`, so the instance wrappers are the
  ones used. Each watch wraps once (no re-wrap on retry: the retry goes through the same wrapper). Phaser's own handler
  still runs (`ownProgress.call(this, e)`), so its progress and totals are unchanged. `restore()` runs on settle and on
  failure; the closures go with it (no leak).
- **Restart rule gaming:** within an attempt the XHR's `loaded` only grows; a drop happens only at `load()`, and Phaser
  allows 2 retries. Probe: an endless sawtooth (restart every 10 s) still fails at exactly `maxMs` 240 s (`startMs` is
  never reset); a stall at 500 B fails at 13 s. A retry whose first attempt had 0 bytes keeps the first attempt's clock
  (stricter, bounded).
- **L3:** `GetTexRes-glsl.js:14` writes `if (texId == float(i))` exactly, the only variant in the pinned Phaser; the
  test pins it (fails on an upgrade that changes it).
- **N3 / N2:** radius now from the entry (`r`), no world lookup; split sims create their run in part 1 and a part run
  alone fails with a clear message (diff read).

### Main-session check and merge, 2026-12-06

Re-review 1 approved with one nit (a file ended while still queued is downloaded later and dropped: wasted bytes only, nothing hangs; accepted, no action). N1 done here: the deferred-work "CI margin: whole-run sims" entry is marked resolved. PR #79 merged at head 0611eb0 (CI run 47702155696 green, master unchanged since that run) as merge commit 6c198bc.
