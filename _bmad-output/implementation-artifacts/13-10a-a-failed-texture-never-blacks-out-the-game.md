---
baseline_commit: a045d7f
---

# Story 13.10a: A failed texture never blacks out the game (before v1)

Status: done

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

- [x] T1 Read Phaser 4.2.1's `TextureManager.create` / `addCanvas`, `Texture`, `CanvasTexture` (`initialize`, `refresh`, `update`) and `TextureSource.update` / `isCanvas`. Write down in the story file what A changes for frames, events and re-upload (B1, B6).
- [x] T2 `canvasTexture.ts`: path A in `addCanvasTexture`; the catch → retry → placeholder net (B2); `texture_failed` notes and the counter (B4); replace `refresh()` uses with a `reupload` helper (B6). Keep the exports (B5).
- [x] T3 `CityView.ts:269` and any `refresh()` caller on these textures: adapt types / re-upload calls.
- [x] T4 Scene nets (B3): wrap each generator call in `GameScene.create` (and the other scenes that make textures) with a logged guard.
- [x] T5 Tests: AC 1 unit test; AC 2 and AC 3 browser checks (failure injection by init script, two cases); keep `noUnregisteredTextures` and the 4.13 tests green.
- [x] T6 Perf and memory (AC 4): `?stress=150` at 1× / 4× CPU vs master, texture memory before / after; record them in the story file with machine load.
- [x] T7 `gate:fast` + `test:slow` for the DOM checks; PR `Story 13.10a: a failed texture never blacks out the game`; hand-back per AGENTS.md §2.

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

Claude (gds-dev-story, builder session for 13.10a).

### T1: what path A changes (Phaser 4.2.1, read in `node_modules/phaser/src`)

- `TextureManager.addCanvas` (`TextureManager.js:681`) = `new CanvasTexture(...)` + `list[key]` + emits `addtexture` and `addtexture-<key>`. The `CanvasTexture` constructor (`CanvasTexture.js:52-140`) calls `Texture.call(...)`, adds `__BASE` (0, 0, w, h), takes `canvas.getContext("2d", { willReadFrequently: true })` and runs `getImageData(0, 0, w, h)` (`:118`, the spike's throw). Nothing else.
- `TextureManager.create` (`:1316`) = `new Texture(...)` + `list[key]`: **no `__BASE`, no events, no context, no `getImageData`**. So `makeTexture` (canvasTexture.ts) adds `__BASE` (same size, so `firstFrame` logic is unchanged: `Texture.add` sets `firstFrame` to the first non-base frame either way), emits both add events by hand, and calls `getContext("2d", { willReadFrequently: true })` like the constructor did (a no-op when the generator already made the context, as before; it keeps the CityView layer canvases CPU-backed exactly as on master).
- The texture source is the same: `TextureSource` sees an `HTMLCanvasElement` (`isCanvas`), WebGL makes it with `renderer.createCanvasTexture` (`TextureSource.js:241`), Canvas renderer draws the canvas itself. Re-upload: `CanvasTexture.refresh()` was `this._source.update()` (`CanvasTexture.js:521`); our `refresh()` is `this.source[0].update()` (`TextureSource.js:371` → `updateCanvasTexture` for a canvas source). WebGL context restore: Phaser re-creates every `WebGLTextureWrapper` from its source, same for both classes; the 4.13 registry then repaints and re-uploads.
- `CanvasTexture`-only members (`context`, `imageData`, `update()`, `getPixel()`, `setSize()`, `draw*`) were not used by any caller (grep; 4.9 forbade `update()` / `getPixel()`).
- Verified in the browser: WebGL (`?stress=150` renders, the new DOM check), the 4.13 context loss + Android-like canvas wipe + restore (`docs/art/4-13/reproduce-context-loss.cjs`: 93 textures rebuilt, survivor alpha 255 again, 0 page errors) and the Canvas renderer (`--disable-webgl`: renders, renderer Canvas).

### Implementation notes (B1–B6)

- **B1** `canvasTexture.ts` `makeTexture`: `textures.create(key, canvas, w, h)` + `__BASE` + the add events + `refresh = source[0].update()`. No `textures.addCanvas` is left in the client (`noUnregisteredTextures` now also forbids `textures.create(` outside canvasTexture.ts / CityView.ts).
- **B2** `addCanvasTexture`: try → on a throw, note + drop a half-made key + retry once → on a second throw, a placeholder: a 1 × 1 blank canvas made by the same path, with `__BASE` of the lost canvas size (the source keeps the lost size too, so frame UVs stay in 0..1 and sample the one transparent pixel). Callers add their frames as usual (same names and sizes). `addGeneratedTexture` registers no repaint and no probe for a placeholder (a restore just re-uploads it). If even the placeholder throws: a third note (`attempt=3`) and null (Phaser's missing texture, nothing throws). Never throws.
- **B3** `guardTextures(gen, make)` (canvasTexture.ts): every `ensure…()` generator call in `scenes/` (HudScene ×5, BossHud ×2, PingHud) and in the views GameScene's `create` builds (ZombieView, PlayerView, BossView, BuildingView, GrenadeView, ExplosionView, BurnView, FlameView, FireView, MolotovView, AcidView, BloaterView, EventView, LootBagView, HeliView, PingView: 27 calls) is wrapped one by one. GameScene.ts calls no generator directly, so **GameScene.ts is not touched**. Not guarded: `CityView`'s `this.atlas = ensureAtlases(scene, true)` (it returns the downtown atlas data the bake needs; a throw there is a code bug, not a texture fault, and its textures are already behind B2) and the gallery (`gallery/collect.ts`, dev page).
- **B4** notes `texture_failed key w h attempt fallback error` and `texture_gen_failed gen error` (`gen`, not `name`: `name` is on the 10.6 deny list). The error text is `errorText(e)` with every `scheme://host` removed (no URL in a note, 10.6-B7; the browser check asserts it). Counters `textureFailures = { textures, generators }` live in `debug/clientLog.ts`; a report sends them as `device.quality.textureFailures` / `textureGenFailures` (the existing free-form `quality` record: no shared schema change, no server change). `clientLogPrivacy` allows `render/city/canvasTexture.ts` to import clientLog (failure events only, never per frame) and its liveness list gains both kinds.
- **B5** exports kept with the same names; `addCanvasTexture` / `addGeneratedTexture` now return `GeneratedTexture` (`Phaser.Textures.Texture & { refresh() }`, a new exported type). Callers' field types changed from `Phaser.Textures.CanvasTexture` to `GeneratedTexture` (bossRelit, charactersAtlas, buildingsAtlas, CityView, SurvivorLookTextures); their `.refresh()` calls are unchanged. New export `guardTextures` (used only by views / scenes, which the art pages don't bundle). The art page build (`node docs/art/photoreal-5/src/build.mjs` with the shim) builds and its output is byte-identical to master's build (manual run; not part of a check; the regenerated file was not committed).
- **B6** the 4.13 registry repaint, mirrors and `refreshMirror` still call `tex.refresh()`, now `source[0].update()`. The test fakes of Phaser's manager (heliArt, buildIcons, atlasLayout, streetPropsAtlas, darkness `fakeScene.testkit`) changed `addCanvas` → `create` (+ `emit`), `refresh` → `source[0].update`, and their `add` ignores `__BASE` (Phaser's `getFrameNames()` leaves it out too). Two wiring checks (charactersBakeWiring, bossBakeWiring) read the guarded call text. No assertion was removed or loosened.

### Tests

- `apps/client/src/render/city/canvasTexture.test.ts` (unit, 8): the create path (`__BASE`, events, `willReadFrequently`, `refresh()` uploads), key in use, one failed try + working retry, both tries failed → placeholder with the caller's frames and a repaint-free registry entry, placeholder failing too (attempt 3, null), mirrors, `guardTextures` (logged, no URL, caller goes on).
- `tools/checks/textureFailureDomLayout.test.ts` (browser, CI shard 1; ~5 s per case here): Chromium + the Vite dev client, Practice solo `?stress=150`. Fault injection by init script: `texImage2D` of a canvas > 1 × 1 throws `DOMException InvalidStateError` while `makeTexture` is on the stack (`Error.stackTraceLimit = 60`), and the generator fault by rewriting the served `consumableIcons.ts`. Cases: (1) no fault: run up, **no getImageData > 1 px on the texture-making path** (spied on `CanvasRenderingContext2D.prototype`; probe reads counted apart, > 0), no registered texture with an `imageData` field, no notes; (2) first 5 creations fail + `ensureConsumableIcons` throws: Game `create` finished (status RUNNING), Hud active, 150 alive, fps > 0, notes `1:false 2:true 1:false 2:true 1:false`, 2 placeholders, 1 `texture_gen_failed`, report counts 5 / 1, no URL in notes, 0 page errors; (3) every creation fails: run up, 132 failures = 132 notes = report count, ≥ 20 placeholders, 0 page errors.
- **AC 1 counter-check:** with `makeTexture` switched back to `textures.addCanvas` (temporarily), case 1 fails with 66 full-canvas reads (`2048x728 CanvasTexture`, …): the check sees the old path.
- AC 1 is a browser check, not a node unit test: the copy happens inside Phaser's `CanvasTexture`, which needs a real browser; the node unit test covers the net.

### Perf and memory (AC 4)

Release builds of master (`9d52f42`) and this branch, `tools/perf/fps.cjs` (10.2 method: headless Chromium, SwiftShader, 844 × 390, DPR 2, 8 s warm + 12 s count), scene `stage1` (`?stress=150`), 2 rounds with the order reversed, 4-core container, load 1.6–2.3:

| round | rate | base fps / p95 ms | branch fps / p95 ms |
| --- | --- | --- | --- |
| 1 | 1× | 13.3 / 100.0 | 13.9 / 100.0 |
| 1 | 4× | 9.3 / 133.4 | 9.6 / 133.4 |
| 2 | 1× | 14.1 / 83.4 | 14.4 / 83.4 |
| 2 | 4× | 9.4 / 133.3 | 8.9 / 133.4 |

Within 2 FPS and +1 ms p95 (all scene checks passed: 150 alive, ≥ 140 in view). Memory (dev build, `__mem()` the 10.3 way, GC'd, after the character bake, 2 rounds each, load 1.4–1.8): base and branch identical: 169 textures, texture estimate 98 MB, 93 registered canvases, JS heap 82.4 MB. The 4.9 saving holds (no copy kept); in addition, the **86.8 MB of transient full-canvas copies** that the `CanvasTexture` constructors made at boot (Σ w × h × 4 over the 93 code-drawn canvases, dropped right after since 4.9) are no longer made at all.

World digest: no `packages/shared` / sim file is touched (`git diff --stat 9d52f42 -- packages` is empty), so the digest is unchanged by construction; `digestAB.ts` was not re-run.

### Not verified here

- **iOS was not verified.** The check is Chromium failure injection only (AC 2). Whether the real WebKit fault is gone (path A removes the call that threw) or moves elsewhere (e.g. the `texImage2D` upload, which the net then catches) is for Story 13.10 steps 2–3 (other Simulator runtimes, a real iPhone).
- **Open risk (not in this story's scope):** Phaser `Text` objects (HudScene's counters, ready label, place glyphs, hint; `scene.add.text`) still make a `CanvasTexture` through `textures.addCanvas(null, canvas, true)`, i.e. a `getImageData` of their (small) canvas, outside our net. If the spike's fault is a WebKit canvas-memory limit, a Text creation in `HudScene.create` could still throw on an iPhone. Worth a look in 13.10 step 2.

### Notes for the merge (Epic 9 FX builders: 9.6, 9.16–9.22)

- `GameScene.ts`: **not touched.**
- One-line changes (an `ensure…(scene)` call → `guardTextures("ensure…", () => ensure…(scene))`, plus one import line) in: `render/{AcidView,BloaterView,BossView,BuildingView,BurnView,EventView,ExplosionView,FlameView,GrenadeView,HeliView,LootBagView,MolotovView,PingView,PlayerView,ZombieView}.ts`, `render/city/FireView.ts`, `scenes/{HudScene,BossHud,PingHud}.ts`. A conflict there is keep-both; a NEW generator call added by an FX story should be wrapped the same way.
- Type-only changes (`Phaser.Textures.CanvasTexture` → `GeneratedTexture`): `render/city/{bossRelit,charactersAtlas,buildingsAtlas,CityView}.ts`, `render/SurvivorLookTextures.ts`. **An FX story that types a texture field as `Phaser.Textures.CanvasTexture` will fail typecheck after this merge: use `GeneratedTexture` (from `render/city/canvasTexture`).** `.refresh()` calls keep working.
- `canvasTexture.ts` exports: same names and signatures, new type `GeneratedTexture`, new `guardTextures`. The art pages' shim needs no change.
- Test fakes of the texture manager: provide `create` + `emit` (not `addCanvas`), and the texture's `source[0].update` (not `refresh`). An FX test with its own fake scene that still mocks `addCanvas` will get placeholders/null.
- `debug/clientLog.ts` (+`textureFailures`), `net/report.ts` (+2 quality fields), `tools/checks/clientLogPrivacy.test.ts`, `noUnregisteredTextures.test.ts`, `charactersBakeWiring.test.ts`, `bossBakeWiring.test.ts`.
- **Merged with master after Story 9.6 (`be2f172`):** 9.6's `render/fx/fxAtlases.ts` makes its photoreal atlases with `addGeneratedTexture` (no conflict, no type change needed). Follow-up for the FX stories (not changed here): `fxAtlasReady()` returns true when the key exists, so a family whose texture became a B2 placeholder would be used invisibly instead of falling back to today's effects. A cheap fix there: treat a texture whose `__BASE` source is 1 × 1 as not ready.
- No protocol bump (NR-3), no new saved data (NR-1), no `location.origin` (NR-2), no look change, no balance change. sprint-status was left to the main session.

### Debug Log References

- Browser-check debugging: the first injection never fired because Chromium keeps 10 stack frames (texImage2D sits ~12 calls under `makeTexture`), and `\b` inside a JS template string is a backspace; both fixed in the check.

### Completion Notes List

- B1 path A works in Phaser 4.2.1 (WebGL, context restore and Canvas renderer checked in Chromium). B2–B4 as decided; B3 placed at the generator calls in the views / HUD scenes (GameScene builds the views; it calls no generator itself). B5 kept; B6 kept.
- gate:fast, test:slow (all 15 browser check files) and the PR CI results are in the hand-back.

### File List

- apps/client/src/render/city/canvasTexture.ts (B1–B4, B6)
- apps/client/src/render/city/canvasTexture.test.ts (new)
- apps/client/src/debug/clientLog.ts, apps/client/src/net/report.ts (B4)
- apps/client/src/render/city/{bossRelit,charactersAtlas,buildingsAtlas,CityView}.ts, apps/client/src/render/SurvivorLookTextures.ts (types)
- apps/client/src/render/{AcidView,BloaterView,BossView,BuildingView,BurnView,EventView,ExplosionView,FlameView,GrenadeView,HeliView,LootBagView,MolotovView,PingView,PlayerView,ZombieView}.ts, apps/client/src/render/city/FireView.ts, apps/client/src/scenes/{HudScene,BossHud,PingHud}.ts (B3)
- apps/client/src/render/city/{atlasLayout,buildIcons,heliArt,streetPropsAtlas}.test.ts, apps/client/src/render/darkness/fakeScene.testkit.ts (fakes)
- tools/checks/textureFailureDomLayout.test.ts (new), tools/checks/{clientLogPrivacy,noUnregisteredTextures,charactersBakeWiring,bossBakeWiring}.test.ts

## Senior Developer Review (AI)

**Reviewer:** fresh review session (light `gds-code-review`, one checker, AGENTS.md §3), 2026-11-28, on the merged tree `story-13-10a` @ `e774f0c` (master `be2f172` merged in). 4-core container, load 0.1–1.5.

**Outcome: APPROVE.** No high or medium finding. Four lows and one nit, none blocking; L1–L4 can wait for Story 13.10 or the FX stories (see each).

### Checks with citations (E8-A3)

1. **Path A = the old CanvasTexture minus the copy (Phaser 4.2.1, `node_modules/phaser/package.json:3`).**
   - `addCanvas` = `new CanvasTexture` + `list[key]` + `emit(ADD)` / `emit(ADD_KEY + key)` (`TextureManager.js:681-697`). `create` = `new Texture` + `list[key]`, no events (`:1316-1327`). `makeTexture` emits both events by hand (`canvasTexture.ts:41-42`). ✔
   - `CanvasTexture` constructor = `Texture.call` + `add('__BASE', 0, 0, 0, w, h)` + `getContext('2d', {willReadFrequently})` + `getImageData(0, 0, w, h)` (`CanvasTexture.js:52-118`). `makeTexture` does the first three and not the copy (`canvasTexture.ts:35-39`). `Texture.add` sets `firstFrame` the same way in both cases (`Texture.js:185-188`). ✔
   - Same source, same upload: `Texture` makes one `TextureSource` per source (`Texture.js:145-148`). A canvas source is made with `createCanvasTexture` (`TextureSource.js:241-243`) and re-uploaded with `updateCanvasTexture` (`:383`). `CanvasTexture.refresh()` was `this._source.update()` (`CanvasTexture.js:521`). The new `refresh` is `this.source[0]?.update()` (`canvasTexture.ts:17-20`). ✔
   - Nothing in Phaser checks `instanceof CanvasTexture` (grep of `node_modules/phaser/src`: only `TextureManager.js:8,689,693` and `index.js:35`). No client code uses `CanvasTexture`-only members (grep: no `CanvasTexture` type left in `apps/client/src`, `docs/art/*/src` or `tools`, except comments and the test). ✔
   - Placeholder sizes: `TextureSource.width = width || …` (`TextureSource.js:125`), so a 1 × 1 canvas made with the lost w × h keeps UVs in 0..1. ✔
   - Renderers: WebGL and Canvas, checked live (below). ✔
2. **Browser check, both ways.** `textureFailureDomLayout` passes 3/3 on the branch (22.8 s, about 6–8 s per case). With `makeTexture` switched back to `textures.addCanvas` (temporary edit, then reverted; `git status` clean), all 3 cases fail: case 1 with `expected [ '2048x728 CanvasTexture', …(65) ] to deeply equal []`, cases 2 and 3 on the placeholder counts. The check really sees the old path. **4.13 restore** (`docs/art/4-13/reproduce-context-loss.cjs` on my own Vite port 5137, stopped by PID): before survivor alpha 255; after the canvas wipe + context loss alpha 0; after restore `rebuilt 93, failed []`, alpha 255, screenshot normal; Canvas renderer runs (`renderer Canvas`). ✔
3. **Nothing that holds a placeholder throws later.**
   - Frame lookups and `scene.add.image(…, key, frame)`: callers add their frames as usual (`canvasTexture.ts:129`).
   - The 4.13 probe is skipped for placeholders, and their registry entry only re-uploads (`:130-134`).
   - `getFrameNames` leaves `__BASE` out (`Texture.js:402-418`), the same as before.
   - `getSourceImage` readers: `charactersAtlas.ts:667` copies a 1 × 1 canvas, and `:735` `drawImage` with a source rectangle outside it is clipped by the canvas spec (no throw). `streetPropsAtlas.ts:74` and `fxAtlases.ts:168` read loader textures, not ours.
   - `CityView.ts:314` `refresh()` re-uploads the blank canvas.
   - Every caller typed `CanvasTexture` was changed (grep above; typecheck green in CI). Exception: the null path, see L1. ✔
4. **No per-frame work.** All 31 `guardTextures(` calls are in a view `constructor` or `HudScene.create` (listed per file during the review, e.g. `ZombieView.ts:176-177`, `HudScene.ts:654,700,701,850,852`, `BossView.ts:266,267,281`). That is one closure per view built, never per tick or frame. `textureFailures` / `clientLog.note` run only in a `catch`. ✔
5. **B5 exports kept.** `addCanvasTexture`, `addGeneratedTexture`, `releaseCanvas`, `addMirrorTexture`, `removeMirror`, `refreshMirror`, `addFrameTexture` and `removeFrameTexture` keep the same names and parameters. New exports: `GeneratedTexture` (a type) and `guardTextures`. The shim (`docs/art/photoreal-5/src/textureShim.ts`) still matches: its `addGeneratedTexture` returns `unknown`, and no bundled module imports `guardTextures`. `node docs/art/photoreal-5/src/build.mjs` builds, and its output is **byte-identical** (`cmp`) to the same build on `origin/master`. (The committed `compare.html` is older than both builds: not this story's doing, and I did not commit it.) ✔
6. **Open risk: Phaser Text.** See L2.
7. **9.6 `fxAtlasReady()`.** See L3.
8. **NR-1…NR-3.**
   - No `localStorage` / `sessionStorage` / `location.origin` / `NET_PROTOCOL_VERSION` in the added lines (grep of the diff).
   - `packages/` and `apps/server/` are untouched (`git diff --stat` empty).
   - The report counters go into the existing free-form `quality` record (`net/report.ts:56-58`): no schema change.
   - Note errors are stripped of `scheme://host`, `capacitor://localhost` included (`canvasTexture.ts:15`).
   - No protocol change. ✔
- Touched unit and wiring tests: 11 files, 67 tests green (`canvasTexture`, `atlasLayout`, `buildIcons`, `heliArt`, `streetPropsAtlas`, `render/gfx`, `noUnregisteredTextures`, `clientLogPrivacy`, `charactersBakeWiring`, `bossBakeWiring`). PR CI run 46167167455 is green (per the hand-back).

### Findings

- **L1 (low): the "even the 1 × 1 failed" path can still stop `GameScene.create`.**
  - `CityView.layer` throws when `addCanvasTexture` returns null (`CityView.ts:268-269`, `throw new Error(\`texture ${key} exists\`)`). CityView is built in `GameScene.create` with no guard. So if the third try (the placeholder) also fails, `addCanvasTexture` returns null and that run blacks out.
  - Same if `dropFailed` could not remove a half-made key: the retry's `makeTexture` then returns null straight from the loop (`canvasTexture.ts:65-67`), skipping the placeholder. The `dropFailed` comment says "the placeholder path handles that too", which is not what happens.
  - Both need a failure that even a 1 × 1 canvas can't survive, so the risk is very small. Fix later (13.10 step 2), or now with two lines: in `CityView.layer`, a null `tex` makes an image with no texture instead of throwing.
- **L2 (low, later: 13.10 step 2): Phaser Text still runs a `getImageData`.**
  - Each `scene.add.text` builds a `CanvasTexture` via `textures.addCanvas(uuid, canvas)` (`Text.js:275`) on a `CanvasPool` canvas that starts at 1 × 1 (`CanvasPool.js:45-46,80-81`). So it reads **1 × 1 px**, not a full canvas. `MeasureText`'s full read (`MeasureText.js:66`) only runs where `actualBoundingBoxAscent` is missing; Safari has had it for years.
  - How many: 24 in `HudScene.create` (`HudScene.ts:660-848`), 2 in `EventPickupsView` (`EventPickupsView.ts:104-105`, built by `EventView`'s constructor, so inside `GameScene.create`), 1 in the debug collision view. All are made at scene start.
  - A throw in `EventPickupsView` would black out the run. A throw in `HudScene.create` would leave the HUD half built.
  - Size: the spike's throws were full-canvas reads of large atlases, and a 1 px read is the same size as the 4.13 probe. So the risk is small, but it's real if the WebKit fault is a global canvas-memory limit rather than a size limit.
  - Not for this story (no evidence that 1 px reads fail; fixing it needs a guarded Text factory touching 26 call sites). Track it in 13.10 step 2, with the Simulator diagnosis.
- **L3 (low, FX stories): confirmed, `fxAtlasReady()` treats a placeholder as ready.**
  - `return tex !== null || scene.textures.exists(key)` (`fxAtlases.ts:189`). A B2 placeholder is non-null, so a family whose texture failed would be drawn invisibly instead of falling back to today's effects.
  - **Not a game bug on master now:** the only caller is the asset gallery (`gallery/collect.ts:51`); no game view calls `fxAtlasReady` yet.
  - It becomes a bug when the first FX story wires a view to it. That story should apply the builder's fix (a texture whose `__BASE` source is 1 × 1 is not ready), or `canvasTexture.ts` should export an `isPlaceholder(tex)` helper. Main session: add it to `deferred-work.md` with the FX owner.
- **L4 (low, later):** when a texture falls back to a placeholder, the caller's full-size canvas stays painted. Nothing in `addGeneratedTexture` releases it (`canvasTexture.ts:130-134`). If the WebKit fault is a backing-store limit, freeing it (`releaseCanvas`, where the caller doesn't paint into it again) would leave room for the remaining textures. Worth trying in 13.10 step 2; not needed for this story's goal.
- **Nit:** the Dev Agent Record says "27 calls" guarded. The branch has 31 `guardTextures(` call sites outside `canvasTexture.ts`: 8 in `scenes/` and 23 in views. Coverage is complete; only the count in the text is off.

### Not verified

- iOS / WebKit was not verified. The check is Chromium failure injection at `texImage2D` (the spike's `getImageData` call no longer exists on this path), as the story says.
- The perf and memory numbers were not re-measured (I took the builder's table).
- `digestAB` was not run (no sim file touched).

### Main session close-out (2026-11-28)

Review APPROVE (no high or medium). PR #48 merged with a merge commit as `07eacdf` after a green re-run of the PR CI on `de3226f`; master had not moved since the builder merged `be2f172`. The lows go to their owners: L1, L2 and L4 → Story 13.10 (an AC in epics.md); L3 → `deferred-work.md` (owner: the first FX story that wires `fxAtlasReady()`). Nit: the Dev Agent Record's "27 guarded calls" is 31 (8 in scenes, 23 in views), per the review.

