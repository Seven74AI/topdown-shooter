# Story 9.7d: HUD layout rules R1–R3 and Q1 (gear row under the HP bar)

Status: review

Fourth slice of Story 9.7 (UI art). It adds the three layout rules the designer confirmed with page 3
(`docs/art/photoreal-decisions.md` › "Page 3", 2026-11-29, "Page 3 ok"; the page's `msg.ts` `drawTake` shows them) and
the answer to 9.7a's Q1 (`docs/art/photoreal-decisions.md` › "Q1, HP plate when room is short: A", 2026-11-29; picture
`docs/art/9-7-hud/hpq.html`). Q1 was added to this story by the main session on 2026-11-29.

## Story

As a player on a small phone,
I want the Behemoth's DANGER marker, the loot line, notices and the gear icons never drawn on top of a button, a banner
or each other,
so that every HUD element stays readable and tappable in the busiest moments (wave 10, a decay stage, a bag found).

## Acceptance Criteria

1. **R1:** the boss DANGER edge panel (BossHud, P1 look unchanged) steps inward past ☰, ping, swap and quick-use when it
   would touch them at the same height. It keeps a 6 px gap, stays inside the safe area and still points at the boss.
   This covers deferred-work's "DANGER touches ☰'s bottom edge".
2. **R2:** while a centre banner shows (the M1 plate, or the boss's P1 arrival banner), the loot line moves just under
   it. With no banner it stays in its normal place (`layoutLootLine`). This covers deferred-work's "Boss arrival banner
   vs loot line".
3. **R3:** notices and toasts (the toast queue, a crate's line, the auto-quality "Lowered quality … · Settings" notice)
   use one lane at the bottom centre, never the banner zone. The lane keeps clear of Ready (centred), the weapon block
   and the Build cluster at every size.
4. **Q1 = A:** when the status chip and the gear icons don't fit beside the HP numbers without squeezing the wave line,
   the gear icons move to a row under the HP bar. The plate grows 24 px taller, and the money plate and the held chips
   move down by as much. The wave line keeps its 16 px. Otherwise the gear stays at the plate's right end. The switch
   never flickers.
5. Rules as before:
   - Layout tests at 568 × 320 … 1920 × 1080, with and without insets, including new cases for each rule.
   - No per-frame allocation.
   - Perf within 2 FPS / +1 ms p95 at `?stress=150`.
   - Checked in Chromium with the dev cheats; crops in `docs/art/9-7-hud/verify/`.

## Tasks / Subtasks

- [x] T1 R1: `scenes/dangerPanel.ts` (pure `placeDangerPanel`). BossHud places the panel from it with HudScene's visible
      ☰ / ping / swap / quick-use rects (`fillDangerKeep`, 4 reused rects).
- [x] T2 R2: `layoutLootLine(…, banner)` goes under the banner after the boss bar. BossHud exposes `arrivalBanner`.
      HudScene passes the P1 banner, else the M1 plate (`bannerAt`) while it shows, and re-lays the line when the banner
      changes.
- [x] T3 R3: `scenes/noticeLane.ts` (pure `layoutNoticeLane`). HudScene feeds it the visible HudButtons rects
      (`HudButtons.count` / `at`) and the weapon block while it shows. The notice is laid out each frame it shows and
      re-placed only when its spot changes. It wraps to two lines when one line won't fit beside the controls.
- [x] T4 Q1: `hpPlateBesideCss` + `hpGearBelow` in `hudTopLayout.ts`; `hudLive.gearBelow` drives `layoutHpBlock` /
      `layoutHpBar` / `layoutMoneyLine`. HudScene draws the gear row and moves the money plate. It sets the CSS variable
      `--hud-gear-row` that `.held-chips` adds.
- [x] T5 Tests: `hudLayout.test.ts` (R1, R2, R3, Q1 describes), `lootBagWiring` and `heldChipsCss` checks updated.
- [x] T6 Browser crops, perf, gate:fast, test:changed, PR, CI.

## Dev Notes

- Base: master 38f58e6 (merged with c2c635d, docs only).
- R1 numbers:
  - The panel is the P1 art at 0.75 with chevron room 38 px on the boss's side (BossHud's numbers, now in `dangerPanel.ts`).
  - Clamping is unchanged: in from the edge, inside the safe area.
  - Then each pass moves it horizontally toward the screen's middle past every button its footprint touches, with a 6 px gap.
- R2: the line keeps the existing shrink rule under the rect it goes under (text ≥ 11 px, gap down to 0 before the
  survivor's 48 px; 6.14 / 10.5).
- R3 lane:
  - Bottom = 24 px above the safe bottom (Ready's margin); 6 px gap to controls; 4 px side margin; text 15 px, floor 11 px.
  - A control across the screen's middle (Ready, also where it steps left of the Build cluster) lifts the lane above it.
  - Otherwise the plate takes the free span between the row's left and right controls, trying in order:
    1. one line, shrunk if it must;
    2. two lines (wrapped at 62 % of its width);
    3. one line at 11 px;
    4. two lines at 11 px.
  - If none fits, it lifts above the row's lowest control and tries again.
  - The weapon block counts only while it shows: it is hidden by alpha under the build bar, the hand cluster, the action
    bar and the vote.
- Q1 switch: decided by the gear count, the max HP, the screen and the measured widths. The plate width with the gear
  beside always counts the widest chip (BURNING), so Burning / Acid / HP changes never flip it. The wave line must keep
  the plate of `Q1_WAVE_LINE` ("Wave 99 · Zombies 999", measured in Oswald, ≈ 206 px).
- Q1 + Behemoth: while the boss is on (its bar or P1 banner), the gear stays beside, as built in 9.7a (open question 3).

## Dev Agent Record

### Agent Model Used

Claude (builder session, Story 9.7d).

### Verification in Chromium (DPR 2, Vite on its own port, practice solo, dev cheats)

Crops are in `docs/art/9-7-hud/verify/`. Banners were held on screen with the Game scene paused, and loot lines and
notices were set on the HUD model.

- R1 + R3, the Behemoth (DANGER beside swap, 6 px apart; the notice in the bottom lane left of the weapon block):
  ![](../../docs/art/9-7-hud/verify/r1r3-boss-notice-568.jpg) ![](../../docs/art/9-7-hud/verify/r1r3-boss-notice-800.jpg)
- R2, the loot line under the P1 banner: ![](../../docs/art/9-7-hud/verify/r2-boss-loot-568.jpg)
  ![](../../docs/art/9-7-hud/verify/r2-boss-loot-800.jpg)
- R2 under a 1-line M1 banner ("WAVE 1"): ![](../../docs/art/9-7-hud/verify/r2-wave-banner-loot-568.jpg)
- R2 under a 3-line decay banner (open question 1: the line sits on the survivor):
  ![](../../docs/art/9-7-hud/verify/r2-decay-loot-568-open-q.jpg) ![](../../docs/art/9-7-hud/verify/r2-decay-loot-800-open-q.jpg)
- R3 in the build phase, the notice above Ready (with a 3-line decay banner showing):
  ![](../../docs/art/9-7-hud/verify/r3-build-notice-568.jpg) ![](../../docs/art/9-7-hud/verify/r3-build-notice-800.jpg)
- Q1 at 568 × 320 (no insets), Burning:
  - 4 gear: the row is under the bar, the wave line at 16 px. ![](../../docs/art/9-7-hud/verify/q1-a-burning-4gear-568.jpg)
  - 0 gear: as before. ![](../../docs/art/9-7-hud/verify/q1-a-burning-0gear-568.jpg)
  - Behemoth on: the gear is beside. ![](../../docs/art/9-7-hud/verify/q1-a-boss-4gear-beside-568.jpg)
- One bug was found in the browser and fixed. `layoutBossBanner` returns its own object, so BossHud's banner rect was
  the bar's. The loot line went under the bar, behind the banner art. The rect is now copied.

### Perf (`?stress=150`, release builds of master c2c635d and this branch 6964e55, 4 cores, software WebGL, 3 rounds)

| CPU | target | avg FPS (rounds) | mean | p95 ms | load |
| --- | --- | --- | --- | --- | --- |
| 1× | master | 17.1 / 16.6 / 17.2 | 17.0 | 66.7 / 66.8 / 66.7 | 1.7–3.2 |
| 1× | branch | 16.5 / 16.1 / 15.9 | 16.2 | 66.7 / 66.8 / 83.3 | 1.6–2.5 |
| 4× | master | 10.8 / 11.0 / 10.5 | 10.8 | 116.7 / 116.6 / 116.7 | 1.7–2.2 |
| 4× | branch | 10.6 / 10.1 / 10.4 | 10.4 | 116.6 / 116.7 / 116.7 | 1.5–2.0 |

- FPS is within 2 of master; the load at the start was 3.8 (the gate had just finished).
- One branch p95 round is one frame step worse (66.7 → 83.3 ms). p95 is quantised to frame steps, and 9.7c's A/A run showed
  the same step between a build and itself.
- Per frame now:
  - The notice lane runs only while a notice shows (pure, no allocation).
  - The DANGER panel's keep rects are 4 reused rects.
  - Q1 decides only when the HP plate redraws.

### Open questions (for the designer, via the main session)

1. **R2 on short screens:** under a 2–3-line M1 banner (decay stages) at 568 × 320 and 800 × 360, "just under the
   banner" puts the loot line on the survivor. The survivor gap is 0–34 px, logged by the R2 test, and the crops show
   it. Options:
   - (a) keep (R2 as confirmed);
   - (b) hold the loot line until the banner ends (≤ 1.9 s) when there is no room under it;
   - (c) put it above the banner in the top band.
2. **R3 vs a tall M1 banner:** at 568 × 320 in the build phase (and under a 47 px top inset at 640 / 800 × 360), the lane
   above Ready can touch a 3-line decay banner by up to 14 px. That happens only when a notice and a decay banner show
   together. The R3 test logs those cases. The 1-line banner and the P1 banner are never touched.
3. **Q1 with the Behemoth:** with the gear row under the bar at 568 × 320, the boss bar would sit under the taller plate.
   The P1 banner would then shrink to 36 % of its art, or 20 % under a 20 px top inset. So while the boss is on, the gear
   stays beside, as in 9.7a: the money plate moves up 24 px at the boss's arrival and back at its end. The alternative is
   to keep the row and accept the smaller banner.

### Completion Notes List

- R1: `dangerPanel.ts`. BossHud imports the panel numbers from it; HudScene passes the keep rects.
- R2: `layoutLootLine` gains `banner`. BossHud `arrivalBanner` (its own rect copy). HudScene `lootBanner` +
  `shownLootBanner` (re-lay on change).
- R3: `noticeLane.ts`. `HudButtons.count` / `at`. HudScene `placeNotice` / `measureNotice` / `fillNoticeKeep`
  (`noticeKeep` grows once per new button) and the weapon block rect `wpnRect` (plate + the other weapon's line). The
  toast text is centre-aligned so a wrapped notice reads centred. The weapon plate constants moved to `noticeLane.ts`.
- Q1: `HP_GEAR_ROW_CSS_PX` = 24, `hudLive.gearBelow`, `hpGearRowCss`, `hpPlateBesideCss`, `hpGearBelow`,
  `Q1_WAVE_LINE` (measured with the other widths). HudScene: `hpFullText` (hidden; the numbers at full HP),
  `chipWidestCss`, the gear row from the plate's left under the bar, the money plate under it, `--hud-gear-row` for
  `.held-chips`. With the gear row, `layoutHpBlock`'s keep-off width is the numbers-and-chip width (the row is narrower).
  `layoutLootLine` starts right of the taller plate, or goes just under it where it would shrink under 11 px.

### File List

- apps/client/src/scenes/dangerPanel.ts (new)
- apps/client/src/scenes/noticeLane.ts (new)
- apps/client/src/scenes/BossHud.ts
- apps/client/src/scenes/HudScene.ts
- apps/client/src/scenes/hudTopLayout.ts
- apps/client/src/scenes/hudLayout.test.ts
- apps/client/src/input/HudButtons.ts
- apps/client/src/ui/overlay.css
- tools/checks/lootBagWiring.test.ts
- tools/checks/heldChipsCss.test.ts
- docs/art/9-7-hud/verify/r1r3-*.jpg, r2-*.jpg, r3-*.jpg, q1-a-*.jpg (new)
- _bmad-output/implementation-artifacts/9-7d-hud-layout-rules.md (this file), sprint-status.yaml, deferred-work.md
