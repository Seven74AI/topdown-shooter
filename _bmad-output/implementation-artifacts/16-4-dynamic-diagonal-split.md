---
baseline_commit: 8ba4c7f
---

# Story 16.4: Dynamic diagonal split

Status: review

Read first: `epics.md` › Epic 16, `16-2-the-tvs-seat.md`, `docs/art/tv-mode/spike/report.md`, and the demo `docs/art/tv-mode/index.html` (functions `lay`, `choose`, `diag`; SP B is the pick). The designer tests only at the end (16.9).

## Story

As a group on a sofa, I want the screen to split when we separate and join when we meet, so that we can go where we want.

## Acceptance criteria

1. **Together:** one view, 24 to 36 m wide, growing smoothly with the group.
2. **Apart:** when they no longer fit, 2 to 4 views at the 36 m scale. Survivors who fit together share a view. Fewest views first, then the smallest spread.
3. **Diagonal (SP B):** each view lies on the side where its survivors really are, and the lines turn as they move. No view under one fifth of the screen. Every survivor stays at least 2 m inside their view. *Ruling of the main session (2026-12-25): the one fifth and the 2 m are targets, met as well as the positions allow. The hard rule: a standing or downed survivor is always visible somewhere on the TV, at rest and during a slide. A slide may be cut short for it.*
4. **Joining:** only at 80 % of the splitting distance. Standing at the limit, or walking back and forth over it, never flickers. A split or a join slides; nobody loses sight of their survivor.
5. **Straight halves and quarters** exist as a fallback layout, by a TV setting kept on the device (NR-1).
6. Arrows in each view point to the survivors in other views, in their colours.
7. Downed survivors keep their place in a view. Out, dropped or waiting survivors have none. Nobody standing or down: today's spectator rule in one view.
8. **Fast response:** the TV moves every survivor from the forwarded inputs with the shared movement code and corrects to the server. The spike's method gives a median of at most 150 ms on a 50 ms ± 10 line, and the survivor stands still in under 2 % of frames where it should move.
9. **No visible fight outside the rules:** a survivor's shots, muzzle flash and gun direction follow the forwarded input; hits, zombies and damage stay the server's.
10. Map edges: a view never shows outside the map.
11. Every number is in the balance JSON. No allocation per frame.
12. A normal phone game draws exactly as before. *(Exception: the boss's shake, an older bug fixed here.)*

## Design notes

- Grouping and layout are pure functions (positions, screen size, last state → views), tested without Phaser.
- The spike drew four Phaser cameras on one `GameScene` (`spike/views.cjs`). A camera is a rectangle: a slanted view needs a cut (stencil, mask or drawing to a texture and composing). Choose by measuring; report frame costs like the spike's table, against its × 1.8 to × 2.1.
- Things that assume one camera: `HudScene` world-to-screen maths, city and rain culling, shake, darkness and fog. **Here: the right things are drawn in every view, and one shared darkness is fine. Darkness, fog, rain and shake per view are 16.5.**
- Today the TV follows the lowest standing slot through a stand-in player in `NetSimHost`; this story replaces it.
- `net/prediction.ts › Predictor` predicts one player from its own inputs and acks. The TV needs one per slot; the ack per player is in the room state. The hold of a Grabber, slows, knocks and pushes go through the same reconcile.
- `BYTES.INPUT_FORWARDED` (`shared/net/screen.ts › decodeForwardedInput`) already reaches the TV; `lobbyStore.ts` has an empty listener.
- **Inputs sent while the room is frozen are forwarded but never applied by the server: ignore them while `frozen`** (16.2 re-review), and drop the prediction's open inputs at the resume.
- Smoothness: a small play-out buffer per survivor (start at half a step) is allowed inside AC 8's limit.
- **Story 16.3 runs at the same time and owns the phone's controller screen and `input/**`.** Stay out of those and keep `lobbyStore.ts` edits small.

## Tests

- Layout sweeps: 2 to 4 survivors walking circles, crossing, meeting and parting in 0.01 m steps with the state kept: no flicker, area and margin rules hold, no jump of a line over a stated limit.
- The exact limit, oscillation of ± 0.1 m, two groups swapping sides, all four in one line, all at one map corner.
- Prediction: 4 bots on a real server with 0, 50 and 150 ms and 1 % loss; the drawn place ends on the server's; knock, slow, Grabber, building pushes, downed; freeze and resume.
- Browser with 4 scripted phones: screenshots of 1, 2, 3 and 4 views at stages 1 and 5, looked at; the straight fallback too.
- A normal game's screenshots before and after are the same.

## Out of scope

Darkness, fog, rain and shake per view (16.5), TV display and sound (16.6).

## Tasks / Subtasks

- [x] T1 Grouping and layout as pure functions, with sweeps (AC 1–5, 10, 11)
- [x] T2 The TV plays every phone's forwarded inputs and corrects to the server; shots, flash and aim from the same inputs (AC 8, 9)
- [x] T3 Drawing: one camera per view, cut by the stencil; lines, arrows, names, countdowns, boss marks per view (AC 3, 6, 7, 10)
- [x] T4 The straight layout as a device setting, with a button in the TV's lobby (AC 5)
- [x] T5 Browser runs with 4 scripted phones, frame costs, a normal game before and after (AC 12)

## Dev Agent Record

### How it works

- `render/split/screenLayout.ts` + `cells.ts`: positions, screen shape, last state → views (no Phaser). `controls.json › tv` holds every number.
- `net/tvSurvivor.ts`: per slot the phone's own `Predictor` and `LocalFireClock`, a 25 ms play-out wait (rate at most 10 % faster or slower), patches that wait for their input. `NetSimHost` feeds it from `BYTES.INPUT_FORWARDED` and draws from it.
- `render/split/splitCameras.ts`: one view is the scene's own camera. More: one camera per view over the box of its shape; one stencil step marks what is outside the shape, one wipes the marks. The scene's own camera is then not drawn but spans all views, so culling, darkness and sound that ask it keep working.
- `render/split/splitMap.ts` (world → screen per view) and `splitOverlay.ts` (lines and arrows, in the HUD).

### Numbers

**Delay** (`npx tsx tools/tv/tvDelay.ts`, 4 phones on a real server, 60 direction changes, load 0.5):

| Line | Median | p95 | Stands still when it should move |
|---|---|---|---|
| 0 ms | 61 ms | 88 ms | 0.1 % |
| **50 ± 10 ms (AC 8)**; again on the final code (load 2.0): 112, 140, 0 % | **110 ms** | 137 ms | **0.1 %** |
| 150 ± 20 ms, 1 % loss | 306 ms | 407 ms | 11.3 % (not covered by AC 8) |

**Frame cost** (`npx tsx tools/tv/tvBrowser.ts <out> <stage> diagonal cost`; 1280 × 720, 150 zombies, software drawing, so only the ratios count; medians of 30 frames, the methods taking turns frame by frame; load 1.6–1.7). × is against one view of the same 36 m scale:

| | 1 view, 36 m | 2 views | 3 views | 4 views |
|---|---|---|---|---|
| Stage 1, stencil cut (used) | 45.4 ms | × 1.12 | × 1.38 | × 1.13 |
| Stage 1, boxes without a cut | | × 1.17 | × 1.37 | × 1.15 |
| Stage 1, through a texture, before any cut | | × 1.18 | × 1.45 | × 1.13 |
| Stage 5 dark, stencil cut (used) | 68.6 ms | × 0.95 | × 1.16 | × 0.98 |
| Stage 5 dark, boxes without a cut | | × 1.02 | × 1.27 | × 1.00 |
| Stage 5 dark, through a texture, before any cut | | × 0.97 | × 1.16 | × 0.89 |

The spike had × 1.8 to × 2.1. The JavaScript part alone (draw calls) grows more: 2.8 → 6.2 ms at stage 1, 3.4 → 7.4 ms at stage 5 (× 2.2). Not measured on a real graphics chip.

### Decisions

- **AC 3, the part that can't always hold** (accepted as best effort; the hard rule is tested at every step of the walks, slides too: `seenM` in `screenLayout.test.ts`). With 3 or 4 separate survivors close to each other, some positions allow no layout with every view ≥ 1/5 and every survivor 2 m inside. Then groups join a little early (spread 1.05), then the shares give way, and what is left is best effort: always in sight in some view. In random walks the 2 m at rest was missed in 4 of 240 000 steps (3 survivors) and about 163 of 240 000 (4 survivors), worst 0.91 m outside their own view but seen in another. One fifth held at rest in all; a view that opens or closes is smaller while it slides.
- The 2 m don't count against the map's own border (AC 10 wins).
- Staying in sight goes before gliding: 96 of 1 616 changes in the walks ended their slide at once.
- Views have equal shares at rest and lean only as far as needed. A map smaller than the view narrows the 36 m.
- Straight layout: `topdown.tv.split` through `net/tvSettingsStore.ts` (NR-1). 16.6 styles the button.
- `lobbyStore.ts` needed no change: `NetSimHost` listens to the forwarded inputs itself. No protocol bump.
- Inputs that count from 1 again are a new seat: that survivor's prediction starts over.
- A server shot the TV didn't foresee is drawn late rather than lost; one it did foresee isn't drawn twice.
- On the TV zombies are hidden only when nobody shown can see them, and the drawn fog ring is off with two or more survivors (per view: 16.5).
- `stencilInvert` isn't used: Phaser 4.2.1 fills its box at the screen's corner, not at the camera's.
- A shaking view keeps its cut on the line.

### Verified

- Browser, 4 scripted phones on a real server, pictures looked at: 1, 2, 3 and 4 views at stages 1 and 5, slanted and straight (slanted also in a blackout); the lobby button (its choice is kept); a shake; one down (keeps the view and countdown) and one out (has none); everyone out (one view).
- AC 12: the same solo game on a fixed clock and fixed random numbers, base `ca9cd5d` against this branch, two frames each. Stage 5 with a blackout: 0 pixels differ. Stage 1: only 126 pixels inside the debug panel's text, the same as between two runs of the base.

### Not verified

- A real TV or a real graphics chip; the feel of the slide with real players (16.9).
- The extraction film on the TV takes one full view; the jump of the scale at its start was not looked at (16.6).

### An older bug fixed here (an exception to AC 12: it changes normal phone games)

- A boss slam, crash or throw impact near the survivor asked for a shake of a whole view (`this.shake(MINE_SHAKE_MS, 1)`) for 220 ms. Asked for by the main session (2026-12-25). `bossCue` now gives the strength itself, `BOSS_SHAKE` = `MINE_SHAKE_MAX` (0.012). `bossCue.test.ts` fails on the old value (3 tests). One slam in a normal game in Chromium: the picture moved by up to 95 % of the view's width before, 1.1 % after; both looked at.

### Notes for the merge

- **Near 16.3:** `input/**` and `lobbyStore.ts` untouched. `NetSimHost.ts` (forwarded inputs, `localAttack` takes who fires), `TvScreen.tsx` (one button), `HudScene.ts` (positions through `toScreen`/`placeOut`).
- **Near 15.8 part B:** no zombie, wave or art file. `GameScene.ts`: imports, `updateSplit`, `shake`, the camera lines in `update`, the flame cone's aim. `BossHud.ts`: positions through `at`.
- `flameCues.ts`, `grenadeFx.ts`, `prediction.ts`: small additions; the phone's calls are unchanged.
- `controls.json` + `balanceSchema.ts`: new `tv` block. It changes `balance.version`, so the digest pinned in `carCorner.test.ts` moved (2187501549 → 321197478; without the block in the version the old one comes back). Whichever story lands next re-pins it again. `vitest.config.ts`: `tools/tv` tests are in the slow project.
- **For 16.5:** darkness, rain, vignette, sound's ear and the arrows for events, objectives, loot and pings still use the rectangle round all views. **For 16.6:** `.tv__split` has no style of its own.

### File List

New: `apps/client/src/net/{tvSurvivor,tvSettingsStore}.ts` and their tests; `apps/client/src/render/split/{cells,screenLayout,sweepKit,splitMap,splitCameras,splitOverlay}.ts`, `screenLayout.test.ts`, `splitMap.test.ts`; `tools/tv/{tvRig,tvDelay,tvBrowser}.ts`, `tvPrediction.test.ts`.

Changed: `apps/client/src/net/prediction.ts`; `apps/client/src/render/{flameCues,grenadeFx,teammateMarkers}.ts`, `teammateMarkers.test.ts`, `fog/{FogView,screenFog}.ts`, `fog/fog.test.ts`; `apps/client/src/scenes/{BossHud,GameScene,HudScene,hudModel}.ts`; `apps/client/src/sim/NetSimHost.ts`, `NetSimHost.screen.test.ts`; `apps/client/src/ui/TvScreen.tsx`; `packages/shared/src/config/balance/controls.json`, `balanceSchema.ts`; `packages/shared/src/zombies/carCorner.test.ts` (digest); `apps/client/src/render/bossCue.ts`, `bossCue.test.ts`, `apps/client/src/sim/NetSimHost.boss.test.ts` (the boss's shake); `vitest.config.ts`; this file and the 16.4 line of `sprint-status.yaml`.

### Change Log

- 2026-12-25: built, status review.
