# Story 9.7f: Results in RS1 Debrief sheet, team first

> **Pick changed 2026-11-29 (designer, in the builder session): "RS1 but move the team stat between the header and run
> reward".** Built as RS1 (one plate, outcome pinned on top, Report a problem + the primary pinned at the foot, one
> scrolling column) with the team table first in the scroll. This changes Story 9.7 AC 3's fixed order to: outcome and
> wave → **team kills and money** → Run rewards → new items and unlocks → seed / city code → Report a problem. The first
> build (RS2 two plates, commit 2277b89) was replaced on the same branch. The ACs below are the RS2 ones as first
> written; where they say "left / right plate", read "one plate, in the order above". F1–F5 and the two owned bugs are
> unchanged.

Status: review

Sixth slice of Story 9.7 (UI art): the **Results screen**, in the designer's pick **RS2 Two plates + F1–F5**
(`docs/art/photoreal-decisions.md` › "Page 6, Results", 2026-11-29, "Ok" to the recommendation; page
claude.ai/artifact/13HNxetqqGigDuKFZGmvuw v1, source `docs/art/9-7-hud/src/results.ts` take `rs2`), in the H1 language of
9.7a–c. Closes Story 9.7's third AC (one fixed order, fits 568 × 320, a layout test) and the deferred items 7.13 L2 and the
Rookie badge over a 7-digit TOTAL.

## Story

As a player,
I want the Results screen to read in one order — how the run ended, what I earned, what I found, how the team did, the
run's seed, and a way to report a problem — on two plates that fit a small phone,
so that I see the important numbers at once and nothing overlaps or is cut off.

## Acceptance Criteria

1. **Fixed order (Story 9.7 AC 3), RS2 two plates (keeps RW1's two cards, contents swapped):** the LEFT plate holds
   outcome and wave (pinned head) → Run rewards → new items and unlocks → Save my progress → install hint (scrolls); the
   RIGHT plate holds the per-player table (kills, money, TL3 Train column) → run seed / city code → Report a problem and the
   amber Back to lobby / Restart (pinned foot). Reading order = left plate top to bottom, then right plate. An empty group
   takes no space.
2. **Look = the approved code** (`results.ts › rs2`) in CSS/Preact (no images): H1 plates (matte charcoal glass, gunmetal
   bevel lit upper left, two corner ticks), Oswald, white numerals, steel labels, amber for Supplies and the accent; the
   wipe title stays red (menus may use red). DW1 / DW2 backdrops unchanged.
3. **Rookie bonus (deferred, owned):** never shares the TOTAL row. It is its own breakdown line "Rookie bonus [×2] +N" with
   the ×2 chip in the bar column (F4: N = run total − the sum of the other lines, so the lines add up to the headline). The
   TOTAL row is alone: crate + "TOTAL" left, the number right (24 px), never covered (7-digit totals included).
4. **7.13 L2 (deferred, owned):** an item row splits into a 14 px kicker ("NEW ITEM", "FOUND IN WAVE 9", "ANA FOUND"; amber
   for a find, the slot colour for a teammate's) and a 17 px name that wraps and is **never clamped** (the row grows); Wear
   it stays a ≥ 44 × 44 button at the row's right. `.rw-item__line`'s text stays the full game line ("Found in wave 9: Cat
   in the backpack") for tests and screen readers.
5. **F1** player names show at least 9 characters at 568 × 320 (today 4). **F2** every text ≥ 14 px at dpr 1 (labels 14,
   lines 15, names 16–17). **F3** a scroll cue in its own 24 px strip under a scrolling region: "MORE ▾" while more is
   below, "END" at the bottom, nothing when it fits; never over a row or button. **F5** "Report a problem" on Results (opens
   10.6's `ReportCard` over Results; Close returns to Results), and a city-code slot "CITY K7QX" beside the seed, shown only
   when the screen carries a city code (Story 11.7 fills it; nothing sets it yet).
6. **Kept:** every Results feature and test id (`run-rewards`, `rewards-items`, `rewards-unlocks`, `unlock-line`,
   `rookie-badge`, `rewards-note`, `rewards-nudge`, `install-hint`, `wear-it`, `wear-failed`, `train-cell`, `dawn`), the
   dawn, Back to lobby / Restart behaviour, Saving… / failed / practice states, YOU row, TL3, slot chips.
7. **Layout model + one layout test:** a pure `layoutResults` (RS2 boxes: plates, pinned head / foot, scroll regions,
   buttons) tested at 568 × 320, 640 × 360, 800 × 360, 844 × 390 with insets 44 / 21 and 1920 × 1080; and the real-browser
   test (`tools/checks/resultsDomLayout.test.ts`) on the busiest and the plainest Results at those sizes: no two visible
   texts / buttons / pictures overlap, everything inside its plate and the safe area, text ≥ 14 px, buttons ≥ 44 px, the
   fixed order, an empty group takes no space, the long item name not clamped, the 7-digit total not covered.
8. Verified in Chromium: before / after crops of the same frames at 568 × 320 and 800 × 360 (busiest + plainest) in
   `docs/art/9-7-hud/verify/rs1-*.jpg`.

## Tasks / Subtasks

- [x] T1 Model (`rewardsModel.ts`): item `kicker` / `name` split, `rookieAmount`, `scrollCue()`, RS2 `layoutResults`,
      `RW_TEXT_PX` ≥ 14; tests (`rewardsModel.test.ts`, `rewardsMeta.test.ts`).
- [x] T2 `ResultsScreen.tsx`: RS2 markup (left = rewards card with the outcome head; right = team card with seed / city,
      Report, primary), rookie line, TOTAL row, item rows, scroll cues, Report card overlay, optional `cityCode`.
- [x] T3 `overlay.css` Results section only (9.7e edits the shop section): H1 plates, Oswald, sizes; end marker comment
      so `resultsLayoutCss.test.ts` scans only the Results block.
- [x] T4 Tests: `resultsLayoutCss.test.ts`, `resultsDomLayout.test.ts` (busiest + plainest, 5 sizes, overlap / order /
      font / buttons / clamp / total), keep `wearItDomLayout`, `installHintDomLayout` and the wiring tests green.
- [x] T5 Browser crops, gate:fast, test:changed + DOM checks, PR, CI.

## Dev Notes

- **Current state (master c2c635d):** `ResultsScreen` draws RW1: the team card (`rw-card--team`: kicker + title + wave,
  `.rw-table-wrap` table, foot with seed + `rw-btn`) left and `RunRewardsCard` (`rw-card--rewards`: "Run report / Run
  rewards" head, `.rw-body` scroll with supplies group, items, unlocks, nudge, install hint) right. The rookie badge
  shares `.rw-totalrow` with the total (at 568 the crate sits on the first digit of 1,234,567). Item rows put text and
  Wear it side by side; the line is clamped to two lines. Fonts 11–13 px system-ui; names cut to 4 letters at 568.
- **What changes:** the outcome head moves into the rewards card's head; the team card loses its head and gains the seed
  / city row and a foot with Report + primary. `RunRewardsCard` stays exported (gets an optional `head`).
- **Must keep:** the stores and effects (`wearItStore.reset` on a new Results, the install-hint effect, the dawn's rAF),
  the `metaWiring` source strings (`rewardsView(rewards, screen.online, screen.seed, undefined, (slot, seatId) =>
  resultName(screen.rows, slot, seatId))`), `wearItWiring` (`if (screen.kind === "results") wearItStore.reset();`).
- **Rules:** AGENTS §5 / §7 — no gameplay numbers inline (layout px are UI numbers, in `rewardsModel.ts`), NR-1 (no
  storage), NR-2 (no `location.origin`), exact pins (none added). Oswald 500 / 600 / 700 are loaded by `main.ts`.
- References: pick and page as above; `9-7a-in-play-hud-h1.md`, `9-7c-messages-m1.md`; `deferred-work.md` › 7.13 L2.

## Dev Agent Record

### Agent Model Used

Claude (builder session, Story 9.7f).

### Build choices (B-codes, builder's pick; for the designer / reviewer)

- **B1 Seed / city code stays after the rewards** (just before Report a problem): only the team moved, as asked.
- **B2 Run rewards in two columns** (headline + TOTAL left 196 px, breakdown right) when the plate's content is ≥ 480 px
  (568 × 320 without insets and up), as on the RS1 page; one column below that (568 with 44 px side insets).
- **B3 Team kicker colour:** a teammate's find keeps its slot colour, now on the kicker ("ANA FOUND"); the name stays white.
- **B4 Cue strip is not a button** (20 px tall, `aria-hidden`).
- **B5 Item sub-lines keep the game's parentheses** ("(survived wave 5)").
- **B6 Report on Results** opens 10.6's `ReportCard` in the Settings modal wrapper at z-index 6; Cancel / Esc / Close
  return to Results; a new Results closes it.

### Completion Notes List

- RS1 team first, in Preact / CSS: `RunRewardsCard` is the one plate (`rw-card--rewards`, `run-rewards`): `head` pinned,
  then a `Scroller` (F3 cue) holding `team` → Run rewards → items / unlocks → nudge → install hint → `tail` (seed / city
  code, `cityCode` on the results screen), then `foot` pinned (Report a problem 200 × 44 left, the primary 200 × 44 right).
- Model: `splitItemLine`, `rookieAmount` (F4), `scrollCue`, RS1 `layoutResults` (plate, head, scroll, report, button) +
  RW_* constants, `RESULTS_ORDER` = outcome, team, rewards, items, seed, report.
- CSS: all Results rules in ONE section ("Story 9.7f: Results in RS1" … "End of Story 9.7f's Results section"); the old
  RW1, nudge / install and items / unlocks blocks were folded in. No shop rules touched.
- Tests: `rewardsModel.test.ts` (layout at 5 sizes × 2 inset sets, 1 px sweep, F2 / F3 / F4 / 7.13 L2),
  `resultsLayoutCss.test.ts` (CSS = model numbers, no text < 14 px, no line clamp, old badge rules gone),
  `resultsDomLayout.test.ts` (the Story 9.7 AC 3 layout test: plainest, busiest, short names, worst endless × 5 sizes ×
  with / without insets: no overlap, inside, text ≥ 14 px, buttons ≥ 44, fixed order, empty groups take no space, no
  clamp, TOTAL not covered, F1; Report opens / Esc closes). Mutation-checked on the RS2 build (line clamp, TOTAL row
  pulled up: both fail). `wearItDomLayout`, `installHintDomLayout` unchanged and green.
- Verified in Chromium: before / after crops `docs/art/9-7-hud/verify/rs1-{busy,short}-{568,800}.jpg`,
  `rs1-busy-*-end.jpg`. Not verified: real phones.

### File List

- apps/client/src/ui/ResultsScreen.tsx, rewardsModel.ts, uiState.ts, overlay.css (Results section only)
- apps/client/src/ui/rewardsModel.test.ts, rewardsMeta.test.ts
- tools/checks/resultsDomLayout.test.ts, resultsLayoutCss.test.ts, accountUpgradeWiring.test.ts
- docs/art/9-7-hud/verify/rs1-*.jpg; _bmad-output/implementation-artifacts/9-7f-results-rs2.md, sprint-status.yaml
