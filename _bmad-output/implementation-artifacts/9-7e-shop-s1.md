# Story 9.7e: Shop cards, gear icons and consumable icons in S1 (Field plates)

Status: done

Fifth slice of Story 9.7 (UI art): the **shop** and its item pictures, in the designer's pick **S1 Field plates**
(`docs/art/photoreal-decisions.md` › "Page 4, shop cards + gear / consumable icons: S1 Field plates", 2026-11-29,
"S1", "F1-f4 yes all"), in the H1 language of 9.7a–c. Approved code: `docs/art/9-7-hud/src/shop.ts` (take S1:
`cardS1`, `tapeStrip`, `cardText`, `tierPlate`, `upgradeRow`, `consRow`, `panel`, `headBtn`, `shopFrame`, `hudStrip`)
and `docs/art/9-7-hud/src/shopObjects.ts` (the relit objects, the same in every take). Page `docs/art/9-7-hud/shop.html`
(published: claude.ai/artifact/CRaHznEVMKo4evv146bezE).

## Story

As a player,
I want the shop's cards and rows to be the HUD's own field plates with the real, relit item lying on each one,
so that the shop looks like it belongs to the Dead City and reads at a glance on a small phone.

## Acceptance Criteria

1. **Card = S1** (`cardS1`): an H1 plate (charcoal glass ~0.96, gunmetal bevel lit from the upper left, the
   bottom-right corner tick, soft shadow down-right); a rarity **tape strip** across the top (common pale `#d8d4c8` /
   dark ink, rare blue `#2f6fd0` / white, epic red `#b8321f` with amber hazard stripes / cream ink; glossy), its text
   `#01 … WPN | GEAR` at **14 px** Oswald 600; the relit object lying on the glass in today's art row with its soft
   down-right shadow and the key-light pool; **white name** (Oswald 500 16 px, 2 lines), **amber price** (Oswald 600
   17 px), steel stat line (Oswald 400 14 px).
2. **Every state**, keeping today's Preact layout, classes and rules: selected (lift 4 px, amber bevel, price row =
   dark band + amber "BUY $N" + amber rule), too dear (grey price, "Too dear" in `#ff8a80`), sold / owned (greyed as
   today, "SOLD"/"OWNED" white tracked caps), **BT1 borrowed** (amber tape with the slot chip 14 px + "FROM MO",
   amber bevel), empty (dashed outline, "—"), loading ("Loading cards…"), disabled while a request is pending
   ("locked"). The replace-a-weapon chooser keeps working.
3. **Rows** (`upgradeRow`, `consRow`): the always-available column's upgrade and consumable rows are H1 plates with
   the relit object (64 × 29 for weapons, 32 px for consumables), white name, amber price, MAX in steel; the tier
   marks are the enlarged U1 plate with a **14 px numeral** (F3). **F5:** the Pistol's upgrade row gets its icon.
4. **One picture source:** the relit weapon / gear / consumable pictures are rendered offline from the approved
   `shopObjects.ts` into ONE image atlas (the 9.6 / 9.14 way: `npm run art:fx` family `shop`,
   `apps/client/src/render/fx/atlas/shop.webp` + `.json`), ≤ 2 MB (measured) and ≤ 2048². The shop cards and rows,
   the HUD's 20 px gear icons and the consumable disc all use it. Fallback when the atlas did not land: today's
   icons (GR6 / CI4 / weapon icons), never a blank. HUD switch per run (9.6 B2).
5. **Fixes:** F1 the shop panel is never clipped at the top or bottom (inside the viewport and the safe area at every
   size); F2 every card's stat line fits at 568 × 320 (Oswald, no ellipsis for any catalogue line); F3 the tape text
   and tier numerals ≥ 14 px; F4 at 568 × 320 the always-available column either shows Grenades and Molotovs or
   clearly shows that it scrolls (a "▾ N more" cue at its foot while there is more below).
6. **Rules:** text ≥ 14 px at DPR 1 in the shop (exception: none planned), every button ≥ 44 × 44 px; DOM layout
   tests at 568 × 320 … 1920 × 1080 with and without insets; no gameplay / balance / protocol change; every code
   texture through `addGeneratedTexture`; no per-frame allocation; NR-1/NR-2 (no storage, no `location.origin`).
7. **Verified in Chromium** (Practice solo `?loadout=smg:2,shotgun&wallet=3000`, shop opened from the build phase,
   own Vite port), zoomed side-by-side crops against the page's S1 frames in `docs/art/9-7-hud/verify/`.
8. **F6** (Tactical flashlight's empty stat line): wording proposed from the balance data in the hand-back; no
   invented numbers, nothing changed in the game for it.

Not in scope: the HUD weapon plate's icon (9.7a H1 pick: the lifted silhouettes in `hudPlates`); HudScene layout rules
(Story 9.7d is in HudScene / BossHud in parallel).

## Tasks / Subtasks

- [x] T1 Atlas page `docs/art/photoreal-5/src/atlas/shop.atlas.ts`: imports `shopObjects.ts` (`weaponObj`, `itemObj`,
      and `trimLit` moved there from `shop.ts › trim` so the page and the atlas share it); frames
      `fx_shop_wpn_<weapon>_<i|iii|iv>` for every distinct look (`weaponIconKey`) + the Pistol, `fx_shop_item_<id>_a`
      for the 5 gear + 3 consumables. `npm run art:fx -- shop`; record size. Rebuild `shop.html` (unchanged look).
- [x] T2 `render/city/shopItemArt.ts` (pure parts tested): frame names per weapon/level and item id; DOM data URLs cut
      from the atlas image (lazy, cached, once per frame; null while loading / failed → today's icon); the HUD's
      per-run choice (`fxAtlasReady(scene, "shop")`) and a fit-in-box helper reading `img.frame` (no allocation).
- [x] T3 `ShopScreen.tsx`: art from T2; tier marks as 14 px text plates (CSS); Pistol row icon; F4 cue ("▾ N more",
      shown while the column can scroll further, from a scroll listener, not per frame).
- [x] T4 `overlay.css`: S1 look for panel, head, cards, tape, rows, states; Oswald; F1 sizing; F2 fit.
- [x] T5 HudScene (only the gear icons' and the consumable disc's texture / frame / fit lines): T2's choice.
- [x] T6 Tests: `tools/checks/shopS1DomLayout.test.ts` (sizes × insets: F1–F4, 14 px, 44 px, liveness), unit tests for
      T2, update existing shop/gear tests if the frame lookups change; gallery covers `fx_shop` (glob).
- [x] T7 Browser crops vs the page, gate:fast, test:changed, PR, CI.

## Dev Notes

- **Current state (master 38f58e6):** `ShopScreen.tsx` renders C3 cream evidence-tag cards in CSS (`overlay.css`
  :699–995), card art = `weaponIconUrl` / `gearIconUrl` data URLs (flat painters), rows with `weaponIconUrl` (none
  for the Pistol) and `consumableIconUrl`, tier marks `tierMarkUrl` images 15 px tall (numeral ~12 px). Panel
  `height: 100%; max-height: 640px`; the page measured it at y = −1, 2 px taller than the screen (F1). Card sizes
  `ui/sizes.ts` (`CARD_MIN_W/H`, gap 8). Stat lines `ui/cardStats.ts` (balance-derived; flashlight → "": F6).
- HUD: `HudScene` gear icons (`GEAR_ICON_TEXTURE` frames from `gearIconFramesFor`, 20 px, origin (0, 0.5)) and the
  consumable icon (`CONSUMABLE_ICON_TEXTURE`, `CONSUMABLE_ICON_CSS_PX` 40… placed in the disc). `hudPlates.ts` keeps
  its weapon icons (9.7a's pick); the weapon DRAWING stays one source (`paintWeaponIcon`) for both.
- **Atlas way:** `tools/art/fx.ts` renders every `docs/art/photoreal-5/src/atlas/<family>.atlas.ts` in headless
  Chromium, crops (`ox, oy, sw, sh`), packs, writes lossless WebP + JSON with a drift hash
  (`tools/checks/fxAtlases.test.ts`); `render/fx/fxAtlases.ts` loads every family in Boot (no wait) and makes
  `fx_<family>` through `addGeneratedTexture`; the gallery cuts every family (glob). Adding a family = two files.
- Preserve: shop store logic and actions, aria labels, `data-testid=borrowed-tag`, the 7.4 borrowed-tag DOM test,
  `safeAreaDomLayout`, click-to-deselect on the backdrop, nothing in the DOM while closed.
- References: pick and page above; `9-7a-in-play-hud-h1.md`; `9-6-effects.md` (atlas way); `9-14-…md` B8/B26.

## Dev Agent Record

### Agent Model Used

Claude (builder session, Story 9.7e).

### Debug Log References

- Atlas: `npm run art:fx -- shop` → "shop: 29 frames, 2030 × 291, 300 KB, rendered in 2.0 s" (Chromium 158.0.8127.36);
  `shop.webp` 306 914 bytes (lossless). Drift hash sources: `shopObjects.ts`, `shop.atlas.ts`, `shopArtFrames.ts`,
  `weaponArt.ts`, `relight.ts`, `groundDamageArt.ts` (`tools/checks/fxAtlases.test.ts` green).
- F1 cause: `.shop__panel--cards` was `content-box`: `height: 100%` (312 px at 320 tall) + 10 px padding = 322 px,
  centred → 1 px off the top and 1 px off the bottom (page measure: y −1, h 322 / 362). Now `border-box`; at ≤ 360 px
  tall the shop's margins are 2 px (the page's panel at y 2, h − 4).
- Browser (Vite on its own port 5397, Playwright + preinstalled Chromium, DPR 2): (1) the states frame through the
  shop store on the start screen (the page's moment: $180, Machete selected, Body armor I sold, #05 borrowed from Mo,
  Hunting Rifle / Fire Axe too dear); (2) the real game: Practice solo `?loadout=smg:2,shotgun&wallet=3000`, the shop
  opened from the build phase's cart disc (HUD button rect), every gear card bought (select + buy), a Medkit bought,
  closed: the HP plate shows `fx_shop_item_body_armor_1_a` / `running_shoes` / `revive_kit` at 20 CSS px (fitted), the
  disc `fx_shop_item_medkit_a` at 34 CSS px (`hud.itemArt.photo` true), at 568 × 320 and 800 × 360.
- Crops: `docs/art/9-7-hud/verify/e1-*.jpg` (page S1 canvas left, game right): full frames 568 / 800, zoomed top row,
  bottom row, column, head, 800 cards, HUD icons.

### Completion Notes List

- Ultimate context engine analysis completed - comprehensive developer guide created.
- **One picture source** (AC 4): `render/city/shopArtFrames.ts` is the one frame list; the atlas page paints it with
  the approved `shopObjects.ts` (`trimLit` moved there from `shop.ts › trim`, same code, so the page and the atlas
  crop / lift identically); the game reads the frames through the existing FX atlas loader (Boot downloads every
  family, no wait). DOM: data URLs cut once per frame from the image (fetched on the first shop open, from the HTTP
  cache). HUD: the per-run switch at the HUD scene's creation (9.6 B2); fallback = today's GR6 / CI4 atlases (kept).
- **HUD weapon plate unchanged**: `hudPlates.ts` keeps its lifted weapon silhouettes (the 9.7a H1 pick); both atlases
  draw the weapons with the one painter `paintWeaponIcon`. Open question Q1 below.
- Narrow column (568 × 320 with insets, ~140 px): a container query makes the row picture 40 × 22 so "II → III"
  fits beside it; the tier marks stay together (`.shop__tiers`).
- F4: `▾ N MORE` at the column's foot while rows are hidden (counted on render / scroll / resize, never per frame);
  gone at the bottom.
- Art row: the page's 29 px (gives up to 9 px on a short phone with insets); the name box has 3 px under it for
  Oswald's descenders.
- The approved page `docs/art/9-7-hud/shop.html` was NOT rebuilt: its "Now" column injects the game's `overlay.css`,
  which is now S1 (a rebuild would show S1 as "Now").
- **F6 proposal** (balance `gear.json › tactical_flashlight`: `coneDeg 80, rangeM 12`; the free blackout light
  `player.json › flashlight` 60°, 8 m): A "80° beam · 12 m" (recommended: the item's own numbers, same form as the
  weapon lines); B "Beam 12 m in blackouts"; C "+4 m beam (12 m)". Not built (designer's wording).
- **F6 built** (designer pick A, 2026-11-29, master fb8b11d): `cardStats.ts` gives gear with `coneDeg` / `rangeM` the
  line "80° beam · 12 m" from the balance (no inline numbers); `ui/cardStats.test.ts`. The stat line's tracking is
  −0.3 px so it fits a 96 px card at 568 × 320 with insets (it measured 85 / 82 px; `shopS1DomLayout` checks it).
  Q1 answered W1: the HUD weapon plate stays as it is.

### Notes for the merge

- `HudScene.ts`: only the gear icons' and the consumable icon's texture / frame / fit lines (imports, `itemArt` and
  `consIconBox` fields, the `consIcon` creation, `layoutButtons`' icon size, `drawConsumable`'s frame, the gear
  icons' creation, `gearIconFramesFor`'s table, `drawGear`'s placement: origin 0.5 and `right - size / 2`). Story 9.7d
  works in the same file: these lines only.
- New FX family `shop` (glob: no list to edit); `fxAtlases.test.ts`' family list gains "shop".
- `main.ts` imports Oswald 400 (the stat lines and hints).
- No gameplay / balance / protocol change.

### Open questions

- Q1: should the HUD's weapon plate also show the relit weapon? Answered W1: no change.
- Q2: F6 wording: answered A (built).

### File List

- `apps/client/src/render/city/shopArtFrames.ts` (new), `shopArtFrames.test.ts` (new)
- `apps/client/src/render/city/shopItemArt.ts` (new), `shopItemArt.test.ts` (new)
- `apps/client/src/render/fx/atlas/shop.webp`, `shop.json` (new, `npm run art:fx -- shop`)
- `apps/client/src/render/fx/fxAtlases.ts` (`fxAtlasUrl`), `fxAtlases.test.ts`
- `apps/client/src/render/city/gearIcons.ts` (`gearIconFramesFor` takes the frame table)
- `apps/client/src/scenes/HudScene.ts` (gear icons / consumable icon lines only)
- `apps/client/src/ui/cardStats.ts`, `cardStats.test.ts` (new) (F6)
- `apps/client/src/ui/ShopScreen.tsx`, `ui/overlay.css`, `ui/shopStore.ts` (`SHOP_TEXT.more`), `main.ts` (Oswald 400)
- `docs/art/photoreal-5/src/atlas/shop.atlas.ts` (new); `docs/art/9-7-hud/src/shopObjects.ts` (`trimLit`), `shop.ts`
- `tools/checks/shopS1DomLayout.test.ts` (new), `tools/checks/shopArtAtlas.test.ts` (new)
- `docs/art/9-7-hud/verify/e1-*.jpg` (crops)

## Senior Developer Review (AI)

Reviewer: fresh agent (light review: Acceptance Auditor + edge cases), 2026-11-29, on `story-9-7e` 46e1703 merged locally
with `origin/master` ef1fed4 (merge not pushed). **Verdict: APPROVE** (no high / medium; three lows and one nit for the
main session to land or defer).

### Checks run

- `VITEST_MAX_WORKERS=3 npm run gate:fast` on the merged tree: typecheck 0, lint 0, test:fast 594 files / 5653 tests
  passed (58 skipped), release:check passed.
- Touched slow tests: `shopS1DomLayout`, `shopArtAtlas`, `fxAtlases`, `safeAreaDomLayout` + the shop checks: 5 files /
  45 tests passed.
- `npm run art:fx -- shop` reruns to a byte-identical `shop.webp` / `shop.json` (git status clean; 306 914 B, 2030 × 291).
- Chromium (Playwright, own Vite on 127.0.0.1:5491, DPR 2), the page's state frame through the shop store, three offers
  × 568×320, 640×360, 667×375, 800×360, with the REAL CSS (no padding override): panel inside the screen (568: y 2–318;
  800: 2–358), no stat line clipped, no shop text < 14 px, no button < 44 px, every card / row has a picture (photo data
  URLs), "▾ 5 MORE" (568) / "▾ 4 MORE" cue. Compared with `verify/e1-frame-568.jpg` / `e1-zoom-800-cards.jpg`: matches
  except L1.
- Fallback: the atlas image request aborted (the `?url` module kept) → one `console.warn`, every card / row shows today's
  painter icon, 0 blank cards (the Pistol row has no icon, as on master: today has none).
- NR-1 / NR-2: no storage or `location.origin` in the diff (only a comment). No package.json change (pins). No shared /
  server / balance / protocol file touched.

### Findings

- **L1 (low) REROLL is white, not amber; a too-dear REROLL is not dimmed** — `apps/client/src/ui/overlay.css:796` and
  `:811`. `.shop__panel--cards .shop__head .btn { color: var(--h1-white) }` (0,3,0) beats `.shop__panel--cards
  .shop__reroll` / `.shop__reroll--short` (0,2,0). Page S1 `headBtn(…, amber=true)` draws the label amber; the game (and
  the builder's own `e1-frame-568.jpg`, right side) shows it white, and with wallet < $20 the label stays full white
  (only the underline dims). Fix: select `.shop__panel--cards .shop__head .shop__reroll` and `… .shop__reroll--short`.
- **L2 (low) the DOM test's inset cases do not use the real side padding at ≤ 360 px tall** —
  `tools/checks/shopS1DomLayout.test.ts:95-97`: `base = h <= 360 ? 2 : 8` is applied to all four sides, but the CSS
  (`overlay.css:506`, `:1260-1264`) only drops top / bottom to 2 px; left / right stay `env() + 8px`. At 568×320 the test
  measures a panel 12 px wider than the game's, so F2 / F4 could pass in the test and fail on a phone. My real-CSS probe
  (no insets) passed at every size, so no defect today. Fix: left / right = `8 + inset` at every height.
- **N1 (nit) first-open picture flash** — `apps/client/src/ui/ShopScreen.tsx:22-26` + the `useEffect` at :62. On the
  first render the art state is "idle", so `artFor` returns today's icon; the effect then sets "loading" (no re-render),
  and the relit picture replaces the old icon when the image lands; a store update during loading blanks the box
  instead. Fix: treat "idle" like "loading" in `artFor` (or call `loadShopArt()` before rendering).
- **L3 (low; was N2, raised after the main session's extra check) the F4 cue's fade covers a visible row's price / name**
  — `apps/client/src/ui/overlay.css:1020-1034` (`.shop__more`: sticky, `margin-top: -26px`, gradient to 0.98). Measured
  at scroll 0 (cue 26 px at the column's foot), overlap with the column's content:
  568×320: Medkit row (fully inside the column) — its price "$60" 17.1 of 18.4 px under the cue, icon 13.1 / 32 px;
  640×360 and 800×360: Grenades row (already cut by the column's foot) — name 19.5 / 19.5 px, price 4.3 / 18.4 px;
  667×375: Grenades name 14.9 / 19.5 px; 844×390: Grenades name 15.7 / 19.5 px, price 8.3 / 18.4 px; 1280×720 and
  1920×1080: no cue, nothing covered. No button is blocked (`pointer-events: none`; the rows stay tappable). Impact: at
  568 the only fully visible consumable's price is unreadable until the player scrolls; the page S1 shows it clear above
  the cue. Fix: reserve the cue's height instead of overlapping (`.shop__always { padding-bottom: 26px }` /
  `scroll-padding-bottom`, drop `margin-top: -26px`) or shorten the fade to the cue's own text box; re-run
  `shopS1DomLayout` (its F4 checks use the column's bottom) and re-measure at 568.

### E8-A3 claim checks

1. `trimLit` moved from `shop.ts › trim`, same code — diff: body identical, `shop.ts` now `const trim = trimLit`. ✓
2. One frame list for atlas page and game — `shop.atlas.ts:12-15` imports `shopArtJobs`; `shopArtFrames.test.ts` checks
   every frame is in the atlas. ✓
3. Atlas 29 frames, 2030 × 291, ≤ 2 MB, reproducible — rebuild byte-identical; `shopArtAtlas.test.ts`. ✓
4. `fx_shop` through `addGeneratedTexture` — no new texture code; the existing loader `fxAtlases.ts:181`. ✓
5. HUD per-run switch at the scene's creation — `HudScene.ts:722` `hudItemArt(this)`; `GameScene.ts:982` launches Hud per
   run; `layoutButtons` (:845) and the gear icons (~:947) run after it. ✓
6. HudScene touches only the listed lines — hunks: imports, 2 fields, consIcon creation, gear icon creation,
   `layoutButtons` icon size, `drawConsumable` frame, `gearIconFramesFor` table, `drawGear` placement. ✓ (9.7d: these
   lines only.)
7. `drawGear` origin 0.5 at `right - size / 2` = the old box (origin 0 at `right - size`) — diff; GR6 frames 96² give the
   old scale (unit test). ✓
8. No per-frame allocation — `fitIcon` only behind the `shownConsFrame` / count / look guard (:1451) and the gear redraw;
   it allocates nothing. ✓
9. `gearIconFramesFor` takes the frame table, default GR6 — `gearIcons.ts` diff. ✓
10. F1 `border-box`, 2 px margins at ≤ 360 tall — `overlay.css:1260-1264`; probe y 2 / 318 at 568×320. ✓
11. F4 counted on render / scroll / resize, never per frame — `ShopScreen.tsx` `useLayoutEffect` listeners (re-added per
    render, not per frame). ✓
12. Fallback to today's icons — aborted-image probe above. ✓
13. `main.ts` imports Oswald 400; `fxAtlases.test.ts` family list gains "shop" — diff. ✓
14. `shop.html` not rebuilt — not in the diff. ✓
15. Narrow-column container query (40 × 22 picture) — `overlay.css` `@container shop-col (max-width: 200px)` present;
    not probed with real insets (desktop Chromium has no env() insets).
16. No gameplay / balance / protocol change — diff stat: client + docs + tools only. ✓

### Not verified

- The HUD gear icons and consumable disc in a real run (relied on the builder's `e1-hud-icons.jpg` and the unit tests).
- Real safe-area insets (`env()`): only simulated by the test's padding override (see L2).
- The Android canvas wipe / restore of `fx_shop` (same loader as the 9.16–9.22 families).
- PR #62's CI run.

### Fixes (builder, 2026-11-29; one small commit each, after F6 `eb5b56d`)

- **L1** `7fd1e2f`: the reroll rules carry `.shop__head` (`.shop__panel--cards .shop__head .shop__reroll` /
  `--short`), so the label is amber (dimmed at 0.5 when short) and its 4 px bottom padding now applies too.
  `shopS1DomLayout` checks the label's colour (it fails without the fix: `rgb(242, 244, 246)`).
- **L2** `9a5cc91`: the test's left / right padding is 8 px + inset at every height (top / bottom 2 px at ≤ 360 px
  tall, as the CSS). 14 / 14 still pass (stat lines incl. the F6 line still fit the narrower cards).
- **N1** `eaf2309`: `artFor` treats "idle" like "loading" (no today's-icon flash on the first render); without a
  browser image `loadShopArt` settles "failed" at once (today's icons in node, never a lasting blank). Unit test.
- **N2** `39b6176`: the "▾ N MORE" cue is a 22 px strip UNDER the column (`.shop__side` wraps the column and the cue)
  instead of a fade over it, so no row's name, price or button is ever under it; `rowsBelow(col, 0)`. A padding on
  the scroll column alone would not have done it (at scroll 0 the rows still run to the column's edge). On ≤ 360 px
  tall screens the column's gaps are 4 px and its rows 50 px (≥ 44), so at 568 × 320 the Medkit row shows whole with
  "$60" clear and "▾ 3 MORE" under it, as on the page. The test checks the cue sits right under the column and inside
  the panel.
- Re-run: `gate:fast` green; `shopS1DomLayout` 14 / 14, `shopBorrowedDomLayout` 8 / 8; crops `verify/e1-*.jpg`
  regenerated (568 frame shows L1 and N2).

### Re-review 1 (narrow: fix commits 46e1703..603d1d3, 2026-11-29)

Scope: eb5b56d (F6 "80° beam · 12 m", stat line letter-spacing −0.3 px), 7fd1e2f (L1), 9a5cc91 (L2), eaf2309 (N1),
39b6176 (N2/L3: the cue becomes a 22 px strip under the column in `.shop__side`; ≤ 360 px tall: column gap 4 px, rows
50 px). Reviewed on 603d1d3 merged locally with master (merge not pushed). **Verdict: APPROVE**. All fixes hold; one new
low that the fixes did not cause (it was there at 46e1703 and I missed it in round 1), and two nits.

Tests run: `shopS1DomLayout`, `shopBorrowedDomLayout`, `safeAreaDomLayout`, `cardStats.test`, `shopItemArt.test`: 5 files,
36 tests passed. No fresh full gate.

Chromium probe (own Vite, real CSS plus the test's corrected padding override for insets): 568×320, 640×360, 667×375,
800×360, 844×390, 1280×720 and 1920×1080, with and without 44 / 21 px insets, two loadouts (Pistol + SMG; Grenade
Launcher + Shotgun, the long upgrade names), three offers each with a BT1 borrowed card (bits 16 | 32) and a selected
card:
- `.shop__side`: the panel stays inside the safe screen at every size; every card stays inside the grid. The cue strip
  never overlaps the column (its top is at or below the column's bottom), never falls below the panel, and its number
  equals the rows + hints actually hidden at every size. Scrolled to the bottom, the cue goes and Molotovs is in view.
  Scrolling 1 px up from the bottom and firing scroll twice gives no on/off flip (no oscillation from the strip
  changing the column's height).
- Rows: smallest 50 px (≤ 360 tall), 55 px above; long names wrap to 69–91 px. No button < 44 px, no text < 14 px.
- At 568×320 (no insets, Pistol + SMG) the Medkit row is now whole above the strip (round 1's L3 is fixed). With insets or
  the long upgrade names it is cut by the column's bottom edge, but the strip says "▾ N MORE" and covers nothing.
- L1: REROLL is amber; dimmed when short (selector specificity is now (0,3,0), confirmed in the diff).
- F6: the flashlight card reads "80° beam · 12 m" and fits its stat box at every size (no stat-line overflow anywhere,
  scrollWidth ≤ clientWidth). At −0.3 px, the 14 px Oswald stays readable in a DPR 3 crop.
- N1: `artFor` treats "idle" like "loading". In the browser the load always settles (onload / onerror), so no box stays
  blank for good; with the atlas image blocked the cards showed today's icons (round 1 probe; the failure path is the
  same code).

Findings:
- **L4 (low, new; there before the fixes) "Flamethrower" is clipped to "Flamethrowei"** —
  `apps/client/src/ui/overlay.css:1179-1188` (`.shop-card__name`: 16 px Oswald 500, `overflow: hidden`, 2-line clamp).
  The single word is 84 px wide in an 82 px name box at 568×320, and at 640×360 / 667×375 with insets (83 px), so its
  last letter is cut (DPR 3 crop). `shopS1DomLayout` checks only the line count and the box height of the name, not
  its width. Minimal fix: let the name shrink a little only where it must, e.g. `letter-spacing: -0.3px` on
  `.shop-card__name` (as on the stat line), or 15 px in the narrow-card case. Add `nm.scrollWidth > nm.clientWidth + 0.5`
  to the test's name check. Main-session check is enough (one-line CSS + test).
- **N3 (nit) a synchronous load failure renders no re-render** — `ShopScreen.tsx` effect at :62: `loadShopArt()` runs
  before `onShopArt(...)` subscribes. If the load fails at once (no `Image`, or a build without a `shop` atlas), `settle`
  fires with no listener and the boxes stay empty until the next re-render. Unreachable in this build (the browser has
  `Image`; `shopArtFrames.test.ts` makes sure the atlas ships). Fix: subscribe first, then call `loadShopArt()`.
- **N4 (nit) no timeout on the image load** — `shopItemArt.ts`: a request that hangs (never loads, never errors) keeps
  "loading", so card boxes stay empty until the browser gives up. This was already true for "loading" before N1; N1
  extends it to the first render only. Accept, or settle "failed" after a few seconds.

Not verified: real `env()` insets; the HUD (not touched by these commits); PR CI (reported green by the main session at
603d1d3).

### Fixes after re-review 1 (builder, 2026-11-29)

- **L4** `449ba3d`: `.shop-card__name` at −0.3 px tracking, so "Flamethrower" (84 px) fits the 82 px name box on a
  96 px card. `shopS1DomLayout` checks every card name's width over all 15 items (failed without the fix at
  568×320, 640×360, 667×375 with insets: 84/82, 84/82, 84/83; passes with it).
- **N3** `a621a29`: the shop subscribes to `onShopArt` before calling `loadShopArt()`.
- N4 accepted by the main session (no timeout).
- Re-run: `gate:fast`, `shopS1DomLayout` 14 / 14.

### Main session close-out (2026-11-29)

- Re-review cap: round 1 (narrow) APPROVE with L4 + N3/N4. L4 (one-line CSS + a width check) and N3 (subscribe before load) were checked by the main session instead of a second round (AGENTS §3): read 449ba3d and a621a29 (minimal, as asked), PR CI green on 4caf67c (shopS1DomLayout runs in shard 1). N4 (no load timeout) accepted.
- Designer answers during the build: F6 = A "80° beam · 12 m"; W1 HUD weapon plate unchanged.
- Merged PR #62 with a merge commit (441f06b).
