# Story 9.2: Downtown in five decay states, plus the helicopter and crew (X9)

Status: review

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
- **B7 Two new frames in `atlas_heli`:** `heli_shadow_0` (the ground shadow is its own sprite, Q9; pre-blurred with `shadowBlur`, no canvas filter: iOS Safari lacks `ctx.filter`) and `heli_cone_0` (the beam in the rain, Q5). The 5 original frames keep their names and sizes. The page's shadow blur grows with height; the game's is fixed (its offset and alpha follow the height as on the page).
- **B8 The page's rain streaks inside the beam are not drawn** (the game's `RainView` already rains there); the cone itself is drawn.
- **B9 The beam cone shows only while it rains** (`nightAt(stage).rain > 0`, not in CO3 ash): GameScene sets `heliView.wet`.
- **B10 The take's base is keyed per stage** (`downtownBaseKey`: stage, Ruins look, Collapse style, burnt cars, walls, cover): the take's ground changes every stage, so a stage change redraws the whole tile (see the perf numbers); the Light glow setting still re-bakes only the overlay.
- **B12 The materials download starts after Boot's first batch settles** (street props + FX atlases: `this.load.once("complete")`), or at once on a later Boot. Measured on Slow 4G (`?solo`, 1×): with it in the first batch the characters' bake worker waited for a free connection until its timeout and fell back to the main thread (bake done 55 s vs master 33 s); now 33.7 s. On Fast 4G the image is in about 6.5 s after the page opens (a run started earlier draws today's Downtown, B1).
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
