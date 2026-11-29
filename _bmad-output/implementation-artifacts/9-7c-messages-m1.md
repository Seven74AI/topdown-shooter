# Story 9.7c: Centre messages in M1 (Plate banner)

Status: done

Third slice of Story 9.7 (UI art): the **messages group**, in the designer's pick **M1 Plate banner**
(`docs/art/photoreal-decisions.md` › "Page 3, messages and warnings: M1 Plate banner", 2026-11-29, "M1"), in the H1
language of 9.7a / 9.7b.

## Story

As a player,
I want the centre messages (a new decay stage, an event, a wave, a teammate down) on one H1 plate that says what
happened and what it means, and the loot line and notices on small plates,
so that a message reads at a glance over the street and never wraps badly on a small phone.

## Acceptance Criteria

1. **Look = the approved code** `docs/art/9-7-hud/src/msg.ts` (take M1: `message`, `lootLine`, `notice`): a centre
   message is one H1 plate with a kicker in steel caps ("STAGE 2 OF 5", "EVENT", 14 px tracked), the title in Oswald
   26 px (white, or the banner's colour: amber for an event you can use, red for boss danger), one plain line of what it
   means (15 px), and an amber accent line at the foot for events.
2. **Never wraps badly at 568 × 320:** the title stays on one line (shrinks to the plate, never under 14 px); the line
   under it wraps inside the plate; the plate stays inside the banner's wrap width (safe area).
3. **Loot line** "BAG FOUND · <name>" (the name in the finder's slot colour, a dot of that colour) and **toasts /
   notices** on small H1 plates, at today's positions (`layoutLootLine`, the toast line).
4. **Unchanged:** the Behemoth's P1 banner and DANGER marker (`BossHud`), every layout function (`layoutBanner`,
   `bannerWrapWidth`, `layoutLootLine`), the banner's timing and fade, the colour rule.
5. **Lines of what it means:** from the game's existing text where it exists (event banners in `events.json`: "CAR
   ALARM · shoot it to set it off" → title + line); where none exists (the decay stages), proposed wording listed here
   for the designer.
6. Rules as 9.7a / b: ≥ 14 px text, layout tests at 568 × 320 … 1920 × 1080 with and without insets, no per-frame
   redraws, `addGeneratedTexture`, perf within 2 FPS / +1 ms p95 at `?stress=150`; verified in Chromium with the dev
   cheats, crops next to the page's M1 frames in `docs/art/9-7-hud/verify/`.

Not in scope (pending designer answers): layout rules R1 (DANGER steps inward past ☰ / ping / swap / medkit), R2
(loot line under a centre banner), R3 (one bottom-centre lane for notices), and 9.7a's Q1.

## Tasks / Subtasks

- [x] T1 `bannerPlate.ts` (pure): the plate's lines from the model's banner (`bannerParts`), the decay stage kicker and
      lines, the loot line's parts; tests.
- [x] T2 Model `bannerKicker` / `bannerSub`; GameScene passes them for decay stages (also when stacked on "Wave N
      cleared") and events.
- [x] T3 HudScene: banner plate (kicker, title, line, foot), toast plate, loot plate with the slot dot.
- [x] T4 Browser crops, perf, gate:fast, test:changed, PR, CI.

## Dev Notes

- Current state (master 2c530d2): `GameScene.showBanner(text, color, ms)` / `stackBanner(text)` set `hudModel.banner*`;
  HudScene drew one outlined 34 px text, wrapped at `bannerWrapWidth`, placed by `layoutBanner`, faded after 1.5 s. Toasts:
  an outlined 18 px text under the status line; the loot line: the bag icon + coloured text on `layoutLootLine`'s rect.
- Out of HUD: `GfxNotice` (DOM) is unchanged; the auto-quality notice reaches the HUD as a toast (covered).
- References: pick and page as above; `_bmad-output/implementation-artifacts/9-7a-in-play-hud-h1.md`, `9-7b-build-mode-b1.md`.

## Dev Agent Record

### Agent Model Used

Claude (builder session, Story 9.7c).

### Zoomed side by side (game left, the page's M1 frame right)

Practice solo `?solo&loadout=smg:2,shotgun&wallet=3000`, Vite on its own port, Chromium at DPR 2, with the dev cheats:
- Decay stage 2 picked in the build phase.
- Force car alarm in the build phase, then Ready (the alarm's banner comes with the wave start).
- Spawn Behemoth in the wave.
- The toast and loot line were set on the HUD model with the Game scene paused.

Crops are in `docs/art/9-7-hud/verify/`:

- Decay stage: ![](../../docs/art/9-7-hud/verify/m1-decay-568.jpg) ![](../../docs/art/9-7-hud/verify/m1-decay-800.jpg)
- Event (car alarm): ![](../../docs/art/9-7-hud/verify/m1-event-568.jpg) ![](../../docs/art/9-7-hud/verify/m1-event-800.jpg)
- Game only (the page has no matching frame at today's positions):
  - Loot line: ![](../../docs/art/9-7-hud/verify/m1-loot-800.jpg)
  - Toast (the auto-quality notice): ![](../../docs/art/9-7-hud/verify/m1-toast-800.jpg)
  - The Behemoth's P1 banner and DANGER marker, unchanged: ![](../../docs/art/9-7-hud/verify/m1-boss-800.jpg)

The plate sits about 5 px higher than the page's, because `layoutBanner` places it as before (centred at 32 % of the
height, below the top band). At 568 × 320 the title stays on one line and the line under it fits.

In the Behemoth frame, the real auto-quality toast drew over the P1 banner, and a loot line would sit under it. Those are
the overlaps R3 and R2 address; both rules are pending, so nothing was changed there.

### Perf (`?stress=150`, release builds of master 2c530d2 and this branch, 4 cores, software WebGL)

| run | CPU | target | avg FPS (rounds) | mean FPS | p95 ms (mean) | load |
| --- | --- | --- | --- | --- | --- | --- |
| 3 rounds | 1× | master | 17.1 / 18.1 / 16.4 | 17.2 | 66.7 | 0.6–1.6 |
| 3 rounds | 1× | branch | 14.6 / 16.4 / 17.2 | 16.1 | 72.3 | 0.9–1.6 |
| 3 rounds | 4× | master | 11.1 / 10.5 / 10.8 | 10.8 | 111.1 | 1.1–1.7 |
| 3 rounds | 4× | branch | 10.7 / 11.4 / 10.6 | 10.9 | 111.1 | 1.5–1.8 |
| 5 rounds | 1× | master | 14.9 / 14.5 / 15.6 / 17 / 16.9 | 15.8 | 73.4 | 1.2–1.8 |
| 5 rounds | 1× | branch | 14.6 / 14.5 / 15.2 / 15.8 / 16.8 | 15.4 | 80.0 | 1.5–1.6 |
| A/A, 5 rounds | 1× | master A | 15.7 / 15.2 / 16.5 / 16.5 / 14.6 | 15.7 | 73.4 | 1.4–1.7 |
| A/A, 5 rounds | 1× | master B (same build) | 16.2 / 17.2 / 15.6 / 17.5 / 15.2 | 16.3 | 73.3 | 1.5–1.8 |

- FPS is within 2 of master everywhere.
- The p95 gap at 1× (2 of 5 paired rounds a step worse, 66.7 → 83.3 ms) is no bigger than the same build against itself
  on this machine. In the A/A run, 2 of 5 paired rounds also differed by that step, and FPS by 0.6.
- Nothing new runs per frame: the plates are laid out on a change only, and the banner fade touches its objects only
  while its alpha changes (0.4 s).

### Completion Notes List

- `scenes/bannerPlate.ts` (pure, tested):
  - `bannerParts` builds the plate's kicker, title and line from the model's banner.
  - `stageKicker` ("STAGE 2 OF 5") and `DECAY_STAGE_LINES` (proposed, below).
  - `EVENT_KICKER` and `lootParts` ("BAG FOUND", " · Ana" / " · YOU").
- Model `bannerKicker` / `bannerSub`; `GameScene.showBanner(text, color, ms, kicker, sub)` / `stackBanner(text, kicker, sub)`.
  - A decay stage passes its kicker and line. Stacked on "Wave N cleared", that text leads the kicker; `bannerText`
    keeps its old two-line form.
  - Event cues pass the kicker "EVENT". Other banners (waves, teammate down, boss crash / enraged / evac) are unchanged
    and read as title, or title + line.
- HudScene banner: one H1 plate (`PlateView`) with the kicker (Oswald 14 px 500, steel, tracked), the title (26 px 600,
  the banner's colour or white; shrinks to the plate, never under 14 px) and the line (15 px 400, wraps inside the
  plate). Events get an amber foot line in the banner's colour.
  - Placement: the plate is ≤ `bannerWrapWidth` and goes where `layoutBanner` says.
  - Fade: the 1.5 s show / 0.4 s fade timing is unchanged, applied to the whole plate.
- Toast: a small plain plate (Oswald 15 px, 12 / 4 px pads) at the toast line's old place.
- Loot line: `layoutLootLine`'s rect is the plate, holding the finder's slot-colour dot, "BAG FOUND" (white) and
  " · Ana" (slot colour). The bag icon is no longer drawn.
- Unchanged: `BossHud` (P1 banner, DANGER marker), every layout function, the colour rule, `GfxNotice` (DOM).
- Tests: `bannerPlate.test.ts`; `lootBagWiring.test.ts` follows the loot line's new call.
- Gate: `npm run gate:fast` exit 0 (5643 passed, release build + cheat scan passed). `npm run test:changed`: 27 files,
  423 tests passed.

### Wording for the designer (decay stage lines: there was no such text in the game)

| stage | kicker | title | proposed line |
| --- | --- | --- | --- |
| 1 | STAGE 1 OF 5 | EVENING | Dusk falls · the streets are still open |
| 2 | STAGE 2 OF 5 | PANIC | Cars pull into the road · police lines (the page's own line) |
| 3 | STAGE 3 OF 5 | BREAKDOWN | Car fires and heavy rain · sandbags for cover |
| 4 | STAGE 4 OF 5 | RUINS | Rubble blocks an alley · new ways in |
| 5 | STAGE 5 OF 5 | COLLAPSE | The power is out · stay near the light |

Event lines come from the game's existing banner text (`events.json`), split at the first " · ":
- "CAR ALARM" / "Shoot it to set it off"
- "GAS LEAK" / "Get out of the ring"
- "SURVIVOR" / "Lead them to the flag"
- "SURVIVOR SAVED" / "+100"
- Stampede, Supply drop, Power failure and Survivor lost have no line.

### Not verified

- Real phones, the Canvas renderer and a lost-context restore.
- In-game banner types not seen: gas leak, stampede, supply drop, power failure, survivor events, the boss crash /
  enraged / evac banners, "Bo is down!", "Wave N cleared" stacked with a stage.
- Online play.

### Open questions

- The decay stage lines (table above) are proposals for the designer.
- R1 / R2 / R3 and 9.7a's Q1 are pending (not built).

### Senior Developer Review (AI)

Fresh light review of PR #61, 2026-11-29: **APPROVED**, no high or medium findings.

- **L1 (low), fixed:** every one-line banner was split at its first " · ", so a display name with a "·" broke the title
  ("Ana · Bo is down!" → title "ANA"). Now only event banners (kicker "EVENT") split. Test in `bannerPlate.test.ts`.
- **L2 (low), fixed:** the two-line rule demoted a stacked second banner to the small grey line ("Wave 3\nBrute!",
  "Wave N cleared\nBo is down!"), while master showed both big. When the second line is the Brute banner or an
  "… is down!" line, it is now the title and the first banner its kicker ("WAVE 3" over "BRUTE!"). The decay stage's
  stacking keeps its kicker form. Tests for both.
- **N1 (nit), fixed:** the two-line branch's line is capitalised too ("Enraged!\nfaster, …" → "Faster, …").
- **N2 (nit), fixed:** the dead `lootIcon` field is removed.
- **P1 / P2 (note, no fix):** the ⚙ that covers wide banners and the loot line at 568 × 320 in the crops is the dev cheats
  button (`DevCheats.tsx`), shown in dev builds only. Release builds have no ⚙.
- L1 / L2 change behaviour, so they get one narrow re-review.

### File List

- apps/client/src/scenes/bannerPlate.ts, bannerPlate.test.ts (new)
- apps/client/src/scenes/HudScene.ts, GameScene.ts, hudModel.ts
- tools/checks/lootBagWiring.test.ts
- docs/art/9-7-hud/verify/m1-*.jpg
- _bmad-output/implementation-artifacts/sprint-status.yaml, 9-7c-messages-m1.md

### Main session close-out (2026-11-29)

- Re-review round 1 of 02252c8 was CLEAN; its nits (N-a, N-b) and two older stacking issues went to deferred-work
  ("From Story 9.7c"). PR #61 merged as 13f9a8f (CI run 46230460948 green). The five decay-stage lines ship as written and
  wait for the designer's OK.
