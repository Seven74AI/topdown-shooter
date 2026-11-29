# Story 9.7c: Centre messages in M1 (Plate banner)

Status: in-progress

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
- [ ] T4 Browser crops, perf, gate:fast, test:changed, PR, CI.

## Dev Notes

- Current state (master 2c530d2): `GameScene.showBanner(text, color, ms)` / `stackBanner(text)` set `hudModel.banner*`;
  HudScene drew one outlined 34 px text, wrapped at `bannerWrapWidth`, placed by `layoutBanner`, faded after 1.5 s. Toasts:
  an outlined 18 px text under the status line; the loot line: the bag icon + coloured text on `layoutLootLine`'s rect.
- Out of HUD: `GfxNotice` (DOM) is unchanged; the auto-quality notice reaches the HUD as a toast (covered).
- References: pick and page as above; `_bmad-output/implementation-artifacts/9-7a-in-play-hud-h1.md`, `9-7b-build-mode-b1.md`.

## Dev Agent Record

### Agent Model Used

### Completion Notes List

### File List
