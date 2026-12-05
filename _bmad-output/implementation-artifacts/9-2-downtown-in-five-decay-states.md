# Story 9.2: Downtown in five decay states, plus the helicopter and crew (X9)

Status: done

## Story

As a player,
I want Downtown's ground, roofs, shop fronts and decay props, and the extraction helicopter and its crew, in the approved photoreal look,
so that the decay tells the story of the run and the extraction looks like it belongs in the same city.

**Approved look and spec = the proposal page code** (designer 2026-12-05, "Ok with all your reco"): `docs/art/9-2/src/` (`world.ts`, `render.ts`, `mat.ts`, `takeA.ts`, `scene.ts`, `heli.ts`, `pipeline.ts`) and `docs/art/9-2/compare.html` (incl. its Layer order, Facing and Searchlight sections; artifact claude.ai/artifact/Y4nDC6YHoswBJRqyqqBxqC, version 3). **Port, don't redraw.** Picks: `docs/art/photoreal-decisions.md` › "Picks for 9.2, 9.3, 9.4 + 9.5".

## Acceptance Criteria

1. **DT-A, the district.** At every stage (1 Evening … 5 Collapse), Downtown's ground (crowned asphalt, patches, alley, lot, forecourt, sidewalks, curbs + gutters, worn markings, cracks that open stage by stage, potholes, skids, litter, glass, mud, breaches, impacts, flood/ash), roofs (decks per building, drains + tide lines, ponds, units, water tank, skylights, caved corners), shop fronts and lamps are drawn by the ported take A (`takeA.ts › renderTake` order), under the game's own night per stage (lightmap multiplied, glow added: `bakeTiles`). The 9.14 props (`drawOverlay` on the stripped scene) are unchanged. A still at 844 × 390 DPR 2 reads as the page's take A for that stage.
2. **BD-A.** Buildings strictly top-down: the shop front is the lit sign band along the roof's street edge, inside the footprint (`shopFronts` with `bd: "A"`); no BD-B face.
3. **VG-A.** Weeds from stage 1 (alleys, lot, gutters), reading more at 4–5; moss on wet roofs (`vegetation` with `vg: "A"`).
4. **PL-A, pipeline.** The materials (asphalt ×4, sidewalk, forecourt, 6 roof decks: `mat.ts`) are pre-rendered into ONE atlas the 9.14 way: `npm run art:city` (tool `tools/art/cityMaterials.ts`), output `apps/client/src/render/city/cityMaterials.webp` + `cityMaterials.json` (frames, sources list + `sourcesHash`, `imageSha`), a drift test that fails when the sources change and the atlas wasn't rebuilt. Loaded in the background at Boot like `streetProps` (nothing waits). Line work (cracks, markings, curbs, skids, wheel paths, oil line), decals and placement by code at the stage bake. **Code fallback:** a run that builds its city before the image is in draws today's `drawCity` look (as 9.14 B26). Light unchanged except Q2/Q3. The story records which part took which way (Dev Agent Record).
5. **Q1** Burnt cars stay burnt at stages 4–5 (burnt frame + car soot), from `decay.fireSlots` + `firesOut` + `fires` (client only, no net change), in both the take and the fallback.
6. **Q2** The running car's headlights (lightmap cone + glow) are off once it has burned (burning or burnt).
7. **Q3** Broken shop fronts (their break stage = their window spawn's stage: `GLASS_BREAK`) keep today's light and flicker (one pooled additive glow per broken front, deterministic, at the dynamic-light depth) until stage 4; from stage 4 today's Ruins/Collapse light rules apply (no flicker).
8. **HE-A** `atlas_heli` redrawn in code from `heli.ts › drawBodyTake("A")` / `drawRotorTake`: same 5 frames (`heli_body_0`, `heli_rotor_0`, `heli_beacon_0`, `heli_pad_0`, `heli_beam_0`), same frame sizes and `HELI_*` metrics; the shadow is NOT baked into the body (Q9). Through `addGeneratedTexture`; in the gallery.
9. **CR-A** The crew chief in the survivors' take-4 style (`crewABody`, `crewAArm`), **white-grey vest and cuff tape** (Q6), grey see-through outline, relit with the 9.13 relight (`relightCharSteps`, ss 2, 34 px/radius, 96 px pictures) off the main thread or sliced (≤ 6 ms per slice at 1×), the plain drawing as fallback until the relit pictures land; today's poses and timings (`crewPose.ts`) unchanged.
10. **Q8 Facing.** `heliPose` gains `yaw` (and `bank`): descent 200° → 180° (smoothstep over `DESCEND_S`), 180° on the pad, at an Extract lift-off a right turn through north onto the exit track atan2(−11, flyDx) over 1.4 s (smoothstep), then nose first; bank 0.06 s per rad/s, ≤ 12° (body narrowing across). `HeliView` rotates the body, the beacon position and the beam source. 12.2's path, timing, camera and crew unchanged (a Stay lift-off keeps 180°).
11. **Q10 + LS-A + Q5 + Q7 Searchlight.** From the nose pod in every phase: flying, ±40° sweep round the heading, pool 6 m out, r 3.2 m; the sweep is the intended 2 s period (Q7: `sin(2π t / 2)`, today's 12.6 s was a rad/s bug); on the pad (LS-A) it eases over the last 0.5 s of the descent to a steady 1.5 m pool on the boarding area outside the door (pad-relative (−0.4, 2.4) rotated by yaw − π) and back over 0.5 s at lift-off; off during the Extract fly-out (today's rule). A faint beam joins the nose to the pool (Q5), only while rain falls (stages ≥ 3 / rain level > 0).
12. **Q9 Layers.** The pad ring and the helicopter's ground shadow (its own sprite, down-right with height, softer/fainter higher, slid outward by the bank) draw UNDER the people: at street level (under zombies and survivors) normally, and in a blackout in a new slot just under `ABOVE_DARK.teammate`. FireView's car-fire smoke draws over the people near it (above survivors 10 and the standing lines, under embers 11.6). The searchlight pool stays over the people and under the body (marker slot); crew under the body.
13. **Gameplay unchanged.** No change to `packages/shared`, balance JSON, net, collision, cover, spawns, digest; all map/decay/digest tests pass. Visual numbers live in a client config (`render/city/cityLook.ts`, `heliPose.ts` constants).
14. **Budgets** (9.13/9.14 method, machine load recorded): materials atlas ≤ 2048², ≤ 2 MB (page: ~1930 × 642, ~767 KB); first load < 15 MB (page estimate ~9.9 MB raw dist); slow-4G page-load-to-title ≤ master + 1 s; stage bake in today's class (9.14: 41–68 ms at 1×); `?stress=150` at 844 × 390 DPR 2 in a stage-3 rain wave and a stage-5 blackout within 2 FPS and +1 ms p95 of master at 1× and 4×; crew relight slices ≤ 6 ms at 1×.
15. **Coverage.** Every new `ensure…()` in the gallery (`gallery/collect.ts`), `galleryCoversAllArt` and `noUnregisteredTextures` green; readability-sheet items 300–309; screenshots in `docs/art/9-2/game/`; `docs/art/asset-spec.md` rows updated.

## Tasks / Subtasks

- [x] T1 Port the materials and the take (AC 1–3)
  - [x] `render/city/cityMaterials.ts` ← `mat.ts` (tiles, canvas maker injectable, `TILE_PPM` 64).
  - [x] `render/city/downtownTake.ts` ← `takeA.ts`: drop the page-only parts (inspector `el`/`HI`, profiling, BD-B, VG-B, page `view`); scene from the game's `CityScene` (+ `burnt`); entry `drawDowntownTake(g, ppm, cs, tiles)` drawing in metres; the stripped 9.14 overlay; tiles from the atlas image or code.
  - [x] Bake: `bakeTiles` painters for Downtown when the materials are in: base = everything before the overlay keyed by stage/look/burnt; overlay = stripped `drawOverlay` + lamps.
- [x] T2 Pre-rendered atlas (AC 4): `tools/art/cityMaterials.ts` + entry page `docs/art/9-2/src/atlas.ts` (or under tools), `npm run art:city`, `cityMaterialsAtlas.ts` loader (copy of `streetPropsAtlas.ts` pattern), Boot starts it, drift test.
- [x] T3 Game-side fixes Q1–Q3 (AC 5–7): `CityScene.burnt`, `coverFrame`/`carSoot`/headlights; flicker glows in `CityView`.
- [x] T4 Helicopter (AC 8, 10–12): `heliArt.ts` HE-A; `heliPose.ts` yaw/bank/searchlight; `HeliView` rotate + shadow sprite + beam + depths + `setAboveDark`; GameScene calls it on blackout change.
- [x] T5 Crew CR-A (AC 9): `crewArt.ts` drawings + relit pictures via `addGeneratedTexture`; `CrewView` images.
- [x] T6 FireView smoke depth (AC 12).
- [x] T7 Tests, gallery, perf, docs (AC 13–15).

## Dev Notes

### Today's code (survey 2026-12-05, master 198f570)

- `render/city/CityView.ts`: one 2016 × 1344 tile at 42 px/m for Downtown; `showStage` → `bakeTiles(tiles, cs, …)` with `drawBase` (cached per `baseKey`) + `drawOverlay` + light; re-bake key = stage, version, fire count, ruins/collapse look, glow setting. Dynamic lights at 4.32 (flicker lamp pool, lamp-dark MULTIPLY discs, blinkers).
- `drawCity.ts`: `coverFrame` picks the burnt car only while `cs.fires` has the car; `carSoot` likewise; `drawLightmap`/`drawGlow` draw `runningCar` headlights regardless (bugs Q1, Q2).
- `HeliView.ts`: pad, beam, body (shadow baked in), rotor, beacon all at `ABOVE_DARK.marker` 11.76; beam pos from the pad (`sin(t·0.5)` ellipse). `heliPose.ts` pure; `HeliView.test.ts`, `heliSync.test.ts`, `heliArt.test.ts` exist.
- `CrewView.ts`: two Graphics at `pickup` 11.75. `crewPose.ts` pure (keep).
- `FireView.ts`: smoke 4.36 / FI-R smoke 4.39.
- Survivors at 10 (`PlayerView.BODY_DEPTH`), 11.74 in a blackout (`setAboveDark` from `GameScene.updateDarkness`).
- Fire records: `world.decay.fireSlots` (all ignite slots), `fires` (burning), `firesOut` bit i = slot i burned and went out (`boss/throw.ts:97` uses the same test).

### Decisions taken for you (B-codes)

- **B1 Fallback = today's drawCity** (not code-made tiles): making the tiles in code is a long task (~1–2 s); 9.14 B26 precedent (a run picks atlas or code once at its city build).
- **B2 Q3 reading:** "flicker but stay lit until stage 4" = no 0.35 dim (the page's `lightScene` dim is dropped), an additive flicker over the broken fronts from their break stage while stage < 4.
- **B3 Pad/shadow depths:** normal 1.42 / 1.43 (under rain 1.45 and every body); blackout new slot `ABOVE_DARK.pad` 11.735 / +0.0005.
- **B4 Smoke depth** 10.65 (over survivors 10 and standing lines ≤ 10.6, under embers 11.6).
- **B5 Beam in the rain** only when `nightAt(stage).rain > 0`.

### Notes for the merge (files touched)

New: `render/city/cityMaterials.ts`, `render/city/downtownTake.ts`, `render/city/cityLook.ts`, `render/city/cityMaterialsAtlas.ts`, `render/city/cityMaterials.webp/.json`, `render/city/crewArt.ts`, `tools/art/cityMaterials.ts`, tests. Changed: `render/city/CityView.ts`, `render/city/bakeTiles.ts`, `render/city/drawCity.ts`, `render/city/FireView.ts` (smoke depth only), `render/city/heliArt.ts`, `render/heliPose.ts`, `render/HeliView.ts`, `render/CrewView.ts`, `render/darkness/aboveDark.ts` (new `pad` slot), `scenes/BootScene.ts` (start the download), `scenes/GameScene.ts` (heli blackout hook, a few lines), `gallery/collect.ts`, `package.json` (`art:city`), `eslint.config.js` if needed, `docs/art/asset-spec.md`, readability sheet. Shared with 9.3/9.4/9.5: `GameScene.ts`, `gallery/collect.ts`, `aboveDark.ts`, `asset-spec.md`, readability sheet (300–309), `tools/gallery/manifest.json`.

### Rules (AGENTS.md §5, §7)

`addGeneratedTexture` for every code texture; no per-frame allocation; deterministic; Phaser 4 types; no gameplay numbers inline; NR-1/NR-2 n/a (nothing stored or linked). gate:fast + touched slow tests; PR CI `gate`.

### References

- `docs/art/9-2/src/*`, `docs/art/9-2/compare.html`; `docs/art/photoreal-decisions.md` › Picks; `.claude/skills/dead-city-model/SKILL.md` §6–7; `docs/art/asset-spec.md` §6; `_bmad-output/planning-artifacts/epics.md` › Story 9.2; `9-14-photoreal-street-props-in-game.md` (pipeline precedent).

## Dev Agent Record

### Agent Model Used

Claude (builder session for Story 9.2, gds-dev-story flow).

### Which part took which way (AC 4, PL-A)

| Part | Way into the game |
| --- | --- |
| Materials: asphalt, patch, alley, lot, sidewalk, forecourt, 6 roof decks (12 tiles) | **pre-rendered atlas** `npm run art:city` (`tools/art/cityMaterials.ts`, entry `docs/art/9-2/src/atlas.ts`) → `render/city/cityMaterials.webp` (1930 × 642, 787 924 B lossless) + `.json` (frames, sources, `sourcesHash`, `imageSha`); drift test `tools/checks/cityMaterialsAtlas.test.ts`; Boot loads it in the background (`cityMaterialsAtlas.ts`) |
| Line work (cracks, sealant, markings + wear, curbs, gutters, skids, wheel paths), decals (potholes, impacts, caved corners, breaches, glass, litter, roof units, tank, skylights, lamp heads, weeds), placement | **code at the stage bake**: `downtownTake.ts` (the page's `takeA.ts`, ported), `bakeTiles` painters `downtownBase` / `downtownOverlay` |
| Approved 9.14 props | unchanged (`drawOverlay` on the stripped scene) |
| Night, lamp pools, shop glow, neon | unchanged lightmap/glow, except Q2 (headlights out once burned) |
| Broken shop fronts' flicker (Q3), lamp flicker / drop-outs, fire, rain, fog, blackout | code: one pooled additive glow per broken front in `CityView` (`cityLook.ts › SHOP_FLICKER`), today's views for the rest |
| Helicopter (HE-A) | code atlas `atlas_heli` (`heliArt.ts`), drawn once through `addGeneratedTexture` |
| Crew chief (CR-A) | relit with the 9.13 relight (`crewArt.ts`, `atlas_crew`), in main-thread slices, plain drawing first (B6) |

### Decisions taken while building (B6+)

- **B6 Crew relight in main-thread slices, not the bake worker.** Two 96 px pictures; `pumpCrewRelight` runs `relightCharSteps` ≤ 4 ms a frame from `CrewView.update` (each run, from its start), the plain drawing shows until each lands; kept as `ImageData` so a lost context repaints the relit look. A worker job for two pictures was more code than it saves.
- **B7 (for the designer at the pick)** Two new frames in `atlas_heli`: `heli_shadow_0` (the ground shadow is its own sprite, Q9; pre-blurred with `shadowBlur`, no canvas filter: iOS Safari lacks `ctx.filter`) and `heli_cone_0` (the beam in the rain, Q5). The 5 original frames keep their names and sizes. The page's shadow blur grows with height; the game's is fixed (its offset and alpha follow the height as on the page).
- **B8 The page's rain streaks inside the beam are not drawn** (the game's `RainView` already rains there); the cone itself is drawn.
- **B9 The beam cone shows only while it rains** (`nightAt(stage).rain > 0`, not in CO3 ash): GameScene sets `heliView.wet`.
- **B10 The take's base is keyed per stage** (since review M3 the stage change bakes it in slices: B13) (`downtownBaseKey`: stage, Ruins look, Collapse style, burnt cars, walls, cover): the take's ground changes every stage, so a stage change redraws the whole tile (see the perf numbers); the Light glow setting still re-bakes only the overlay.
- **B12 The materials download starts after Boot's first batch settles** (street props + FX atlases). Since review M1 it is a plain `Image` started from a page timer (`scheduleCityMaterials`, polled every 250 ms, at most 25 s, 60 s settle timeout), not Boot's loader, whose listeners go when a run starts. Measured on Slow 4G (`?solo`, 1×): with it in the first batch the characters' bake worker waited for a free connection until its timeout and fell back to the main thread (bake done 55 s vs master 33 s); now 33.7 s. On Fast 4G the image is in about 6.5 s after the page opens (a run started earlier draws today's Downtown, B1).
- **B13 (review M3, main session: fix it) Sliced stage bake.** `downtownBaseSteps` is the same drawing in the same order as ~100–125 steps (the asphalt fill in 6 m bands, 60 soft blobs, 3 cracks, one mark, one building or one prop per step; one `save` for the whole base so canvas state carries between elements as on the page). `SlicedBake` runs steps for 2 ms a frame (+ at most one step), a 1-px read after each so the slice pays for its own raster, into a back buffer; the old tile stays shown until the last step, then the buffers swap and the overlay + light run in that frame as on master. The run's first bake, today's look, a lost context and a glow-only change still bake at once. +10.8 MB (the 2016 × 1344 back buffer, allocated at run start). A sliced change matches a one-shot bake (stages 2–5: diff 0 in the node raster test; in Chromium ≤ 58 of 7.5 M bytes by ≤ 2/255, from the base drawn step by step; two one-shot bakes are 0).
- **B11 Downtown only** (`takeApplies`: the map's name and the tiles): other maps keep today's drawing.

### Debug Log References

- Stage-1 bake vs the page's take A at 42 px/m: mean |diff| 0.0015 per channel, 3 px in 10⁶ over 16 (the port is the page).

### Completion Notes List

- Ultimate context engine analysis completed - comprehensive developer guide created.
- Ported `mat.ts` → `cityMaterials.ts`, `takeA.ts` → `downtownTake.ts` (page switches BD-B, VG-B, inspector and timing removed; the page's world access replaced by the game's `CityScene`), `heli.ts` HE-A body/rotor → `heliArt.ts`, CR-A → `crewArt.ts` (tape white-grey, Q6).
- Q1 `CityScene.burnt` (`burntCarsOf`: fires + `firesOut`), `coverFrame` / soot; Q2 headlights; Q3 flicker; Q5 cone; Q7 2 s sweep; Q8 `heliFacing`; Q9 pad/shadow depths + `ABOVE_DARK.pad`, smoke 10.65 / 10.655; Q10 + LS-A `heliLight`.
- Tests: `downtownTake.raster.test.ts` (every stage bakes, deterministic, stages differ, base key, Q1, Q2), `heliFacing.test.ts` (heading start/middle/end against the motion, turn direction, bank cap, 2 s sweep ±40°, LS-A pool, off in the fly-out), `cityMaterialsAtlas.test.ts`, `crewArt.raster.test.ts`, `tools/checks/cityMaterialsAtlas.test.ts`; `bootStreetProps.test.ts` updated (the second background download).

### File List

New: `apps/client/src/render/city/cityMaterials.ts`, `cityMaterials.webp`, `cityMaterials.json`, `cityMaterialsAtlas.ts`, `cityMaterialsAtlas.test.ts`, `cityLook.ts`, `downtownTake.ts`, `downtownTake.raster.test.ts`, `crewArt.ts`, `crewArt.raster.test.ts`; `apps/client/src/render/heliFacing.test.ts`; `tools/art/cityMaterials.ts`; `tools/checks/cityMaterialsAtlas.test.ts`; `docs/art/9-2/src/atlas.ts`.
Changed: `apps/client/src/render/city/CityView.ts`, `bakeTiles.ts`, `drawCity.ts`, `FireView.ts`, `heliArt.ts`; `apps/client/src/render/heliPose.ts`, `HeliView.ts`, `CrewView.ts`, `darkness/aboveDark.ts`; `apps/client/src/scenes/BootScene.ts`, `GameScene.ts`, `bootStreetProps.test.ts`; `apps/client/src/gallery/collect.ts`; `package.json`; `docs/art/asset-spec.md`; `_bmad-output/implementation-artifacts/9-2-downtown-in-five-decay-states.md`.

## Senior Developer Review (AI)

**Reviewer:** fresh review session, 2026-12-05, full three-layer `gds-code-review` (Blind Hunter, Edge Case Hunter, Acceptance Auditor) plus my own probes. **Tree:** `review-9-2` = origin/master 0143c38 (Story 9.8 audio in) merged with `story-9-2` c5bf892. The merge was clean, with no conflicts.

**Verdict: CHANGES.** Two medium bugs need small fixes: M1 (the deferred materials download is lost) and M2 (lost-context patterns). M3 (the stage-bake hitch) is a budget call for the main session or the designer. Everything else is low or nit. The picks, the port and the gameplay isolation all check out.

### Findings

**Medium**

- **M1: B12's deferred start is lost when Boot shuts down before its first batch completes.** `apps/client/src/scenes/BootScene.ts:54` (`this.load.once("complete", () => loadCityMaterials(this))`).
  - Phaser's `LoaderPlugin.shutdown()` calls `reset()` and `removeAllListeners()` (`node_modules/phaser/src/loader/LoaderPlugin.js:1261`), and `scene.start("Game")` shuts Boot down. So a `?solo` / `?stress` link, which starts after the 500 ms title, or a player who taps Practice/Online before the street props and FX atlases land, never starts the materials download.
  - **Reproduced** in the dev build: the street-props image held back 8 s, then `?solo`. `cityMaterialsState()` was still `"idle"` 30 s later, and so was the run (`cityView.materials` null), even after the street props were `"ready"`.
  - The download starts only at the next Boot, so on a real line the first one or two runs draw today's Downtown.
  - Worse: if the street-props request fails after that shutdown, its own `loaderror`/`complete` listeners are gone too, and `streetPropsState()` stays `"loading"` for the page. Every later Boot then hangs its start on a loader that never runs, so the materials never load on that page.
  - B12 also waits only on the street props, not on the FX atlases (the comment says both).
  - Same family: `cityMaterialsAtlas.ts:52-57` has no settle timeout (`loadFxAtlases` has one, `fxAtlases.ts:149`). A Boot shutdown during the materials download leaves the state `"loading"` forever. That is harmless (a null take) but never reported.
  - Fix (~20 lines + a test): start on the texture manager's `addtexture-<street props key>`, or on the street-props settle, plus a timer fallback as in `loadFxAtlases`. Also re-try from a later Boot / `CityView` when the state is still `"idle"`.
- **M2: the take's pattern cache survives a lost graphics context, so `recut()` has no effect.** `apps/client/src/render/city/downtownTake.ts:92-99`.
  - `patCache` is cleared only when the drawing context changes. Downtown is one tile (48 m × 42 px/m = 2016 ≤ 2048), so `patCtx === g` all run.
  - `CityView.invalidateBake()` calls `materials.recut()` and drawCity's `resetPatternTiles()`, but not the take's cache. After an Android app switch, the next stage bake lays the patterns made from the pre-loss tile canvases. That is the Story 4.13 failure the registry exists to prevent; master's `resetPatternTiles` (`drawCity.ts:182`, `:302`) drops its patterns for exactly this reason.
  - The module-level `S` / `patCtx` / `patCache` also keep the last run's 2016 × 1344 canvas and its patterns alive after `CityView.destroy` (~11 MB, matters on iOS).
  - Fix: one line (clear `patCache` and `patCtx` from `invalidateBake`, or at the start of `downtownBase`), plus nulling them on destroy.
  - Not verified on a device: no GPU or phone here.
- **M3 (AC 14, budget): a stage change re-bakes the whole tile, at 2–2.5× master's cost.** `bakeTiles.ts:47-61`, B10, `downtownBaseKey` at `downtownTake.ts:1774`.
  - Measured (dev build, 844 × 390 DPR 2, 5 stage changes × 2, load 0.1–1.0; "fallback" = the same build with the materials image blocked = master's code path):
    - 1×: take **100–210 ms**, fallback 45–113 ms.
    - 4×: take **440–1200 ms**, fallback 190–500 ms.
    - The longest frame equals the bake (+5–30 ms).
  - So the extra cost is about +60–100 ms at 1× and +250–700 ms at 4×, once per build-phase start (fires and decay change only at a build start, `applyDecayStage` being the only `obstacles.version++`, so nothing re-bakes mid-wave). The cover and wall parts of the key never change except at a stage change; the Blind Hunter's "every build re-bakes" was checked and is not real.
  - **What the player sees:** the freeze lands in the frame that pops the "WAVE N CLEARED · STAGE N OF 5" banner. No zombies are alive and the build timer is long, but the player's movement stops for that time. At 4× that is 0.5–1.2 s instead of master's 0.2–0.5 s. At stage 4 the collapse rumble and dust burst start in that same frame, so most of the burst is skipped on a slow phone.
  - A CDP profile of four stage changes at 1×: 460 ms in `bakeTiles`, of which ~275 ms is `drawImage` (Chrome's deferred 2D raster, mostly the base flushed when it is composited), ~100 ms the base's JS (`ground` and the rest) and ~80 ms the 9.14 overlay.
  - **My call:** acceptable at 1× (one ~0.1–0.2 s hitch under a banner, no combat). Not good at 4× (a visible ~1 s stop every build start on mid phones). Not a blocker for this story if the main session accepts it as a recorded AC 14 deviation, but it needs a follow-up.
  - Options and sizes:
    - (a) **Slice the base across frames** (my recommendation): bake the new base into a second canvas in 4–6 horizontal strips, one per frame. The painters already cull by `bd`, so a strip is just a smaller `bd`. Force a flush per strip with a 1-px `getImageData`, keep showing the old tile until the last strip, then composite. About half a day plus a test. Costs +10.8 MB for the back buffer and ~15–20 % overdraw at strip edges (CULL_MARGIN). The final overlay + light (~45–110 ms at 1×) stays one frame, as on master.
    - (b) **Split a static layer** (material fills, roof decks, curbs and markings that never change) out of the stage base. Bigger: the take interleaves static and stage drawing (ground → decals → shadows → roofs → roof decay), so it needs two cached layers and careful order checks against the page. About 1–2 days, with port-fidelity risk.
    - (c) Pre-bake the next stage during the wave. The next stage's fires/`firesOut` are only known at the build start, so it doesn't fit.

**Low**

- **L1: the crew chief's new contact shadow draws over the survivors.** `apps/client/src/render/CrewView.ts:31`: the shadow is at `"pickup"` 11.75, above survivors (10) and teammates in the dark (11.74). A boarding survivor at the door gets a 35 % black ellipse over their body, against Q9's "shadows under the people". Put it at `PAD_DEPTH`/`ABOVE_DARK.pad`, like the heli shadow.
- **L2: in a blackout the pad ring and heli shadow draw over the boss.** `apps/client/src/render/darkness/aboveDark.ts:29`: `pad` 11.735 is above the Behemoth's above-dark body (`telegraph + 0.002` = 11.732) and its telegraphs. This only shows if the boss is alive at an evac in the dark (endless). Check whether the slot should sit under `boss`.
- **L3: the beam cone ignores the Rain setting.** `apps/client/src/scenes/GameScene.ts:1303`: `wet` reads only `nightAt(stage).rain > 0` and ash, not `rainK()` (Story 10.1), so a player with Rain off still sees the "beam in the rain". `nightAt(stage).rain` is also 0.5 at stages 1–2 (`palette.ts:64-65`), so AC 11's "stages ≥ 3" is not what the code tests; that doesn't matter in play, since the heli comes in the last wave. `COLLAPSE_ASH = 2` is a local copy; use `COLLAPSE_STYLES.indexOf("ash")` from shared. The line runs every frame even with the heli gone, and from the fog stage `collapseStyleAt` → `lookPick` builds a template string per call (§5; `ambience.update` already does the same per frame, so this is a minor addition).
- **L4: the fallback look's soot changes shape when a fire goes out.** `apps/client/src/render/city/drawCity.ts:1065`: burnt-out cars get the car-shaped soot even when `cs.carSoot` is false (code FX atlas), while the same car burning got the round scorch (`:1063`). Gate it on `cs.carSoot`, or draw the round scorch when it is false.
- **L5: the take's sign bands ignore a power-out before stage 5.** `downtownTake.ts:1327` uses `lit = stage < 5` (page parity), with no `powerOut` in the base key. During a power failure before stage 5 the lamp pools and flicker glows go dark, but the baked sign strips stay lit. Check whether a power-out can happen before stage 5 on Downtown; if it can, add `powerOut` to the base key.
- **L6: the Q3 flicker glows also show in fallback runs** (`CityView.ts:203-214`, `:298`), at the take's broken-bay x positions over today's fronts. AC 7 ("keep today's light and flicker") may intend this; confirm it is wanted for both looks. They are only built for Downtown's front names, so other maps are unaffected.
- **L7: test gaps.** No test covers the Q3 visibility window (break stage ≤ stage < 4, power on), the Q9 depths or `HeliView.setAboveDark` (`HeliView.test.ts` untouched), or B12's start order after a Boot shutdown (M1's regression test).

**Nit**

- `heliPose.ts:184`: the pool alpha jumps ×1.25 when r crosses 2.5 m, mid-ease. This is the page's own (`docs/art/9-2/src/heli.ts:749`). Interpolate with `k` if anyone touches it.
- `HeliView.ts:46`, `:201`: the comment says the bank slides the shadow "to the outside of the turn"; the math slides it to the inside (`(-sin yaw, cos yaw)` is the right-hand side on a y-down screen, and bank > 0 in a right turn). This is a faithful port of the page (`heli.ts:804-805`), so the comment and the page note are wrong, not the port.
- Stale comments:
  - `HeliView.ts:42` says "the page's 0.16 m" near width, but the cone uses `CONE_NEAR` 0.15 × the far width (`heliArt.ts:51`, ~0.5 m at r 3.2).
  - `crewArt.ts:54` still says "amber reflective tape".
  - `heliArt.ts:342` has a loose doc comment.
  - `MolotovView.ts:15` still says the car smoke is at 4.36.
- `cityMaterials.ts` tile seams (forecourt `pfbm` period 4.8, sidewalk broom `u * 0.25`, warehouse streak `v * 0.6`) come straight from the approved `mat.ts`. They are not port bugs; the designer can judge them on the stills.
- AC 13: some visual numbers are named constants in the views (`HeliView.ts:34-43`, `CrewView.ts:9-11`, `heliArt.ts:47,51`, the `7`/`131` hash multipliers at `CityView.ts:376`) rather than in `cityLook.ts`/`heliPose.ts`. Harmless.
- B7 (the heli shadow has a fixed blur where the page's grows with height, plus a tail stabiliser the page's shadow outline lacks) is a builder decision visible to the designer. Mention it at the pick.
- `burntCarsOf` (`cityLook.ts:17`) uses `1 << i` (aliases from slot 32; Downtown has 6, the same limit as shared) and `fires.includes(f)` by identity. That holds because `applyDecayStage` derives `fires` from `fireSlots`, and `hasBurned` covers it anyway.

### E8-A3: claims checked (diff citation or probe)

| Claim | Check |
| --- | --- |
| Port `mat.ts` → `cityMaterials.ts`, `takeA.ts` → `downtownTake.ts`, only page-only parts dropped | Acceptance Auditor diffed them file to file: same draw order and seeds. Undeclared small changes: skid start cover from `S.map.cover` (`:1452`), ash over the whole map (`:1833`), soot loop moved to `drawOverlay` (L4). Entry `drawDowntownTake(...)` became the `downtownBase`/`downtownOverlay` painters (equivalent). |
| `npm run art:city` → webp + JSON + drift test | **Probe:** reran `npm run art:city`; the webp and JSON are byte-identical (no git diff), 1930 × 642, 787 924 B. `tools/checks/cityMaterialsAtlas.test.ts` green. |
| Code fallback; look fixed for the whole run (B1) | `CityView.ts:160` `readonly materials` set once in the constructor; **probe:** a blocked image gives `take:false`, and every later stage bakes today's look (10 stage changes). |
| B12: after Boot's first batch; characters' bake not delayed | `BootScene.ts:54`. Works when Boot lives long enough; **lost when Boot shuts down first (M1, reproduced)**. Slow 4G: see Budgets. |
| Q1 burnt cars stay burnt at 4–5 | `drawCity.ts:801,844` (`hasBurned`), `cityLook.ts burntCarsOf`; raster test; **seen** in the stage-4 still (burnt black frame in the lot, no headlights). |
| Q2 headlights off once burned | `drawCity.ts:1312,1379`; raster test. |
| Q3 flicker until 4, dynamic-light depth, pooled | `CityView.ts:203-214,298,373-378` (`glowImg` at `DYN_LIGHT_DEPTH`); no test (L7). |
| Q5 beam only in rain (not ash) | `GameScene.ts:1303`, `HeliView.ts` `cone.setVisible(l.on && this.wet)`; **seen** in the stage-5 rain stills (L3 for the setting). |
| Q7 2 s sweep | `heliPose.ts heliLight` `sin(nowS·2π·0.5)`; `heliFacing.test.ts`. |
| Q8 heading 200→180, right turn via north onto atan2(−11, flyDx) over 1.4 s, bank ≤ 12°, Stay 180° | `heliPose.ts heliFacing` (target + 2π ∈ (3π/2, 2π): increasing screen angle = clockwise = right from west); tests; **seen**: landed nose west, door south; in the fly-out still the nose points north-east, nose first. 12.2's `heliPose` untouched. |
| Q9 pad 1.42 / shadow 1.43, blackout `ABOVE_DARK.pad`, smoke 10.65/10.655 | `HeliView.ts:34-36,116-120`, `aboveDark.ts:29`, `GameScene.ts:2708` (`blackoutNow` reset after the HeliView is made at `:844`/`:899`, so the first blackout reaches it), `FireView.ts:20,33`; **seen**: smoke over the player at the stage-3 fire. L1, L2. |
| Q10 + LS-A searchlight | `heliLight`: door pool (−0.4, 2.4) rotated by yaw − π, r 1.5, ease 0.5 s; off in `extracting`; **seen**: the steady pool on the boarding area with the crew in it; no pool in the fly-out (the wedge in that still is the player's blackout flashlight). |
| HE-A: same 5 frames and sizes, shadow not baked, `addGeneratedTexture`, gallery | Auditor: `heliArt.ts` frames and `HELI_*` unchanged, + `heli_shadow_0` / `heli_cone_0`; `galleryCoversAllArt` / `noUnregisteredTextures` green in the run. |
| CR-A: white-grey tape, relight ss 2 / 34 px / 96 px, ≤ 6 ms slices | `crewArt.ts` TAPE `#c9ccc8`, `relightCharSteps(src, 96, 2, 68, seed)`; **probe:** a `relightCharSteps` step is ≤ 0.7 ms at 1×, ≤ 1.8 ms at 4× (2053 steps, 11–19 ms per picture at 1×), so a 4 ms slice overruns by at most one step: within 6 ms. |
| No shared / net / balance / collision / cover / spawn / digest change | `git diff --stat origin/master...origin/story-9-2`: client, tools and docs only; every map/decay/digest test in the run passed. |

### Tests run (machine: 4 cores)

- `npx vitest run --changed origin/master --maxWorkers=3`: **692 files passed, 8 skipped; 6782 tests passed, 58 skipped**, 880 s, load 3–6 (it picked up nearly the whole suite: the change touches `GameScene`). One expected colyseus "Max payload size exceeded" log from a payload-limit test.
- Not run: the full `gate` (as instructed).

### Budgets re-measured (Playwright Chromium, SwiftShader, 844 × 390 DPR 2)

- **`?stress=150`, release builds of master (0143c38 worktree) and the branch, 2 rounds, 8 s warm-up + 12 s count** (`tools/perf/fxCompare.cjs`, `fps.cjs`; load 0.6–1.9):

  | scene | CPU | master FPS (rounds) | branch FPS (rounds) | Δ mean | p95 master / branch (ms) |
  | --- | --- | --- | --- | --- | --- |
  | stage 3 rain | 1× | 16.4 / 13.9 | 15.2 / 13.4 | −0.8 | 75 / 92 |
  | stage 3 rain | 4× | 9.9 / 9.2 | 9.2 / 8.1 | −1.0 | 133 / 142 |
  | stage 5 blackout (wave9) | 1× | 10.2 / 10.3 | 8.8 / 10.6 | −0.6 | 125 / 133 |
  | stage 5 blackout (wave9) | 4× | 6.3 / 6.5 | 7.2 / 7.1 | +0.75 | 200 / 167 |

  - FPS is within 2 everywhere.
  - p95 is quantized to the rAF clock (16.7 ms buckets at these rates). The stage-3 1× +17 ms is one bucket, which this box's round-to-round noise matches (e.g. the branch's own rounds range 117–150 at wave9 1×). "+1 ms p95" is not measurable here, as the builder noted.
  - The per-frame work is unchanged by the take (a static texture); new per-frame work is ≤ 5 flicker glows and the heli sprites.
  - A probe confirmed the branch's stress runs draw the take (no fallback log).
- **Stage bake:** see M3.
- **Atlas sizes:** `cityMaterials.webp` 787 924 B, 1930 × 642 (≤ 2 MB, ≤ 2048²); `atlas_heli` and `atlas_crew` per the auditor's frame check (≤ 2048²).
- **Slow 4G** (`tools/perf/load.cjs --profiles slow4g --cpu 1 --runs 1`, release builds, load 1.1–1.7):

  | build | first visit → playable | return visit → playable | `?solo` → run | `?solo` → characters baked | `?solo` bytes |
  | --- | --- | --- | --- | --- | --- |
  | master | 7445 ms | 1560 ms | 10210 ms | 33048 ms | 1.54 MB |
  | branch | 7641 ms | 1561 ms | 10560 ms | 33397 ms | 1.56 MB |

  - Page-load-to-title +0.2 s, within the +1 s budget.
  - The characters' bake is not delayed (+0.35 s).
  - The `?solo` bytes are only +18 KB, so **the 788 KB materials image was never fetched during that run**. That is M1 on Slow 4G, with the builder's own tool: the run's Boot shuts down before its first batch completes, so B12's start never fires.

### Browser checks (dev build on my own port, stopped by PID)

- Stills at 844 × 390 DPR 2 for stages 1–5, the landed heli, the fly-out turn, the 0.6× zoom-out, 568 × 320 and 1280 × 720, all drawing the take:
  - stage 1: weeds, worn markings;
  - stage 3: two FI-R car fires with smoke over the player;
  - stage 4: burnt car in the lot stays burnt, no headlights;
  - stage 5: blackout with flashlights;
  - heli: nose west, door south, pad ring under the player and crew, steady pool on the boarding area, crew chief with grey tape, cone in the rain, nose-first north-east fly-out with the pool off.
- Not verified:
  - no phone, GPU, iOS Safari or real lost-context test (M2 is from code);
  - the 2 s sweep and the bank were read from code and tests, not watched in motion;
  - the stills compared against the page only by eye;
  - I did not rerun the builder's page-vs-bake pixel diff.

### Review fixes (builder, on c5bf892 → story-9-2)

| Finding | Commit | Fix | Check |
| --- | --- | --- | --- |
| M1 | 7f5f31c | the materials download is a plain `Image` from a page timer (B12), settle timeout; street props get a settle timer (no stuck "loading" after a Boot shutdown, late image dropped) | `cityMaterialsAtlas.test.ts` (start after the first batch, max wait, timeout/error), `bootStreetProps.test.ts` (not on Boot's loader; street-props settle timer); Slow 4G `?solo` resource timeline: the image fetched 27→38 s in the run; `load.cjs` median of 3: characters baked 33.0 s vs master 32.8 s, first visit → playable 7.45 vs 7.38 s |
| M2 | 5a17aa6 | patterns made fresh at every base bake; `resetTakeCache` on lost context and destroy (frees the last canvas) | raster test: a recut tile's new pixels show in the next bake (fails without the fix) |
| M3 | ce81612, 1de9be0 | sliced stage bake (B13) | `slicedBake.test.ts` (order, budget, no swap before the last step, replaced/cancelled jobs); browser (`docs/art/9-2/game/sliceBake.cjs`, load 1.1–2.6): at 1× slices median 2.5–3.3 ms, p90 3.7–6.8 ms, 0–5 of ~30 per change over 6 ms (max 5.5–13 ms); the swap frame (overlay + light) 46–119 ms at 1×, 221–717 ms at 4× (master's stage change is the same work); the whole switch 1.3–2.2 s (1×, headless ~30 fps), 4–8.6 s (4×, ~10 fps); the stage-4 dust burst (2 s from the change frame) plays in light frames, the swap lands near its end at 1× and after it at 4×; sliced = one-shot pixels |
| L1+L2 | 998b662 | crew shadow at the ground shadow depth (1.43 / `ABOVE_DARK.pad`+); `ABOVE_DARK.pad` 11.703 (lowest above-dark slot: under eyes, boss, telegraphs, survivors) | `heliLayers.test.ts` |
| L3 | 9fdbc9c | beam cone: rain level > 0 (drizzle from stage 1, heavy from 3) and not CO3, and the Rain setting on (`rainK`); shared `COLLAPSE_STYLES` index; worked out once per stage, only while the heli is out | tsc / lint; seen in the heli stills |
| L4 | 623cc3b | a burnt-out car keeps its burning soot shape (round scorch unless `cs.carSoot`); `CityScene.burnt` carries the fire records | raster test |
| L5 | faad98f | the take's sign bands dark in a power-out (`powerOut` in the base key) | raster test (key) |
| L6+L7 | 3b68204 | Q3 flicker only with the approved look (Q3 in the decisions doc says nothing of the fallback); `shopFlickerOn` | `cityLook.test.ts` (window, power, look; break stages) |
| Nits | b4d0208 | comments: the heli shadow slides to the inside of the turn (the page's math), the cone's near end, white-grey tape, a loose doc comment. MolotovView's smoke-depth comment left as is: the file is in three FX atlases' source hash | — |
| M1 follow-up | 5a7dc9d | `npm run art:fx`: fire, matter, molotov JSON source hashes (they hash `streetPropsAtlas.ts`); images byte-identical | `fxAtlases.test.ts` |

Left as the review said: the tile seams from the approved `mat.ts`, the visual constants in the views, the pool alpha step at r 2.5 m (the page's own).

### Re-review 1 (narrow, fix commits only)

**Reviewer:** fresh re-review session, 2026-12-05. **Tree:** `rereview-9-2` = `story-9-2` 5d9bc22 merged with origin/master 036c577 (Stories 9.3, 9.4). One conflict: the FX atlas source hashes in `fire`/`matter`/`molotov.json`, re-stamped with `npm run art:fx -- fire matter molotov` (images byte-identical, `imageSha` unchanged). **Scope:** 7f5f31c, 5a7dc9d (M1); 5a17aa6 (M2); ce81612, 1de9be0 (M3); 998b662 (L1+L2); 9fdbc9c (L3); 623cc3b (L4); faad98f (L5); 3b68204 (L6+L7); b4d0208 (nits); 328d5c8 (docs). No full gate run (as instructed).

**Verdict: CHANGES.** One medium created by the M3 fix (R1-M1) and one low created by the L3 fix (R1-L1). Everything else held.

#### Findings

**Medium**

- **R1-M1: during a sliced stage bake, the new stage's walls and cover are solid but not drawn, for 2–12 s.** `apps/client/src/render/city/CityView.ts:16` (`SLICE_BUDGET_MS = 2`) and `:441`.
  - The job has a fixed time per frame, so its length grows as the frame rate drops.
  - Measured (dev build, 844 × 390 DPR 2, load 1.2–1.6):
    - 1×: the switch takes 1.9–2.4 s (28–37 frames).
    - 4×: it takes 5.7–6.4 s at stages 2–4, and 12.3 s at stage 5 (151 frames).
  - `applyDecayStage` changes collision in the change frame: walls 11→16 at stage 4 (rubble piles and alleys), cover 11→13 at stage 2. The rubble boxes and moved cars are drawn only by the overlay, which waits for the swap.
  - **Seen**: at 4×, 600 ms after the stage-4 change, `rubble_pile_1` (10–12, 12–13.5 m) is missing from the screen while it already blocks. After the swap (~5 s later; the build timer went 22 → 17 s) the piles show.
  - On master the same work is one long frame, so there was no mismatch.
  - What the player sees: at a build start they bump into invisible rubble and cars. It can also make barricade placement fail on ground that looks free, for up to half of a slow phone's build timer.
  - Fix options (pick one, small):
    - (a) Make the job's length frame-bound, not time-bound: budget = max(2 ms, the time left ÷ the frames left), so it ends in ≤ ~10 frames. That is ≈ 6–10 ms slices at 1×; at 4× the slices grow, but the switch stays under ~1 s.
    - (b) Draw the new overlay's collision pieces (rubble boxes, moved cover) at once on the old base. This is costlier: the overlay is the swap's expensive part.
  - (a) is ~5 lines plus a `slicedBake.test.ts` case. Its trade-off (longer slices vs. a shorter mismatch) is the main session's call.

**Low**

- **R1-L1: the beam-in-the-rain answer is cached per stage, but the collapse style changes per wave in endless.** `apps/client/src/scenes/GameScene.ts:2770` (`heliWet`).
  - `collapseStyleAt` rotates the style every endless wave while the stage stays 5 (`packages/shared/src/decay/collapse.ts:99-102`, 4 styles).
  - The evac comes back every 5 waves (`waves.json evac.everyWaves`), so wave 15's helicopter reuses wave 10's answer. That gives a beam in CO3's ash, or no beam in the rain, where the pre-fix per-frame line was right.
  - Fix: key the cache on the stage **and** `world.waves.number` (or on `collapseStyleAt`'s inputs). One line.

**Nit**

- `GameScene.ts:2758-2779`: `heliWetStage` / `heliRainsAtStage` / `heliWet` were inserted between `updateDarkness`'s doc comment ("…is known: the stamp plan, the darkness…") and `updateDarkness`. That doc now sits on `heliWetStage`. Move the three members above that comment.

#### What held (probes)

| Fix | Claim | Check |
| --- | --- | --- |
| M1 | the download is a plain `Image` from a page timer, outliving Boot; street props get a settle timer | Diff: `cityMaterialsAtlas.ts` `scheduleCityMaterials` (`env.setTimeout`), `BootScene.ts` `firstBatchSettled`, `streetPropsAtlas.ts` `STREET_PROPS_SETTLE_MS` (late `addtexture` after a fail → texture removed). A late `onload`/`onerror` after a fail is ignored (`image === img` / `state` guards); `src = ""` on timeout. NR-2: the URL is Vite's `?url` import (no `location.origin`, base-relative, same origin, so the tile canvases are not tainted). **Probes (dev build, request interception):** a cold `?solo` → `ready` and the take in run 1 on localhost; street props aborted → street props `failed`, materials still `ready`, run 1 draws the take; materials aborted → one warning, `failed`, both runs today's look, a run-2 stage change bakes at once (no slicer); materials held 3 s → run 1 today's look, run 2 the take. Offline mid-load: Playwright's route kept serving after `setOffline`, so not a real offline test (the error path is the abort case). |
| M1 Slow 4G | the image is fetched during the run; the characters' bake is not delayed | **Release build**, `loadTimeline.cjs` (Slow 4G, 1×, load 1.1–1.6): `cityMaterials.webp` 27.3 → 37.7 s (the 25 s cap fired; fire/matter/molotov retries still loading until 31–36 s). A/B on the same tree with `scheduleCityMaterials` disabled: characters baked 39.3 / 40.3 s with vs 39.7 / 39.2 s without, so no delay. The absolute ~39 s (the builder had 33 s) is the merged tree with 9.3/9.4 and this box, not this story; I didn't measure master. |
| M2 | patterns fresh at every base bake; `resetTakeCache` on invalidate and destroy | Diff: `downtownBaseSteps` begins with `resetTakeCache()`, `downtownOverlay` calls `setState` itself (so `S = undefined` after a destroy or loss can't reach the overlay), `pat()` re-keys on the context. A loss mid-job: below. |
| M3 | ~100–125 steps, 2 ms + one step, back buffer, old tile until the last step, swap | Steps 103–125 (measured). **Probes (dev, 1×):** sliced vs one-shot pixels differ on ≤ 58 of 7.5 M bytes, by ≤ 2/255 (stage 2, a replaced job 3→4, after sleep/wake, after a loss, after a restart). A stage change mid-job replaces it (`backDirty` resets the context). `loop.sleep()` mid-job: no steps while asleep (10 → 10), finishes after `wake()`. `invalidateBake()` mid-job: cancelled, one full bake, next sliced change clean. A real `WEBGL_lose_context` lose/restore mid-job: no error, the next pixels exact. A scene restart mid-job: the old slicer cancelled, the new run clean. Fallback look: no back buffer, one-shot bake (matAbort run). No page errors in any run. |
| M3 hitch | judge the swap frame | See below. |
| L1+L2 | crew shadow at 1.43 / `ABOVE_DARK.pad + 0.0005`; `pad` 11.703 | Diff and grep of every above-dark depth: pad 11.703 and shadows 11.7035 are under sparkle 11.705, hazard 11.707, eyes 11.71, boss 11.72, telegraphs 11.73–11.732 (`BossView.ts:307`, `bossWarnFx.ts:167-169`), survivors 11.739–11.741 (`PlayerView.ts:44-46`), 9.3's layers on `body.depth` + 0.0005 steps (still ≈ 11.74), pickup 11.75, status 11.767. `crewView` is made (`GameScene.ts:903`) before `blackoutNow = false` (`:952`), so a crew made in a blackout gets the hook. **Seen**: the landed-heli still, crew shadow under the chief. `heliLayers.test.ts` green. |
| L3 | rain level, `rainK`, shared CO3 index, per stage, only while the heli is out | Diff matches; R1-L1 for endless. |
| L4 | burnt-out car keeps its burning soot shape | Diff `drawCity.ts:1064-1066`; `fires.includes(f)` holds by identity (`applyDecayStage.ts:54` pushes the `fireSlots` record). |
| L5 | `powerOut` in the base key, bands dark | Diff matches. Today a no-op: `powerOutFromStage` is 5 (`decay.json:42`), where the bands are already dark; it is future-proof. |
| L6+L7 | Q3 flicker only with the approved look | `shopFlickerOn` + `cityLook.test.ts`. |
| Nits / docs | as the table says | `MolotovView.ts` changed in b4d0208 and restored in 5a7dc9d (net no change), as the table says. |

#### M3: where the swap frame goes, and the cheapest further cut

- Measured on the swap's own pieces, re-run at the final stage (dev build, SwiftShader, one 2016 × 1344 tile, median of 3, load 1.5–1.8):

  | | 1× stage 3 | 1× stage 4 | 4× stage 3 | 4× stage 4 |
  | --- | --- | --- | --- | --- |
  | light + glow canvases | 2 | 2 | 12 | 8 |
  | overlay JS (`drawOverlay` + take overlay) | 1 | 32 | 7 | 141 |
  | composite raster (base copy, overlay, ×light, +glow; forced by a 1-px read) | 29 | 74 | 174 | 261 |
  | texture upload (`tex.refresh` + 2 frames − 2 plain frames) | ~28 | ~31 | ~61 | ~84 |

  - `showStage` in the real swap frame: 67–112 ms at 1×, 273–676 ms at 4×. Slices: median 2.7–3.5 ms at 1× (p90 5.3–7.7, max 6.9–21.1); at 4×, median 3.6–6.0 (p90 16–19, max 26–54).
- **My call:** the swap frame is the same work master does at every stage change (overlay + light + upload), so it is not a regression. It is acceptable at 1×. At 4× it is a 0.3–0.7 s hitch, as on master.
- **The cheapest further cut:** the GPU texture changes only on `tex.refresh()`. The composite into `t.canvas` (base copy, overlay, multiply, glow) can therefore become more sliced steps, each flushed, with the old texture still on screen. The swap frame is then the upload alone (~30 ms at 1×, ~60–85 ms at 4× here).
  - About 20–30 lines (bakeTiles' composite as steps + the refresh in its own frame).
  - Not required for this story. Do it together with R1-M1 if the main session wants the 4× hitch gone.

#### Tests and checks run (4 cores)

- `npx vitest run` on `cityLook`, `cityMaterialsAtlas`, `downtownTake.raster`, `slicedBake`, `heliLayers`, `bootStreetProps`, `fxAtlases`, `noUnregisteredTextures`, `tools/checks/cityMaterialsAtlas`: **9 files, 45 tests passed**.
- `npm run typecheck` on the merged tree: green.
- Browser (Playwright Chromium, dev server on my own port 5399 with `/api` proxied to a dead port, stopped by PID; release builds served by `serveDist.cjs`):
  - stills of stage 2–5 and the landed heli, all drawing the take;
  - the stage-change and edge-case probes above.
- Probe scripts are not committed (scratchpad).

#### Not verified

- No phone, GPU or iOS Safari.
- Swap/slice numbers are SwiftShader in a dev build; I did not re-measure the slice timings on a release build (the stage-change probe needs the dev build's module imports).
- Real offline mid-download (see M1).
- Master's absolute Slow 4G numbers on this box.
- Motion (sweep, bank) not watched.

### Re-review 1 fixes (builder, round 2 narrow)

| Finding | Commit | Fix | Check |
| --- | --- | --- | --- |
| R1-M1 + the composite cut | 86a0622 | Plan A (main session's preferred): in the change frame the old base is composited with the NEW stage's overlay (cars, rubble, cover, police lines), light and dynamic parts and uploaded — master's stage-change work — so every new collider is drawn the frame it becomes solid. The new ground then bakes in 2 ms slices into the back buffer, the composite onto the texture canvas is sliced too (`bakeTiles › compositeSteps`; one step under Phaser's canvas renderer, which would draw a half composite), and the upload runs alone in the next frame. | raster test: the change-frame picture draws every new collider (stages 1→2 … 4→5); `sliceBake.cjs` (dev, load 0.9–1.3): change frame 53–92 ms at 1× / 396–485 ms at 4× (= master's stage change), new solids on screen with it; ground slices median 2.9–3.4 ms at 1× (p90 5.3–10.5, max 11–55: the composite's overlay step), 3.3–7.6 at 4× (max 47–311); the upload frame alone 14–17 ms at 1×, 68–81 ms at 4× (one 457 ms outlier at stage 5); the ground switch 1.8–2.6 s at 1×, 6.6–11 s at 4× (cosmetic only now); sliced = one-shot pixels (stages 2–5: node raster diff 0; Chromium ≤ 58 of 7.5 M bytes, ≤ 2/255) |
| R1-L1 + nit | d5fc0fd | `HeliWet` (keyed on stage × wave: endless rotates the Collapse style per wave), no closure per frame; the members moved above `updateDarkness`'s doc comment | `heliWet.test.ts` (waves 10 / 11 / 15 at stage 5, Rain off, reset) |

The deadline-bound option (B) was tried first and dropped: at 4× the base + composite work (~1 s) cannot fit in 0.5 s, so it made one 0.5–0.85 s frame (longer than master's) and still showed the solids 0.8–1.5 s late; A shows them in the change frame with no frame longer than master's.

### Re-review 2 (narrow, last round under the cap)

**Reviewer:** the re-review 1 session, 2026-12-05. **Tree:** `rereview-9-2` = re-review 1 + `story-9-2` cc771a2 + origin/master 713255d. The only conflict was this file: both the builder's fix table and my re-review 1 kept. **Scope:** 86a0622 (R1-M1 + the composite cut), d5fc0fd (R1-L1 + nit), d7fbc5c (docs).

**Verdict: APPROVE.** R1-M1 and R1-L1 are fixed. Two lows are left, neither a merge blocker; both are small enough for the main session's own check or for `deferred-work.md`.

#### Findings

**Low**

- **R2-L1: at 4× the sliced stage change now costs more in total than master's, though no single frame is much longer.**
  - The new overlay is drawn twice: once in the change frame (correct: the solids show), then again in the composite's one overlay step (`bakeTiles.ts compositeSteps`, the step after `drawImage(base)`).
  - Measured (dev build, 844 × 390 DPR 2; frame times from rAF, quantised to the headless frame clock):

    | | change frame | frames longer than ~1.8× typical afterwards | extra time after the change frame | new solids visible |
    | --- | --- | --- | --- | --- |
    | take, sliced, 1× (load 0.6–0.8) | 117–250 ms | 0–1 (100–133 ms) | 68–817 ms over 2–3 s | in the change frame |
    | take, sliced, 4× (load 1.2–1.4) | 417–967 ms | 3–6 (150–700 ms) | 0.9–1.55 s over 6–9 s | in the change frame |
    | master path (fallback look, same build), 1× (load 1.5) | 117–183 ms | 0 | 0–100 ms | — |
    | master path, 4× (load 1.7–2.8) | 367–750 ms | 0–1 (150 ms) | 34–134 ms | — |

    - The longest slice is the composite's overlay step: 11–83 ms at 1×, 49–374 ms at 4×.
    - The upload frame alone: 12–16 ms at 1×, 65–105 ms at 4×. I did not see the builder's 457 ms upload outlier.
    - The master path draws today's lighter look, so its change frame is a slight underestimate of a one-shot take bake.
  - At 1× this is fine (at most one extra ~0.1 s frame, at a build start with no zombies). At 4× a slow phone gets the change-frame hitch plus a few 0.2–0.7 s frames during the next 6–9 s of the build phase.
  - **Cheapest cut (~15–25 lines):**
    - In the change frame, draw the new overlay into a transparent overlay layer canvas (+10.8 MB, allocated with the back buffer).
    - Composite that layer onto the tile, and have `compositeSteps` `drawImage` the same layer instead of running the overlay again.
    - This removes the second overlay draw and its raster: the 49–374 ms step becomes a ~10–30 ms `drawImage`.
    - Pixels stay equal within rounding: source-over is associative. `drawOverlay` and the take's overlay set no other composite op; only `drawLightmap`/`drawGlow` do (`drawCity.ts:1294-1350`).
  - Not needed before merge, in my view. Either do it now (the main session can check it: the diff plus the sliced = one-shot probe), or log it in `deferred-work.md` with an owner (Epic 13's slow-phone pass).
- **R2-L2: an intermittent sliced ≠ one-shot pixel difference under Phaser's canvas renderer only. No deterministic repro yet (E8-A1: not "flaky" until there is one).**
  - Setup: Chromium with `--disable-webgl --disable-3d-apis` (`renderType` 1; the composite runs in one step there, as built).
  - Probe: the first sliced change of a run (stage 1→2) left `t.canvas` differing from a forced one-shot bake.
    - It happened in 5 of 9 probe runs: about 50 k bytes, mean 0.08, max 147/255.
    - It was always in the same box, x 2.4–45.5 m by y 9.9–22.1 m (the main street band).
    - After my `invalidateBake()` probe sequence (with a sleep/wake and an artificial 5→4→5) it happened every time, with 166–316 k bytes over the whole map.
  - It did not happen:
    - under WebGL (6 runs, ≤ 57 bytes ≤ 2/255);
    - in a standalone script doing the same stage change (0 of 4);
    - in a forward 2→3→4 → invalidate → 5 sequence or the 5→4→5 one (3 runs each, both renderers: 0 bytes).
  - One-shot vs one-shot is always identical, and nothing in the bake reads the clock (`lampOutAt` is not used by the bake).
  - Cosmetic, and the canvas fallback is rare (no-WebGL devices), so low. It needs a repro before anyone calls it flaky: log it in `deferred-work.md`. My probe is `edge2.cjs` (canvas arg); it is not committed, but its steps are above.

**Note (cosmetic, by design):** the old base stays under the new overlay until the ground lands (2–3 s at 1×, 6–9 s at 4×). The cars move at once, but their Panic skid marks, the caved roofs and the breaches arrive with the ground, and the skids point at the old car spots until then. Nothing that stopped being solid stays drawn: see below.

#### Checks (E8-A3: claims vs the diff)

| Claim | Check |
| --- | --- |
| Change frame = the old base + the new overlay, light, dynamic parts, upload | `CityView.ts startSlicedBake`: `drawLights(cs)`, `compositeSteps` run to the end per tile, `finishStage` (`tex.refresh`, blinkers, flicker, police lines, fires), `shownKey = key`, then the job. `showStage` = `drawLights` + `bakeTiles` + `finishStage` (same work as before the refactor). |
| Every new collider visible from its first solid frame | **Collider diff per stage on 4 seeds:** every added collider is a car moved into the road, a police barrier/line, sandbags, `dumpster_alley_3`, rubble alleys/piles. All are drawn by the overlay; none is a take-base building (`HEIGHT` names: shops, apartments, kiosk, diner, offices, warehouse, pumps, bus, parking wall), and none is in `map.stages` (which the take moves into the base). **Seen at 4×** (stills before / 2 frames after the change / done, camera on the west half): 1→2 the cars in the road and the lot's police line are on screen in the change frame; 3→4 `rubble_pile_1` is on screen in the change frame. **Seen at 1× under the canvas renderer:** the same. The builder's raster test checks the same thing per collider box (> 25 % of its pixels change). |
| Reverse case: nothing gone but still drawn | Removed colliders (the cars that move, `parked_car_3`, `dumpster_alley_3` at stage 4) are all overlay-drawn, so they vanish in the change frame. The old base only keeps ground marks (skids, soot, as in the note), never a car or wall picture. Not a gameplay problem. |
| Ground and composite sliced; one composite step under the canvas renderer; upload in its own frame | `stageSteps` (back buffer → swap → `drawLights` → `compositeSteps` yielded per op, whole under `Phaser.CANVAS`); `uploadKey` set when the job ends, refreshed first thing the next `update`, and only if `uploadKey === shownKey`. `invalidateBake` clears `uploadKey` / `pendingScene`. |
| Sliced = one-shot pixels | WebGL: ≤ 57 of 7.5 M bytes, ≤ 2/255. Covered: stage 2, a job replaced mid-way (3 → 4), after sleep/wake, after `invalidateBake` mid-job, after a real `WEBGL_lose_context` lose/restore (0 bytes), after a scene restart mid-job. Canvas renderer: R2-L2. |
| `HeliWet` keyed on stage × wave, reset per run, no closure per frame | `heliWet.ts` (key `stage × 100 000 + wave`), `GameScene.ts` module-level `heliRainLevel` / `isAshFall`, `heliRain.reset()` in `create`. **Probe on a real Downtown world at stage 5** (seed 11): waves 10 ash → no beam, 11 flood → beam, 14 ash → no beam, 15 flood → beam; Rain off → never. `heliWet.test.ts` green. The nit: the members now sit above `updateDarkness`'s doc comment. |

#### Tests and checks run (4 cores)

- `npx vitest run` on `heliWet`, `slicedBake`, `downtownTake.raster`, `bakeTiles`, `cityLook`, `heliLayers`, `noUnregisteredTextures`: **7 files, 26 tests passed**.
- `npm run typecheck` on the merged tree: green.
- Browser: Playwright Chromium, dev server on my own port 5399 with `/api` proxied to a dead port, stopped by PID; WebGL and canvas renderers; probe scripts in my scratchpad, not committed.

#### Not verified

- No phone, GPU or iOS.
- Timings are SwiftShader in a dev build, not a release build.
- R2-L2's cause.
- Online (two-client) stage changes.

#### Re-review 2 fixes (builder; checked by the main session under the cap)

| Finding | Commit | Fix | Proof |
| --- | --- | --- | --- |
| R2-L1 | 47f99f3 | The change frame draws the new overlay once into a transparent overlay layer per tile (`Layer.over`, allocated at run start with the back buffer, registered for lost-context repaint, freed on destroy) and composites from it; `compositeSteps(…, fromLayer)` lays the same layer in the sliced composite instead of drawing the overlay again. `bakeTiles` uses the layer on the take too, so one-shot and sliced composite the same way. | raster test: the overlay laid from its layer = drawn on the tile (stages 2–5, mean < 0.1, < 0.1 % pixels off by > 3); `sliceCheck.cjs` (WebGL + canvas renderer): sliced vs one-shot ≤ 58 of 7.5 M bytes, ≤ 2/255 (the same before the fix: per-step rasterization of the base); `sliceBake.cjs` before/after, 2 rounds × stages 2–5: longest slice 1× 11–98 → 11–20 ms, 4× 49–400 → 49–67 ms; extra time per change 1× 705 → 528 ms mean, 4× 2.11 → 1.60 s mean; upload frame unchanged except 543 / 744 ms at 4× stage 4 after the fix (longest frame of that change no worse). Details: `docs/perf/epic-9-downtown.md`. |
| R2-L2 | — | Logged by the main session in `deferred-work.md`. | — |


### Main-session check after re-review 2 (re-review cap), 2026-12-05

- R2-L1 `47f99f3`: diff read. The overlay is drawn once into a per-tile transparent layer (`Layer.over`, allocated at run start, registered, freed on destroy); `compositeSteps(..., fromLayer)` lays the layer instead of re-drawing the overlay; one-shot (`bakeTiles`) uses the same path on the take. `npx vitest run` on the city bake tests at f0cca31 (Node 22): 3 files / 19 tests passed, incl. the new layer = direct-draw raster test (stages 2–5).
- Builder's proof (7ed4f32, f0cca31): Chromium sliced vs one-shot ≤ 58 of 7.5 M bytes, ≤ 2/255, unchanged by the fix (pre-existing per-step rasterization; accepted, invisible). Timings: longest slice 1× 11–98 → 11–20 ms, 4× 49–400 → 49–67 ms; extra time per change 1× 705 → 528 ms, 4× 2.11 → 1.60 s; change frame unchanged. One open item, logged in deferred-work: at 4× stage 4 the upload frame was 543/744 ms after the fix (63/71 before).
- R2-L2 logged in deferred-work (canvas renderer only, no repro).
- PR #71 CI `gate` green on f0cca31 (master incl. 9.5 and 9.10a merged). Merged with a merge commit as e4f7b11.
