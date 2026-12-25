---
baseline_commit: e3ddd97
---

# Story 16.7: Shop and building with a phone

Status: ready-for-dev

Read first: `epics.md` › Epic 16, `16-3-phones-as-controllers.md`, `docs/art/tv-mode/index.html` (BD A is the pick: shop on the phone, place on the TV), the placement stories 5.18, 5.19 and 5.24 in this folder. The designer tests only at the end (16.9).

## Story

As a player, I want to shop on my phone and place buildings on the TV, so that all four of us can spend at the same time.

## Acceptance criteria

1. In a build phase the controller's free row (`layout.later`) holds **Shop** and **Build**.
2. **Shop:** today's shop on my phone with my cards, items, upgrades, money and refusal texts. Same rules, prices and rerolls. It closes by itself when the wave starts.
3. **Build list:** the buildings I may place, with price, count and limit, greyed out as today (`tileState`, `pickError`).
4. **Carry:** after a pick, my building is shown on the TV in front of my survivor, in my colour, green or red as today. The move stick walks and carries it. The phone shows **Rotate, Place, Cancel**, the name, the price and the reason when it can't stand there.
5. **What I see is what I place:** the building lands on the cell the TV showed when I tapped Place, or the refusal is shown on my phone. It never lands somewhere else without a word.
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
