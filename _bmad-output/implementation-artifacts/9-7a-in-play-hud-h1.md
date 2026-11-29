# Story 9.7a: In-play HUD in H1 (Lumen field plates)

Status: done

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

- [x] T1 `render/city/hudPlates.ts`: H1 palette + font constants, one generated texture (`hud_h1_plates`) holding the
      nine-slice plate (with / without ticks), the amber-ruled Ready plate and the discs (plain / amber ring), drawn
      with `h1Plate` / `h1Disc` maths at a bake scale; weapon icon frames lifted for the dark HUD (AC 1, 6).
- [x] T2 HudScene: HP plate + segmented bar + numbers + status chip + gear; money plate; wave plate with head / tail
      texts and the separator tick (AC 1–3).
- [x] T3 HudScene: ☰ plate, swap / consumable discs + count badge; PingHud: ping plate (AC 1–3).
- [x] T4 HudScene: weapon block plate (icon, name, roman tag, ammo, magazine / reload / swap / fuel bar; other line) (AC 1–3).
- [x] T5 HudScene: Ready plate + amber line, closed-cluster tiles and Build button as plates, shop disc, count chip (AC 1–3).
- [x] T6 `hudTopLayout.ts`: reserves from Oswald measurements; the HP plate's live width for the wave line; tests (AC 4).
- [x] T7 Font wait: `document.fonts.load` for Oswald 500 / 600, then re-measure, re-layout and redraw (AC 5).
- [x] T8 Browser check + crops; perf at `?stress=150` vs master (AC 7, 8); gate:fast, test:changed, PR, CI.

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

Claude (builder session, Story 9.7a).

### Debug Log References

- Browser frames: Practice solo `?solo&loadout=smg:2,shotgun&wallet=3000`, Vite on its own port (5291), Playwright +
  preinstalled Chromium, DPR 2; the "hard moment" freezes the Game scene and sets the HUD model (HP 18 / 125, Burning,
  armour + shoes, medkit × 2, SMG III 9 / 40 reloading 45 %, wave 7, ping button on).
- Perf: `SCENES=stress RATES=1,4 node tools/perf/fxCompare.cjs master=dist:… branch=dist:… rounds=3` (release builds of
  master 0b39a8b and this branch), 4 cores, load 0.5 → 1.8 during the run (software WebGL, so absolute FPS is low):

| scene | CPU | target | avg FPS (rounds) | mean FPS | p95 ms (mean) | load |
| --- | --- | --- | --- | --- | --- | --- |
| stress | 1× | master | 16.2 / 18 / 17 | 17.1 | 77.8 | 0.8–1.7 |
| stress | 1× | branch | 15.2 / 18.2 / 17.3 | 16.9 | 72.2 | 1.3–1.6 |
| stress | 4× | master | 11.6 / 10.6 / 11 | 11.1 | 111.1 | 1.7–2.0 |
| stress | 4× | branch | 11.9 / 10.9 / 12.8 | 11.9 | 105.6 | 1.6–1.9 |

  Within 2 FPS and +1 ms p95 of master (AC 7).

### Zoomed side by side (game left, the proposal's H1 frame right)

Crops from the same frames at 568 × 320 / 800 × 360 (`docs/art/9-7-hud/verify/`):

- HP + money: ![](../../docs/art/9-7-hud/verify/hp-money-568.jpg)
- Wave line: ![](../../docs/art/9-7-hud/verify/wave-line-568.jpg)
- Weapon block: ![](../../docs/art/9-7-hud/verify/weapons-568.jpg) · 800: ![](../../docs/art/9-7-hud/verify/wave-weapons-800.jpg)
- Build phase: ![](../../docs/art/9-7-hud/verify/build-top-568.jpg) ![](../../docs/art/9-7-hud/verify/ready-tiles-568.jpg)
- Hard moment: ![](../../docs/art/9-7-hud/verify/hard-hp-568.jpg) ![](../../docs/art/9-7-hud/verify/hard-right-568.jpg) ![](../../docs/art/9-7-hud/verify/hard-top-800.jpg)

Differences from the page, on purpose: the HP plate is 40 px tall (the page: 50) and the money plate 25 px (28), so they
fill today's HP block / money rects exactly (positions unchanged, AC 3); the quick-use disc sits left of swap (today's
spot; the page drew it above). The page's numbers otherwise (colours, bevel, ticks, 14–24 px Oswald, 206 × 46 weapon
plate, 168 × 52 Ready, discs 64 / 48).

### Completion Notes List

- `render/city/hudPlates.ts`: one generated atlas `hud_h1_plates` (1024 × ~1.4k px): nine-slice sources (plate with /
  without ticks, count pill, Burning / Acid chips, roman tag), fixed frames (☰ with bars, ping plate, Ready off / on,
  swap / quick-use / Shop discs with the page's glyphs), a white pixel, the sheen, and every shop weapon look lifted
  for the dark plate (`brightness(2.4) contrast(1.1)` per pixel at bake). `PlateView` draws a rect plate as 9 Images +
  sheen (NineSlice is WebGL-only; the game keeps a Canvas fallback). Placed on change / layout only.
- HudScene: HP plate (number red-ish under 25 %, chip, gear at the right end, bar in 25 HP segments with the old
  HP_LOW → HP_HIGH colour), money and wave plates (head white, tail grey or amber in a build), ☰ / ping plates, swap /
  quick-use discs + count pill, weapon plate (icon, name, roman tag, ammo amber under 25 %, magazine / reload / swap /
  fuel bar, other weapon line), Ready plate (amber line; green with ✓ when ready), the closed cluster's two tiles and
  Build as plates, Shop disc, count pill. The open panel, Close, action bar, undo, banners, toasts are untouched.
- `hudTopLayout.ts`: `layoutHpBar` = the HP plate as drawn now (`hudLive.hpPlateW`, ≥ 204 px, the block's height), so
  the wave plate keeps its gap right of a plate grown by the chip / gear; `layoutMoneyLine` / `layoutWaveLine` cover
  their plates; reserves measured in Oswald (`measureHudText`, re-run after `document.fonts.load`; widest wave plate
  291.5 px → fallback 296); `splitWaveLine`.
- Font: `main.ts` imports Oswald 500 and starts loading 500 / 600 at boot; HudScene waits for them, redraws every H1
  text (`updateText`) and re-measures.
- `weaponArt.ts`: `weaponIconKey` / `paintWeaponIcon` split out of `weaponIconUrl` (same drawing; the FX atlases'
  `sourcesHash` refreshed with `npm run art:fx`, images byte-identical).
- `hudModel`: `weaponId` / `otherWeaponId` (GameScene sets them with the names).
- Tests: `hudLayout.test.ts` models the HP plate and sweeps its live width (204 px … the widest reserve, every 2 px)
  against the wave plate; B5 checks the wave line row; `hudTopLayout.test.ts` (split, live width), `hudPlates.test.ts`.
- Gate: `npm run gate:fast` exit 0 (5602 passed; release build + cheat scan passed). A first run had one failure in
  `apps/server/src/rooms/RunRoom.ping.test.ts` (P4, server code this story does not touch) at load ~5 on 4 cores; it
  passed alone (5/5) and in the second full run. Not labelled flaky (no repro yet, E8-A1). `npm run test:changed`:
  55 files, 1075 tests passed.

- PR #59 CI (run 46215414308, head 6453bb8): `gate` success (static, release, 4 test shards, postgres, docker all green).

### Not verified

- A real phone (DPR 3, iOS Safari / Android Chrome), the Canvas renderer fallback, a lost WebGL context restore of the
  new atlas (it goes through `addGeneratedTexture` like every atlas), online play (ping plate seen only with the model
  forced on), the flame weapon fuel bar, melee (no ammo) and swap states, Acid chip, long weapon names in the plate.

### Open questions

- At 568 × 320, Burning + 4 gear items make the HP plate ~285 px; the wave line then has ~50 px beside it and goes
  compact / shrinks under 11 px while the chip shows (the old layout kept gear in a row under the bar). Accept for a
  short Burning, or move the chip / gear when the room is short?
- Build (closed cluster) is an H1 plate too, for one cluster look; its open-panel twin Close keeps today's tile until
  page 2.

### Senior Developer Review (AI)

Light review (one checker) of PR #59 on the merged tree, 2026-11-29: **APPROVE**, no high or medium findings.

- **L1 (cosmetic), fixed:** `drawWeaponPlate`. A melee weapon (no ammo, no status) left the plate's lower half empty.
  Its name row (and roman tag) now sit centred (top + 23 px) when there is no ammo, reload or swap bar. Crop of
  Chainsaw IV at 568 × 320: ![](../../docs/art/9-7-hud/verify/weapons-melee-568.jpg)
- **L2, fixed:** `hudLive.hpPlateW` is module state and outlived a scene restart, so a new run drew its first frame
  with the last run's plate width. `HudScene.create` now calls `reportHpPlateWidth(0)` before the first measure /
  draw. Source check in `tools/checks/hudPlatesWiring.test.ts`.
- **L3 (note, no change):** the `hud_h1_plates` atlas is 1024 × 1220 px, about 5 MB GPU + 5 MB canvas. Most of it is
  the 30 weapon looks at ICON_BAKE 2. It is under the 8 MB cap; watch it on low-end phones (a later page could bake
  the icons at 1.5 or on demand).
- Open question 1 (the HP plate at 568 × 320 with Burning + 4–5 gear): the reviewer measured the wave line at 11.6–12.5 px
  (never under 11) with no overlap. Still with the designer; unchanged.
- **Designer change, Ready centred** (`docs/art/photoreal-decisions.md` › "Ready button centred on the screen", 2026-11-29: "M1 and plz
  center the ready button"): `READY_SHIFT_LEFT_CSS_PX` 40 → 0, so `readyLeftX` centres Ready. It keeps the 10.10 B4 rule
  (≥ 12 px left of the open panel's card, never jumping when the panel opens), which still shifts it by the smallest
  amount at 568 × 320 (20 px; 46 px with insets 44 / 21), 640 × 360 + insets (28 px) and 667 × 375 + insets (14.5 px).
  Centred at every other size from 568 × 320 to 1920 × 1080, with and without insets. The gap to the closed cluster is
  ≥ 66 px everywhere. `buildBar.test.ts` pins the centre and the exact 12 px gap where it shifts; `hudLayout.test.ts`
  (every mode, every size, the as-built baseline) passes unchanged. Crops:
  ![](../../docs/art/9-7-hud/verify/ready-centred-568.jpg) ![](../../docs/art/9-7-hud/verify/ready-centred-800.jpg)
- L1 / L2 / Ready get one narrow re-review (Ready is a layout change).
- **Re-review round 1** (fc747b4 + f7065e9, 2026-11-29): **CLEAN**.
  - **L-a (test gap), fixed:** nothing caught a revert of the L1 melee centring. A source check now pins it in
    `tools/checks/hudPlatesWiring.test.ts`: `nameY` = 23 for melee without a bar, used by the name and the tag. With
    the revert (`nameY` back to 14) it fails (1 failed); with the fix it passes.
  - **L-b (note, no fix):** centring Ready adds 240 overlaps between Ready (build mode) and the hand cluster's ⟳
    (holding mode). The two modes are never on screen together. All 240 are at 616–694 × 320–330 with 44 / 21 px
    side / bottom insets plus a 20 px top inset. Ready's press is quiet-gated.

### File List

- apps/client/src/render/city/hudPlates.ts (new), hudPlates.test.ts (new)
- apps/client/src/render/city/weaponArt.ts
- apps/client/src/render/fx/atlas/fire.json, matter.json, molotov.json (sourcesHash only)
- apps/client/src/scenes/HudScene.ts, PingHud.ts, hudTopLayout.ts, hudModel.ts, GameScene.ts
- apps/client/src/scenes/hudLayout.test.ts, hudTopLayout.test.ts
- apps/client/src/gallery/collect.ts, apps/client/src/main.ts
- tools/checks/pingWiring.test.ts
- docs/art/9-7-hud/verify/*.jpg (+ weapons-melee-568.jpg, review L1; ready-centred-568/800.jpg)
- apps/client/src/ui/sizes.ts, apps/client/src/scenes/buildBar.ts, buildBar.test.ts (Ready centred)
- tools/checks/hudPlatesWiring.test.ts (new, review L2)
- docs/art/photoreal-decisions.md (Ready centred)
- _bmad-output/implementation-artifacts/sprint-status.yaml, 9-7a-in-play-hud-h1.md

### Main session close-out (2026-11-29)

- The last follow-up (5498c77: L-a source check in `tools/checks/hudPlatesWiring.test.ts`, test-only) was checked by the
  main session (diff read). PR #59 merged as b5f9397 (CI run 46219636980 green).
- Open with the designer: Q1 (HP plate at 568 × 320 with Burning + 4–5 gear: wave line 11.6–12.5 px). If "A", it goes
  into Story 9.7b.
