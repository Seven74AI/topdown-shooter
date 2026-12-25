---
baseline_commit: 8ba4c7f
---

# Story 16.4: Dynamic diagonal split

Status: done

Read first: `epics.md` › Epic 16, `16-2-the-tvs-seat.md`, `docs/art/tv-mode/spike/report.md`, and the demo `docs/art/tv-mode/index.html` (functions `lay`, `choose`, `diag`; SP B is the pick). The designer tests only at the end (16.9).

## Story

As a group on a sofa, I want the screen to split when we separate and join when we meet, so that we can go where we want.

## Acceptance criteria

1. **Together:** one view, 24 to 36 m wide, growing smoothly with the group.
2. **Apart:** when they no longer fit, 2 to 4 views at the 36 m scale. Survivors who fit together share a view. Fewest views first, then the smallest spread.
3. **Diagonal (SP B):** each view lies on the side where its survivors really are, and the lines turn as they move. No view under one fifth of the screen. Every survivor stays at least 2 m inside their view. *Ruling of the main session (2026-12-25): the one fifth and the 2 m are targets, met as well as the positions allow. The hard rule: a standing or downed survivor is always visible somewhere on the TV, at rest and during a slide. A slide may be cut short for it.*
4. **Joining:** only at 80 % of the splitting distance. Standing at the limit, or walking back and forth over it, never flickers. A split or a join slides; nobody loses sight of their survivor. *Ruling of the main session (2026-12-25): where no shares of the screen give everyone the margin (cramped), a join may happen at 95 % instead of 80 %, provided the hold time applies and no walk of up to ±0.5 m to and fro changes the grouping more than once a second.*
5. **Straight halves and quarters** exist as a fallback layout, by a TV setting kept on the device (NR-1).
6. Arrows in each view point to the survivors in other views, in their colours.
7. Downed survivors keep their place in a view. Out, dropped or waiting survivors have none. Nobody standing or down: today's spectator rule in one view.
8. **Fast response:** the TV moves every survivor from the forwarded inputs with the shared movement code and corrects to the server. The spike's method gives a median of at most 150 ms on a 50 ms ± 10 line, and the survivor stands still in under 2 % of frames where it should move.
9. **No visible fight outside the rules:** a survivor's shots, muzzle flash and gun direction follow the forwarded input; hits, zombies and damage stay the server's.
10. Map edges: a view never shows outside the map.
11. Every number is in the balance JSON. No allocation per frame.
12. A normal phone game draws exactly as before. *(Exception: the boss's shake on a slam, a crash, a throw impact and as it becomes ENRAGED, an older bug fixed here.)*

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
- [x] T3 Drawing: one camera per view, cut by the stencil; lines, arrows, names and countdowns per view (AC 3, 6, 7, 10). The boss's marker is one for the whole screen, in the view that shows the boss: per view is 16.5's
- [x] T4 The straight layout as a device setting, with a button in the TV's lobby (AC 5)
- [x] T5 Browser runs with 4 scripted phones, frame costs, a normal game before and after (AC 12)

## Dev Agent Record

### How it works

- `render/split/screenLayout.ts` + `cells.ts`: positions, screen shape, last state → views (no Phaser). `controls.json › tv` holds the tuning numbers; what is left in code are solver tolerances and array sizes.
- `net/tvSurvivor.ts`: per slot the phone's own `Predictor` and `LocalFireClock`, a 25 ms play-out wait (rate at most 10 % faster or slower), patches that wait for their input. `NetSimHost` feeds it from `BYTES.INPUT_FORWARDED` and draws from it.
- `render/split/splitCameras.ts`: one view is the scene's own camera. More: one camera per view over the box of its shape; one stencil step marks what is outside the shape, one wipes the marks. The scene's own camera is then not drawn but spans all views, so culling, darkness and sound that ask it keep working.
- `render/split/splitMap.ts` (world → screen per view) and `splitOverlay.ts` (lines and arrows, in the HUD).

### Numbers

**Delay** (`npx tsx tools/tv/tvDelay.ts`, 4 phones on a real server, 60 direction changes, load 0.5):

| Line | Median | p95 | Stands still when it should move |
|---|---|---|---|
| 0 ms | 61 ms | 88 ms | 0.1 % |
| **50 ± 10 ms (AC 8)** | **110 ms** | 137 ms | **0.1 %** |
| The same after the review fixes (load 2.4) | 109 ms | 132 ms | 0 % |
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

- **AC 3, the part that can't always hold.** With 3 or 4 separate survivors close to each other, some positions allow no layout with every view ≥ 1/5 and every survivor 2 m inside. The order: equal shares; shares that give way towards the survivors' places on the map, then most for one view, then a fixed row of shares; if none gives the full 2.5 m, the shares with the most margin, and views join at 95 % after the hold time (0.4 s, and 2.5 s after the last split); if some survivor would be hidden whatever the shares, another grouping at once. The hard rule is tested on 60 000 random spots and 720 000 walked frames in `screenLayout.test.ts`. In those walks somebody was nearer than 2 m to an edge in 1.8 % of the frames (slanted; 2.4 % straight), slides included.
- The 2 m don't count against the map's own border (AC 10 wins).
- Staying in sight goes before gliding: in the same walks 4 slides were cut short for 1 993 changes slanted, 53 for 2 079 straight.
- Views have equal shares at rest and lean only as far as needed. A map smaller than the view narrows the 36 m.
- Straight layout: `topdown.tv.split` through `net/tvSettingsStore.ts` (NR-1). 16.6 styles the button.
- `lobbyStore.ts` needed no change: `NetSimHost` listens to the forwarded inputs itself. No protocol bump.
- Inputs that count from 1 again are a new seat: that survivor's prediction starts over.
- **Shots:** a TV shot and a server shot whose inputs lie within half a cooldown + 2 steps are one. A server shot without a partner is drawn when that time is over, so late (pistol 0.3 s, a slow gun up to 0.7 s) rather than lost. After a hiccup of the TV itself the late inputs play without their attacks and the server's shots are drawn instead, several in one frame. A melee swing the TV didn't foresee isn't drawn at all.
- On the TV zombies are hidden only when nobody shown can see them, and the drawn fog ring is off with two or more survivors (per view: 16.5).
- `stencilInvert` isn't used: Phaser 4.2.1 fills its box at the screen's corner, not at the camera's.
- A shaking view keeps its cut on the line.

### Verified

- Browser, 4 scripted phones on a real server, pictures looked at: 1, 2, 3 and 4 views at stages 1 and 5, slanted and straight (slanted also in a blackout); the lobby button (its choice is kept); a shake; one down (keeps the view and countdown; again at the map's top edge, both layouts) and one out (has none); everyone out (one view).
- AC 12: the same solo game on a fixed clock and fixed random numbers, current master (`05d93cd`) against this branch after the review fixes, two frames each. 0 pixels differ at stage 1 and at stage 5 with a blackout.

**With Story 16.3 merged in** (`npx tsx tools/tv/tvPages.ts <out>`, load 1.9): the real `/tv` page and two real controller pages (`/j/<code>`: name, Join, Ready, Start, then touch events only) in Chromium on one real server. Both walked apart up and down a street (1 view → 2), fired the pistol, tapped Swap, fired the SMG, one was put down (by the script), the other walked to it (2 views → 1). The TV drew each of the 27 shots per phone that the server fired, once. TV and phones agree at every step (weapon, rounds, "Downed · 13 s"); no page errors; pictures looked at. 23 m apart sideways still fits one view, so there is no split there.
- **A dropped body that leaves the World during a freeze** (`RunController.endDrop`): the patch says it is on hold, the TV forgets its survivor (inputs, shots, cone) and starts over when the phone is back. Real server: `tvPrediction.test.ts` "a phone lost while the TV is away".
- **Inputs refused as stale:** the server forwards only what it queued, so a refused input never reaches the TV: the numbers jump. `tvSurvivor.test.ts` plays a gap of 15 at 14 moments: every server shot is still drawn once (± 1). Neither case needed a change in the game's code.
- **Seen, not changed:** a downed survivor's name covers part of its heart badge. The name's height is the phone game's own formula, so phones should show it too (not checked there).

**A red CI run explained (a78b855, shard 2, "four survivors … 150 ms with 1 % loss", `knockSlides` 0).** Reproduced by forcing the order on a real server (3 of 3): a phone's line stalls as the knock lands, the TV hears of the knock before the inputs it acts on, plays the slide exactly and has nothing to correct, and `knockSlides` counts only corrections. The CI log can't show that this was the order there. The test now asks that the knock was played; the forced order is a test of its own. Running that test at 5 % loss then showed its "nobody jumped" failing in 7 of 20 runs, for two reasons:
- a real fault: a knock's slide still being drawn (up to 2.5 m may glide) jumped when a late burst arrived, because `Predictor.glideFrom` used the plain 1 m limit. Fixed (`glideM`; only the TV calls `glideFrom`), test in `tvSurvivor.test.ts` red before;
- the known rule: the TV's own line stalls about 250 ms, the survivor is over 1 m further on and jumps there. On a line with loss the test now allows at most one jump per stall that really happened; on clean lines still none.
After both: 30 of 30 at 5 % loss.

### Not verified

- A real TV or a real graphics chip; the feel of the slide with real players (16.9).
- The extraction film on the TV takes one full view; the jump of the scale at its start was not looked at (16.6).

### An older bug fixed here (an exception to AC 12: it changes normal phone games)

- A boss slam, crash, throw impact or its ENRAGED moment near the survivor asked for a shake of a whole view (`this.shake(MINE_SHAKE_MS, 1)`) for 220 ms. Asked for by the main session (2026-12-25). `bossCue` now gives the strength itself, `BOSS_SHAKE` = `MINE_SHAKE_MAX` (0.012). `bossCue.test.ts` fails on the old value (3 tests). One slam in a normal game in Chromium: the picture moved by up to 95 % of the view's width before, 1.1 % after; both looked at.

### Notes for the merge

- **Outside this story:** `render/city/zombieAnimArt.raster.test.ts` (9.4): its one test over all 787 pictures ran over the 30 s limit on CI (34.2 s at a056035, 26.8 s on the green run before). Split per zombie type, the checks unchanged.
- **Near 16.3:** `input/**` and `lobbyStore.ts` untouched. `NetSimHost.ts` (merged with 16.3's `InputStepper`: the phone path is 16.3's, `predictStep` passes `this.own` and `this.predictor` along; forwarded inputs, `localAttack` takes who fires), `TvScreen.tsx` (one button), `HudScene.ts` (positions through `toScreen`/`placeOut`, the TV's labels through `placeLabels`), `hudModel.ts` (`split`, `downedSlot`).
- **Near 15.8 part B:** no zombie, wave or art file. `GameScene.ts`: imports, `updateSplit`, `shake`, the camera lines in `update`, the flame cone's aim and its icon cone, the owner passed to `GrenadeView`, the HUD data (`split`, `downedSlot`). `BossHud.ts`: positions through `at`.
- `flameCues.ts`, `grenadeFx.ts`, `prediction.ts`: small additions; the phone's calls are unchanged.
- `controls.json` + `balanceSchema.ts`: new `tv` block. It changes `balance.version`, so the digest pinned in `carCorner.test.ts` moved (2187501549 → 3155549059; without the block in the version the old one comes back). Whichever story lands next re-pins it again. `vitest.config.ts`: `tools/tv` tests are in the slow project.
- **For 16.5:** the boss's marker is one for the whole screen, not one per view; darkness, rain, vignette, sound's ear and the arrows for events, objectives, loot and pings still use the rectangle round all views. **For 16.6:** `.tv__split` has no style of its own.

### File List

New: `apps/client/src/net/{tvSurvivor,tvSettingsStore}.ts` and their tests; `apps/client/src/render/split/{cells,screenLayout,sweepKit,splitMap,splitCameras,splitOverlay}.ts`, `screenLayout.test.ts`, `splitMap.test.ts`; `tools/tv/{tvRig,tvDelay,tvBrowser,tvPages}.ts`, `tvPrediction.test.ts`.

Changed: `apps/client/src/net/prediction.ts`; `apps/client/src/render/{flameCues,grenadeFx,teammateMarkers}.ts`, `teammateMarkers.test.ts`, `fog/{FogView,screenFog}.ts`, `fog/fog.test.ts`; `apps/client/src/scenes/{BossHud,GameScene,HudScene,hudModel}.ts`; `apps/client/src/sim/NetSimHost.ts`, `NetSimHost.screen.test.ts`; `apps/client/src/ui/TvScreen.tsx`; `packages/shared/src/config/balance/controls.json`, `balanceSchema.ts`; `packages/shared/src/zombies/carCorner.test.ts` (digest); `apps/client/src/render/bossCue.ts`, `bossCue.test.ts`, `apps/client/src/sim/NetSimHost.boss.test.ts` (the boss's shake); `vitest.config.ts`; this file and the 16.4 line of `sprint-status.yaml`.

### Change Log

- 2026-12-25: a knock's slide no longer jumps when a late burst meets it; two assertions of the lossy-line test corrected (see "A red CI run explained").
- 2026-12-25: merged master with Story 16.3; `NetSimHost.stepInputs` keeps 16.3's `InputStepper` for a phone and this story's branch for the TV.
- 2026-12-25: review findings fixed (1 high, 7 medium, 8 low), see "Senior Developer Review (AI)".
- 2026-12-25: built, status review.

## Senior Developer Review (AI)

Reviewed at `9c87e99` (2026-12-25): changes needed, 1 high, 7 medium, 8 low. Every finding was checked against the code first; all of them hold. "Red before" = the new test fails on the old code.

| | Finding | Fix | Test |
|---|---|---|---|
| H1 | Shots drawn twice while fire is held once the fire clocks are apart | `tvSurvivor.ts`: shots are paired within half a cooldown + 2 steps instead of a running debt | `tvSurvivor.test.ts` pistol and SMG through a reset, a freeze, a stall at 14 moments each, ±1 (reset and stall red before; the freeze passes there on the old code too); the same with 4 phones on a real server in `tvPrediction.test.ts` |
| M1 | A survivor out of sight for good in a cramped spot | `screenLayout.ts`: more shares tried, the most margin kept, else another grouping | both spots and 60 000 random ones (red before); after the fix 0 of about 0.9 million random spots in a longer run |
| M2 | Hidden for one frame as views join | the check runs after `finishJoins` | 8 walks that lost someone for that frame, and 360 000 walked frames per layout (red with the old order) |
| M3 | Flicker where shares begin to give way, and in cramped spots | the allowance counts from give 0 too; cramped joins wait for the hold time | both cases at several speeds (red before) and 250 random limits, 3 and 4 survivors. Case (a) shows only at 0.5–2 m/s here |
| M4 | A hiccup plays its whole backlog with shots | answered inputs are skipped, late ones play without attacks | `tvSurvivor.test.ts` (red before) |
| M5 | A flame cone stays lit when inputs stop | out after 0.15 s (`flameOutS`) without an input, on a reset and on dropped inputs | `NetSimHost.screen.test.ts` (red before), real server |
| M6 | Shots played during the extraction | inputs ignored in "extract", dropped as it begins | `NetSimHost.screen.test.ts` (red before) |
| M7 | Tests that assert nothing | the slow is asserted (it had been 0.5 %, not 50 %: `slowPlayer` takes whole percents), a survivor is steered into the wall, a phone goes silent | `tvPrediction.test.ts` |
| L1 | Name and countdown missing at the top edge | view by the body, both labels moved together into it (`SplitMap.keepIn`) | `splitMap.test.ts`; looked at in Chromium, both layouts |
| L2 | Lift by the hidden camera's zoom | `split.ppm` | the same pictures |
| L3 | Tuning numbers in code | moved to `controls.json › tv` | digest re-pinned and proven |
| L4 | A new fire clock per patch for an empty seat | made anew only when it was used | red before |
| L5 | The view jumps 24 → 36 m when a third appears | the width slides, except about 3 % of random returns where someone needs the width at once (re-review N2) | red before |
| L6 | The boss's marker is one for the screen | T3 corrected, given to 16.5 | |
| L7 | The play-out margin starts at 0 | starts at `playOutS` | red before |
| L8 | Wording | "Pct" = % of the height in the schema; one camera per possible view (4, not 5); the melee swing above | |

Records: the false claims, the order of joining and giving way and the merge notes are corrected. The numbers from the lost walk script are replaced by ones the repo's own tests produce.

## Main session close-out (2026-12-25)

- Re-review round 1 on 2f55e1d: APPROVED, no findings. Hard rule 0 losses in 11.4M walked frames; at most 0.8 regroupings per second; shots drawn = server's on a 50 ± 10 ms line.
- Notes accepted: a split can follow a join within a second (the rule is a rate); about 2 s of shots are never drawn after a 2.5 s TV stall; swings during a stall are not drawn later.
- Merged through PR #105. Not verified: a real TV or graphics chip (16.9).
