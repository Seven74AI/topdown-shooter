# Story 9.7b: Build mode in B1 (Meaning edge)

Status: done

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

- [x] T1 `hudPlates.ts`: discs (place / place blocked / rotate / ✕ / undo) and meaning icons (move, upgrade, repair,
      sell, ✕, cart, more) from the page's `glyph`, baked in the atlas (AC 1, 3, 4, 7).
- [x] T2 HudScene action bar: plates + icon + label / amount + foot band; dimmed when not valid (AC 1).
- [x] T3 Info plate with the reason / info lines (AC 2).
- [x] T4 Placement: title plate (name + amber price, or the reason), chip plate + "×N LEFT", discs (AC 3).
- [x] T5 Undo disc + amber ring (AC 4).
- [x] T6 Open panel: card, cells (prices amber Oswald, Shop / More icons), Close (AC 5).
- [x] T7 Tests, browser crops, perf, gate:fast, test:changed, PR, CI (AC 6, 8, 9).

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

Claude (builder session, Story 9.7b).

### Zoomed side by side (game left, the page's B1 frame right)

Practice solo `?solo&loadout=smg:2,shotgun&wallet=3000`. The scenario picks the Wood barricade (quick tile), places it,
closes placement (undo shows), then selects it (action bar). Vite ran on its own port; Chromium at DPR 2. Crops are in
`docs/art/9-7-hud/verify/`:

- Placement: ![](../../docs/art/9-7-hud/verify/b1-place-568.jpg) ![](../../docs/art/9-7-hud/verify/b1-place-800.jpg)
- Action bar + info plate: ![](../../docs/art/9-7-hud/verify/b1-select-568.jpg) ![](../../docs/art/9-7-hud/verify/b1-select-800.jpg)
- Undo: ![](../../docs/art/9-7-hud/verify/b1-undo-568.jpg) ![](../../docs/art/9-7-hud/verify/b1-undo-800.jpg)
- The open build panel (`&unlocks=all`; the page has no panel frame, game only):
  ![](../../docs/art/9-7-hud/verify/b1-panel-568.jpg) ![](../../docs/art/9-7-hud/verify/b1-panel-800.jpg)

The info lines fit in two lines at 568 × 320. Differences from the page, on purpose:
- The chip plate is the chip's full tap rect (160 × 32 px, 120 px on a short screen); the page drew a text-sized chip.
- The action labels sit at the page's offsets (label 32 / 38 px, amount 47 px, band 4 px from the foot).
- The ⚙ over the title in the crops is the dev cheats button (dev builds only).

### Perf (`?stress=150`, release builds of master a9d6ed0 and this branch, 4 cores, software WebGL)

| scene | CPU | target | avg FPS (rounds) | mean FPS | p95 ms (mean) | load |
| --- | --- | --- | --- | --- | --- | --- |
| stress | 1× | master | 16.2 / 16.3 / 16.4 | 16.3 | 72.3 | 1.0–1.6 |
| stress | 1× | branch | 15.6 / 16.5 / 17.4 | 16.5 | 66.7 | 1.2–1.7 |
| stress | 4× | master | 11.5 / 11.2 / 11.5 | 11.4 | 100.1 | 1.3–1.9 |
| stress | 4× | branch | 11 / 11.2 / 11.7 | 11.3 | 105.6 | 1.6–1.8 |
| stress (rerun, 5 rounds) | 4× | master | 11.3 / 12.1 / 11.3 / 12.8 / 13.3 | 12.2 | 96.7 | 1.2–2.2 |
| stress (rerun, 5 rounds) | 4× | branch | 12.1 / 12.2 / 11 / 12.3 / 13.1 | 12.1 | 100.0 | 1.5–1.9 |

- FPS is within 2 of master at both speeds.
- The 4× p95 only takes a few values here (83.4 / 100 / 105.6 / 116.6 ms). In the 5-round rerun, master and branch had
  the same p95 in 4 of 5 paired rounds; the mean gap comes from one round (master 83.4 vs branch 100).
- In 9.7a's run the 111.1 / 105.6 pair went the other way.
- I read this as noise, not a cost. The stress scene shows the wave HUD, not build mode, so it doesn't exercise this
  story's changes at all.

### Completion Notes List

- `hudPlates.ts`:
  - New frames in the 9.7a atlas: the B1 discs (Place with the green ring and check; Place blocked with a red ring and a
    grey check; ⟳; steel ✕; undo with an amber arrow).
  - Meaning-tinted 28 px icons (move, upgrade, repair, sell / take back, ✕, cart, more), drawn with the page's `glyph`.
  - `MEANING` / `MEANING_HEX` colours.
- HudScene, action bar:
  - Each button is a `PlateView` (✕ without ticks) with its meaning icon, an Oswald label (upper case, shrunk to fit a
    narrow plate), the amount in amber or "full HP" in grey, and a 2.5 px meaning band at the foot.
  - A button that can't act now dims as a whole (0.5).
  - The old Graphics are kept only so the layout code still runs; they are never drawn.
- Info: one plate (alpha 0.78) behind the red reason, the first info line (Oswald 15 px, white) and the "→ …" line
  (14 px, grey), right-aligned 11 px inside. The plate's right / bottom edges are the layout's info anchor, and the text
  wraps at `infoMaxW − 22`.
- Placement:
  - The title plate "WOOD BARRICADE  $40" (price amber), split from the hint line. A moving building or a refusal
    reason (red-ish) shows whole.
  - The chip plate, with "×6 LEFT" (amber "↩ CARRY" when pinned).
  - The discs. "PLACE" / "MOVE" is an Oswald label under the check. The 🔒 badge is unchanged.
- `chipText.ts`: carrying now reads "×{n} left" (the title plate names the type and its price). Pinned and moving texts
  are unchanged. Tests updated.
- Undo: the baked disc, with the amber time ring just outside its rim (r + 1.5 px, 3 px, dark track). The ring is still
  redrawn only when its 1/120 step changes.
- Open panel: the card is an H1 plate. Every cell is a plate with an amber Oswald price. Shop shows a cart over an amber
  "SHOP", More a chevron over "MORE". Close is the same plate as Build (✕ + "CLOSE"). The title reads "BUILD" (steel).
- Unchanged: every layout function, hit rect and visibility rule; actionBar / buildBar / handCluster / undoChip /
  hudLayout tests pass untouched.
- Gate: `npm run gate:fast` exit 0 (5637 passed, release build + cheat scan passed). `npm run test:changed`: 26 files,
  412 tests passed.

### Not verified

- Real phones, the Canvas renderer and a lost-context restore of the atlas.
- Upgrade and Sell buttons in the game: Practice's barricade showed Move / Repair (full HP) / Take back. They use the
  same code path with their own icon and colour.
- A blocked Place (red ring), the 🔒 badge, a pinned "↩ CARRY" chip, and a moving building's "MOVE" label.
- The More cell of the panel (it needs more than 7 types on a page).

### Open questions

- The chip reads only "×6 LEFT" (the page). While a spot is refused, the title plate shows the red reason, so the type's
  name is not on screen then. Is that OK, or should the reason move into the chip?

### Senior Developer Review (AI)

Fresh light review of PR #60, 2026-11-29: **CHANGES**, one medium finding. The rest is clean: rects equal master in every
state, no per-frame work, and the reviewer measured build mode's frame time master vs branch, within noise.

- **M1 (medium, new in this PR), fixed:** `layoutActionBar` reset `shownActSrc[i]` but not `shownActLabel[i]`. After a
  re-layout with the bar open (resize, rotation, or the button set changing, e.g. selecting a building with Upgrade
  after one without), an unchanged label and its amount stayed at their old spot, off their plate. Now both are reset,
  so every label is placed again.
  - Source check in `tools/checks/hudPlatesWiring.test.ts`: it fails with the reset removed and passes with it.
  - Crop of the bar opened at 800 × 360 then resized to 568 × 320:
    ![](../../docs/art/9-7-hud/verify/b1-select-resized-568.jpg)
- **L1 (low), fixed:** the action label no longer shrinks to fit (it could go under 14 px). It stays at the 14 px base.
  The widest labels are now "UPGRADE…" (69 px) and "TAKE BACK" (68.5 px) in Oswald 14 px 600, both inside the 78 px
  plate (see L1-a).
- **L2 (low, older than this PR), logged:** the pinned "↩ CARRY · WOOD BARRICADE" chip shrinks to about 12 px at
  800 × 360 (master: about 11 px). Logged in `deferred-work.md`, owner: the next build-mode HUD change.
- **Nit, not done:** the old objects that are never shown any more (`actBtns`, `panelCard`, `placeChip`, `undoGlyph`,
  `barGlyphs`) are left in place. Removing them touches layout bookkeeping and visibility code in several places, so it
  isn't trivial; they cost one hidden object each.
- M1 gets one narrow re-review.
- **Re-review round 1** (03808a6, 2026-11-29): the M1 fix is **CLEAN**. Labels and amounts stay on their plates after
  resizes and button-set changes, with or without a deselect, and the revert reproduces the bug.
  - **L1-a (low), fixed:** with no shrink, the pending-upgrade label "Upgrading…" (`repairPanel.ts`) was 84 px on the
    78 px plate, about 3 px past each edge, during the one round trip an upgrade waits online.
  - Shortened to "Upgrade…": 69 px, the width of "TAKE BACK", which already ships. Measured in Chromium with the game's
    Oswald 600 face at 14 px and 0.8 px letter spacing: "UPGRADING" 74.6 px would leave only 1.7 px each side, on the
    bevel.
  - `repairPanel.test.ts` and `actionBar.test.ts` pin the new text. There is no test that pins label widths in pixels
    (the client tests have no canvas); the widths are recorded here and in the code comment.

### File List

- apps/client/src/render/city/hudPlates.ts
- apps/client/src/scenes/HudScene.ts, chipText.ts, chipText.test.ts, hudModel.ts (comment)
- docs/art/9-7-hud/verify/b1-*.jpg (+ b1-select-resized-568.jpg, review M1)
- tools/checks/hudPlatesWiring.test.ts (review M1)
- _bmad-output/implementation-artifacts/deferred-work.md (review L2)
- _bmad-output/implementation-artifacts/sprint-status.yaml, 9-7b-build-mode-b1.md

### Main session close-out (2026-11-29)

- The re-review L1-a fix c62a2d4 (pending-upgrade label "Upgrading…" → "Upgrade…", 69 px on the 78 px plate; tests
  updated) was checked by the main session: diff read, no other "Upgrading" left in apps/tools/packages. PR #60 merged as
  ea3ff76 (CI run 46226072802 green).
