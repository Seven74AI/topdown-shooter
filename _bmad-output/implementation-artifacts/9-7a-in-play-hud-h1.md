# Story 9.7a: In-play HUD in H1 (Lumen field plates)

Status: in-progress

First slice of Story 9.7 (UI art): the **in-play HUD group only**, in the designer's pick **H1 Lumen field plates**
(`docs/art/photoreal-decisions.md` › "UI art (Story 9.7), 2026-11-29": "H1", no changes asked).

## Story

As a player,
I want the in-play HUD (HP, money, wave line, buttons, weapon block, Ready and the build tiles) drawn as one kind of
plate, the menus' Field Ops kit carried into the street,
so that every number reads over a street light and the HUD looks like it belongs to the photoreal Dead City.

## Acceptance Criteria

1. **Look = the approved code.** Every element in scope is drawn like `docs/art/9-7-hud/src/hud.ts` › `drawH1`
   (`h1Plate`, `h1Disc`, `h1Weapons`, `h1Build`, `H1` colours): matte charcoal glass plate (`rgba(17,19,22,0.80)`),
   gunmetal bevel `#6b727b → #262a2f` lit from the upper left, two corner ticks `#a7aeb6`, soft shadow down-right;
   round buttons = the same plate as a disc with two ring notches. White Oswald numerals, steel-grey (`#9ba4ae`)
   labels, amber `#f0a640` for money, build prices, the build countdown, Ready's accent line and the shop ring.
2. **In scope:** HP block (bar in 25 HP segments, numbers, Burning / Acid chip, gear icons at the plate's right end,
   plate grows to fit), money, wave line ("WAVE 1 | ZOMBIES 14", build "IN 29 S" amber), ☰ and ping buttons, swap
   and consumable buttons, the weapon block (current weapon plate with lightened icon, name + roman tag, ammo
   numerals amber under 25 %, magazine bar refilling white with RELOAD; the other weapon as one dim line above),
   Ready, the closed cluster's two build tiles, the shop button and the count chip.
   **Out of scope** (later 9.7 pages): action bar, build panel (open 3 × 3 card), repair panel, undo chip, banners,
   toasts, loot line, boss bar, edge markers, menus, Results.
3. **Positions, sizes, hit areas and behaviour unchanged.** The HP colour rule (HP_LOW → HP_HIGH by fraction) is
   kept; red stays for danger (the low-HP number goes red-ish under 25 %).
4. **Size rules:** text ≥ 14 px at DPR 1, buttons ≥ 44 × 44 px; `hudLayout.test.ts` and `hudTopLayout.test.ts` pass at
   568 × 320 … 1920 × 1080 with and without insets. Reserves / measured widths follow the Oswald text, and the
   layouts still keep their gaps.
5. **Font:** HUD text waits for Oswald: the widths used as reserves are measured after `document.fonts.load`, and
   texts drawn before it are redrawn in Oswald (no system-ui flash measured as the reserve).
6. **Baked plates:** plates and discs are textures made once through `addGeneratedTexture` (nine-slice / fixed-size
   bakes), never per-frame Graphics redraws; no per-frame allocation.
7. **Performance:** within 2 FPS and +1 ms frame-time p95 of master at `?stress=150` (machine load recorded).
8. **Verified in Chromium:** wave and build phase at 800 × 360 and 568 × 320 (Practice solo,
   `?loadout=smg:2,shotgun&wallet=3000`) and a low-HP / Burning / reloading moment, compared zoomed side by side
   with the proposal's H1 frames; crops in this file.

## Tasks / Subtasks

- [ ] T1 `render/city/hudPlates.ts`: H1 palette + font constants, one generated texture (`hud_h1_plates`) holding the
      nine-slice plate (with / without ticks), the amber-ruled Ready plate and the discs (plain / amber ring), drawn
      with `h1Plate` / `h1Disc` maths at a bake scale; weapon icon frames lifted for the dark HUD (AC 1, 6).
- [ ] T2 HudScene: HP plate + segmented bar + numbers + status chip + gear; money plate; wave plate with head / tail
      texts and the separator tick (AC 1–3).
- [ ] T3 HudScene: ☰ plate, swap / consumable discs + count badge; PingHud: ping plate (AC 1–3).
- [ ] T4 HudScene: weapon block plate (icon, name, roman tag, ammo, magazine / reload / swap / fuel bar; other line) (AC 1–3).
- [ ] T5 HudScene: Ready plate + amber line, closed-cluster tiles and Build button as plates, shop disc, count chip (AC 1–3).
- [ ] T6 `hudTopLayout.ts`: reserves from Oswald measurements; the HP plate's live width for the wave line; tests (AC 4).
- [ ] T7 Font wait: `document.fonts.load` for Oswald 500 / 600, then re-measure, re-layout and redraw (AC 5).
- [ ] T8 Browser check + crops; perf at `?stress=150` vs master (AC 7, 8); gate:fast, test:changed, PR, CI.

## Dev Notes

### Current state (read from the code, master 0b39a8b)

- `scenes/HudScene.ts` (2537 lines) draws everything: `drawHealth` (Graphics bar 200 × 16 at (16, 16) + "HP n / m
  [Burning|Acid]" system-ui text under it + gear icons after the text), `drawMoney` ("$n" gold, under the HP row),
  `drawWave` (one centred system-ui text, `fitWaveText` shift / shrink / compact), `layoutMenuButton` (☰ Graphics
  rounded rect), swap / consumable `Arc` circles (`layoutButtons`, `layoutConsumableButton`, `drawConsumable`),
  `drawWeapon` (right-aligned text lines "▶ SMG [tier plate]  40 / 40", other weapon above, reload bar 120 × 6),
  `drawReady` (rounded rect, green when on, "Ready ✓ n/m"), `drawBuildBar` / `placeBarSlots` / `drawBuildButton`
  (tiles as Graphics; the badge), `layoutBuildBar` (shop chip circle with the 🛒 glyph).
- `scenes/PingHud.ts`: the ping button is a Graphics circle + glyph image; the open wheel's chips are out of scope.
- `scenes/hudTopLayout.ts`: the top band's rects (HP bar, HP block at its widest, money line, wave line) and the
  measured widths `reportHudTextWidths` (wave line, HP text, money), used by boss bar, banners, event arrows, ping
  arrows and `hudLayout.test.ts`. Today measured once at create (system-ui, no font swap).
- `buildBar.ts`, `consumableButton.ts`, `handCluster.ts` hold the pure layouts (not changed: positions kept).

### What must be preserved

- Every hit rect (HudButtons) and every layout function's rect; visibility rules (watching, voting, cinema keep
  list with ☰, ping wheel open, build bar, placement, repair); the "only on change" redraw keys.
- `TILE_SHORT` price colour, dimmed tiles, count red when full, Ready's on state, consumable pending / grey looks,
  swap / fuel / reload bars, tier marks (now a roman tag), compact wave line.

### Guardrails

- Every code-drawn texture through `addGeneratedTexture` (`tools/checks/noUnregisteredTextures.test.ts`).
- Phaser 4.2.1: `scene.add.nineslice(x, y, key, frame, w, h, l, r, t, b)`; check `node_modules/phaser/types`.
- Phaser reuses scenes: reset state in `create`.
- NR rules: nothing here touches storage or URLs.

### References

- Pick: `docs/art/photoreal-decisions.md` › UI art (Story 9.7), 2026-11-29.
- Approved code: `docs/art/9-7-hud/src/hud.ts`; page build `node docs/art/9-7-hud/src/build.mjs`.
- Spec: `_bmad-output/planning-artifacts/epics.md` › Story 9.7.
- Model rules: `.claude/skills/dead-city-model/SKILL.md` (one coherent model, one key light upper left).

## Dev Agent Record

### Agent Model Used

### Debug Log References

### Completion Notes List

### File List
