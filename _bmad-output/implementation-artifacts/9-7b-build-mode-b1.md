# Story 9.7b: Build mode in B1 (Meaning edge)

Status: in-progress

Second slice of Story 9.7 (UI art): the **build-mode group**, in the designer's pick **B1 Meaning edge**
(`docs/art/photoreal-decisions.md` › "Page 2, build mode: B1 Meaning edge", 2026-11-29, "B1", no changes asked), in the
H1 language built by Story 9.7a (`render/city/hudPlates.ts`, `PlateView`).

## Story

As a player,
I want the build-mode controls (action bar, info lines, placement controls, undo, the open build panel) drawn as the
same H1 plates as the rest of the HUD, each action saying what it does by one meaning colour,
so that build mode reads at a glance and looks like the photoreal Dead City.

## Acceptance Criteria

1. **Look = the approved code** `docs/art/9-7-hud/src/build.ts` with take B1 (`actionButton`, `drawPlace`, `drawUndo`,
   `infoPlate`, `chip`, `glyph`, `MEANING`): every build-mode button is a neutral H1 plate or disc; its meaning colour
   is a thin band at its foot and tints its icon — Place #6fbf73 (green ring on the Place disc), Move #4fc3b4,
   Upgrade / Sell / Take back amber #f0a640 (amounts in amber), Repair #8fc9a0 (dimmed at full HP, as today). Icons
   over Oswald labels. ✕ is steel, not red.
2. **Info lines** on one H1 plate (glass ~0.78) right-aligned above the bar, Oswald 15 / 14 px; two lines at 568 × 320.
3. **Placement:** the title plate "WOOD BARRICADE  $40" (price amber; a refusal reason in red-ish as today), the
   "×6 LEFT" chip, ✕ / rotate discs, the Place disc with the green ring and check ("MOVE" while moving; blocked as today
   with a red ring), the 🔒 badge kept.
4. **Undo:** the H1 disc with the amber time ring.
5. **Open build panel:** its card, cells and the Close cell as H1 plates (the closed cluster is 9.7a's).
6. **Unchanged:** positions, sizes, hit areas, behaviour; ≥ 14 px text, ≥ 44 px buttons; `hudLayout` / `actionBar` /
   `buildBar` / `handCluster` / `undoChip` tests at 568 × 320 … 1920 × 1080 with and without insets.
7. **Baked, no per-frame work:** discs, icons and plates in the `hud_h1_plates` atlas (`addGeneratedTexture`); drawn on
   change only (the undo ring keeps its step-quantised redraw).
8. **Perf** within 2 FPS and +1 ms p95 of master at `?stress=150`.
9. **Verified in Chromium** (Practice solo: place a Wood barricade, close placement, select it), zoomed side by side
   with the page's B1 frames, crops in `docs/art/9-7-hud/verify/`.

Out of scope: centre messages (M1, next story), the shop screen, the long-press ring, the quick tile's ↻ mark.

## Tasks / Subtasks

- [ ] T1 `hudPlates.ts`: discs (place / place blocked / rotate / ✕ / undo) and meaning icons (move, upgrade, repair,
      sell, ✕, cart, more) from the page's `glyph`, baked in the atlas (AC 1, 3, 4, 7).
- [ ] T2 HudScene action bar: plates + icon + label / amount + foot band; dimmed when not valid (AC 1).
- [ ] T3 Info plate with the reason / info lines (AC 2).
- [ ] T4 Placement: title plate (name + amber price, or the reason), chip plate + "×N LEFT", discs (AC 3).
- [ ] T5 Undo disc + amber ring (AC 4).
- [ ] T6 Open panel: card, cells (prices amber Oswald, Shop / More icons), Close (AC 5).
- [ ] T7 Tests, browser crops, perf, gate:fast, test:changed, PR, CI (AC 6, 8, 9).

## Dev Notes

### Current state (master a9d6ed0, after 9.7a)

- `scenes/HudScene.ts`: `layoutActionBar` / `drawActionBar` (Graphics buttons with meaning fills, outlined two-line
  labels via `actionLabel`, `repairInfo` / `repairReason` outlined texts wrapped at `infoMaxW`); `layoutPlacementButtons`
  / `drawHandButtons` / `drawPlacement` / `drawChip` (Graphics circles, glyph texts "⟳" "Place" "✕", the hint line
  `placeHint` = "Wood barricade · $40" or the refusal reason, the chip = `ChipText`); `layoutUndo` / `drawUndo`
  (Graphics disc + ring, "↶" text); `layoutBuildBar` / `drawBuildBar` / `placeBarSlots` / `drawBuildButton` (panel card,
  cells as Graphics tiles, Close).
- Layouts (`actionBar.ts`, `handCluster.ts`, `undoChip.ts`, `buildBar.ts`) are pure and unchanged by this story.
- `chipText.ts`: the chip's text. B1 shows "×6 LEFT" in the chip (the title plate already names the type and price).

### Guardrails

- AGENTS.md §5 / §7, the dead-city-model skill (one light upper left), Phaser 4 types. Reuse `PlateView`, the 9.7a
  H1 texts (`h1Text`), `FIXED_FRAME_PAD` discs.

### References

- Pick: `docs/art/photoreal-decisions.md` › Page 2, build mode: B1 Meaning edge.
- Approved code: `docs/art/9-7-hud/src/build.ts`; page `node docs/art/9-7-hud/src/build.mjs build page-build build`.
- 9.7a: `_bmad-output/implementation-artifacts/9-7a-in-play-hud-h1.md`.

## Dev Agent Record

### Agent Model Used

### Completion Notes List

### File List
