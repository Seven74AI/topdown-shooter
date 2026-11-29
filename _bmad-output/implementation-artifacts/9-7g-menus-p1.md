# Story 9.7g: Menus in P1 (Field plates)

Status: done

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
  - **B4 (replaced by G3)** ~~The vote's head sits at 86 px from the top~~ (was 36; 92 before review L4 showed it touching the chips at 568 × 320 with a 21 px inset): over the live game the HUD's HP and money plates and the
    wave plate fill the top band (checked in the game, `verify/p1-vote-ingame-*.jpg`); the head now clears them. The
    vote's buttons, ring and their rects are unchanged (`layoutEvacVote`, `evacVoteCss.test.ts`).
  - **B5 The account line is 14 px** (MF3: it is on Start and in the hub header), on every screen that shows it.
  - **B6 The shared `.ph-btn` keeps its LF5 look** (Account, Report and Results use it) with 13 → 14 px text; the hub's
    own Unlock / Train get the P1 plate through `.ph-row .ph-btn`. Account headers keep master's rendered 28 px title (review L1).
- **Designer G1 (2026-11-29, = review L5 a):** exactly one amber lobby action per state: READY while I'm not ready (host or
  guest), then the host's Start once it can start; otherwise none (`LobbyScreen.tsx › lobbyMainAction`, unit test +
  `menusP1DomLayout` "designer G1"). G2 = a: B4's position kept for now (G3, hide the HUD during the vote and move the
  banner back to the page's top, follows after 9.7d lands).
- **Designer G3 (2026-11-29, "Ok to hide everything"; replaces B4):** while the evac vote is up the whole in-play HUD hides
  except ☰ and the teammates' name tags, and the vote banner is back at the approved page's top (22 px). One switch:
  `cinemaHud.ts › voteHidesHud` (phase "vote", not the extraction) drives 12.3's camera filter in `HudScene.drawCinema`
  with a vote keep list (the cinematic's + the name tags); HUD taps other than ☰ are dropped while it is on, as under the
  cinematic. No per-frame allocation (the same loop over the display list as the cinematic, only while hidden). Tests:
  `cinemaHud.test.ts` (the rule) and `tools/checks/voteHidesHud.test.ts` (the real HudScene in Chromium: every object but
  the keep list hidden during the vote, all back after Stay and after vote → Extract). This also removes the Ready
  show-through. Crops: `verify/p1-g3-vote-ingame-<568|800>.jpg` (master | G3); all `p1-*` crops regenerated.
  Re-review RR2-L1: the banner's width is capped (`min(372px, 100% - 148px)`) so it ends left of ☰'s plate with the
  44 / 21 insets; `menusP1DomLayout` asserts it at 568×320, 600×340, 640×360, 800×360, 844×390 (☰'s column from
  `MENU_BUTTON_CSS_PX`, `MENU_BUTTON_INSET_CSS_PX`, `FIXED_FRAME_PAD`). Crops with forced insets (CDP):
  `verify/p1-g3-vote-inset-<568|600>.jpg`.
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
  - **One `--h1-*` set on `:root`** (after merging master with 9.7e): the shop's copy on `.shop__panel--cards` (same names
    and values) was removed and the shop reads the shared one (`shopS1DomLayout`, `shopArtAtlas`, `shopBorrowedDomLayout`
    green). Added beside it: `--p1-red`, `--p1-ticks`, `--p1-glass`, `--p1-plate`, `--p1-amber`, `--p1-shadow`, `--p1-well`
    (the block right before the lobby section).
  - Changed shared rules: `.ph-btn` (font 13 → 14 px; look unchanged), `.ph-btn__main` / `__sub` (14 px), `.ac-line`
    and `.ac-link` (12 → 14 px), `.ph-head` (2 px plate border; Account headers use it), `.ph-title` (layout only) + new
    `.menu .ph-title` (Oswald 26 px, the size the hub renders; review L2) and `.menu.ph.ac .ph-title` (Account keeps its
    rendered 28 px, review L1).
  - **Settings** (`.menu.ph.st`, not on the page) picks up the P1 header plate, the Oswald 26 px title and the amber ‹ Back
    through the shared `.ph-head` / `.ph-title` / `.ph-back` (review L2; `settingsDomLayout` green).
  - Not touched: `.menu`, `.btn` (Start's look is under `.start-screen`), the shop, Results and HUD sections.
- `PH_RULE_H` 16 → 18 and `PH_TEXT_PX` raised (title 26, the rendered size, checked in `hubDomLayout`; hub layout moves down 2 px); the hub's list rows may grow past 56 px when
  a "need N more" line shows (they already used `min-height`).
- No HudScene change; no protocol, storage or origin change (NR-1 / NR-2 / NR-3 not concerned).

## Senior Developer Review (AI)

Reviewer: fresh agent (light `gds-code-review`: one checker, Acceptance Auditor + edge cases), 2026-11-29, on PR #65 head
19ddbd7 merged locally with master (merge clean; not pushed).

**Verdict: changes requested (1 medium, 5 low).** Every menu still works; the look matches the approved P1 page; the
vote's buttons keep `layoutEvacVote`'s rects and hit areas. The medium is the part of the designer's MF1 the build left
out ("shows it scrolls").

### Checks run

- `VITEST_MAX_WORKERS=3 npm run gate:fast` on the merged tree: green (typecheck, lint, 593 files / 5648 tests, release:check).
- Browser DOM checks on the merged tree (14 files, 263 tests, none skipped): menusP1, hub, training, editor, account,
  account warnings, district sheet, settings, report, results, evacVoteCss, save menu, safe area, wear it: green.
- Real Chromium (own Vite on port 5391, the screens set through the game's stores) + the approved page
  `docs/art/9-7-hud/menus.html` rendered and its P1 frames cut out; compared with `verify/p1-*.jpg` and my own shots.
- Probes: Start with 3 saved runs and with the name hint; lobby host can start / host not ready / guest; Copy (link still
  copied: `http://…/j/KX4P`, "Link copied"); vote at the four sizes (`elementFromPoint` at each button's centre and corner:
  the button; `.evac` and `.evac__head` are `pointer-events: none`; head 92 → 179.4, chips from 182 at 568 × 320); hub
  "▾ N more" chip box and scroll-to-end; editor tabs (tile fade on Head only, swatch "›" on Top / Head / Hair / Pack,
  no row on Skin); Settings and Account headers on the branch and on master (master's `apps/client/src` checked out
  for the probe, then restored).
- Merge risk: `git merge-tree` with `origin/story-9-7e` and `origin/story-9-7f`: `overlay.css` auto-merges with both; only
  `sprint-status.yaml` conflicts (trivial). 9.7e's `--h1-*` names and values are identical (shop block vs the menu-roots
  block). 9.7f restyles `.ph-btn.rw-*` (Results) on top of the shared `.ph-btn`, whose text this story raises 13 → 14 and
  `.ph-btn__sub` 11 → 14: rerun `resultsDomLayout` on whichever lands second.

### Main action per screen vs the approved page (P1)

| Screen | Approved page | Built | Match |
|---|---|---|---|
| Start | Create game amber | Create game amber (`.start-main`; 50 % when disabled) | yes |
| Lobby guest, not ready | Ready amber | Ready amber | yes |
| Lobby host, a player not ready | Not ready plain, Start disabled ("Waiting for Ready"): no amber | the same (this is `p1-lobby-568`) | yes |
| Lobby host, can start | (not drawn) | Start amber | yes (AC 1) |
| Lobby host, the host not ready | (not drawn) | Ready plain, Start disabled: no amber | see L5 |
| Evac vote | EXTRACT green / STAY red plates, no amber | the same | yes |
| Editor | Done amber | Done amber | yes |
| Progress | Unlock / Train plates with an amber ring, no filled amber | the same (confirm step filled amber; offline greyed) | yes |

### Findings

- **M1 [medium] MF1's "shows it scrolls" is missing: with 2–3 saved games the Start screen's bottom row is hidden and
  nothing says so.** `StartScreen.tsx` / `overlay.css` › `.menu.start-screen`; `net/savedRuns.ts:41` keeps up to 3
  runs. Scenario: 568 × 320, 3 saved runs: scrollHeight 379 vs 320, Practice solo / Progress / Settings at y 327–371,
  off screen, no fade or chip (2 runs ≈ 329 px, also off). The designer's pick: "MF1 Start fits 568 (bottom row and Resume
  row reachable, shows it scrolls)"; the story's AC 4 dropped the last part. `menusP1DomLayout` tests one saved run only.
  Minimal fix: reuse `scrollCue.ts` (`overflowsEnd` on `.start-screen`) for a foot fade + "▾ more" chip like MF6, and add a
  3-run case to the test (the bottom row reachable by scrolling, the cue shown).
- **L1 [low] Account titles shrink 28 → 20 px.** `overlay.css` `.menu.ph.ac .ph-title` (new, 4 classes) beats
  `.menu h1` (28 px), which is what Account titles rendered on master (measured: master 28 px, branch 20 px, "SAVE MY
  PROGRESS"). Account is not on the page; the Notes' "Account headers keep their 20 px title" is wrong (E8-A3). Fix: 28px
  in that rule (or drop its font-size) — or the designer accepts 20.
- **L2 [low] Hub and Settings titles render 28 px, not the 24 px the CSS and test claim; Settings' header is restyled
  without being listed.** `.ph-title { font: 600 24px … }` loses to `.menu h1 { font-size: 28px }` (measured hub title
  28 px Oswald; page draws 26). `hubLayoutCss` checks the rule's text, not the rendered size. Settings (`.menu.ph.st`,
  out of scope) now gets the P1 header plate, the Oswald title and the amber chevron Back through the shared `.ph-head` /
  `.ph-title` / `.ph-back` (looks coherent; not in Notes for the merge). Fix: `.menu .ph-title` (or `h1.ph-title`) for
  the size; list Settings in the Notes.
- **L3 [low] The hub's "▾ N more" chip runs past the screen's bottom edge.** `.ph-more__chip { bottom: -11px }`.
  Measured chip bottom 321.6 at 568 × 320 and 391.6 at 844 × 390 (no inset); visible in `verify/p1-unlocks-568.jpg`
  (its lower edge cut). With a 21 px inset it sits in the home-indicator band. Fix: keep it inside the list (e.g.
  `bottom: 2px`) or reserve 12 px under the list; assert the chip inside the safe area in `hubDomLayout`.
- **L4 [low, tests] The lobby and vote layout tests run without the 44 / 21 insets** (AC 5 / T7 say "with insets").
  `menusP1DomLayout.test.ts`: lobby uses the real safe area (0), the vote compares with `layoutEvacVote(w, h, 0)`; only
  Start forces the insets. Fix: force the insets for the lobby and vote cases (or test `lobbyLayout` / `layoutEvacVote`
  with them and check the DOM follows).
- **L5 [low, designer question] A host who is not ready has no amber action.** `LobbyScreen.tsx:251`
  (`!ready && !view.isHost`, from 7.9): Ready stays plain and Start is disabled. AC 1 lists "Ready (guest / not ready)";
  the page never drew this state. Ask the designer whether the host's Ready is amber while not ready.
- **L6 [low, designer question] B4: the vote banner now covers the screen centre.** At 568 × 320 the plate spans
  y 92–179 over the middle of the screen, where the local player stands (`verify/p1-vote-ingame-568.jpg`); the page
  drew it at the top (y ≈ 22), over where the HUD plates really are. Downs are frozen during the vote, so no danger; it
  only hides the player. Keep B4 or move it up beside the plates: the designer's pick (needs `B4` in the summary).

### E8-A3: claims checked

1. T1 `--h1-*` same names / values as 9.7e: diff citation (menu-roots block vs `origin/story-9-7e` overlay.css 707–714): identical. Ticks as background layers (`--p1-ticks`), no `::before/::after`: yes.
2. T2 ids `start-name`, `start-code`, test ids kept; labels real `<label>`s inside the field plates: diff `StartScreen.tsx`: yes.
3. T3 Leave red band (`.lobby__leave:not(.lobby__progress)`, `--p1-red`), Start / Ready amber: probe (backgrounds): yes. MF4 link line dropped: diff + test; Copy still copies the link: probe.
4. T4 kicker added, rects unchanged: diff (`voteModel.ts` / `evacVoteCss.test.ts` untouched) + `menusP1DomLayout` + hit probe: yes.
5. T5 / T6 cues measured on mount / scroll / resize / data key + one 250 ms re-measure, never per frame: `scrollCue.ts`: yes. `data-testid="hub-more"`: yes.
6. T7 floors 11 → 14 (hub, training, districts line 12 → 14): diff: yes. "Four sizes with insets" for lobby / vote: no (L4).
7. B3 rows 44 px: CSS `.start-field` / `.btn` 44: yes. B4 head at 92: probe 92.0: yes. B5 account line 14 px: CSS `.ac-line`, `.ac-link` 14: yes.
8. B6 `.ph-btn` keeps the LF5 look, 13 → 14; hub gets `.ph-row .ph-btn`: diff: yes. "Account headers keep their 20 px title": no (L1, they were 28).
9. Notes: `.ph-head` 2 px plate border: yes. `.ph-title` Oswald 24 px: in CSS yes, rendered 28 (L2). "Not touched: `.menu`, `.btn`": diff (no bare `.menu` / `.btn` rule changed): yes. `PH_RULE_H` 16 → 18, `PH_TEXT_PX` raised: diff: yes. No HudScene / protocol / storage / origin change (NR-1 / NR-2 / NR-3): diff stat + `share.ts` untouched: yes.
10. "gate:fast green, 5648 tests": reproduced.

### Not verified

- On a real phone (insets, Android canvas wipe irrelevant here: no new textures), the keyboard-open Start screen, the
  live game with the vote reached through a real run (only the builder's in-game crop and my store-driven vote), the
  relit lobby portraits (B2, deliberately not done), and the combined tree with 9.7e / 9.7f beyond `merge-tree`.

### Re-review 1 (narrow: fix commits 844a1dd, 3c0eab0, 2388b90, c102b78, f355196, 03872c1, 4d47938; head 2bf38e4)

Fresh reviewer, 2026-11-29. "Try to exploit this", in real Chromium (own Vite port, Start with the test's forced 44 / 21
insets); no fresh full gate. Touched checks green: menusP1, hub, training, hubLayoutCss, account, settings, shopS1,
editor, results, evacVoteCss, report, district sheet DOM checks + `lobbyMainAction` / `scrollCue` units (14 files, 211
tests).

**Verdict: APPROVE, one low (RR1-L1) for the main session's check (re-review cap); no new medium / high.**

Probes:
- **M1 Start cue**, 0–3 saved runs × 568 × 320, 640 × 360, 844 × 390: chip only when the column overflows (568: 2 and 3
  runs; 640: 3; 844: 3, by 2 px); gone at the scroll end; back 3 px short of the end; never left over after the content
  shrinks (the name hint shown, scrolled to the end, hint removed: cue off, correct). The hint line with 1 run still fits
  (no cue needed). Keyboard open: not reproducible in desktop Chromium.
- **:root `--h1-*`**: the open shop at 568 × 320 and 800 × 360, computed colour / background / border / shadow / font of
  every visible element (73) on the branch vs master's `apps/client/src`: 0 differences. One `--h1-*` / `--p1-*`
  definition left in `overlay.css`; the three `var(--h1-amber, #f0a640)` fallbacks have the same value.
- **G1** in 13 lobby states (solo host not ready / ready; host not ready with mates ready / not; host ready with mates
  not / all ready; guest not ready; guest ready with host ready / not; resumed lobby; Start tapped (countdown); local
  player missing): amber buttons = exactly one (Ready or Start) or none (guest ready, host waiting, countdown, missing
  player). Never two.
- **Vote head 86 px**: the HUD's money plate ends at 16 − 2 + 40 + 4 + 25 = 83 CSS px (`hudTopLayout.ts`, independent of
  the screen size; landscape top inset 0); the head starts at 86 at every size; `menusP1DomLayout` now forces the insets
  for the lobby and the vote and passes.
- L1 (Account 28 px), L2 (`.menu .ph-title` 26 px, asserted on the rendered size), L3 (chip inside the list, asserted),
  844a1dd (rule text ellipsis, Offline note `flex: 0 0 auto`): diffs read, checks green.

- **RR1-L1 [low] The Start "▾ More" chip and fade sit on the bottom row when that row is mostly on screen.**
  `overlay.css` `.start-more` / `.start-more__chip`; `StartScreen.tsx` cue = any overflow. 568 × 320 with 2 saved runs:
  bottom row y 277–321, fade from 278, the chip (292–314) over the middle button, which reads "P ▾ MORE S"
  (`Progress`); 844 × 390 with 3 runs the column overflows by 2 px, yet the fade and chip cover a row that is 97 %
  visible. Taps go through (`pointer-events: none`), so nothing is blocked. Minimal fix: show the cue only while the
  bottom row's top is below the visible bottom (or the overflow exceeds ~12 px), or put the chip where no button label
  is (e.g. above the row, or at the right edge).
- **RR1-N1 [nit, no change]** The cue's re-measure key leaves out the name-hint line; the probe found no wrong state
  (see above), so no change.

### Re-review 2 (narrow, last round: f82832c designer G3; 4cc0f93 RR1-L1 confirmed; head f82832c)

Fresh reviewer, 2026-11-29. "Try to exploit this" in real Chromium (own Vite port; a `?solo` run with the Game scene
paused so the probe owns the HUD model, as `voteHidesHud.test.ts` does). No fresh full gate. Touched tests green:
`voteHidesHud`, `cinemaHud`, `menusP1DomLayout`, `evacVoteCss`, `hudTopLayout`, `hudLayout`, `scrollCue` (7 files, 321
tests).

**Verdict: APPROVE, one low (RR2-L1) for the main session (cap reached).**

Probes and reads:
- **RR1-L1 (4cc0f93)**: `measureRowBelowFold` shows the cue only while the bottom row's top is below the visible bottom
  (above the bottom padding); the cases from re-review 1 now get no cue over a visible row. Confirmed.
- **Comes back after the vote**: `voting` is recomputed every frame in `GameScene.ts:1259` from the world's phase
  (`phase === "vote" || extracting) && !gameOver`), so Stay (phase leaves "vote"), a wipe / game over, a reconnect and a
  late joiner all follow it. The frame it turns false, `drawCinema` runs `filterHud(…, hide = false)` once and every
  object gets its bit back (the test proves it for Stay and Extract). Extract → `extracting` → the vote rule stops and
  12.3's cinematic takes over with its own keep list (☰ depth handled by the new `cinemaMenuUp`, which tracks the
  cinematic only). Leave and restart rebuild the scene: `create` empties `voteKeep` and resets `cinemaHidden` /
  `cinemaMenuUp`. Name tags are a fixed pool of 4 made in `create`, so `voteKeep` never goes stale.
- **Stays visible**: the vote's banner, chips, ring and buttons, the connection-lost overlay and the in-run menu are DOM
  (`EvacVote.tsx`, `ConnectionOverlay.tsx`, `InRunMenu.tsx`), outside the Phaser filter. ☰ and the name tags keep no
  camera bit. The sticks were already hidden in the vote (6.11, `HudScene.ts:2412`), so a touch player moving during
  the vote loses nothing new.
- **Taps** (`touchscreen.tap` on the real canvas, 800 × 360): before the vote a tap on the shop chip reaches
  `HudButtons` ("shopchip"); during the vote it is dropped and ☰ still reaches it ("menu"); after the vote the shop chip
  answers again. (The menu opening itself was not checked: the Game scene was paused.)
- **No per-frame allocation**: `drawCinema` only adds an index loop and picks one of two prebuilt arrays;
  `voteHidesHud` is a pure boolean.
- **Banner at 22 px vs ☰**, measured from `menuBtn.getBounds()` and the head's rect: no insets: clear at every size (gap
  30 / 66 / 146 / 168 px); with the 44 / 21 insets: 640 × 360 gap 22, 800 × 360 gap 102, 844 × 390 gap 124, but see RR2-L1
  at 568 × 320. The wave line is hidden during the vote, so nothing else sits under the banner.

- **RR2-L1 [low] At 568 × 320 with a 44 px right inset, ☰ runs into the vote banner's top-right corner.** `overlay.css`
  `.evac__head { width: min(372px, 100%) }` centred: banner x 98–470, y 22–105; ☰'s box x 456–520, y 4–68 (its visible
  plate starts about 4 px left of the banner's edge; the DOM banner draws over ☰'s left side). Taps still reach ☰
  (the banner is `pointer-events: none`), so nothing is blocked; it looks cramped, and it is the iPhone-landscape case.
  (600 × 340 with insets: 2 px gap.) Minimal fix: cap the banner so it ends before ☰ (e.g. `width: min(372px, 100% −
  2 × 64px)` inside the padded `.evac`, or shift it left by the ☰ column), plus a `menusP1DomLayout` assert that the head
  ends left of ☰'s column at the four sizes with insets.
- **RR2-N1 [nit, no change]** HUD notices that start and expire during the vote (e.g. a teammate leaving) are never
  seen: they are hidden like the rest of the HUD, which is G3 as picked. The vote chip shows "not voting" for that
  player anyway.

### Main session close-out (2026-11-29)

- Designer answers during the build: G1 a (one amber action per lobby state: READY while not ready, then Start); G2 a then G3 ("Ok to hide everything"): the in-play HUD hides during the evac vote except ☰ and teammates' name tags, banner back at the page's top (B4 replaced). The READY "show-through" in the first in-game crop was staging (a vote opened in the build phase), not a real overlap.
- Review: CHANGES (M1 + L1–L4, L5/L6 → designer) → fixed; re-review 1 APPROVE + RR1-L1 (Start cue covered a visible row) → checked by the main session (4cc0f93; `.menu__row` is unique on Start); re-review 2 (G3) APPROVE + RR2-L1 (banner over ☰ at 568 with insets) → checked by the main session (e130e5b, a width cap + an assert). CI also caught a real overflow (hub Offline note, 844a1dd).
- c415686 adds `docs/audio/**` to the eslint ignores: the main session's docs-only push of the sound proposal page (63e5fa4) put .mjs build scripts there and broke lint for every PR (AGENTS §2 updated).
- Merged PR #65 with a merge commit (c5aa965).
