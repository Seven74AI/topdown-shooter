# Story 9.7d: HUD layout rules R1–R3 and Q1 (gear row under the HP bar)

Status: done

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

## Senior Developer Review (AI)

Reviewer: fresh review session, 2026-11-29. One checker (Acceptance Auditor + Edge Case Hunter combined), on story-9-7d
92ec04f merged locally with master fb8b11d (not pushed).

**Verdict: CHANGES** (one medium; the lows can land with it or be checked by the main session).

### Gate and tests

- `gate:fast` on the merged tree (VITEST_MAX_WORKERS=3): green. 591 files, 5724 tests passed, 58 skipped. Typecheck, lint and
  `release:check` green.
- The touched checks: `hudLayout.test.ts`, `heldChipsCss`, `lootBagWiring` and `noUnregisteredTextures` pass (201 tests).
- Probes (a scratch copy of `hudLayout.test.ts`, deleted afterwards):
  - R1 at 0.01° steps: 36 000 bearings × 6 sizes × 4 insets. The panel never touches ☰, ping, swap or quick-use, and never
    leaves the safe area.
  - R3: 779 112 cases (widths 568…1920 in 13 px steps, heights 320…1080, 3 inset sets, every mode, plate widths 60…600
    in 7 px steps, a 260 px weapon block): 0 overlaps, 0 outside the safe area, 0 placed in the top 30 %.
  - Loot-line drawn width: see L2.

### Findings

**M1 (medium): the DANGER panel jumps back and forth between two places at a threshold bearing (R1)**
(`apps/client/src/scenes/dangerPanel.ts:78-90`).
- The cause: the step is all or nothing. When the footprint's height range starts to overlap a button (plus the 6 px gap),
  the panel moves at once from the screen edge to the far side of the button pair. That is 175–208 CSS px (2–3 places
  per turn of the bearing, at every size).
- Checked in Chromium (568 × 320, DPR 2, wave 10, swap shown, Game paused, `bossX/Y` set each frame):
  - With the bearing swinging ±0.005° around 29.075°, `bossHud.panel.x` went 958, 767, 958, 767, … (canvas px): a
    96 CSS px jump on every frame.
  - In play, this happens when the player strafes while the boss sits near that bearing.
- Minimal fix: hysteresis.
  - Remember in `DangerPlace` which buttons the panel stepped past last frame (a bit mask).
  - For those buttons, widen the height test by about 8 CSS px, so the panel steps back only once it is clearly clear.
  - Add a test that swings the bearing across each threshold at 0.01° and allows one switch per crossing direction.
  - An eased slide of x would also hide the jump, but it is more code.

**L1 (low, pre-existing, made smaller by this story): the attack plate is not in R1's footprint**
(`BossHud.ts` plate placement after `placeDangerPanel`).
- The SLAM / CHARGE / THROW plate and its time bar sit next to the panel, toward the centre. They are not part of the
  footprint.
- Bearings where the slam plate lands on swap or quick-use:

  | Screen | Insets | Master | This branch |
  | --- | --- | --- | --- |
  | 568 × 320 | 44 / 21 | 10 068 / 36 000 | 6 557 / 36 000 |
  | 568 × 320 | none | 4 989 | 1 096 |
  | 844 × 390 | any | ≈ 5 000 | 16 |
  | 1280 × 720 | any | 1 800 | 0 |

- The AC names the panel only. Designer question: should the plate be included?
- Fix if yes: add the plate's rect (same side rule) to the footprint passed to `placeDangerPanel`.
- Also seen in Chromium: at 568 × 320 the panel and its chevrons can sit on the weapon block. The weapon block is not in
  R1's list, so this is not a fail; it is a note for the designer.

**L2 (low): unlisted change, and the loot plate can run into the right inset**
(`HudScene.ts` › `drawLootIcon`, `ts = min(1, r.scale × 18 / 14)` and `drawnW`).
- The loot text is now drawn at `ts` ≥ the layout's scale, and the plate widens to fit what is drawn.
- This change is in no task line and no completion note (E8-A3).
- Where the layout narrowed the line to fit the width, the wider plate goes past `maxRight`. Probe: 568 × 320 with 44 px
  side insets, a longest name (tail ≈ 300 px at 14 px), layout scale 0.95, text drawn at 1.0: the plate's right edge is at
  537 px, past the safe edge at 524 px. Shorter tails (≤ 240 px) are fine.
- Minimal fix: when `drawnW > r.w`, shift the plate and the text left by `min(0, maxRight − (r.x + drawnW))`, or cap `ts`
  at what fits. Record the change in the story.

**L3 (low, §5): small allocations every frame** (`HudScene.ts` › `fillDangerKeep`).
- `this.buttons.get(id)` runs `rects.find((b) => b.id === id)`: 4 closures per frame while the HUD runs.
- Fix: keep the 4 `ButtonRect` references from `create` (the objects are stable), or loop over `buttons.count` / `at(i)`
  as `fillNoticeKeep` does.

**L4 (info): Q1 with a dead Behemoth.** `bossOn = bossState !== NONE`. `DEAD` lasts until the build start, so after a
kill the gear row stays beside until the build phase, even though the boss bar faded out long before. That is still one
switch, so it never flickers. Fine as built if "its end" means the build start; otherwise use `bossVisible || arrivalBanner`.

### E8-A3 claim checks

| Claim | Check |
| --- | --- |
| T1 `placeDangerPanel` with 4 reused rects (`fillDangerKeep`) | `HudScene.ts` `dangerKeep` + `fillDangerKeep`; `BossHud.draw(…, keep, keepCount)` → `placeDangerPanel`. Yes (L3: `get` closures). |
| T2 `layoutLootLine(…, banner)` after the boss bar | `hudTopLayout.ts` `under` = boss, then banner. Yes. |
| T2 BossHud `arrivalBanner`, own copy | `arrival` copied from `layoutBossBanner` into `arrivalBar`. Yes. |
| T2 P1 banner, else M1 `bannerAt` while visible; re-lay on change | `lootBanner` / `bannerKey` in the toast condition. Yes. The key is y + h only, which is enough because both are centred. Browser: the line sat under a 1-line and a 3-line M1 plate. |
| T3 `HudButtons.count` / `at`; weapon block only while shown | `HudButtons.ts`; `fillNoticeKeep` checks `!shownWeaponHidden`. Yes. |
| T3 laid out each frame, re-placed only on change | `placeNotice` compares x / y / scale / lines. Yes. |
| T3 wraps to two lines | `measureNotice` + `setWordWrapWidth`; `setAlign("center")`. Yes, by code (no 2-line case seen in the browser). |
| T4 `hudLive.gearBelow` drives `layoutHpBlock` / `layoutHpBar` / `layoutMoneyLine` | `hpGearRowCss()` in all three. Yes. |
| T4 gear row + money plate move | Browser 568 × 320: 2–5 gear → `gearBelow` true, money text y 141 → 189 canvas px (24 CSS). Yes. |
| T4 `--hud-gear-row` set; `.held-chips` adds it | Browser `24px` / `0px`; `overlay.css`. Yes. |
| Q1 never flickers | Browser: 60 frames toggling Burning, Acid and HP every frame → one value. Boss states 0 / 1 / 2 / 8 / 0 → below, beside, beside, beside, below. Yes. |
| Q1 widest chip always counted | `hpPlateBesideCss` has no "chip shown" input. Yes. |
| Q1 + Behemoth: gear beside | `bossOn` in `hpGearBelow` and in the redraw key. Yes. |
| `layoutHpBlock` keep-off width with the gear row | `hpRowW()` branch. Yes. |
| Loot line right of / under the taller plate | `layoutLootLine` `hp` block. Yes. |
| Weapon constants moved to `noticeLane.ts` | Yes. |
| "One bug found in the browser … rect is now copied" | Yes. |
| (unlisted) loot text scale `ts` and the widened plate | Not claimed anywhere: L2. |

### Browser (Chromium, DPR 2, own Vite on port 5291, solo `?startwave=10&bosswave=10`, Game paused, HUD model set)

Matched against the builder's crops:
- R3 in the build phase: the notice sits above Ready at 568 and 800, with and without the 3-line decay banner (matches
  `r3-build-notice-*`).
- R2: the loot line sits under the 3-line decay banner and under the "WAVE 10" banner. At 568 × 320 it sits on the
  survivor (open question 1, matches `r2-decay-loot-568-open-q`).
- Q1 at 568 × 320, 4 gear, Burning: matches `q1-a-burning-4gear-568`. At 800 × 360 the gear stays beside for every count.
- R1: the panel steps left of swap. The M1 oscillation was found here.

### 9.7e (PR #62) merge risk

- `git merge-tree` of story-9-7e and this merged tree: HudScene.ts and overlay.css merge cleanly. Only `sprint-status.yaml`
  conflicts (keep both lines).
- 9.7e centres the gear icons in `drawGear` (`right - size / 2 - (n-1-i) * step`, `fitIcon`). 9.7d's row call passes the
  row's right edge (`x + pad + gearW - 8k`), which keeps the same meaning, so the row still starts at the plate's left pad.
- Low risk. After the merge, retake one Q1 crop with 9.7e's photo icons.

### Not verified

- Perf at `?stress=150`: not re-measured.
- Safe-area insets in the browser: Chromium has none, so inset cases were checked only in layout tests and probes.
- The P1 arrival banner with a loot line, in the browser: covered by tests and the builder's `r2-boss-loot-*` crops.
- R1 against the ping button, in the browser: ping is hidden in solo; covered by tests only.
- DPR 3, a real phone, and the tree with 9.7e merged.

### Review fixes (builder, 2026-11-29)

Each fix is its own commit on story-9-7d.

- **L3** (`9337c0c`): `fillDangerKeep` makes one pass over `HudButtons.count` / `at(i)`, with no `get()` closures.
  - ☰ / ping / swap / quick-use each have a fixed slot (0–3; a hidden button is 0 × 0), so a slot always means the same
    button for M1's memory.
- **M1** (`b38b5df`): hysteresis in `placeDangerPanel`.
  - `DangerPlace.stepped` is a bit mask of the slots it stepped past on the last call.
  - Those slots count `DANGER_HOLD_CSS_PX` = 8 px wider on every side.
  - A hit found only inside that hold margin never pushes the panel outward (the step is inward only).
  - New test "review M1" at the R1 sizes × insets:
    - The thresholds are found with a stateless 0.01° sweep.
    - Each threshold is swept ±0.5° up and down in 0.01° steps with the state kept: at most one jump per direction.
    - Each threshold also gets ±0.005° jitter for 40 frames: at most one jump.
    - With the hold set to 0, 16 of 26 cases fail.
- **L2** (`35c3c97`): `fitLootText` (pure, in `hudTopLayout.ts`).
  - The M1 loot text takes the layout's own scale (it was measured at the drawn 14 px), never under 11 px.
  - Only past that floor does the plate widen, and then it shifts left so it never passes the safe right edge.
  - This replaces the unlisted `ts = min(1, scale × 18 / 14)` and the plate widened to the right.
  - New test "review L2": 5 sizes × 2 insets × 5 name lengths × with and without a banner, plus the reviewer's probe (the
    old rule ends past 524 px, the new one doesn't).
- **L4** (`0b9958f`): Q1's "boss on" is now `bossVisible` (the bar, including its fade after a kill) or the P1 arrival
  banner showing. After a kill, the gear row comes back when the bar has faded.
- Held for the designer: open questions 1–3 and reviewer L1 (the attack plate in R1's footprint).
- Checks after the fixes: `hudLayout.test.ts` + `tools/checks` green, 404 tests. tsc and eslint clean.

### Designer answers built (2026-11-29: D1 b, D2 b, D3 a, D4 a)

- **D1 + D2** (`c65f617`; one commit because both use the same HUD → GameScene hold flag):
  - **D1:** `lootLineWaits` (pure). The loot line waits when, laid out under the banner, it would still reach the
    survivor's 48 px. HudScene hides it.
  - **D2:** `noticeWaits` (pure). A notice whose lane spot comes within 6 px of the centre banner waits, hidden.
  - **The hold:** HudScene writes `hudModel.toastWaiting`. GameScene restarts the loot line's timer while it waits;
    `ToastQueue.current(now, held)` keeps the front toast and restarts its time. So nothing is dropped, and each line
    gets its full time once shown.
  - **Tests:**
    - "Story 9.7d D1", 6 sizes × 3 insets × 7 banners × 3 name lengths: a line that doesn't wait keeps the 48 px and
      stays off the banner; the tall banner at 568 makes it wait.
    - The R3 test now requires every logged banner overlap to wait.
    - The `toastQueue` hold test: 1.9 s held, then a full 3 s, then the next toast.
  - **Note:** the real 3-line decay plate is 83 px tall at 568 × 320, so D2 only triggers for taller banners (a stacked
    kicker with a wrapped line). The crop forces one.
- **D3:** unchanged (gear beside while the boss is on: the bar until it fades, or the arrival banner; L4).
- **D4** (`129c537`): `placeAttackPlate` (in `dangerPanel.ts`) is now the one rule for the SLAM / CHARGE / THROW plate.
  - `placeDangerPanel` lays out the plate and its time bar with the panel and steps both past ☰ / ping / swap /
    quick-use, with the same 8 px hold.
  - The plate's side is judged from the panel's place before the step. Without that, a panel stepped past the middle at
    568 flipped its plate back onto swap.
  - **Tests:** "Story 9.7d D4" at the R1 sizes × insets:
    - Every 0.1° bearing with each plate: neither the panel nor the plate touches a button.
    - Threshold sweeps (0.01° both ways, ±0.005° jitter): never a jump back. A panel stepping past swap and then
      quick-use on neighbouring bearings makes two jumps the same way, a 2-frame slide.
    - With the hold set to 0, 18 of 25 cases fail.
- **Crops** (568 × 320, `docs/art/9-7-hud/verify/`):
  - `d1-loot-waits-568` → `d1-loot-after-banner-568`
  - `d2-notice-waits-568-insets` → `d2-notice-after-banner-568-insets`: 44/44/0/21 insets set on the safe-area probe;
    the stacked banner forced.
  - `d4-slam-plate-off-swap-568` and `-b2`: bearings 0° and −20°, a forced SLAM telegraph.
- **Seen in the D2 crop, pre-existing, not changed:** a wide M1 banner at 568 × 320 with insets is drawn over swap and
  the Shop chip (it is not pressable; `layoutBanner` keeps off the top band only).
- **Merged master** (`d47f9ce`): the only conflict was sprint-status (keep both lines).

### Re-review 1 (narrow, fix commits only, 2026-11-29)

Head 0c1f65c. Only the fix commits since 92ec04f:
- 9337c0c (L3)
- b38b5df (M1)
- 35c3c97 (L2)
- 0b9958f (L4)
- c65f617 (D1 + D2)
- 129c537 (D4)
- the a993bd9 merge of 9.7e

No fresh full gate. The touched tests pass: `hudLayout`, `toastQueue`, `heldChipsCss` and `lootBagWiring`, 284 tests.

**Verdict: CHANGES** (one new medium, created by D4 together with the M1 hold; the rest holds).

**RR1-M1 (medium, new): with an attack plate showing, the DANGER panel still jumps 150 px back and forth under a 0.005°
jitter** (`dangerPanel.ts` › `placeDangerPanel`, the `now |= 1 << i` line).
- How I found it:
  - A probe swept 0…360° in 0.05° steps, both ways, statefully, at 7 sizes (568 … 1920) × 5 inset sets, with no plate
    and with each of SLAM / CHARGE / THROW, with and without the time bar.
  - At every jump it bisected the threshold, then alternated ±0.005° across it starting from the real state.
- Without a plate: no panel alternation anywhere. The M1 fix works.
- With a plate, the panel alternates every frame at one bearing per size:
  - 640 × 360 at 336.61° (insets 44/0 and 44/20) and at 343.88° (no insets);
  - 800 × 360 at 337.53° / 344.57°;
  - 844 × 390 at 343.92° / 350.78°.
- Deterministic repro (640 × 360, insets 44/44/0/21, the wave-mode buttons, slam plate + 5 px bar, K = 1):
  - Run the same `out` from 340° down to 336.62° in 0.01° steps.
  - Then alternate 336.6123° / 336.6023°.
  - Result: `x / plate.x / stepped` = 331/143/8, 480/292/8, 331/143/8, 480/292/8, … for as long as it runs.
- Cause:
  - The plate stays within the hold margin of quick-use (slot 3) at both bearings. Its `dx` is 0, because it is already
    clear by exactly the gap. So the slot's bit stays set even when the panel itself is outside the hold.
  - With the bit set, the panel re-enters with the 14 px (gap + hold) test instead of the 6 px one. So the panel crosses
    its own hold boundary each frame, and the hysteresis is gone.
- Minimal fix: one `stepped` mask for the panel's footprint and one for the plate. Each rect is held by its own bit, and
  a bit is set only by a hit of that rect. Add this case (sweep from above, then ±0.005° across the threshold) to the M1
  threshold test, with a plate.

**RR1-L1 (low, mostly pre-existing): the plate's side flips at the screen's diagonal.**
- `placeAttackPlate` chooses beside or above/below from the panel's place before any step. That choice flips at one
  bearing near each corner at every size, as it did on master: the plate alone jumps 100–150 px under jitter (seen at
  all 7 sizes).
- New with D4: where the plate's new side touches a button, the panel moves too. 568 × 320 at 321.02° (insets 44/0,
  44/20): the panel goes 285 ↔ 309 px and the plate goes below ↔ beside.
- Fix if wanted: a small hysteresis on the side choice (keep the last side until the other wins by about 8 px).

**D1 / D2 hold flag: no way found to lose a toast or freeze one.**
- In Chromium at 568 × 320 with the Game running (`showBanner` + `lootLine`), sampled every frame:

  | Case | What happened |
  | --- | --- |
  | Loot line + 3-line banner (2.5 s) | Waits 2.36 s (hidden, `toastWaiting`). Shows when the banner ends with 2.95 s left (toastS 3), then ends. |
  | Banner replaced by a second one 2 s in | Waits 4.5 s, then shows with 2.93 s. |
  | Game scene paused mid-hold | The hold ends when the banner ends (HUD clock). |

- The timer restarts once per hold: GameScene re-arms `untilMs` while the HUD reports waiting, so the line gets its full
  time once, from when it shows. `ToastQueue.current(now, held)` sets `shownAtMs = NaN` only while held.
- Can the flag stick? It is rewritten by HudScene every frame (`update` → `drawMenu`, no early return). It is true only
  while a banner is visible:
  - the M1 plate is visible only while `age ≤ showMs`;
  - the P1 banner only during the warning + 1.5 s;
  - a filtered HUD (cinema) has `bannerPlate.visible` false, so nothing waits.
- `create` resets `lootWaiting` / `noticeWaiting`. A stale `toastWaiting` from an old run can hold the queue's front for
  one frame at most (harmless).
- A notice that was waiting, followed by a loot find, keeps its place in the queue: `shownAtMs` stays NaN until the
  notice shows.
- Note (pre-existing, not this story): while the Game scene is paused, its clock does not move. On resume, any
  Game-clock `untilMs` (the loot line included) has jumped, so a line shown during the pause can end early. This is not
  caused by the hold.
- D2 was not seen waiting in the browser: Chromium has no top inset, so the notice never reached the banner. It is
  covered by `toastQueue.test.ts` and the hudLayout D2 cases.

**L2 / L3 / L4: fixed.**
- L2: `fitLootText` keeps the text at the layout's scale (11 px floor) and shifts a widened plate left of `maxRight`.
- L3: `fillDangerKeep` makes one pass with fixed slots and no closures. A hidden button is w = 0 and skipped.
- L4: `bossOn = bossVisible || arrivalBanner`. It reads last frame's banner, a harmless one-frame lag.

**a993bd9 merge:** 9.7e's icon source and fallback are kept in the Q1 row.
- HudScene builds the gear icons from `itemArt.gearTexture`, uses `gearIconFramesFor(…, itemArt.gearFrames)`, and
  draws them with `fitIcon` and centring in `drawGear`.
- Chromium, 568 × 320, 5 gear: `photo` true, texture `fx_shop`, 5 icons in the row under the bar, starting at the plate's
  left pad, about 20 CSS px each. They match `q1-*` crops at 0c1f65c.
- The fallback path (no atlas → GR6) is unchanged from 9.7e (`hudItemArt`), not re-run here.

**Perf at `?stress=150`:** `tools/perf/fps.cjs`, 844 × 390, DPR 2, release builds of master 65d2b58 and this branch
0c1f65c, 2 rounds in reversed order, load 1.5–2.1, 4 cores, SwiftShader.

| CPU | master FPS | branch FPS | master p95 ms | branch p95 ms |
| --- | --- | --- | --- | --- |
| 1× | 11.1 / 11.0 | 11.3 / 11.1 | 116.7 / 100.1 | 100.1 / 116.6 |
| 4× | 7.6 / 7.9 | 7.5 / 8.2 | 166.6 / 150.0 | 150.1 / 133.4 |

- Within 2 FPS / +1 ms p95: the p95 values are the same frame steps.
- Note: `heapMB` read 61 / 61 / 69 / 61 on master and 69 / 73 / 69 / 73 on the branch. That is one sample per row and not
  a stated rule, but it is worth a look if it repeats.

**Not verified:**
- D2 waiting in a real browser (needs a top inset).
- The GR6 fallback in the Q1 row.
- A Results / restart while held, in the browser (checked by code only).
- Real phones.

### Re-review 1 fixes (builder, 2026-11-29)

- **RR1-M1** (`6b98f46`): `placeDangerPanel` now keeps one hold mask per rect.
  - `stepped` is set only by the panel's own hits, `plateStepped` only by the plate's.
  - A plate resting inside a button's hold margin (dx = 0) no longer keeps the panel's hold on, which made the panel
    re-enter with the wider test and alternate 150 px.
  - New test "RR1-M1 repro":
    - Covers the reviewer's five bearings (640 × 360 336.61°, 800 × 360 337.53° / 344.57°, 844 × 390 343.92° / 350.78°;
      insets 44/44/0/21), every plate + its 5 px bar.
    - Each bearing is reached by a 0.01° sweep from 3.4° below and from above, then ±0.005° jitter for 60 frames: at
      most one jump. The old code gives 59 jumps (from above).
  - The D4 sweep now runs stateful 0.01° sweeps up and down for every plate. At every jump, it jitters ±0.005° for
    40 frames from that exact state (a copy): at most one jump.
  - With the old code, 8 of 26 D4 cases fail.
- **RR1-L1** (`9549e63`): `placeAttackPlate` keeps the plate's side (`AttackPlace.vertical`, the last frame's) until the
  panel is `PLATE_SIDE_HOLD_CSS_PX` = 8 px past the screen's diagonal.
  - The D4 sweep now counts any jump over 12 px, so a ~24 px side flip counts.
  - Without the hold, 3 cases fail, including 568 × 320 at 321.02° (39 jumps).
- `hudLayout.test.ts`: 273 tests pass; the slowest test takes 5.5 s.

### Re-review 2 (narrow, last round, 2026-11-29)

Head 3a3d008. Only 6b98f46 (RR1-M1: separate `stepped` / `plateStepped` masks) and 9549e63 (RR1-L1: the plate keeps its
side until 8 px past the diagonal; `AttackPlace.vertical` carried). No fresh gate. The touched tests pass: `hudLayout` +
`toastQueue`, 279 tests.

**Verdict: APPROVE.** No new findings above a nit.

**Threshold probe** (my own scratch copy of the test file, deleted afterwards):
- Stateful sweeps 0…360° in 0.05° steps, both ways.
- 9 sizes: 568×320, 640×360, 667×375, 800×360, 844×390, 932×430, 1024×600, 1280×720, 1920×1080.
- 5 inset sets: 44/0/21, none, 44/20/21, 44/47/21, 0/0/21.
- Plates: none, SLAM, SLAM + bar, CHARGE + bar, THROW, THROW + bar.
- Every jump over 12 px was bisected, then jittered ±0.005° across the threshold from the real state.
- Result: 3 449 jumps, **0 alternations** (panel or plate), and 0 frames with the panel or plate inside 6 px of
  ☰ / ping / swap / quick-use.
- The round-1 repro (640×360, 336.6123° / 336.6023°) no longer alternates.

**Transitions**, checked at every 0.1° at the same 9 × 5 sizes and insets:
- **Plate appears, goes, or changes** (none → SLAM, SLAM → none, SLAM → CHARGE, CHARGE → THROW, THROW → none), starting
  from a settled state:
  - After 3 frames the state equals a fresh settled one: x, plate place, `stepped`, `plateStepped` and `vertical` all match.
  - No overlap on the first frame after the change.
  - When the plate goes, `plateStepped` clears (no plate hits) and `vertical` resets to −1. No stale state.
- **Resize** (settled at 844×390, then the same `out` at 568×320): it matches a fresh state after 3 frames.
- **Boss off, then back on at the opposite bearing** (stale state from 180° away): the only difference from a fresh
  state is the plate's side (1 316 cases, all of them "side"; none in x or in the hold masks, no overlaps). By the rule's
  construction, this can only happen inside the ±8 px band around the diagonal, where either side is valid.

**N1 (nit):** while the marker is hidden, BossHud does not call `placeDangerPanel`. So `vertical` / `stepped` survive
until the boss returns, and inside the 8 px band the returning plate takes the old side. That is harmless (both sides are
legal and stay off the buttons). If it should be clean: reset `place.stepped`, `plateStepped` and `plate.vertical` where
BossHud hides the panel.

### Main session close-out (2026-11-29)

- Designer answers during the build: open questions → D1 b (loot line waits for the banner), D2 b (notice waits), D3 a (gear beside while the boss bar shows), D4 a (attack plate in the R1 footprint); L4 interpretation by the main session (boss "end" = when its bar fades).
- Review: CHANGES (M1 + 3 lows) → fixed; re-review 1: CHANGES (RR1-M1 new, from D4 + the M1 hold; RR1-L1) → fixed; re-review 2: APPROVE (N1 nit, not taken: harmless carried state while the marker is hidden). Two narrow rounds, the cap.
- Merged PR #64 with a merge commit (13227b2).
