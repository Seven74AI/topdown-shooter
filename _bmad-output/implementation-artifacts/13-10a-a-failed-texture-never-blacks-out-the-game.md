---
baseline_commit: a045d7f
---

# Story 13.10a: A failed texture never blacks out the game (before v1)

Status: ready-for-dev

(Written 2026-11-28 with `gds-create-story` from the real code at `a045d7f`. Step 1 of Story 13.10, pulled before v1 by the designer ("Ok go", 2026-11-28, on the recommendation "do step 1 before v1, ideally before the first game night"). Source: the 13.1 spike, `docs/native/spike-13-1.md` F10 and the light review M1–M2 in `13-1-native-ios-spike.md`. 13.10's steps 2 (diagnosis on other Simulator runtimes) and 3 (real iPhone) stay in Epic 13. **No net protocol change** (keeps Epic 13's 14-day gate, NR-3). Mostly invisible: a code change to how textures are made, no new look.)

## Story

As a player on any browser (iPhone Safari above all) and, later, in the iOS app,
I want the game to keep running if a code-drawn texture can't be made,
so that I never get a black screen at the start of a run.

## What the spike showed (read first)

- In 5 of 7 iOS Simulator starts, `InvalidStateError` was thrown by `getImageData` with this stack: `getImageData ← CanvasTexture.initialize ← TextureManager.addCanvas ← our generator (chunk consumableIcons-*) ← GameScene.create ← bootScene`. It came after only 2–7 registered textures; a clean start reaches 93.
- **The black screen is the uncaught throw** (review M2): `GameScene.create` stops halfway, no more textures are made and nothing spawns (alive 0 while the loop runs at 60 fps). The WebGL context losses come 0.5–1.3 s later and are not shown to be the cause.
- The cause of the throw is unknown (review M1): either WebKit's canvas backing-store limit (iPhone Safari would share it) or a GPU-process fault of the CI Simulator. This story makes the game safe **either way**.

## Decision log

| # | Decision | Status |
| --- | --- | --- |
| 13.10a-B1 | **Remove the failing call, don't just catch it.** Every code-drawn texture goes through ONE function, `addCanvasTexture` (`apps/client/src/render/city/canvasTexture.ts:11`), whose only callers are `addGeneratedTexture` (:48), `addMirrorTexture` (:118) and `CityView.ts:269`. It calls `scene.textures.addCanvas`, which builds a `CanvasTexture`. In Phaser 4.2.1, its constructor runs a **full-canvas `getImageData`** (`node_modules/phaser/src/textures/CanvasTexture.js:118`): that is the throw. And the copy is useless here, because `addCanvasTexture` nulls `imageData` / `data` / `pixels` / `buffer` right after (Story 4.9 review: we never read pixels). **Preferred fix (A):** make the texture with `scene.textures.create(key, canvas, canvas.width, canvas.height)` (`TextureManager.js:1316`: a plain `Texture` with a canvas source, no `getImageData`). Re-upload with `tex.source[0].update()` (`TextureSource.js:371`: for a canvas source it calls `renderer.updateCanvasTexture`) wherever `refresh()` is used today. **Verify in `node_modules/phaser` before building** (AGENTS.md §5: Phaser 4 ≠ Phaser 3): that `create` with a canvas emits the same `addtexture` event, gets `__BASE`, takes `add(name, …)` frames, and renders and re-uploads like a `CanvasTexture`, with WebGL and Canvas renderers. If A fails, say why in the story file and use (B). | fixed (A preferred) |
| 13.10a-B2 | **Fallback (B), and the safety net under A in every case:** `addCanvasTexture` catches any error from making the texture, logs it (B4), retries once, and if the retry fails too, adds a **placeholder** under the same key: a 1 × 1 transparent texture, plus every frame the caller would have added (same names and sizes), so `scene.add.image(x, y, key, frame)` never throws and the game goes on with those sprites invisible. Simplest: the placeholder is a canvas texture of the same size made by path A with nothing painted. It must never be a texture whose creation can throw again. Return type: callers get a texture they can add frames to; keep the frame-adding code paths (`addFrames`) unchanged. | fixed |
| 13.10a-B3 | **A second net in the scene:** `GameScene.create` (and any other scene `create` that calls the texture generators: grep `ensure*Atlas` / `ensure*Textures` callers in `scenes/`) must not stop halfway if one generator throws for any other reason. Wrap **each generator call** (not the whole `create`), log it, and go on. No try/catch around per-frame code (no per-frame allocation, AGENTS.md §5). | fixed |
| 13.10a-B4 | **Logging (for 10.6 reports):** each failure writes one `clientLog` note `texture_failed` with `key`, `w`, `h`, `attempt` (1 or 2), `fallback` (true/false) and `errorText(e)` (`debug/clientLog.ts:84`). No names, tokens or URLs (10.6-B7). One summary counter readable by the report probes (e.g. `reportProbes` gains `textureFailures`, `debug/clientLog.ts:138`), so a "Report a problem" from a phone shows how many textures failed. | fixed |
| 13.10a-B5 | **Keep the exported API of `canvasTexture.ts`.** The art pages' build swaps `render/city/canvasTexture.ts` for `docs/art/*/src/textureShim.ts` (`9-6-effects.md:108`, `docs/art/photoreal-5/src/build.mjs`), so the exported names and signatures (`addCanvasTexture`, `addGeneratedTexture`, `releaseCanvas`, `addMirrorTexture`, `removeMirror`, `refreshMirror`, `addFrameTexture`, `removeFrameTexture`) stay as they are. Internal changes only. If a return type must change from `CanvasTexture` to `Texture`, change every caller's type in the same PR and leave the shim compatible (it returns `unknown` / `null`). | fixed |
| 13.10a-B6 | **The 4.13 redraw keeps working:** `textureRegistry` (`render/gfx/textureRegistry.ts`) repaints the canvas and calls `tex.refresh()` (`canvasTexture.ts:59`, mirrors :118 and `refreshMirror` :133). With A those become `source[0].update()` (or a small `reupload(tex)` helper). `tools/checks/noUnregisteredTextures.test.ts` and the 4.13 tests must stay green unchanged, or with only type edits. | fixed |

## Acceptance Criteria

1. **No full-canvas pixel copy (B1).** After the change, making a code-drawn texture never calls `getImageData` on the whole canvas. A unit test with a spy on `CanvasRenderingContext2D.prototype.getImageData` makes the textures of one atlas (e.g. `ensureAtlases`) and asserts no call reads more than 1 × 1 px (only the 4.13 probe's 1-px reads remain, `canvasTexture.ts:68-104`). If B1 path A is not possible, this AC becomes "the copy may be attempted, but its failure is handled by AC 2", and the story file says why.
2. **A failure never blacks out the game (B2, B3).** A browser check (Playwright + Chromium, like the 10.5 DOM checks; it runs in CI shard 1) injects an init script that makes texture creation throw `InvalidStateError` for the first **N = 5** textures and for one named generator. It then opens Practice solo with `?stress=150` and asserts within 30 s: the Game scene finished `create`, zombies are alive (> 0), frames are drawn (fps > 0 from the perf probe), and the HUD is up. A second case makes **every** texture fail: the game still starts (sprites invisible, no uncaught error, `pageerror` count 0).
3. **Logged (B4).** In those checks, `clientLog` holds one `texture_failed` note per failure (attempt and fallback fields correct), and the report probe count equals the number of failures. No player data in the notes (a test greps the fields, as 10.6 does).
4. **Nothing else changes.** With no injected failure: `?stress=150` stays within 2 FPS and +1 ms p95 of master at 1× and 4× CPU (headless, load recorded, the 10.2 way); the world digest is unchanged; the 4.13 app-switch redraw tests pass (`loop.sleep()/wake()` and the context-loss restore); the art pages still build (`docs/art/photoreal-5/src/build.mjs` with the shim) if their build is part of a check, otherwise a manual run, noted. Memory: the 4.9 saving (no pixel copy kept) holds or improves; record the texture memory before and after as the 10.3 memory check does.
5. **Native readiness.** NR-1…NR-3 hold (no new storage, no `location.origin`, no protocol bump), and the story file's "Notes for the merge" lists the touched files for the Epic 9 FX builders.

## Tasks / Subtasks

- [ ] T1 Read Phaser 4.2.1's `TextureManager.create` / `addCanvas`, `Texture`, `CanvasTexture` (`initialize`, `refresh`, `update`) and `TextureSource.update` / `isCanvas`. Write down in the story file what A changes for frames, events and re-upload (B1, B6).
- [ ] T2 `canvasTexture.ts`: path A in `addCanvasTexture`; the catch → retry → placeholder net (B2); `texture_failed` notes and the counter (B4); replace `refresh()` uses with a `reupload` helper (B6). Keep the exports (B5).
- [ ] T3 `CityView.ts:269` and any `refresh()` caller on these textures: adapt types / re-upload calls.
- [ ] T4 Scene nets (B3): wrap each generator call in `GameScene.create` (and the other scenes that make textures) with a logged guard.
- [ ] T5 Tests: AC 1 unit test; AC 2 and AC 3 browser checks (failure injection by init script, two cases); keep `noUnregisteredTextures` and the 4.13 tests green.
- [ ] T6 Perf and memory (AC 4): `?stress=150` at 1× / 4× CPU vs master, texture memory before / after; record them in the story file with machine load.
- [ ] T7 `gate:fast` + `test:slow` for the DOM checks; PR `Story 13.10a: a failed texture never blacks out the game`; hand-back per AGENTS.md §2.

## Dev Notes

- **Files:** `apps/client/src/render/city/canvasTexture.ts` (main), `render/city/CityView.ts` (:269), `render/gfx/textureRegistry.ts` (only if the re-upload call moves there), `scenes/GameScene.ts` (generator call guards), `debug/clientLog.ts` (probe counter), new tests under `apps/client/src/render/city/` and `tools/checks/`.
- **Overlap with the Epic 9 FX builders (another main session runs 9.6, 9.16–9.22 today):** 9.6 *calls* `addGeneratedTexture` and adds Boot / GameScene hooks (`9-6-effects.md:100-162`); it doesn't change `canvasTexture.ts`. A conflict in `GameScene.ts` should be trivial (keep both). Keep the API (B5) so their code needs no change. Put the touched lines in "Notes for the merge".
- **Don't:** add per-frame try/catch or allocation; change any look; touch the sim, net messages or balance; add `localStorage` (NR-1).
- **Verification you can't do here:** iOS. The check is the Chromium failure injection (AC 2). Say plainly in the hand-back that real iOS was not verified (13.10 steps 2–3 do that).
- Ports and processes: AGENTS.md §6 (no `npm run dev`; own ports; stop by PID).

### References
- [Source: docs/native/spike-13-1.md#checks] F10 texture failure, stacks, counts
- [Source: _bmad-output/implementation-artifacts/13-1-native-ios-spike.md#senior-developer-review-ai] M1, M2
- [Source: _bmad-output/planning-artifacts/epics.md#story-1310-a-failed-texture-never-blacks-out-the-game] 13.10 ACs (this is its step 1)
- [Source: apps/client/src/render/city/canvasTexture.ts:1-160] the one texture path, the 4.9 copy drop, the 4.13 probe and registry
- [Source: node_modules/phaser/src/textures/CanvasTexture.js:118, TextureManager.js:681-693 and :1316, TextureSource.js:371] Phaser 4.2.1
- [Source: AGENTS.md] §2 PRs, §3 review, §5 code rules, §7 NR-1…NR-3

### Review
Light review (one checker): B1–B6 against the diff with a citation per claim (E8-A3); run the AC 2 injection both ways; check that no `getImageData` remains on full canvases; check that the 4.13 restore still re-uploads.

## Dev Agent Record

### Agent Model Used

### Debug Log References

### Completion Notes List

### File List
