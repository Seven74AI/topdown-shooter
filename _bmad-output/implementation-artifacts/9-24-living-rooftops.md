# Story 9.24: Living rooftops

Status: done

<!-- Written 2026-12-24 with gds-create-story from the real code and the designer's picks (docs/art/photoreal-decisions.md
     › Living rooftops). Client art only: no sim, net or protocol change. Mostly visual: light review (one checker). -->

## Story

As a player,
I want the roofs to show who still has power and who is still alive (turning fans, steam from vents, two smoking chimneys),
so that the city feels lived in and I can feel it dying stage by stage.

## Picks (final, designer 2026-12-24; do not reopen)

R3; **CH-A + CH-C** (the steel pipe CH-B is out), **SM-A**, **FN-A**, steam on a **random number of vents per roof**, random
cities too (at most two chimneys), **no glow** at Collapse. Confirmed ("Yes for your reco on d1d2d3"):
- **D1:** the long stack (CH-C) on the apartments, the short one (CH-A) on the diner; in random cities roof size decides.
- **D2:** 1 to 4 steaming vents per roof at the start, from the run's seed, the same for every player; they still die with the power.
- **D3:** no glow or light on the chimneys at Collapse.

The look is `docs/art/roofs/src/roofs.ts` (page: `docs/art/roofs/compare.html`). Port its numbers; don't redesign. **The game
shows nothing that wasn't on the page** unless the designer is asked first with a still (`dead-city-model` skill).

## Acceptance Criteria

1. **Chimneys.** Downtown has exactly two, painted into the base bake after the roofs and before the lightmap: CH-C on
   `nw_apartments` (12.15 + 0.3, 2.75) and CH-A on `sw_diner` (1.2, 24.1), pixel-faithful to `drawStack` / `brickStack`
   (soot laid down-wind included). No CH-B code is ported.
2. **Random cities:** 0 to 2 chimneys chosen from the map alone (same city code = same chimneys on every phone): the long one
   on the largest roof that fits it, the short one on another. None on the gas kiosk or a metal roof; none touching a fan
   unit, vent, tank, skylight, sign, parapet or caved corner; the whole smoke footprint stays inside its own roof. When
   nothing fits, there is no chimney (never a forced one).
3. **Smoke (SM-A):** 11 puffs, life 4.4 s, reach 3 m (× 0.75 when `nightAt(stage).rain >= 1`), 0.24 → 1.05 m, alpha 0.62, a
   soft shadow from half the puffs, the street's wind. The short stack's fire goes out at stage 4, the long one's never.
4. **Fans (FN-A):** every painted fan turns; the share turning per stage is 1 / 0.75 / 0.5 / 0.25 / 0, spread evenly over the
   roofs; 0.7–1.2 turns/s, × 0.6 with the brown-out sag from stage 3. A fan that loses power stops without a jump.
5. **Steam:** each roof with vents gets 1 to 4 of its vents from the run seed, chosen only among the vents whose steam stays
   over their own roof (AC 8; amended in review, 2026-12-24); the share still steaming per stage is
   1 / 1 / 0.6 / 0.4 / 0. 7 puffs, life 2 s, reach 0.9 m, 0.14 → 0.62 m, in breaths.
6. **Power and ruin:** nothing electric moves once `isPowerOut(world)`, after a run-down of at most 1.2 s (amended in review,
   2026-12-24: AC 4 asks for no jump). A fan or vent under a caved corner is gone from that stage.
7. **Same for everyone:** two clients of one run, a late joiner and a resumed save show the same steaming vents and stopped fans
   at the same stage (the animation phase may differ).
8. **Never hides a threat:** at every stage no smoke or steam sprite, at its largest, crosses its roof's edge (Downtown and 50
   seeds), and everything draws below characters, wall silhouettes, icons, warnings and fog.
9. **Only on the approved city look** (`takeApplies`). The fallback drawings are unchanged. Apart from the chimneys and their
   soot and shadow, Downtown's bake is pixel-identical to master (`tools/art/cityPixels.ts`).
10. **Pause** freezes it; a scene restart, a hidden tab and a lost graphics context leave no stale or blank sprite.
11. **Cost:** no per-frame allocation; pools capped; `?fx=low` halves the puff cap and drops the smoke shadows. At `?stress=150`,
    1× and 4× CPU, Downtown and one random city: mean FPS within 2 of master and p95 not more than one 16.7 ms step above
    master's spread (`tools/perf/fxCompare.cjs`), recorded in `docs/perf/epic-9-fx.md` with the machine load.
12. **Stills for the designer** (no video files): Downtown stages 1, 3, 4, 5 and one random city at stages 1 and 5, phone view,
    beside the page's own stills, in `docs/art/9-24/`.

## Tasks / Subtasks

- [x] 1. Roof layout as data (AC 1, 2, 4, 5, 9): split `roofFurniture` into a pure layout (units, fans, vents) and the painting,
      with the **same random draws in the same order**; `cityPixels` hash equal to master before any chimney is added
- [x] 2. Chimney placement: Downtown's fixed two, the random-city rule, tests over 50 seeds (AC 1, 2, 8)
- [x] 3. Port the stacks into the base bake (AC 1)
- [x] 4. `RoofLifeView`: fans, smoke, steam, pools, culling, seed, power, caved corners (AC 3–8, 10, 11)
- [x] 5. Caps in `controls.json › fx` + schema defaults + test; re-pin what the balance version changes (AC 11)
- [x] 6. Browser checks, stills, perf (AC 7, 10, 11, 12)
- [x] 7. `gate:fast`, `test:changed`, PR `Story 9.24: Living rooftops`, CI green, hand-back

## Dev Notes

### Code read (current state → change → keep)

- **`render/city/downtownTake.ts`**: `building` → `roofFurniture` (line ~1061) draws tank, plant room, skylights, fan units
  (`placeAll`) and 4 vents straight from `rng(b.name)`. Nothing records where they are, and the bake runs per tile, so a
  recorder inside the painter would double-count. Extract the layout as a pure function (building box + dressing → parts,
  metres) that both the painter and the view read. Fan centre: `x + w * 0.62, y + h / 2`, `r = min(w, h) * 0.32`.
- **`downtownBaseSteps`**: draw the stacks in the step after the roofs. `cavedRoof` is drawn there too: a stack must not sit
  under one. The function is sliced (9.2 M3): keep `step()` / `setState` and add no long slice. `downtownBaseKey` needs no
  new field if the stacks depend only on the map.
- **`takeLook.ts` / `cityDressing.ts`**: the place for the two stacks as data. `dressCity` draws from one random stream: **do
  not add a draw to it**, or every existing city code changes its look. Choose chimneys afterwards, from the finished layout.
- **`ruinedRoofs`** carries each caved polygon and its stage (random cities too): use it, not the page's hard-coded boxes. The
  apartments cave at stage 5 in the far corner; their stack still smokes.
- **`CityView`**: owns the bake. During a sliced stage change the old ground shows for some frames; switch fans and vents
  with the stage's dynamic parts (`finishStage`), and hide a caved corner's fan no later than its hole shows.
- **`GameScene`**: creates `CityView` with `() => this.runSeed` (line ~1036) and updates it at ~2712 with `dtS` = 0 while paused
  and `synced`. Online the seed comes from the room state: read it when synced, not in the constructor. Check that a resumed
  save keeps its seed; if it doesn't, tell the main session.
- **`DustView.ts`** is the pattern for a pooled, culled ambient view (typed arrays, images made once).

### Decisions made for you

- New `render/city/RoofLifeView.ts` + pure `render/city/roofLife.ts` (layout use, choice, plume maths; unit-testable without Phaser).
- The puffs and the fan pieces are drawn in code once through `addGeneratedTexture` (`bakePuffs`, `drawFan`): no new download, so
  no per-run fallback. Three fan layers: still well, turning blades, still shade + grille + hub (one light: no highlight turns
  with the blades).
- Tint each sprite once per stage by the roof's night colour (`lit()` in `roofs.ts`); the sprites sit above the baked light.
- Depths: fans just above the static city (0) and the wet layer (0.05); puffs below characters and `WallSilhouetteView`. Check
  the dawn sweep (4.31), helicopter and fire smoke by still.
- Plumes are a pure function of time as on the page, on a clock fed by `dtS`. Fan angles accumulate per fan, so a stop can coast.
- Suggested caps: `maxRoofFans` 48, `maxRoofPuffs` 96, nearest the camera first; measure and adjust, report the real peak.
- `powerFlicker` (Story 6.10) does not touch the roofs: it wasn't on the page.

### Tests

- Layout equals what is painted; Downtown: 41 fans, 24 vents, 2 stacks (assert the counts, so an empty list can't pass).
- Per stage: share of fans and vents, nothing after `isPowerOut`, caved corners, the short stack out at 4 and the long one lit at 5.
- Seed: same seed = same vents; different seeds differ; 1–4 per roof; both ends reached over 50 seeds.
- Random cities, 50 seeds: at most two stacks, some city has two, no overlaps, smoke inside the roof at every stage.
- An allocation test on `update` (see `survivorPoseAlloc`); no test over 30 s (split per case).
- In Chromium: restart, hidden tab (`__game.loop.sleep()/wake()`), context loss, late join, `?fx=low`.

### Rules that apply

AGENTS §2 (PR, `gate:fast`, CI green), §5 (`addGeneratedTexture`, no per-frame allocation, Phaser 4 checked in
`node_modules/phaser/types`, balance JSON), §6 (own ports, stop by PID, never `npm run dev`), NR-1..3 (none touched). Skill
`dead-city-model` (`SKILL.md`, `fx-build.md`). A new balance key changes `balance.version`: re-pin the digests that contain it
and say which. Story 14.1 is also open and may touch balance: merge master before the hand-back.

### References

- `docs/art/photoreal-decisions.md` › Living rooftops; `docs/art/roofs/src/{roofs,city,page}.ts`
- `_bmad-output/implementation-artifacts/9-2-downtown-in-five-decay-states.md` (sliced bake), `9-20-photoreal-event-smoke-dust-and-rain.md`
  (ambient views), `9-23-art-tidy-up.md` (previous story: texture-unit shader fix, bake timings), `11-1-to-11-7-random-city.md`

## Dev Agent Record

### Agent Model Used

Claude (builder session story-9-24). Baseline commit: `ea39f51`.

### Completion Notes List

- Story context written 2026-12-24.
- **Layout split first (task 1):** with `roofLayout.ts` in and no chimney yet, `cityPixels hash` equalled master for all 15
  entries (3 seeds × 5 stages), and random cities 5 and 77 were byte-identical at all five stages. No draw was added to the
  dressing's stream. `docs/art/roofs/src/build.mjs` still finds its three recorder lines.
- **Chimneys (tasks 2, 3):** `drawStack` compared with the page's own on a real canvas: 0 differing values for CH-C and CH-A.
  Against master, Downtown's bake differs only in two boxes round the stacks (soot and shadow included), at every stage. In
  cities 1–50 every city got two; the "0 or 1" cases are covered by a test with small roofs.
- **Smoke:** every number drawn matches the page's (1020 values, two stages, three times, both stacks).
- **Steam, narrower than AC 5's wording:** only vents whose steam stays over their own roof can be chosen (AC 8). Downtown: 21 of
  24. Every roof with vents still gets 1 to 4 (tested, 50 cities).
- **Power loss:** a fan runs down over 1.2 s instead of stopping dead, and smoke and steam already in the air drift off (at most
  4.4 s and 2 s). So something electric still moves for up to 1.2 s after the power goes; after that nothing does. Under a caved
  corner everything goes at once.
- **Caps:** `maxRoofFans` 96 (48 before the review), `maxRoofPuffs` 144 (the story suggested 96). See the peaks below.
- **Digest:** only `carCorner.test.ts` pins `balance.version`: 2135654657 → 198767336 (1403707062 before the review's cap change). With master's version string the old
  digest comes back.
- **Peak sprites:** measured in Chromium at 844 × 390 (24 × 11.1 m view): Downtown 15 fans and 56 puffs, city 22273 32 fans and 98
  puffs. Computed for a 16:9 view (24 × 13.5 m) over cities 1–50: 39 fans, 122 puffs. A fan is three sprites.
- **Browser checks (Chromium, software WebGL), all passed:** pause freezes and resume moves on; hidden tab
  (`loop.sleep()/wake()`); two scene restarts leave one set of sprites; context loss with every canvas wiped; `?fx=low` (72
  puffs, no shadows); on a real server, two clients and a third that joined mid-wave had the same vents, fans and chimneys at stage 4.
- **Live stage change** in Chromium (1 → 3 → 5): 5 of the 8 fans in view turned at 3, none at 5; only the long chimney smoked at 5.
- **Perf:** `docs/perf/epic-9-fx.md` › Story 9.24, every round listed. The plain stress view has no roof fan or chimney in it, so a
  `roofs` scene was added to `fxCompare.cjs`. Mean FPS is within 2 of master everywhere. **AC 11's p95 half was missed in one
  round:** the busiest view of city 22273 at 1× (150.0 ms, two steps above that run's master); over all eight rounds of that view
  it is one step. The roofs' own drawing costs about 3.5 ms of a 93 ms frame (4 %).
  A later five-build comparison (two masters, the branch, without the view, without the chimneys) shows no slowdown of the plain
  city view: 9.5 / 9.5 / 9.4 / 9.5 / 9.2 FPS.
- **Not verified:** a real phone or GPU; the helicopter over a smoking roof by still (its depths, 1.42 and up, are above the roofs'
  0.04–0.075); a resumed save in a browser (the save keeps the seed, and the view is a pure function of seed and stage, which is
  tested).

### File List

- New: `apps/client/src/render/city/{roofLayout,roofLife,roofLifeArt,roofStackArt,RoofLifeView}.ts`, `roofLife.test.ts`,
  `RoofLifeView.test.ts`, `docs/art/9-24/*`
- Changed: `apps/client/src/render/city/{CityView,downtownTake,takeLook}.ts`, `apps/client/src/scenes/GameScene.ts`,
  `apps/client/src/gallery/collect.ts`, `apps/client/src/feedback/catalog.ts` and its test (two cards on the assets feedback
  page, found by CI), `packages/shared/src/config/balance/controls.json`,
  `packages/shared/src/config/balanceSchema.ts`, `packages/shared/src/zombies/carCorner.test.ts` (digest),
  `tools/perf/fxCompare.cjs` (the `roofs` scene), `docs/perf/epic-9-fx.md`

## Senior Developer Review (AI)

**Reviewer:** fresh cloud session, light review (one checker), 2026-12-24, on PR #85 at `b703d532`. **Verdict: APPROVE**, 1 low
and 6 nits, no high or medium. Findings as relayed by the main session, with what was done:

1. **Low, fixed.** The rescue's fly-out zooms out to 0.6 (40 × 22.5 m) and up to 81 fans are in that view in random cities, over
   the cap of 48, so some fell back to the painted fan. `maxRoofFans` is 96, with the comment and the digest. Test: the
   busiest fly-out view of cities 1–50 (86 fans at most) stays under the cap. The puff cap stays at 144: a full-power fly-out view
   could hold 171, but the first rescue is after wave 5, at stage 3, when 60 % of the city's vents steam: 132 at most (cities 1–50).
2. **Nit, fixed.** The one-chimney case is tested (one roof that fits: the long stack on it, nothing forced).
3. **Nit, fixed another way.** `&seed=4242` has no effect in a solo run (only an online host reads it), so `fps.cjs` pins the
   seed's own draw (`SEED`, default 4242). Works on every build, master included; each row prints the seed it ran.
4. **Nit, fixed.** The feedback page's fan card shows whole fans: a texture made on the review pages only.
5. **Nit, fixed.** Fans lie at 0.04–0.042, under the wet patches (0.05), which gloss them like the painted roof. Nothing else is
   drawn between 0 and 0.05 (checked in Chromium, city 22273, stage 3). The smoke and steam stay above.
6. **AC 5 and AC 6 amended** above.
7. **Perf doc:** the p95 round over the limit is recorded as a miss, and a decisive five-build comparison was added.

**Merge (main session, 2026-12-24).** Narrow re-review of the fix commits: APPROVE (its one low, the missing perf table, is
fixed in 69d901db; no code changed after it). The one p95 round over AC 11's limit is accepted: 1 of 8 rounds, and the later
five-build comparison shows no slowdown. PR #85 merged as b0da8fe9.
