# Story 9.7f: Results in RS1 Debrief sheet, team first

> **Pick changed 2026-11-29 (designer, in the builder session): "RS1 but move the team stat between the header and run
> reward".** Built as RS1 (one plate, outcome pinned on top, Report a problem + the primary pinned at the foot, one
> scrolling column) with the team table first in the scroll. This changes Story 9.7 AC 3's fixed order to: outcome and
> wave → **team kills and money** → Run rewards → new items and unlocks → seed / city code → Report a problem. The first
> build (RS2 two plates, commit 2277b89) was replaced on the same branch. The ACs below are the RS2 ones as first
> written; where they say "left / right plate", read "one plate, in the order above". F1–F5 and the two owned bugs are
> unchanged.

Status: done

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

## Senior Developer Review (AI)

**Reviewer:** fresh review session, 2026-11-29, light `gds-code-review` (one checker: Acceptance Auditor + Edge Case Hunter) on
PR #63 head 20d1e42 merged with master (merge was a no-op: the branch already contains master). Reviewed against **RS1 team
first** as built (header note), Story 9.7 AC 3's new order (outcome → team → Run rewards → items / unlocks → seed / city →
Report), the owned 7.13 L2 + rookie-over-TOTAL items and F1–F5.

**Verdict: CHANGES (lows only; no high or medium).** Every existing Results feature still works and the layout tests do test what
they claim. Four lows to fix (L1 to L4); the nits are optional.

### Findings

- **L1 (low, AGENTS §5 no inline gameplay numbers): the Rookie chip is a hard-coded "× 2".** `ResultsScreen.tsx:322`
  `<span class="rw-rookie__x">× 2</span>`, but the multiplier lives in balance config (`PROGRESSION.supplies.rookieLift.multiplier`,
  `packages/shared/src/meta/supplies.ts:53`). *Failure:* the balance moves to × 3 → the chip still says × 2 while the line's
  amount (F4: total − other lines) shows the × 3 bonus. *Fix:* add `rookieX: \`× ${cfg.rookieLift.multiplier}\`` (or the number)
  to `RewardsView` in `rewardsView` (it already gets `cfg`) and draw that; one model test.
- **L2 (low, edge case): a player name with ": " splits a teammate's find wrong.** `rewardsModel.ts:84–89` splits every row's
  `text` at the first ": ", and `playerNameSchema` allows ':' (`messages.ts:228`). *Failure:* teammate "Bo: K" finds the Teddy
  bear → text "Bo: K found: Teddy bear" → kicker "BO", name "K found: Teddy bear". *Fix:* in `metaRows` set `kicker` / `name`
  per row from the parts (`${who} found` / `t.name`, `Found in wave ${l.wave}` / `l.name`, `New item` / `n.name`); keep
  `text` as the whole line; add the "Bo: K" case to the 7.13 L2 test.
- **L3 (low, regression vs master): a teammate's Collector row lost its slot colour.** "Ana found the bag" has no ": ", so no
  kicker, and the slot colour is now only on the kicker (`ResultsScreen.tsx:352–355`); master coloured the whole line. B3 says a
  teammate's find keeps its slot colour. *Fix:* give that row a kicker (e.g. kicker `${who} found`, name "the bag") or colour the
  name when `kind === "team"` and there is no kicker.
- **L4 (low, keyboard): the Report card is not keyboard-modal.** Probe (800 × 360, busiest): after clicking Report a problem,
  focus stays on the Report button behind the card; Tab goes OUT: Back to lobby → IN: textarea / Send / Cancel → OUT: outcome,
  Wear it ×3. A keyboard player can press Back to lobby or Wear it behind the open card. Esc does close it and Results comes
  back (also tested). *Fix:* focus the note on open, set `inert` on the `.results.rw` dialog while `reporting`, and on close put
  focus back on the Report button.
- **N1 (nit, test gap):** "an empty group takes no space" is checked only via the practice case's `groups == ["supplies"]`;
  every online case has `lockedUsed`, so an online run with no items / unlocks is never measured. Add one online case without
  meta or lockedUsed.
- **N2 (nit, for the designer, not a defect):** at 568 × 320 with four players the first view is the head + about 3.5 team rows
  + MORE; Run rewards and the TOTAL are reached only by scrolling (same in the builder's `rs1-busy-568.jpg`). This is what the
  picked order does at that height.
- **N3 (nit):** at 1920 × 1080 the plate fills the full height, which leaves about 200 px of empty plate above the foot (busiest)
  and more for the plainest. Matches the model (`layoutResults` H = full height); fine if the RS1 take does the same.
- **N4 (nit):** the own Collector row splits as kicker "COLLECTOR" + name "you have every surprise item" (lower-case start).

### E8-A3 claim check

| Claim (task line / Dev Notes / Completion Notes) | Evidence |
|---|---|
| `RunRewardsCard` stays exported, gets optional head (+ team / tail / foot) | `ResultsScreen.tsx` `export function RunRewardsCard({ view, head = null, team = null, tail = null, foot = null, … })` |
| `wearItStore.reset` on a new Results kept | `if (screen.kind === "results") wearItStore.reset();` in the `[screen]` effect |
| metaWiring string kept | `rewardsView(rewards, screen.online, screen.seed, undefined, (slot, seatId) => resultName(screen.rows, slot, seatId))` present; wiring tests green |
| install-hint effect and dawn rAF kept | both effects unchanged in the diff; `installHintDomLayout` green |
| Oswald 500 / 600 / 700 loaded by `main.ts` | `main.ts:5–7` imports `@fontsource/oswald/{500,600,700}.css` |
| `cityCode` optional; nothing sets it yet | `uiState.ts:48`; grep: only `ResultsScreen.tsx:140–142` reads it, no writer |
| B6: Report opens 10.6's `ReportCard`; Cancel / Esc / Close return; a new Results closes it | `setReporting(false)` in the `[screen]` effect; `onClose={() => setReporting(false)}`; DOM test + my probe: Esc → card gone, Results there |
| B4: cue strip `aria-hidden`, 20 px (+4 margin = 24) | `Scroller` `aria-hidden="true"`; `resultsLayoutCss` asserts height + margin = RW_CUE_H |
| B2: two columns from 480 px (left 196) | `@container rw-sheet (min-width: 480px)` + `grid-template-columns: 196px …` asserted; seen at 1920 |
| `RESULTS_ORDER` = outcome, team, rewards, items, seed, report | `rewardsModel.ts` constant; DOM test compares drawn `data-order` to it |
| CSS: one Results section; old RW1, nudge / install, items / unlocks blocks folded in; no shop rules touched | overlay.css hunks: 1578–2309 (the section) + three deletions at old 2746 (`.rw-nudge`…), 2910 (`.rw-group--items/unlocks`), 3020 (`.rw-group--unlocks`, `.rw-unlock`): all `rw-*` only; no non-Results selector added or removed (grep of the diff) |
| Mutation-checked (line clamp, TOTAL covered both fail) | Re-probed on this RS1 build: appended `-webkit-line-clamp:1` on `.rw-item__name` → busiest 568 fails "Firefighter helmet" clamped; a `::after` over `.rw-totalrow` → fails `expected 'rw-totalrow' to be ''`. Reverted. |
| `wearItDomLayout`, `installHintDomLayout` unchanged and green | not in the diff stat; ran: green |
| "Rookie bonus never shares the TOTAL row; TOTAL alone" | markup: `rw-line--rookie` in `ul.rw-lines`, `p.rw-totalrow` holds crate + label + number only; CSS test bans `.rw-rookie {` / `.rw-total {` |
| No storage / `location.origin` (NR-1 / NR-2) | grep of the diff: none |

### What I ran

- `VITEST_MAX_WORKERS=3 npm run gate:fast`: typecheck, lint OK; unit 591 files / 5655 tests passed (58 skipped); release:check OK.
- Slow: `resultsDomLayout`, `wearItDomLayout`, `installHintDomLayout`: 3 files, 87 tests passed, none skipped (Chromium ran).
- My own Playwright pass (own Vite on port 5391): busiest (4 long names, 7-digit money / TOTAL, rookie, 2 new items + a long
  find + a **teammate's find**, Wear it, unlock line, District 2, nudge, city code), plainest (practice wipe), **online wipe**
  and **failed save on a lost run**, at 568 × 320, 640 × 360, 800 × 360, 844 × 390 (each with and without 44 / 21 insets) and
  1920 × 1080, top and scrolled to the end. No overlap or clipping seen; Wear it 92 × 44; cue MORE → END and none when it fits;
  failed shows "Couldn't save this run" with the items; matches `verify/rs1-*.jpg`.

### Not verified

Real phones (iOS safe-area env values, Android Chrome); the actual Report send (network); a Results with `cityCode` set by
Story 11.7 (no writer yet); the designer's confirmation of RS1-team-first (main session owns it); PR #63's CI run (not checked
by me).

### Re-review 1 (narrow, fix commits only)

**Scope:** commits on story-9-7f since 20d1e42, head 4caeb84 (master with 9.7e merged in): dd68818 L1, f0adcfc L2, 017303f L3,
b81a17a N4, 2f97fe9 L4, a8363d0 N1, 30f51d2 N3. I tried to break each fix. No fresh full gate.

**Verdict: CHANGES (2 lows, both from N3).** L1–L4, N1 and N4 hold.

- **RR1-L1 (low, created by N3 30f51d2): a short Results that fits shows a scroll cue ("END").** With the plate sized to its
  content, the scroll region can end up 1–2 px shorter than its content (sub-pixel heights), and `scrollCue` only allows +1.
  *Probe:* online wipe, 2 players, nothing found, 1920 × 1080: scroll `clientHeight 225 / scrollHeight 227`, last child's bottom
  at 225.4, no margins → the cue `data-cue="end"` shows in its 24 px strip on a plate that has room to spare (screenshot
  checked). F3 says nothing when it fits. Plainest is 135 / 136, which only just passes. The DOM test misses it because it never
  checks for no cue. *Fix:* allow a few px in `scrollCue` (e.g. `scrollHeight <= clientHeight + 3` → "none", with the same
  tolerance for "end"), or round the scroll region's height up. Then add a DOM assert: no cue when the plate is shorter than the
  safe area.
- **RR1-L2 (low, created by N3): the plate jumps when the rewards arrive, and the buttons move with it.** The plate is centred
  and as tall as its content, so when Saving… turns into the rewards the whole plate re-centres. *Probe:* 2-player online run,
  Saving… → saved + 1 new item. At 1920 × 1080 the head goes from y 403 to 339 and Report / Back to lobby from 633 to 697. At
  844 × 390 the head goes from 58 to 21 and the buttons from 288 to 325 (37 px). An online wipe has no dawn, so Results usually
  shows Saving… first. A tap aimed at Back to lobby just as the rewards land can hit the content instead. *Fix (main session /
  designer to pick):* keep the foot still: anchor the plate to the bottom of the safe area (`align-items: flex-end`) or give it
  a min-height that covers the usual saved content. Alternatively, accept the jump only on large screens and keep
  `align-items: stretch` below some height (e.g. ≤ 500 px).

**Fixes checked (citation or probe each):**

| Fix | Check |
|---|---|
| L1 dd68818 `rookieX` from `cfg.rookieLift.multiplier` | `rewardsModel.ts` `rookieX: rewards.rookie ? \`× ${cfg.rookieLift.multiplier}\` : ""`; ResultsScreen draws `{view.rookieX}`; test proves × 3 with a × 3 cfg and "" without the bonus. Earlier probe showed "× 2" drawn. OK |
| L2 f0adcfc per-row kicker / name | `splitItemLine` removed; every row in `metaRows` sets `kicker` / `name` from its parts; test has "Bo: K" → kicker "Bo: K found", name "Teddy bear". Rows checked: new item, found, own Collector, lost (kicker "" + name = the failed line), teammate find, teammate Collector, "A teammate" fallback (kicker "A teammate found"), slot ≥ 4 (no colour). Unlocks / districts / the lockedUsed line are not item rows (separate render, unchanged). No row is left with a wrong kicker or name. OK |
| L3 017303f teammate Collector kicker | `kicker: \`${who} found\`, name: "The bag"`; `slot` kept → kicker coloured (test asserts slot 1). OK |
| N4 b81a17a | own Collector name "You have every surprise item"; `text` unchanged (tests / screen readers). OK |
| L4 2f97fe9 Report card holds the keyboard | Probes at 800 × 360. Open → focus in the textarea, `.results.rw.inert === true`. Tab ×8 and Shift+Tab ×8 cycle textarea → Send → Cancel → BODY (the browser's own stop) and never reach Results. A click on Back to lobby's spot hits the modal backdrop: no `lobbyReturn` request, card stays. A new Results while open → card gone, `inert` false and no attribute, focus on Report. Report open → start screen → Results again → no card, not inert. Cancel → not inert, focus on Report. A re-render while open (account store push) keeps focus and the typed note. OK |
| N1 a8363d0 | new "online wipe, nothing found or unlocked" case asserts `groups == ["supplies"]` and no unlock line at all 10 frames. OK |
| N3 30f51d2 | Pinned head / foot and scrolling hold at 568 × 320 … 1920 × 1080 with and without insets for busiest / plainest / online wipe: plate inside the safe area and centred; head and foot inside the plate; scroll + cue never over the foot; overflowing content ⇒ plate at full safe-area height (all 27 frames). But RR1-L1 and RR1-L2 above. |
| 9.7e merge into this branch | `ResultsScreen.tsx`, `rewardsModel.ts`, `uiState.ts`, `tools/checks/results*` unchanged between 54d892d and 4caeb84. The overlay.css Results section is byte-identical. No rule outside it that names `rw-` / `results` / `game-over` was added. The only new non-shop selector is `@container shop-col`. Results unchanged. |

**Ran:** `resultsDomLayout` + `wearItDomLayout` + `installHintDomLayout`: 97 / 97 passed (Chromium). `rewardsModel`,
`rewardsMeta`, `resultsLayoutCss`, `accountUpgradeWiring`, `rewardsWiring`: 46 / 46 passed. Client typecheck clean. Own
Playwright probes on Vite port 5391.

**Not verified:** real phones. Whether the rewards arrive after Results shows on a real server (I assume they do on a wipe).

### Main session close-out (2026-11-29)

- Pick: RS1 Debrief sheet, team first (designer, said in the builder session, confirmed to the main session "Yes all"); replaces the earlier RS2 "Ok". Story 9.7 AC 3's order updated in epics.md.
- Review: CHANGES (4 lows) → fixed; narrow re-review 1: fixes hold, but N3 (plate hugs its content) caused RR1-L1 (cue on a fitting Results) and RR1-L2 (buttons jump when rewards arrive). Main session's call: revert N3 (94fe314, exact `git revert` of 30f51d2; empty plate at 1920×1080 accepted as a nit) + a DOM assert that no cue shows when content fits (3b78aa5, fails with N3 re-applied). Checked by the main session (diff read, PR CI green on 3bac070) instead of a second round (AGENTS §3).
- Merged PR #63 with a merge commit (d70e8da).
