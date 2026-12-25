---
baseline_commit: e3ddd97
---

# Story 16.5: Darkness and effects in every view

Status: review

Read first: `epics.md` › Epic 16, `16-4-dynamic-diagonal-split.md` (above all "Notes for the merge"), `docs/art/tv-mode/spike/report.md`, `docs/perf/epic-10-memory-battery.md`. The designer tests only at the end (16.9).

## Story

As a player, I want the night, fog and rain to be right in every view, so that a split never shows too much or too little.

## Acceptance criteria

1. **Darkness:** with 2 to 4 views, at every decay stage and in a blackout, each view is as dark as a phone game standing there: same darkness, flashlights, glows, eyes in the dark and beam sparkle, for the survivors and lights in that view.
2. **What you can see:** a survivor's own light works in every view that shows them. A view never shows a dark place lit because another view, elsewhere, has a light there on the screen.
3. **Fog and vignette:** the fog ring lies round the survivors of that view. The vignette belongs to the whole screen or to each view; choose by looking, and say which.
4. **Rain and ground effects** have the same density and scale in each view as in one.
5. **Shake:** a blast or a slam shakes only the views with a survivor in its range, at today's strength for the nearest one. The "screen shake" setting is followed.
6. **Marks:** the boss marker and the arrows for events, objectives, loot and pings are per view: shown at the edge of each view that doesn't show the target, never across a dividing line, and once only if that would crowd the screen (decide, say so).
7. **The slide:** nothing flashes, pops or goes black while views split, join or turn, also at the blackout's start and end.
8. **Speed:** four views with 150 zombies at stage 5 cost at most 2.5 × one view of the same scale in this container. Quality steps down by itself on a slow TV computer and back up as today; if all steps are used and it is still too slow, the TV goes to the straight layout by itself, once per run, and says so in the ☰ menu.
9. No allocation per frame. Canvas and GPU memory have a stated limit; everything is registered (`addGeneratedTexture`) and comes back after a lost graphics context and a second run.
10. Every tuning number is in the balance JSON. A normal phone game draws exactly as before (pixel comparison at stages 1, 3, 5 and in a blackout).

## Design notes

- Today one darkness layer covers the rectangle round all views (`render/darkness/DarknessView.ts`, GPU path in `glLayer.ts`, plan in `darknessPlan.ts`). Two ways: a layer per view, or one layer the size of the screen, painted per view with that view's transform and cut. Measure both before choosing; the second keeps the fill cost near one screen.
- `render/split/`: `splitCameras.ts`, `splitMap.ts` (which view holds a point), `screenLayout.ts`.
- Files that ask the camera what is on screen: `GameScene`, `ZombieView`, `BuildingView`, `TurretView`, `BodiesView`, `ZombieDeathView`, `shriekCue`, `FxView`. With views far apart the rectangle round them is most of the map: check what is drawn for nothing.
- The ear (sound position) is Story 16.6. The TV's display is 16.6.
- **Story 16.7 runs at the same time** and owns `controller/**`, the shop, `scenes/placement.ts`, the ghosts and the build phase's messages. Keep out of those. Whoever changes balance JSON second re-pins the digest in `carCorner.test.ts` after merging master.

## Tests

- Pure tests for the plan per view: lights near a line, a light in two views, a survivor in two views, one view against today's plan (identical).
- Browser with a real server and 4 scripted phones: 1 to 4 views, slanted and straight, at stages 1, 3, 5 and in a blackout; a boss across a line; a flashlight pointing over a line; a split in the dark, frame by frame. Look at every picture.
- Frame cost as in the spike, with machine load; ratios only.

## Out of scope

Sound, the TV's display (16.6), new looks.

## Tasks / Subtasks

- [x] T1 Darkness, lights, eyes and sparkle per view, both ways measured (AC 1, 2, 9)
- [x] T2 Fog rings per view, also in a Fog wave with the lights on; vignette (AC 3)
- [x] T3 Rain, light pools, dust and the objects drawn for nothing (AC 4)
- [x] T4 Shake per view (AC 5)
- [x] T5 Marks and the boss's panels per view (AC 6)
- [x] T6 The slide (AC 7)
- [x] T7 The TV's own quality ladder, the straight layout as its last step, the menu's note (AC 8)
- [x] T8 Pure tests, browser runs, costs, phone pixels (AC 8, 9, 10)

## Dev Agent Record

### How it works

- `render/split/splitCameras.ts`: each view's camera (`ViewCamera`) calls `beforeView` in its `preRender`, before Phaser asks which objects it shows. `GameScene.paintView` then makes that view's picture: the plan of its lights, its fog, eyes, sparkle, light pools, rain, and the place of the vignette. All views share the same objects and textures, one after the other.
- **Darkness:** `DarknessView.updateView` paints one layer, the size of the screen, for each view in turn: only the part the view needs is painted and drawn. At the cap a view keeps the lights of its own survivors (`DarknessInputs.keeps`).
- **Who sees in a view:** `render/split/lookers.ts`. A view's fog and eyes are those of its own survivors, and of another view's as long as both views still look at almost the same place (`fogShareM`). Every change takes `fogFadeS` at the fastest, so a split or a join shows no step.
- **Marks:** `edgeMarks.ts` (the list and the places, no Phaser) and `EdgeMarkView.ts` (drawing). Events, objectives, loot, the Radio's crate and pings add what they point at; `EdgePlacer` finds a free place at the edge of each view that doesn't show it.
- **Quality:** `render/split/tvQuality.ts`.

### Numbers

Software drawing, so only the ratios count. `npx tsx tools/tv/tvBrowser.ts <out> 5 <layout> cost`: stage 5, blackout, 150 zombies, 1280 × 720, medians of 30 frames, nothing else running, load 2.2 (slanted) and 2.0 (straight), mostly the tool itself. × is against one view of the same 36 m scale:

| | 1 view, 36 m | 2 views | 3 views | 4 views (AC 8: ≤ 2.5) |
|---|---|---|---|---|
| Slanted | 76.0 ms | × 1.04 | × 1.40 | **× 1.16** |
| Straight | 67.2 ms | × 0.98 | × 1.12 | **× 1.31** |

The JavaScript part alone: 3.7 → 9.7 ms slanted (× 2.6), 3.7 → 8.5 ms straight (× 2.3).

**The two ways** (same scene, taking turns frame by frame, load 2.5), a layer per view against the shared layer: 1 view 1.00, 2 views 0.97, 3 views 0.97, 4 views 0.94. The shared layer was kept: 3 to 6 % is within what two runs differ by, and a layer per view would need up to four layers, or new textures in every frame of a slide.

**Memory limit** (AC 9): the darkness and fog layers together are at most 0.36 of one screen of 4 bytes per pixel, whatever the number of views: 1.3 MB at 1280 × 720 (measured in the browser), so 2.9 MB at 1920 × 1080. Plus the fog's hole, 256 × 256 (0.26 MB, and as much for its copy on the GPU). `viewEffects.test.ts` holds the sizes over frames and views.

### Decisions

- **Vignette: the whole screen.** Both were looked at. One per view darkens both sides of every line, which reads as a thick frame and hides the zombies that come over the edge; the whole screen looks like one picture.
- **Marks: per view, all of them.** With everything on at once (a boss, an event, two pieces of loot, an objective, four pings) four views hold 28 marks and 4 panels without touching. A mark that finds no room is left out. While two views part, the second mark of a target fades in. A survivor's arrow gives way to their ping. Zombie rush arrows stay once, on the nearest view.
- **The boss: one plate per view** that doesn't show it: DANGER, or the attack's own plate with its time bar instead (a phone shows both).
- A TV with one view uses the same marks, so nothing changes shape at a split.
- **A Fog wave with the lights on** (Story 14.1) also has its rings per view: the darkness layer then holds only the fog. The phone's drawn ring is unchanged. The comment in `FogView` that called this case "a dev cheat only" was out of date.
- **The blackout starts and ends in one frame**, as on a phone (Story 6.3, F1: no fade), in all views at the same frame.
- **Quality "as today"**: today's code steps down once after a check and never back up. A TV now has its own ladder in a run: down through the same steps under 30 fps over 5 s, up again after 30 s over 50 fps, twice as long after a step up that failed. Used up and still too slow: straight lines for the rest of the run. The device's own choice isn't changed. A phone keeps its one check.
- The swing of an axe shakes nothing on a TV: it belongs to one player.
- Zombies of another view's survivors are drawn faintly under this view's fog, as `ZombieView` hides only what nobody sees.

### Verified

- Browser, 4 scripted phones on a real server, every picture looked at (`tools/tv/tvEffects.ts`): 1 to 4 views at stage 1 slanted, 3 straight, 5 slanted, 5 in a blackout slanted and straight, 3 in a Fog wave slanted; marks with a boss at stage 1 straight and stage 3 in a blackout slanted; a boss half over a line (drawn in the one view, a panel in the other); a 12 m beam that reaches a line (cut there, the other view stays dark).
- Frame by frame: two pairs part and meet at stage 5 in a blackout (slanted and straight) and in a Fog wave (slanted); lights on and off with 4 views (straight). No black frame, flash or pop.
- A lost graphics context: the same picture after it as before; then a second run on the same page: right, no more textures of ours than before (stage 5, blackout).
- This container is a slow computer: steps 1 and 2, then straight lines, 12 s after the start of the check; the ☰ menu says so; nothing is stored.
- **AC 10:** `tools/tv/phonePixels.ts`, the unchanged code against this branch: 15 of 15 pictures identical (stages 1, 3, 5, stage 5 at 5 %, stage 3 at 20 %).

### Not verified

- A real TV or graphics chip; how it feels with real players (16.9).
- The quality ladder's way back up: in tests only, this container is never fast enough.
- Shake per view: the strengths and which views in tests; not looked at in motion again (16.4 did, all views).

### Notes for the merge

- **Balance:** ten numbers in `controls.json › tv`. The digest in `carCorner.test.ts` is re-pinned (3155549059 → 3186720969; checked: without the numbers the old one comes back). Whoever lands second re-pins it.
- **Near 16.7:** `controller/**`, the shop, `placement.ts`, the ghosts and the build messages are untouched. `GameScene.ts`: `paintView`, `showMarks`, `shakeNear`, the quality ladder. `HudScene.ts`: `beginMarks` and the drawing order at the end of `update`. `InRunMenu.tsx` and `menuItems.ts`: one line each.
- `bossCue` gives the reach of a shake (`shakeWithinM`) instead of its strength, as each view has its own distance.
- Two tests that read `GameScene.ts` as text follow the new places: `render/firefighterView.test.ts` (cold air before both plans) and `tools/checks/epic14SoundWiring.test.ts` (light pools after the Lineman's tick, for every caller).
- No protocol bump, no server change.
- **For 16.6:** the ear still uses the rectangle round all views, but which Bloater's swell is heard goes by the nearest view (`offSplit.ts`).

### File List

New: `apps/client/src/render/split/EdgeMarkView.ts`, `apps/client/src/render/split/edgeMarks.test.ts`, `apps/client/src/render/split/edgeMarks.ts`, `apps/client/src/render/split/lookers.ts`, `apps/client/src/render/split/offSplit.ts`, `apps/client/src/render/split/tvQuality.test.ts`, `apps/client/src/render/split/tvQuality.ts`, `apps/client/src/render/split/viewEffects.test.ts`, `tools/tv/phonePixels.ts`, `tools/tv/tvEffects.ts`, `tools/tv/tvStage.ts`.

Changed: `apps/client/src/render/firefighterView.test.ts`, `tools/checks/epic14SoundWiring.test.ts`, `apps/client/src/net/tvSettingsStore.test.ts`, `apps/client/src/net/tvSettingsStore.ts`, `apps/client/src/render/BuildingView.ts`, `apps/client/src/render/EventView.ts`, `apps/client/src/render/LootBagView.ts`, `apps/client/src/render/ObjectiveView.ts`, `apps/client/src/render/PingView.ts`, `apps/client/src/render/RadioDropView.ts`, `apps/client/src/render/TurretView.ts`, `apps/client/src/render/ZombieDeathView.ts`, `apps/client/src/render/ZombieView.ts`, `apps/client/src/render/bossCue.test.ts`, `apps/client/src/render/bossCue.ts`, `apps/client/src/render/city/CityView.ts`, `apps/client/src/render/city/DustView.ts`, `apps/client/src/render/city/RainView.ts`, `apps/client/src/render/city/rainLook.test.ts`, `apps/client/src/render/darkness/DarknessView.ts`, `apps/client/src/render/darkness/EyesView.ts`, `apps/client/src/render/darkness/darknessPlan.ts`, `apps/client/src/render/darkness/fakeScene.testkit.ts`, `apps/client/src/render/darkness/glLayer.ts`, `apps/client/src/render/fog/FogView.ts`, `apps/client/src/render/fog/fog.test.ts`, `apps/client/src/render/fog/screenFog.ts`, `apps/client/src/render/split/splitCameras.ts`, `apps/client/src/render/split/splitMap.ts`, `apps/client/src/render/split/splitOverlay.ts`, `apps/client/src/scenes/BossHud.ts`, `apps/client/src/scenes/GameScene.ts`, `apps/client/src/scenes/HudScene.ts`, `apps/client/src/scenes/hudModel.ts`, `apps/client/src/settings/settings.ts`, `apps/client/src/sim/NetSimHost.boss.test.ts`, `apps/client/src/ui/InRunMenu.tsx`, `apps/client/src/ui/menuItems.ts`, `packages/shared/src/config/balance/controls.json`, `packages/shared/src/config/balanceSchema.ts`, `packages/shared/src/zombies/carCorner.test.ts`, `tools/tv/tvBrowser.ts`, `_bmad-output/implementation-artifacts/sprint-status.yaml` (the 16.5 line).

### Change Log

- 2026-12-25: built, status review.
