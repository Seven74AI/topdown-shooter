---
baseline_commit: e3ddd97
---

# Story 16.7: Shop and building with a phone

Status: done

Read first: `epics.md` › Epic 16, `16-3-phones-as-controllers.md`, `docs/art/tv-mode/index.html` (BD A is the pick: shop on the phone, place on the TV), the placement stories 5.18, 5.19 and 5.24 in this folder. The designer tests only at the end (16.9).

## Story

As a player, I want to shop on my phone and place buildings on the TV, so that all four of us can spend at the same time.

## Acceptance criteria

1. In a build phase the controller's free row (`layout.later`) holds **Shop** and **Build**.
2. **Shop:** today's shop on my phone with my cards, items, upgrades, money and refusal texts. Same rules, prices and rerolls. It closes by itself when the wave starts.
3. **Build list:** the buildings I may place, with price, count and limit, greyed out as today (`tileState`, `pickError`).
4. **Carry:** after a pick, my building is shown on the TV in front of my survivor, in my colour, green or red as today. The move stick walks and carries it. The phone shows **Rotate, Place, Cancel**, the name, the price and the reason when it can't stand there.
5. **What I see is what I place:** the building lands on the cell the TV showed when I tapped Place, or the refusal is shown on my phone. It never lands somewhere else without a word. *Ruling (main session, 2026-12-25):* standing still it must be the cell shown; tapped while walking, one 0.5 m step off is accepted, because the result shows at once and Undo is there.
6. The carried building follows the survivor on the TV smoothly: at most 150 ms behind the thumb on a 50 ms ± 10 line.
7. **Repair, upgrade, sell and move** a building near me: the phone shows the choices with prices when I stand by it, and the TV marks which building it is, in my colour. Undo and placing several in a row work as today.
8. All four can shop and build at the same time. Two carried buildings on one cell: the server decides, and the loser reads why.
9. The server's placement rules, prices and limits do not change. A normal phone game is unchanged.
10. Two-thumb use: the buttons are never under a resting stick pad. No button's place changes its meaning when the wave starts or ends (16.3 M1). Everything fits from 568 × 320 with a notch up to 932 × 430, longest names included.
11. Down, dropped, paused, or the wave starts: a carried building is put away and nothing is charged.

## Design notes

- `scenes/placement.ts › Placement` and `stepPlacement` hold today's carry rules and need a World to check against; the controller draws none. Suggested: the controller keeps the buildings and its own predicted place (the parts of `NetSimHost` 16.3 already shares) without any scene, computes the cell with the same `Placement`, and sends it. The cell on the TV is then the phone's own cell, which gives AC 5.
- Ghosts go to the others through `building.ghost` / `building.ghosted` at 4 Hz with a 2 Hz keepalive (`net/teammateGhosts.ts`, `RunRoom.onGhost`): too slow for AC 6 as the only sight of my own building. In a TV room send on change up to the input rate, within the ghost message's own guard bucket, or let the TV carry it with the predicted survivor and correct to the phone's cell. Choose by measuring; AC 5 comes first.
- The shop is `ui/ShopScreen.tsx` + `ui/shopStore.ts` (a store without a scene). Build tiles, limits and texts: `scenes/buildBar.ts`; undo: `undoChip.ts`; answers: `pendingFlow.ts`. Share rules, don't copy them.
- **If a message changes: protocol 18** (`docs/native/protocol-log.md`, NR-3). It is reserved for this story.
- **Story 16.5 runs at the same time** and owns `render/darkness/**`, `render/split/**`, `render/Fx*` and the camera code in `GameScene.ts`. Drawing the carried building on the TV should be the small edit there. Whoever changes balance JSON second re-pins the digest in `carCorner.test.ts` after merging master.

## Tests

- Unit: the controller's cell equals the phone game's for a sweep of places and facings; every refusal has its text; places of the buttons in every phase.
- Real server with a TV and 4 controllers: buy, reroll, place, chain, undo, rotate, move, sell, upgrade, repair; all four at once; the same cell; money at the limit; the wave starting in the middle; a drop while carrying; the TV going away while carrying.
- Delay of the carried building, measured like 16.4's.
- Browser: real `/tv` and two real controller pages with touch, screenshots looked at, the smallest phone included.
- A normal phone game: ghosts, shop and placement tests unchanged.

## Out of scope

The TV's display and sound (16.6).

## Tasks / Subtasks

- [x] T1 The message: what a controller carries, to the TV only (AC 4, 6, 9)
- [x] T2 The phone's own map: buildings, players, my survivor's steps, without a scene (AC 4, 5)
- [x] T3 Shop, build list, carrying, a building's own buttons, Undo on the controller (AC 1–5, 7, 8, 10, 11)
- [x] T4 The TV draws four carried buildings and marks the ones people stand by (AC 4, 6, 7)
- [x] T5 Tests, the delay, a browser run with the real pages (all)

## Dev Agent Record

### How it works

- **The rules are the phone game's own objects**, not copies: `Placement`, `stepPlacement`, `PendingPlacements`, `PendingMoves`, `UndoChip`, `RepairPanel`, `BuildSpend`, `runPendingFrame`, `shopStore`. Three pieces were cut out of bigger files so that both use them: `sim/RunRequests.ts` (requests and answers, out of `NetSimHost`), `net/mirrorPlayer.ts` (out of `NetSimHost.applyPlayer`), `ui/shopFlow.ts` (out of `GameScene`).
- `controller/ControllerWorld.ts`: the World a placement is checked against, with the same `Predictor` as the phone game. Players and buildings are copied in a build phase only.
- `controller/ControllerBuild.ts`: wires those parts together as `GameScene` does. `ControllerScreen.tsx` draws the buttons and the list.
- **`building.hand` → `building.hand_shown`** (protocol 19): type, cell, rotation, colour, and the building I stand by. On change, at most every 50 ms; twice a second when nothing changes. The server checks it like a ghost and sends it to the TV only.
- `render/TvHandsView.ts` draws them on the TV with the phone game's own preview (`render/PlacementPreview.ts`, cut out of `BuildingView`), a frame in the player's colour and the ghost label.
- **AC 5:** the phone keeps the cells it sent. Place takes the one the TV was showing at the tap: sent half my round trip + half the TV's + 40 ms ago (`tv.handShowMs`). `net.pinged` carries the TV's round trip for that.

### Numbers

`npx tsx tools/tv/tvHandDelay.ts <rtt> <jitter> <loss> <flips> <places> <type>`: 4 real `ControllerGame`s and the TV's `NetSimHost` on one real server, every device on its own lagged line, load 0.3–0.4. Delay: from the thumb's turn to the first TV frame with the building past half the way to its new side.

| Line | Building | Median | p95 | Worst of 40 |
|---|---|---|---|---|
| **50 ± 10 ms (AC 6)** | Wood barricade | **73 ms** | 123 ms | 127 ms |
| **50 ± 10 ms (AC 6)** | Auto-turret | **89 ms** | 137 ms | 139 ms |
| 50 ± 10 ms, 1 % loss | Auto-turret | 103 ms | 290 ms | 294 ms |
| 100 ± 20 ms, 1 % loss | Wood barricade | 137 ms | 257 ms | 310 ms |

Place against the picture on the TV at the moment of the tap (AC 5):

| Line | Standing still | Walking: the same cell | One step (0.5 m) off | More |
|---|---|---|---|---|
| 50 ± 10 ms | 30 of 30 | 83 of 90 | 7 | 0 |
| 50 ± 10 ms, 1 % loss | 10 of 10 | 19 of 30 | 10 | 1 |
| 100 ± 20 ms, 1 % loss | 13 of 15 | 34 of 45 | 11 | 0 |

Shifting the 40 ms by ± 15 ms or more matches fewer pictures on the clean line.

### Decisions

- **Protocol 19, not 18:** Story 15.8 part B took 18. The design note's "reserved" was out of date.
- **AC 5 while walking can't be exact.** A walking survivor's building changes cell about every 125 ms, and the phone knows when the TV drew a cell only to within the line's jitter. So on the clean line about 1 tap in 13 made *while walking* lands one 0.5 m step from the picture. Standing still it is exact there.
- A new pair of messages instead of changing `building.ghost`: a normal game's messages stay as they were. It has its own rate bucket (25 a second).
- **Place on red** is sent, refused with its words, and the next one is in hand: today's rule. While carrying, the reason is on the phone before the tap.
- While carrying, Swap and the consumable are hidden and their places stay empty (the reason covers them). Ready stays.
- A building's buttons take the weapon plate's place, in a build phase only. The nearest building within 1.2 m of my body counts; it keeps its buttons 0.3 m longer.
- A teammate's building offers Repair only (as today). "Take back" reads "Sell +$40" on the narrow button; a screen reader gets the full wording.
- No dragging on a controller: the move stick takes a pinned building (a chain's next one, one being moved) along again.
- **When a tap is ignored** (all `barQuietMs`, 300 ms): the shop, building and hand buttons after a pick, after the hand empties and after the ping wheel closes; a building's own buttons when it is another building or another tier; every button of the screen, ☰ included, after the shop, the list or the menu closes. Not every button that appears: one the server's answer brings (Undo after a Place) takes a tap at once.
- **Place waits for the TV:** it does nothing until the TV shows this pick, and never within 300 ms of the Place before it. After Rotate it waits for the turned building and then places that; the wave, going down, Cancel, the menu or a lost line drop it.
- With the shop or the list open my survivor stands still. Opening the menu puts a carried building away (as today).
- Refusals take the wave line's place for a moment.
- The shop's hint "tap a building" reads "stand by a building" on a controller.

### Verified

- Unit: `ControllerBuild.test.ts` (cell, rotation, colour and reason against the phone game's own `NetSimHost` + `stepPlacement`, frame by frame, 7 buildings × 4 places × 5 ways; the TV's cell on Place; the texts of every place, move, repair, upgrade and sell refusal (the shop's own are the shop store's, tested there); the buttons in 8 states; put away in 5 cases), `tvHands.test.ts`, `controllerLayout.test.ts`.
- Real server: `RunRoom.hand.test.ts` (TV only, refusals, the TV's round trip); `tools/bots/controllersBuild.test.ts` with a TV and 4 controllers (every case of "Tests" above; the wave starting on the very moment of a Place).
- Real browser: `controllerDomLayout.test.ts`, 10 new states at 5 sizes: nothing overlaps, is cut, leaves the safe area or is under 44 px.
- `npx tsx tools/tv/tvBuildPages.ts <out>`: the real `/tv` page and two real controller pages (844 × 390 and 568 × 320), touch events only, on one real server. Pictures of all steps looked at: list, green and red, refused, placed with the next in hand, the mark, moving, the shop, stage 5 with a view each, the wave starting. No page errors.

- `npm run gate:fast`: green (7 813 tests, typecheck, lint, release check). The normal game's ghost, shop, placement and screen tests pass unchanged; four wiring checks now look for a moved line in its new file (`lateJoinHostWiring`, `reconnectWiring`, `pingWiring`, `progressionWiring`).

- After the review: `npx tsx tools/tv/tvBuildViews.ts <out>`: three views, and a barricade across the line between two, looked at. At the line its end is cut off, and its name runs a little into the neighbour's view; both stay readable. The reason plate with its longest texts (a zombie spawn, a 16-letter name, the money) fits at all 5 sizes.

### Not verified

- A real TV, real phones, the feel with real players (16.9).
- The carried building in a forced blackout, and in four views. 16.5 changes the darkness: look at `8b-dark-and-split` again after the merge.

### Notes for the merge

- **`GameScene.ts` (near 16.5):** the field, creation, destruction and one update line of `handsView` (on the TV it runs in place of `ghostView.update`), and the shop's open/close/feed moved to `ui/shopFlow.ts`. No camera, darkness or effect line.
- **`BuildingView.ts`:** the preview's drawing moved to `PlacementPreview.ts`, unchanged. Depth 13, as today.
- `NetSimHost.ts`: now extends `RunRequests`; `applyPlayer` calls `mirrorPlayer`.
- **`controls.json`:** 5 numbers. The digest in `carCorner.test.ts` moved 2808503807 (16.5) → 4034404209 on the tree merged with 16.5 (checked: with master's two balance files 2808503807 comes back).
- **Protocol 19**; next free 20.
- `overlay.css`: one line changes the phone game's shop too: a weapon's name in a very narrow upgrade column is 14 px ("Flamethrower" was cut at 568 × 320 with a notch).
- `tools/tv/tvPages.ts`: its set-up moved to `pagesRig.ts` (run again: no errors). `controllersInRun.test.ts`: its phone moved to `controllerPhone.ts`.

- **Test-only, from 16.5's hand-back:** `RunRoom.screenAway.test.ts` "the save fails and the TV is still away" went red when the autosave was stored first (then the last autosave is rightly kept). It now waits for the autosave and lets both writes fail; a new case checks that fallback. Forced order: red on the old test, green on the new one. The file's other tests with a failing save already fail both writes. `RunRoom.ts` unchanged.

### File List

New: `apps/client/src/controller/{ControllerBuild,ControllerWorld}.ts`, `ControllerBuild.test.ts`; `apps/client/src/net/{tvHands,mirrorPlayer}.ts`, `tvHands.test.ts`; `apps/client/src/render/{PlacementPreview,TvHandsView}.ts`; `apps/client/src/sim/RunRequests.ts`; `apps/client/src/ui/shopFlow.ts`; `apps/server/src/rooms/RunRoom.hand.test.ts`; `tools/bots/{controllerPhone,controllersBuild.test}.ts`; `tools/tv/{pagesRig,tvBuildPages,tvBuildViews,tvHandDelay}.ts`.

Changed: `apps/client/src/controller/{ControllerGame,ControllerHost,controllerLayout,controllerRun}.ts`, `controllerLayout.test.ts`; `apps/client/src/net/session.ts`, `session.test.ts`; `apps/client/src/render/{BuildingView,ghostGlide}.ts`, `ghostGlide.test.ts`; `apps/client/src/scenes/GameScene.ts`; `apps/client/src/sim/NetSimHost.ts`; `apps/client/src/ui/{ControllerScreen,ShopScreen}.tsx`, `shopStore.ts`, `overlay.css`; `apps/server/src/net/{limits,messageGuard}.ts`, `messageGuard.test.ts`; `apps/server/src/rooms/RunRoom.ts`; `packages/shared/src/{index,net/messages,config/balanceSchema}.ts`, `config/balance/controls.json`, `config/balance.test.ts`, `zombies/carCorner.test.ts`; `docs/native/protocol-log.md`; `tools/bots/controllersInRun.test.ts`; `tools/checks/{controllerDomLayout,lateJoinHostWiring,pingWiring,progressionWiring,reconnectWiring}.test.ts`; `tools/tv/{tvPages,tvRig}.ts`; `sprint-status.yaml` (this story's line).

### Change Log

- 2026-12-25: built.
- 2026-12-26: review findings fixed (4 medium, 11 low).
- 2026-12-26: re-review round 1: approved; R1 fixed, R2 deferred.
- 2026-12-26: merged master with 16.5; digest re-pinned. Looked at again with 16.5's darkness: `8b-dark-and-split`, three views, the dividing line. Both carried buildings stay clear in the dark.

## Senior Developer Review (AI)

2026-12-25, a fresh session, head `de589a5`. Outcome: changes needed (0 high, 4 medium, 11 low). The server's money and placement rules hold. Every finding was checked against the code; none was wrong.

- [x] **M1** A double tap on Place bought a second building on a cell the TV hadn't shown. Fixed: `HandSender.shownAt` gives nothing until this pick's first cell is on the TV, and Place then does nothing; nor within 300 ms of the last Place. Test: every gap from 1 to 36 frames on a 50 and a 400 ms line.
- [x] **M2** Undo was lost after the menu, a link blip or a freeze, and an armed one forgotten. Fixed as `GameScene.updateUndo` (standing and shown are two things); nothing of it runs while the line is down or the room waits.
- [x] **M3** A double tap on Upgrade bought two tiers. Fixed: the building's buttons wait when its type changes. The phone game does the same: `deferred-work.md`.
- [x] **M4** A double tap on Close opened ☰. Fixed for every button and every page (list, shop, menu, also when the wave closes them).
- [x] **L1** Rotate then Place at once sent the old rotation. Place waits for the turn.
- [x] **L2** The ping chips lie over Build, Move and Undo on the smallest phone: those wait when the wheel closes.
- [x] **L3** Shop and Build in one frame opened both. One page.
- [x] **L4** From one building over open ground to another: its buttons wait. Only they do now, no longer Shop, Build and Undo, which would have been dead while walking along a row of buildings.
- [x] **L5** The shop's barricade hint says "stand by one of yours" on a controller.
- [x] **L6** Without Chromium the DOM cases are skipped again, not green.
- [x] **L7** Tests: the loser's own text, the bought card's price and sold mark, the chain's second building, the move refusals, the menu's buttons, Upgrade by name, a room without a TV.
- [x] **L8** No object or function made per frame in `ControllerBuild` and `shopFlow`.
- [x] **L9** The TV's round trip is forgotten when it leaves, changes, or the room starts again.
- [x] **L10** A glide of 0 s is at the new spot at once (was NaN).
- [x] **L11** The comment says ms.

### Re-review, round 1 (2026-12-26, head `586c45c7`): approved, two new lows

- [x] **R1** With the TV on a very slow line Place did nothing, without a word, for seconds (5.1 s at a 10 s round trip). The TV's half now counts for at most 250 ms (`controls.json › tv.handTvLagMaxMs`). Test at 3 s and 10 s: red on the old code.
- [ ] **R2** `RepairPanel.close()` forgets the upgrade still waiting for its answer. Shared with the phone game: `deferred-work.md` (owner: main session).

Measured again by the reviewer: standing 15 of 15 exact; walking 40 exact, 5 one step off, 0 more; hand delay median 81 ms, max 117 ms.
- Final commit `ba8951eb` (R1, records): read by the main session, nothing else changed; CI `gate` green. Merged as `f4ef804f` (PR #107).
