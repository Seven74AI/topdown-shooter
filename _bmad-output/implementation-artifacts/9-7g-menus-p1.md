# Story 9.7g: Menus in P1 (Field plates)

Status: review

Fifth slice of Story 9.7 (UI art): the **menu screens**, in the designer's pick **P1 Field plates** on every screen
(`docs/art/photoreal-decisions.md` › "Page 5, menus: P1 Field plates on every screen + MF1–MF7", 2026-11-29, "For page 5,
all P1 field plates and yes to all"), in the H1 language of 9.7a–9.7c and the shop's S1 (9.7e).

## Story

As a player,
I want the Start screen, the lobby, the evac vote, the survivor editor and the Progress hub to be the same plates as the
HUD and the shop, with every word readable on a small phone,
so that the whole game feels like one finished kit.

## Acceptance Criteria

1. **Look = the approved code** `docs/art/9-7-hud/src/menus.ts` (take P1, kit `P1`: `plateP1`, `amberFace`, `band`, `tab`,
   `kicker`, `tag`, and the screen painters `drawStart`, `drawLobby`, `drawVote`, `drawEditor`, `drawProgress`), built in
   the game's Preact overlay + CSS (`apps/client/src/ui/overlay.css`), not images:
   - every panel, card, tab, row and button is the **H1 plate**: charcoal glass (`rgba(17,19,22,0.88–0.9)`), gunmetal
     bevel `#6b727b → #262a2f` lit from the upper left, the two corner ticks (`#a7aeb6`, 8 px, 1.5 px), radius 3–4,
     soft shadow down-right;
   - the screen's **one main action** is a filled amber plate (`#f6b450 → #d8892c`, dark text #1d1407): Create game,
     Ready (guest / not ready), Start (host, when it can start), Done;
   - **meaning bands (B1)** at a button's foot: Leave red (`#e0483e`, red allowed in menus); a selected tab amber;
   - Oswald 600 caps for titles, labels, tabs and buttons, system 14–15 px for sentences; amber for Supplies, prices
     and the district kicker; white `You` tag + white keyline kept (never the orange accent);
   - pictures (lobby survivors, editor previews, unlock icons) sit in a **dark well** cut into the plate.
2. **Screens:** Start (+ a saved game), Lobby (host / guest; SC3 cards, DP2 line), Evac vote (voting + result beat on
   the **M1 plate banner**: kicker "EVACUATION · N S" / "VOTE CLOSED", title 26 px, one line 15 px, amber foot; chips
   28 px with a slot-colour edge; stakes on one plate with the amounts amber; EXTRACT / STAY filled green / red plates
   with the bevel; ring timer an H1 disc), Survivor editor (ED1 + LK2 + LS1), Progress (Unlocks + Training TR1).
3. **Unchanged:** every layout (`lobbyLayout`, `layoutEvacVote` and the vote's button rects, PH1 / ED1 grid), every id,
   `data-testid`, text and position, the slot colours, EX1's green / red, the Preact structure (only small additions
   below). Start is the one screen that may re-flow (it was never part of a layout pick).
4. **Fixes (all yes):**
   - **MF1** Start fits 568 × 320 with a saved game: name + Create game on one row, code + Join on the next (labels kept
     as real `<label>`s inside the field plates), saved game row, then Practice solo / Progress / Settings — all visible
     at 568 × 320 with insets 44 / 21 (it still scrolls if a keyboard or an error line needs it).
   - **MF2** No ghost of the boot title behind the Start screen: Start's backdrop is opaque.
   - **MF3** All text on these screens ≥ 14 px; the menu DOM checks' floor goes from 11 to 14 px (hub, training) and a
     new one covers Start / Lobby / Vote.
   - **MF4** The lobby's squashed share link line is dropped (Copy / Share carry the link).
   - **MF5** Editor: the colour row shows that it scrolls (fade + "›" at the panel edge while more swatches are hidden),
     and the tile grid fades at its foot while rows are hidden.
   - **MF6** Progress list: a fade and a "▾ N more" chip while rows are below the fold (N = rows not fully shown).
   - **MF7** Start and the vote join the kit (above).
5. Rules: AGENTS §5 / §7 (NR-1, NR-2: no new storage or origin use), Story 1.8 sizes (text ≥ 14 px, buttons ≥ 44 px),
   Epic 7 R9: each screen in a real-browser layout test at 568 × 320, 640 × 360, 800 × 360, 844 × 390 with insets 44 / 21.
   Verified in Chromium: before / after crops at 568 × 320 and 800 × 360 in `docs/art/9-7-hud/verify/p1-*.jpg`.

Not in scope: Settings, Account, Report, the district sheet, the players menu, the in-run menu and the ping icons (not on
the page); HudScene (9.7d) and the shop (9.7e) and Results (9.7f) sections of `overlay.css`.

## Tasks / Subtasks

- [x] T1 Shared P1 plate CSS block (`--h1-*` variables, same names and values as 9.7e's shop, scoped to the menu roots;
      the bevel as a padding-box / border-box gradient like 9.7e; corner ticks as background layers so no element's
      `::before` / `::after` is taken).
- [x] T2 Start: P1 layout (MF1, MF2, MF7), saved game row; ids `start-name`, `start-code`, test ids kept.
- [x] T3 Lobby: P1 panels, cards, tags, buttons; Leave red band; Start / Ready amber; MF4 link dropped.
- [x] T4 Evac vote: M1 plate head (kicker added), chips, stakes plate, plate buttons, ring disc; rects unchanged.
- [x] T5 Editor: P1 panels, wells, tiles, swatches; MF5 scroll cues (class toggled from a measure on mount / resize /
      scroll, no per-frame work).
- [x] T6 Progress: P1 header, tabs, list, rows, buttons, 14 px text; MF6 "▾ N more" chip (`data-testid="hub-more"`).
- [x] T7 Tests: hub / training floors 11 → 14; new `tools/checks/menusP1DomLayout.test.ts` (Start ± saved, Lobby host /
      guest, Vote voting / result at the four sizes with insets: inside the safe area, text ≥ 14, buttons ≥ 44, vote
      button rects as `layoutEvacVote`); unit tests for the "more" count.
- [x] T8 Browser crops, gate:fast, test:changed, DOM checks, PR, CI.

## Dev Notes

- Current state (master ef1fed4): Start is the Story 2.1 `.menu` look (system font, white `.btn`, 88 % black backdrop over
  the boot title); the lobby (7.9), hub (7.3 / 7.5), editor (7.10) are Lumen LF5 with their own variable sets
  (`--lumen-*`, `--ph-*`, `--se-*`); the vote is EX1 (`.evac*`, flat pills, 11–12 px text). Measured sub-14 px text and the
  squashed link: `docs/art/9-7-hud/src/bg/menus-geo.json` (page 5's measurement run).
- `.menu` is shared by other screens (Settings, Account, Report…): the Start-only changes go on a new `st` class on
  Start's root; shared `.menu` rules are not changed.
- `layoutEvacVote` (voteModel.ts) and `evacVoteCss.test.ts` pin the vote's button rects: the head and chips may change,
  the buttons' boxes may not.
- 9.7e (PR #62) adds `--h1-*` on `.shop__panel--cards`; this story uses the same names and values on the menu roots, so a
  later tidy-up can hoist one set to `:root` (listed in Notes for the merge).
- References: the pick and page above; `9-7a-in-play-hud-h1.md`, `9-7b-build-mode-b1.md`, `9-7c-messages-m1.md`.

## Dev Agent Record

### Agent Model Used

Claude (builder session, Story 9.7g).

### Completion Notes List

- Built straight from this story's tasks (the gds-dev-story steps: implement per task, test, record), against the approved
  code `docs/art/9-7-hud/src/menus.ts` (P1).
- **Choices (B-codes, my picks):**
  - **B1 READY stays white** (7.9's rule "Ready is white, not green: green is a slot colour"); the page's light-green
    READY is not used.
  - **B2 The lobby survivors keep 7.9's portrait drawing (not relit).** A static relight (`relight.ts`) costs 56–96 ms
    per look on this 4-core box (≈0.3 s per look on a phone) on the main thread when the lobby opens; relighting them in
    the characters' worker is a follow-up if the designer wants the page's relit look. They now lie in the asphalt well
    with the key light's drop shadow.
  - **B3 Start's rows are 44 px** (the page drew 48): with the account line (14 px now, MF3) and a saved game, 48 px rows
    left the bottom row 9 px off a 568 × 320 phone with the 44 / 21 insets (MF1). All tap targets stay ≥ 44 px.
  - **B4 The vote's head sits at 92 px from the top** (was 36): over the live game the HUD's HP and money plates and the
    wave plate fill the top band (checked in the game, `verify/p1-vote-ingame-*.jpg`); the head now clears them. The
    vote's buttons, ring and their rects are unchanged (`layoutEvacVote`, `evacVoteCss.test.ts`).
  - **B5 The account line is 14 px** (MF3: it is on Start and in the hub header), on every screen that shows it.
  - **B6 The shared `.ph-btn` keeps its LF5 look** (Account, Report and Results use it) with 13 → 14 px text; the hub's
    own Unlock / Train get the P1 plate through `.ph-row .ph-btn`. Account headers keep their 20 px title.
- MF1–MF7 as the AC; MF6's chip counts rows not fully shown (`scrollCue.ts › rowsBelow`), measured on mount, scroll,
  resize and data changes only.
- Tests: new `tools/checks/menusP1DomLayout.test.ts` (Start ± saved game with the insets, lobby host / guest, vote voting /
  result beat at 568×320, 640×360, 800×360, 844×390: on screen, text ≥ 14, buttons ≥ 44, no link line, vote buttons at
  `layoutEvacVote`); `hubDomLayout` / `hubTrainingDomLayout` floors 11 → 14 (+ the districts line 12 → 14);
  `hubLayoutCss` checks the hub section only (it read to the end of the file) and the hub's `.ph-row .ph-btn`;
  `PH_TEXT_PX` / `PH_RULE_H` raised; `scrollCue.test.ts`, `evacStakes.test.ts`; `rewardsWiring` follows the stakes split.
- Checked: `npm run gate:fast` green (typecheck, lint, 5648 tests, release:check); `npm run test:changed` green; the
  browser DOM checks (menusP1, hub, training, editor, account, account warnings, district sheet, settings, report,
  players menu, install hint, wear it, results, save menu, safe area) green.
- Verified in Chromium (Vite on its own port, the screens set through the game's stores, DPR 2): before / after at
  568 × 320 and 800 × 360 for each screen in `docs/art/9-7-hud/verify/p1-<screen>-<w>.jpg` (start, start-saved, lobby,
  lobby-guest, vote, vote-result, unlocks, training, editor, editor-locked) and the vote over the running game with the
  HUD, `p1-vote-ingame-<w>.jpg`. Not checked on a phone.

- **CI fix (a781543 run, shard 1):** `hubDomLayout` "568×320, new player, 340" failed with "ph-offline outside the frame
  x": at 568 × 320 with the 44 / 21 insets, the 14 px rule line plus the red "· Offline · can't unlock now" note is wider
  than the frame with a slightly wider font (CI's), and the note's box ran past it. Deterministic repro: force
  `progressStore.markOffline()` and add 0.6 px letter-spacing: the note ended at 558 px for a 524 px frame. Fix: the rule
  line is a flex row; its text (`.ph-rule__text`, new span) shortens with "…" and the Offline note never shrinks (now ends
  at 524). Whether the note shows in that test depends on when the refresh fails (it does in CI): noted for whoever owns
  the hub test.

### File List

- `apps/client/src/ui/overlay.css` (shared P1 block; Start, lobby, vote, hub, training, editor, saved games sections;
  account line 14 px)
- `apps/client/src/ui/StartScreen.tsx`, `LobbyScreen.tsx`, `EvacVote.tsx`, `ProgressScreen.tsx`, `SurvivorEditor.tsx`
- `apps/client/src/ui/scrollCue.ts` (new) + `scrollCue.test.ts`, `evacStakes.test.ts` (new)
- `apps/client/src/ui/hubModel.ts`, `hubModel.test.ts`
- `tools/checks/menusP1DomLayout.test.ts` (new), `hubDomLayout.test.ts`, `hubTrainingDomLayout.test.ts`,
  `hubLayoutCss.test.ts`, `rewardsWiring.test.ts`
- `docs/art/9-7-hud/verify/p1-*.jpg` (22 crops)

### Notes for the merge

- **Shared selectors added / changed in `overlay.css`:**
  - Added `--h1-*` variables (same names and values as 9.7e's `.shop__panel--cards`) plus `--p1-red`, `--p1-ticks`,
    `--p1-glass`, `--p1-plate`, `--p1-amber`, `--p1-shadow`, `--p1-well`, declared on `.start-screen, .lobby, .menu.ph,
    .menu.se, .evac` (the new block right before the lobby section). When 9.7e lands, both sets can be hoisted to one
    `:root` block; nothing here reads 9.7e's scope.
  - Changed shared rules: `.ph-btn` (font 13 → 14 px; look unchanged), `.ph-btn__main` / `__sub` (14 px), `.ac-line`
    and `.ac-link` (12 → 14 px), `.ph-head` (2 px plate border; Account headers use it), `.ph-title` (Oswald 24 px; new
    `.menu.ph.ac .ph-title` keeps Account's 20 px).
  - Not touched: `.menu`, `.btn` (Start's look is under `.start-screen`), the shop, Results and HUD sections.
- `PH_RULE_H` 16 → 18 and `PH_TEXT_PX` raised (hub layout moves down 2 px); the hub's list rows may grow past 56 px when
  a "need N more" line shows (they already used `min-height`).
- No HudScene change; no protocol, storage or origin change (NR-1 / NR-2 / NR-3 not concerned).
