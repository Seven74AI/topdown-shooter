---
baseline_commit: e3ddd97
---

# Story 16.5: Darkness and effects in every view

Status: ready-for-dev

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
