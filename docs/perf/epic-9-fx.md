# Epic 9 · photoreal effects perf (Stories 9.6, 9.16–9.22)

Story 9.6 set up the harness and the baseline. Each family story (9.16 gunfire, 9.17 fire, 9.18 molotov, 9.19 matter,
9.20 ambient, 9.21 boss, 9.22 status) **appends one block to "Results"** with its numbers against master.

## Method (9.6 AC 6)

- Script: `tools/perf/fxCompare.cjs`, on 10.2's page helpers (`tools/perf/fps.cjs`): Playwright Chromium headless
  (SwiftShader: the CPU draws, so the frame is fill-bound), viewport 844 × 390, DPR 2, CDP
  `Emulation.setCPUThrottlingRate` 1× and 4×. Release builds (`vite build`), each served by the script on an OS-picked
  port and bundle-checked (no `vite preview`). Per row: page load → characters baked → 8 s warm-up → 12 s rAF count.
  3 rounds, the target order reversed every other round.
- Numbers: average FPS, frame-time p95 (ms), the machine (cores, `uptime` at the start and the end, the 1-min load
  average per row). A row fails its scene check (stage, 150 alive, ≥ 140 in view, enough frames) and is re-run once.
- Scenes:
  - `stress` = `?stress=150` (stage 1);
  - `stage3` = `?stress=150&stressstage=3` (the stage-3 rain wave, no bots);
  - `fx` = `?stress=150&stressstage=3&stressfx=1`: the rain wave plus two bot survivors beside mine, one holding the
    Flamethrower and one the Grenade Launcher on the nearest zombie through the run (the crowd can't die), every FX
    view on. `?stressfx` exists from 9.6 on: on an older build the `fx` row is `stage3` (no bots).
- Run (AGENTS.md §6: worktree `node_modules` without a whole-folder symlink):

```sh
git worktree add --detach .claude/worktrees/base origin/master
(cd .claude/worktrees/base/apps/client && npx vite build --outDir /tmp/dist-master --emptyOutDir)
(cd apps/client && npx vite build --outDir /tmp/dist-branch --emptyOutDir)
node tools/perf/fxCompare.cjs master=dist:/tmp/dist-master branch=dist:/tmp/dist-branch rounds=3
```

- **Budget per story** (review N2, 2026-11-28): on `stress` and `fx` at 1× and 4×, the mean FPS within 2 of master's,
  and p95 not more than one display-tick step (16.7 ms) above master's p95 spread (the highest master round), unless
  the story's own ACs say otherwise. (9.6's first wording, "+1 ms p95", can't be shown by a run.) **p95 is quantised**: rAF frames come in steps of the 16.7 ms display tick, so one row's p95 is
  83.4 / 100 / 116.7 / 133.4 / 150 …; a 3-round mean moves by 5.6 ms when one round lands one step higher. Read p95
  together with the FPS mean; a real cost moves both.
- **Not verified:** any real phone or real GPU (parked, designer 2026-11-25).

## Baseline (Story 9.6, 2026-11-28)

master = `e172ed7`, branch = `story-9-6` @ `1a1dacb` (master + the 9.6 foundation; no family atlas ships, so no look
changes). Container: 4 cores, load 1.1–2.2 during the runs (`uptime` 0.85 at the start, 2.09 at the end; 23 min).

| scene | CPU | master avg FPS (r1 / r2 / r3) | mean | p95 ms | branch avg FPS (r1 / r2 / r3) | mean | p95 ms | load |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| stress | 1× | 13.9 / 14.5 / 13.9 | 14.1 | 83.4 | 14.8 / 14.4 / 14.5 | 14.6 | 83.4 | 1.1–1.6 |
| stress | 4× | 9.9 / 10.3 / 10.2 | 10.1 | 122.2 | 9.2 / 10.4 / 9.9 | 9.8 | 127.8 | 1.5–2.1 |
| stage3 | 1× | 12.7 / 14.8 / 13.9 | 13.8 | 94.4 | 14.5 / 14.3 / 14.2 | 14.3 | 83.4 | 1.2–1.7 |
| stage3 | 4× | 9.0 / 9.8 / 8.7 | 9.2 | 133.4 | 8.0 / 9.2 / 9.2 | 8.8 | 138.9 | 1.3–2.0 |
| fx | 1× | (= stage3) 14.0 / 15.2 / 14.0 | 14.4 | 88.9 | 8.6 / 8.7 / 8.5 | 8.6 | 144.5 | 1.4–2.0 |
| fx | 4× | (= stage3) 8.5 / 9.4 / 8.8 | 8.9 | 144.4 | 6.1 / 6.5 / 5.8 | 6.1 | 205.6 | 1.6–2.2 |

Reading:
- **9.6's own cost (the loader, AC 8):** `stress` and `stage3` are within 0.5 FPS of master both ways (1×: +0.5,
  +0.5; 4×: −0.3, −0.4). p95 at 4× reads +5.6 ms on both: one round of the three landed one display tick higher (the
  quantisation above), with no FPS change past the round-to-round spread (master's own `stage3` 1× spread is 2.1 FPS).
  With no family atlas in the build, the loader queues nothing and no code runs per frame (`fxAtlases.ts`: work only
  in Boot `create` and at a view's creation). First load: the release dist is +3.0 KB (4 756 811 → 4 759 807 bytes,
  the same file list), the main bundle +0.4 KB gzip (242 690 → 243 101); **no new download** (no atlas image ships).
- **The `fx` baseline for 9.16–9.22 is the branch's `fx` row: 8.6 FPS at 1×, 6.1 at 4×** (today's effects: the
  Flamethrower's stream and burning crowd, grenade blasts, smoke, rain). The master `fx` column is stage 3 only (master
  has no `?stressfx`), so the drop from 14.4 to 8.6 is the cost of the two bots' fire and explosions with TODAY's
  effects, not of 9.6. A family story compares its branch's `fx` row with master's (master has `?stressfx` from now on).
- **Reviewer's re-measure** (independent session, 5 rounds, 4×, master vs branch): `stress` 9.4 → 9.5 FPS, p95
  130.0 → 136.7 ms; `stage3` 8.7 → 8.5 FPS, p95 153.3 → 146.7 ms. The p95 differences go both ways by less than one
  display tick: inside the budget above.
- Every row passed its scene check (stage, 150 alive, ≥ 140 in view); one `fx` row (branch, round 3, 1×) was re-run once
  for too few frames (97 < 100) and passed.

## Results

<!-- Each family story appends: ### Story 9.x (family), date, master @ sha vs branch @ sha, machine load, the table
     (stress and fx at 1× and 4×, 3 rounds), and one line on what changed. -->

### Story 9.16 (gunfire), 2026-11-28

master = `01b34fa` **plus 9.16's `?stressfx=gun` bots only** (the stress-scenario hunks of `urlOptions.ts`,
`stressScenario.ts`, `GameScene.ts` applied in the worktree, never committed there: today's effects in the firefight),
branch = `story-9-16` (master merged, release build of the tree at `1d5994d`). Container: 4 cores, load 1.1–2.0
(`uptime` 0.86 at the start, 1.55 at the end; 24 min). New scene `gun` = `?stress=150&stressfx=gun`: four bot survivors
(SMG, Shotgun, Assault Rifle, Chainsaw) holding fire at 150 Walkers (the crowd can't die, so no kill pools here; hits,
drops, smoke, sparks, saw blood, rounds all run).

| scene | CPU | master avg FPS (r1 / r2 / r3) | mean | p95 ms | branch avg FPS (r1 / r2 / r3) | mean | p95 ms | load |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| stress | 1× | 13.7 / 14.4 / 13.4 | 13.8 | 88.9 | 13.8 / 15.3 / 13.7 | 14.3 | 83.4 | 1.1–1.9 |
| stress | 4× | 10.4 / 10.1 / 10.5 | 10.3 | 116.7 | 9.8 / 9.5 / 10.5 | 9.9 | 127.8 | 1.4–1.9 |
| fx | 1× | 8.4 / 8.1 / 8.5 | 8.3 | 144.5 | 8.5 / 8.2 / 8.4 | 8.4 | 155.5 | 1.2–1.8 |
| fx | 4× | 6.5 / 6.3 / 6.8 | 6.5 | 188.8 | 6.8 / 6.6 / 6.7 | 6.7 | 177.8 | 1.6–1.9 |
| gun | 1× | 12.1 / 11.7 / 12.6 | 12.1 | 111.1 | 12.7 / 12.4 / 12.2 | 12.4 | 94.5 | 1.4–1.6 |
| gun | 4× | 8.9 / 8.2 / 9.3 | 8.8 | 138.9 | 8.8 / 8.1 / 9.1 | 8.7 | 138.9 | 1.6–2.0 |

Reading:
- **Inside the budget on every row.** FPS means within 0.5 of master (−0.4 at worst: `stress` 4×). p95: the highest
  branch round is at most one display tick above master's highest round (`stress` 4×: 133.3 vs 116.7; `fx` 1×: 166.6 vs
  150.1); `fx` 4× and `gun` read lower or equal.
- **The firefight** (`gun`) costs the same as today's effects: +0.3 FPS at 1×, −0.1 at 4× (round spread 0.5–1.1). The
  new path replaces per-event tweens and `Array.find` pools with fixed pooled parts animated in one loop.
- One `fx` 1× row on each side was re-run once for too few frames (98 / 99 < 100) and passed.
- First load: one new download, `gunfire.webp` 235 KB (lossless, loaded in the background by Boot; the run starts with
  today's effects if it hasn't landed).

#### Story 9.16 review L3: kills (`gunkill`), 2026-11-28

The `gun` scene's crowd can't die, so the BL-G pools (cap 200), their gloss and the kill drops (300) never showed.
`gunkill` = `?stress=150&stressfx=gunkill`: the same four bots, the Walkers die, the crowd is topped back up to 150 every
frame (`StressFxBots.refill`), so kill blood piles up to its caps through the count. master = `01b34fa` + the bot hunks
(today's splat + puff per kill), branch = `story-9-16` @ `6402d94`. Load 1.4–2.3 (`uptime` 1.52 → 2.08; 15 min).

| scene | CPU | master avg FPS (r1 / r2 / r3) | mean | p95 ms | branch avg FPS (r1 / r2 / r3) | mean | p95 ms | load |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| gunkill | 1× | 10.3 / 10.3 / 10.6 | 10.4 | 116.7 | 9.4 / 9.1 / 8.8 | 9.1 | 127.8 | 1.4–1.7 |
| gunkill | 4× | 7.3 / 7.0 / 6.8 | 7.0 | 166.7 | 6.7 / 6.2 / 6.8 | 6.6 | 183.3 | 1.7–2.3 |

Reading:
- **Inside the budget, but the tightest 9.16 row:** 1× −1.3 FPS (budget 2), p95 highest branch round 133.4 vs master's
  116.7 = exactly one display tick; 4× −0.4 FPS, p95 200.0 vs 183.4 (one tick).
- The cost is the update side (`updateMs` 3.3–4.3 vs 3.0–3.2 at 1×): up to ~700 kill marks (pools, gloss, drops) get
  their alpha written every frame on one shared fade clock; render time is lower than master's (no 200 tweened
  circles). A lead if a later story needs headroom: fade the settled marks every few frames instead of every frame.
- Every row was flagged "alive 146–149" on both sides (kills land between the refill and the probe) and re-run once;
  `fxCompare.cjs` now accepts ≥ 140 for a refilled scene. The numbers above are the first runs (the re-runs read the
  same within 0.3 FPS).

### Story 9.21 (boss), 2026-11-28, master @ be2f172 vs branch `story-9-21`

Machine: 4 cores, 1-min load 1.0–2.3 (a builder sharing the box). `fx` was not run: the boss family adds nothing to it
(no Behemoth in the stress scenes); the boss scene below is the family's own scene.

`?stress=150` (`tools/perf/fxCompare.cjs`, release builds, 3 rounds):

| scene | CPU | target | avg FPS (rounds) | mean FPS | p95 ms (mean) | load |
| --- | --- | --- | --- | --- | --- | --- |
| stress | 1× | master | 14 / 14 / 15.7 | 14.6 | 83.3 | 1.5–2.0 |
| stress | 1× | branch | 14.3 / 15.1 / 15.7 | 15.0 | 83.3 | 1.7–1.8 |
| stress | 4× | master (8 s warm-up) | 9.3 / 10.9 / 10.7 | 10.3 | 122.2 | 1.6–2.0 |
| stress | 4× | branch (8 s warm-up) | 9.1 / 10.5 / 9.5 | 9.7 | 127.8 | 1.7–2.0 |
| stress | 4× | master (30 s warm-up) | 10.5 / 11.2 / 10.5 | 10.7 | 111.2 | 1.6–1.8 |
| stress | 4× | branch (30 s warm-up) | 10.7 / 10.6 / 10.6 | 10.6 | 116.7 | 1.6 |

- The stress scene runs in the `build` phase, where the branch bakes the GD-R ground damage once (`groundDamageBake.ts`:
  0.2 s of work at 1×, 0.7 s at 4×, in 3 ms slices, longest step ≤ 6 ms at 4×). With the 8 s warm-up that bake falls in
  the 4× measure window (update +3–7 ms for ~20 s, −0.6 FPS); after it lands (30 s warm-up) the FPS is within 0.1
  (update 9.9–12.3 vs 10.0–11.1 ms; p95 116.7 vs 111.2 ms mean: one round of master in the 100 ms bucket). In a run it happens in the build phase before wave 1 (or, with a debug early boss,
  when it arrives).

Boss scene, controlled (dev builds, branch 5391, master worktree 5392; `?solo=1&bosswave=1&zdmg=0`, the sim stopped, a
fake 20 Hz clock, the Behemoth next to the player doing slam → throw → charge into a wall in turn, driven identically on
both builds; 8 s warm-up, 12 s rAF count; driver kept in the builder's notes, `bossPerf.cjs`):

| scene | CPU | target | FPS per round | mean | p95 ms per round | load |
| --- | --- | --- | --- | --- | --- | --- |
| boss scene | 1× | master | 45.8 / 52.6 / 52.9 | 50.4 | 33.4 / 33.4 / 33.3 | 1.2–1.3 |
| boss scene | 1× | branch | 46.0 / 50.6 / 49.3 | 48.6 | 33.4 / 33.4 / 33.4 | 1.0–1.5 |
| boss scene | 4× | master | 33.6 / 36.2 / 28.3 | 32.7 | 33.4 / 33.4 / 50 | 1.2–1.7 |
| boss scene | 4× | branch | 31.4 / 31.6 / 33.7 | 32.2 | 50 / 50 / 33.4 | 1.3–1.5 |

- Within the budget: −1.8 FPS at 1×, −0.5 at 4×. The p95 at 4× is +5.6 ms on the mean (2 of 3 rounds in the 50 ms
  bucket vs 1 of 3 on master): accepted as display-tick quantisation under 9.6's AC 8 wording (p95 not more than one
  16.7 ms step above master's spread, 33.4–50 ms), not "the same" (review L6).
- ADD area per warning: SD-A 8 rim segments ≈ 57 m² (today's full disc ≈ 83 m²) + 72 ticks (≤ 0.5 × 0.14 m) + 30–100
  sparks + head 0.55 m / pool 2 m + the 0.15 s flare pool 9.45 m; TH-R ≈ 8 × 1.4 × 2.6 m ≈ 29 m² + 48 ticks + head
  0.47 / 1.7 m + the 6.3 m flare; CL-A ≤ 2 × 14 × 0.9 + 0.5 × 4.8 + ≤ 5 chevrons (0.9 × 1.2 m) ≈ 33 m²; CR-R bar
  0.55 × 4.6 m + the 5 m flash for 0.15 s.
- Memory: the `boss` atlas 2048 × 486 (3.8 MB GPU, 508 KB download, in the background); `boss_decals` 768 × 640
  (1.97 MB: two slam marks 576 KB each, two craters 256 KB each; no CPU copy kept).

### Story 9.20 (ambient), 2026-11-28

master = `01b34fa` vs branch = `story-9-20` @ `8e49d75` (the same code as the PR head; later commits are docs only).
Container: 4 cores, load 1.2–2.5 during the runs (`uptime` 2.12 at the start, 1.84 at the end). Release builds
(`dist:`) for `fx` and `stage4`; the stampede on two **dev** servers (the warning is injected through
`window.__game`, which a release build doesn't expose; both targets the same way). Tools:
`tools/perf/fxCompare.cjs` (`SCENES=fx`) and `docs/art/9-20/perf.cjs` (`stage4`, `stampede`).

| scene | CPU | master avg FPS (rounds) | mean | p95 ms | branch avg FPS (rounds) | mean | p95 ms | load |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| fx (stage-3 rain + bots) | 1× | 10.9 / 9.7 / 10.2 | 10.3 | 122.2 | 9.6 / 9.9 / 9.8 | 9.8 | 122.3 | 1.6–2.1 |
| fx (stage-3 rain + bots) | 4× | 7.0 / 6.9 / 7.2 | 7.0 | 172.2 | 7.0 / 6.8 / 7.3 | 7.0 | 183.3 | 1.6–1.8 |
| stage4 (Ruins falls) | 1× | 16.3 / 16.4 / 15.2 | 16.0 | 83.3 | 16.4 / 16.1 / 14.7 | 15.7 | 77.8 | 1.2–1.6 |
| stage4 (Ruins falls) | 4× | 11.9 / 9.5 / 11.3 | 10.9 | 116.7 | 10.7 / 11.2 / 10.5 | 10.8 | 111.2 | 1.2–1.7 |
| stampede warning (dev) | 1× | 13.4 / 13.1 / 13.0 / 13.6 / 15.2 | 13.7 | 90.0 | 13.0 / 14.1 / 12.8 / 13.0 / 13.9 | 13.4 | 90.0 | 1.2–2.3 |
| stampede warning (dev) | 4× | 8.7 / 10.4 / 9.6 | 9.6 | 133.3 | 9.3 / 9.4 / 10.3 | 9.7 | 127.8 | 1.7–2.5 |

Reading (AC 8: FPS within 2 of master; p95 not more than one display tick, 16.7 ms, above master's spread):
- Every row is inside the budget. FPS: −0.5, 0.0, −0.3, −0.1, −0.3, +0.1. p95: the `fx` 4× row reads +11.1 ms
  (one of three rounds landed one tick higher); every other row is equal or lower.
- The stampede 1× row was first run at 3 rounds: 15.4 → 13.9 FPS, p95 77.8 → 94.5, with master's own spread at
  4.0 FPS (17.8 / 14.6 / 13.8). The 5-round re-run above replaces it.
- Scene checks: every row had the stage it asked for and 150 alive (≥ 147 in view). In the stampede rows the probe
  saw the arrow in 10 of 11 branch samples; the one miss was a sample taken between the sim clearing the forced event
  and the 8 ms re-arm. `stage4` falls ran on both targets (the RD-G look on the branch: `dustView.photo` true).
- Memory added: the `ambient` atlas is a 160 KB download (lossless WebP, fetched in the background by Boot, never
  waited for) and one 2004 × 116 RGBA texture on the GPU (≈ 0.9 MB). The story's estimates (EV ≈ 160 + 46 KB,
  RD ≈ 85 KB, RN ≈ 175 KB) were per-look texture sizes; packed and cropped, all of them together are this one atlas.
  Pooled sprites added: event grit ≤ 24 and the arrow's 5; Ruins chip shadows ≤ 60; place-dust sprites ≤ 64 + 8 + 16;
  wet patches ≤ 12; ash ≤ 128 + 128 shadows (all made at creation and kept hidden until CO3 ash falls; no shadows with `?fx=low`).
- Not measured: a real phone or GPU (parked, designer 2026-11-25).

### Story 9.18 (molotov), 2026-11-28

master = `be2f172` (9.6 merged) vs branch = `story-9-18` (built from the working tree on `121bbf9` + the phase-2 commit; the
`molotov` atlas ships). `tools/perf/fxCompare.cjs`, 3 rounds, 4 cores. The family's own scene is
`?stress=150&stressbuild=molotov` (`QUERY="&stressbuild=molotov" SCENES=stress`): 8 Molotov zones kept burning round the
survivor (5.12 circles on master, MO-R cones pointing outward on the branch: B8), load 1.1–2.1 (17:39–17:48).

| scene | CPU | master avg FPS (r1 / r2 / r3) | mean | p95 ms | branch avg FPS (r1 / r2 / r3) | mean | p95 ms | load |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| stress + 8 molotovs | 1× | 9.9 / 9.8 / 9.8 | 9.8 | 138.9 | 8.6 / 8.7 / 8.8 | 8.7 | 144.4 | 1.1–2.0 |
| stress + 8 molotovs | 4× | 6.9 / 7.1 / 6.8 | 6.9 | 172.2 | 6.4 / 6.3 / 6.1 | 6.3 | 194.5 | 1.5–2.1 |
| stress | 1× | 12.6 / 11.7 / 13.8 | 12.7 | 100.0 | 12.9 / 12.3 / 13.1 | 12.8 | 100.0 | 1.4–2.2 |
| stress | 4× | 9.5 / 8.2 / 9.8 | 9.2 | 133.4 | 8.9 / 8.3 / 9.4 | 8.9 | 133.4 | 1.8–2.0 |
| fx | 1× | 7.3 / 7.2 / 8.3 | 7.6 | 177.7 | 8.1 / 7.2 / 8.0 | 7.8 | 155.6 | 1.3–1.9 |
| fx | 4× | 5.7 / 5.9 / 6.0 | 5.9 | 205.6 | 5.4 / 5.5 / 5.7 | 5.5 | 222.2 | 1.7–1.9 |

Reading (AC 8 wording: FPS within 2 of master, p95 not more than one display tick above master's p95 spread):
- **8 molotov zones:** −1.1 FPS at 1×, −0.6 at 4×. p95 +5.5 ms at 1×; at 4× the branch's rounds read 200 / 183.4 / 200
  against master's 183.3 / 166.7 / 166.7: within one tick of master's spread. Within the budget **only with the cheap
  tier** (B7: `consumables.json › fx` coneMaxFlames 64, coneMaxSmoke 12 over all zones; coneMaxFull 2 — the zones past
  the first two draw fuel + a pre-blended heat-and-line frame, no light pool, no scorch under the fuel). Measured on the
  way (1×, 1 round each, same master): the uncut look 6.3 FPS (3 rounds) vs 10.2; a build that draws no zone at all
  13.2; caps 80 / 16 + light pool on 2 zones 8.0 vs 10.5; + scorch under the fuel on 2 zones 8.4 vs 9.9. Headless
  Chromium renders with software GL, so the cost is fill: each full-teardrop layer is a ~5 × 4 m quad per zone.
- **stress / fx (no Molotov in the scene):** within the spread both ways (the `molotov` atlas downloads in the
  background at boot and costs nothing per frame until a zone burns). Release dist +677 KB (4 759 929 → 5 437 150
  bytes; the atlas image is 640 KB, not on the first load).
- Every row passed its scene check (stage, 150 alive, ≥ 140 in view). The molotov rows all had enough frames. Five
  `fx` 1× rows (master and branch alike) stayed under the 100-frame floor after their re-run (87–98 frames): the
  scene is that slow here at this load; they are kept, and both columns are affected alike.
- **Not verified:** a real phone or GPU.

### Story 9.22 (status), 2026-11-28, master @ be2f172 vs branch `story-9-22` (+ the status icons)

`fxCompare.cjs`, 844 × 390 DPR 2, 4 cores; load averages 0.3 → 2.1 over the runs (the box ran nothing else). `fx` =
the stage-3 crowd with the bot Flamethrower: ~24 burning zombies carry icons (the cap), the busiest case for this story.
`stress` + `&stressbuild=bear` = the bear-trap floor (traps snapping).

| scene | CPU | master avg FPS (rounds) | mean | p95 ms | branch avg FPS (rounds) | mean | p95 ms | load |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| stress | 1× | 12.9 / 13.0 / 13.6 | 13.2 | 100.0 | 13.0 / 13.2 / 13.1 | 13.1 | 94.5 | 0.6–1.9 |
| stress | 4× | 8.4 / 9.0 / 9.6 | 9.0 | 144.4 | 8.7 / 8.8 / 9.1 | 8.9 | 138.9 | 1.6–2.0 |
| fx | 1× (5 rounds) | 8.4 / 8.2 / 8.3 / 7.9 / 7.4 | 8.0 | 160.0 (150–183) | 7.7 / 7.7 / 7.6 / 7.6 / 7.4 | 7.6 | 176.7 (167–200) | 1.3–1.8 |
| fx | 4× | 5.5 / 5.9 / 5.6 | 5.7 | 227.8 (217–250) | 5.0 / 5.2 / 5.5 | 5.2 | 238.9 (233–250) | 1.8–2.3 |
| bear | 1× | 11.9 / 12.8 | 12.4 | 100.0 | 12.7 / 12.9 | 12.8 | 100.0 | 1.7–1.8 |
| bear | 4× | 8.3 / 7.9 | 8.1 | 158.3 | 7.6 / 7.9 | 7.8 | 166.7 | 1.7–2.0 |

Reading (AC 8: FPS within 2 of master, p95 at most one display tick above master's p95 spread):
- **Pass on every row.** FPS: −0.1 (stress 1×), −0.1 (4×), −0.4 (fx 1×), −0.5 (fx 4×), +0.4 / −0.3 (bear). p95: the
  branch's per-round p95s stay within master's spread plus one 16.7 ms step (fx 1×: master 150–183, branch 167–200;
  fx 4×: master 217–250, branch 233–250; bear 4×: +8.4 ms on the mean).
- The `fx` rows carry a small, consistent cost (≈ 0.4–0.5 FPS on this box at 7–8 FPS): the ~24 zombies' icons (a badge,
  two crossfaded flames and a ring each: 72 sprites + one Graphics). The first 3-round `fx` 1× read was noisier (one
  branch round at 233 ms); the 5-round re-measure above replaces it.
- `fx` 1× rows (both targets) failed the harness's 100-frame floor (88–101 frames at 7–8 FPS on this box); kept, as both
  targets share it. Model cost: `statusModel.test.ts` (`PERF_ASSERT=1`): 0.005 ms per frame with 150 statused zombies.
- First load: + the `status` atlas (115 KB WebP, downloaded in the background by Boot, 9.6's loader).

### Story 9.19 (matter: acid AC-N, Bloater burst BX-G, gas GA-M), 2026-11-28, master @ df26f34 vs branch `story-9-19`

`fxCompare.cjs`, 844 × 390 DPR 2, 4 cores; load averages 0.7 → 2.0 over the runs (the box ran nothing else). Both
targets are release builds with one uncommitted measurement line in `main.ts` exposing `window.__game` (release builds
drop it), so the new `matter` scene can feed both builds the same events: `?stress=150&wavemix=walker,spitter,bloater`
with 32 acid puddles (the cap), 24 gas clouds (the cap) and 8 spits in flight kept live round the camera centre
through `AcidFx.handle` / `BloaterFx.burst` every frame (AC 10).

| scene | CPU | master avg FPS (rounds) | mean | p95 ms | branch avg FPS (rounds) | mean | p95 ms | load |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| matter | 1× | 5.1 / 5.2 / 5.9 | 5.4 | 222.2 | 5.1 / 5.9 / 5.9 | 5.6 | 211.1 | 1.2–1.7 |
| matter | 4× | 4.0 / 3.7 / 4.0 | 3.9 | 327.7 | 4.1 / 3.9 / 3.9 | 4.0 | 327.7 | 1.7–1.9 |
| stress | 1× | 16.8 / 13.9 / 18.1 | 16.3 | 72.3 | 15.0 / 14.3 / 17.0 | 15.4 | 77.8 | 1.3–1.7 |
| stress | 4× | 8.3 / 10.1 / 10.8 | 9.7 | 127.8 | 9.4 / 10.0 / 11.1 | 10.2 | 122.2 | 1.6–1.8 |
| fx | 1× | 9.7 / 9.4 / 9.2 | 9.4 | 127.8 | 9.3 / 9.3 / 9.4 | 9.3 | 138.9 | 1.2–1.8 |
| fx | 4× | 5.6 / 7.0 / 6.6 | 6.4 | 200.0 | 5.4 / 6.5 / 6.5 | 6.1 | 211.1 | 1.3–2.0 |

Reading (FPS within 2 of master, p95 at most one display tick above master's p95 spread):
- **Pass on every row.** FPS: +0.2 / +0.1 (matter), −0.9 / +0.5 (stress, inside its own round-to-round spread of
  ±2), −0.1 / −0.3 (fx). p95 within one 16.7 ms step of master's.
- The first `matter` measure (before B13) failed: 3.3 vs 5.4 FPS at 1×, 2.7 vs 3.7 at 4× (24 clouds × GA-M's six
  full-size 5 m layers all in view is fill-bound on the CPU rasterizer). B13 (the `maxGasFull` 4 nearest clouds full,
  the rest two pre-blended quads, off-screen clouds culled) brings it level with master. The `stress` / `fx` rows are
  from that first run (no cloud in those scenes; B13 changes nothing there).
- The `matter` rows fail the harness's scene checks on both targets alike: the crowd thins in that scene (the
  stress Walkers are not toughened with `wavemix`; `alive` read 0–38 at the probe) and every row is under the frame
  floor at 4–6 FPS. Kept: both targets share it, and the effects (not the crowd) are what the scene loads.
- Memory: the `matter` atlas, 794 KB WebP download (background, Boot), 2048 × 441 → ≈ 3.6 MB GPU (RGBA). The card
  estimates were AC-N ≈ 580 KB + skid headings 260 KB, GA-M ≈ 700 KB, BX-G 256 KB (pixel memory); the atlas packs
  them cropped (BX-G's gas body not shipped, B7). Images: AcidView makes 2 × maxPuddles × 6 + maxGlobs × 3 + 8 × 9;
  BloaterView maxClouds × 10 + 8 × 16 + 2 × maxBloaterParticles (halved with `?fx=low`).
- **Not verified:** a real phone or GPU.

## Story 9.17 (the `fire` family: EX1-G, EX2-A, GR-R, FI-R, FS-A)

master = `df26f34` (9.22 merged) vs branch = `story-9-17` merged with that master (`tools/perf/fxCompare.cjs`, 3 rounds,
4 cores, both release builds made here, the master build in its own worktree with its own `@topdown` links). The
family's scenes are the harness's own: `stage3` (`?stress=150&stressstage=3`: two burning cars in the rain wave, FI-R
vs today's car fire and ring) and `fx` (`&stressfx=1`: a bot Grenade Launcher (EX1-G blasts, GR-R rounds) and a bot
Flamethrower (FS-A) firing into the crowd, the two cars burning). Load 1.3–1.9 (20:06–20:24).

| scene | CPU | master avg FPS (r1 / r2 / r3) | mean | p95 ms | branch avg FPS (r1 / r2 / r3) | mean | p95 ms | load |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| stage3 | 1× | 11.6 / 13.4 / 13.2 | 12.7 | 94.5 | 11.7 / 13.7 / 13.5 | 13.0 | 94.5 | 1.4–1.9 |
| stage3 | 4× | 8.7 / 9.5 / 9.7 | 9.3 | 127.8 | 8.6 / 9.1 / 10.0 | 9.2 | 133.3 | 1.5–1.9 |
| fx | 1× | 7.4 / 8.2 / 8.2 | 7.9 | 155.6 | 7.5 / 8.2 / 8.5 | 8.1 | 150.0 | 1.3–1.5 |
| fx | 4× | 5.0 / 6.0 / 6.3 | 5.8 | 216.7 | 4.9 / 6.1 / 6.2 | 5.7 | 222.3 | 1.5–1.8 |

Reading (budget: FPS within 2 of master, p95 within one display tick of master's spread):
- Within the budget in every row (FPS −0.1 … +0.3; p95 +5.5 ms at most, under one 16.7 ms tick). FI-R draws ≈ 35
  sprites per car on screen against today's ≈ 130–200 particles + edge flames per car; EX1-G ≈ 50 sprites per blast,
  stateless (no particle stepping).
- One `fx` 1× master row stayed under the 100-frame floor after its re-run (97–99 frames, same as in earlier stories).
- Texture memory: one `fire` atlas, 2034 × 560 = 4.56 MB on the GPU (the story's per-look estimates summed ≈ 5.3 MB),
  a 1.07 MB lossless WebP downloaded in the background at boot. Release dist +1 123 176 bytes (6 592 255 → 7 715 431).
- **Not measured:** the story's "4 burning cars and 8 blasts in 2 s" scene (the release build exposes no hook to place
  blasts; no harness scene has 4 cars); `stage3` has 2 cars and `fx` a blast about every 1.5 s. A real phone / GPU.

### Story 9.17: four burning cars and eight blasts in 2 s (AC 7, review L2)

`docs/art/9-17/perfCarsBlasts.cjs` on DEV servers (the release build has no hook to place fires or blasts): master
`b77b602` (port 5418, its own worktree and `@topdown` links) vs the branch working tree (5417; rounds 2–3 include the
H1 fix). `?stress=150&stressstage=3`, then `world.decay.fires` replaced by four 2 m zones round the survivor (all on
screen; no car under them, so FI-R lays out the page's 4.5 × 2 m car at each zone), then a 4 s frame count during which
8 blasts (launcher / mine alternating, 2.5 m) go off in the first 2 s within 4 m through `ExplosionView.blast`. 844 ×
390, DPR 2, 3 rounds, order reversed every other round, load 1.4–2.1. Every row: 4 fires, 8 blasts started. A 4 s
window holds only 23–31 frames here (dev build, software GL), so p95 moves in whole frames.

| CPU | master avg FPS (r1 / r2 / r3) | mean | p95 ms | branch avg FPS (r1 / r2 / r3) | mean | p95 ms |
| --- | --- | --- | --- | --- | --- | --- |
| 1× | 6.9 / 7.3 / 7.5 | 7.2 | 166.7 | 7.1 / 7.1 / 7.5 | 7.2 | 161.2 |
| 4× | 5.8 / 6.0 / 5.8 | 5.9 | 205.6 | 5.9 / 5.6 / 5.9 | 5.8 | 200.0 |

Within the budget (FPS −0.1 … 0, p95 at or under master's).

## Story 9.4: zombie attack and death animations (AC 5)

`tools/perf/fxCompare.cjs` on release builds: master `198f570` vs the branch at `cc450e5` (the strikes, deaths, Bloater
skin and Brute dust; the later commits add only the Spitter's drool stain, docs and atlas hashes). `SCENES=stress,gunkill`:
`stress` = `?stress=150` (150 walking zombies), `gunkill` = the 9.16 firefight where the Walkers die and are refilled to
150 (deaths at the cap, 16 dying at once). 844 × 390, DPR 2, 2 rounds (order reversed in round 2), 4 cores, load
1.4–2.6 (the 9.5 builder edited files meanwhile: no tests or builds ran during the measurement).

| scene | CPU | master avg FPS (r1 / r2) | mean | p95 ms | branch avg FPS (r1 / r2) | mean | p95 ms |
| --- | --- | --- | --- | --- | --- | --- | --- |
| stress | 1× | 18.6 / 16.0 | 17.3 | 75.0 | 17.3 / 16.7 | 17.0 | 66.8 |
| stress | 4× | 9.8 / 11.4 | 10.6 | 116.7 | 11.1 / 11.0 | 11.1 | 116.7 |
| gunkill | 1× | 10.1 / 9.5 | 9.8 | 116.7 | 10.8 / 10.1 | 10.4 | 116.7 |
| gunkill | 4× | 7.3 / 7.2 | 7.3 | 166.6 | 6.9 / 7.1 | 7.0 | 166.7 |

Within the budget in every row (FPS −0.3 … +0.6, p95 at or under master's + 0.1 ms). Texture memory: 20 new sheets
(the attack / death pictures of every look), 3.5 MB on the GPU (the 9.13 character sheets 27.2 MB with them), the same
again as kept CPU pixels; baked in the worker after the 9.13 frames (all 180 pictures in ~5 s headless). World digest:
unchanged but for `balance.version` (the two new `controls.fx` keys; without them master's golden digest comes back).
**Not measured:** a real phone / GPU (software GL here, so absolute FPS is low).

## Story 9.5: gore and dismemberment, blood until the wave ends (AC 4)

`tools/perf/fxCompare.cjs` on release builds, 844 × 390, DPR 2, 2 rounds (order reversed in round 2), 4 cores, nothing
else running (load 1.2–2.5). `gunkill` = the 9.16 firefight where the Walkers die and are refilled to 150 (SMG, Shotgun,
Assault Rifle and Chainsaw bots: gore pieces at the cap, blood piling up until the cap); `stress` = `?stress=150`.
Targets: master `198f570`; 9.4 `cc450e5`; 9.5 at `20d668c` (still blood parts drawn once, resting pieces skipped) with
`maxBloodPools` 300 (DC-300) and with 200 (DC-200).

| scene | CPU | master | 9.4 | 9.5 DC-300 | 9.5 DC-200 |
| --- | --- | --- | --- | --- | --- |
| gunkill | 1× | 10.9 fps, p95 100.0 | 10.3, 116.7 | 9.1, 133.3 | 9.6, 116.7 |
| gunkill | 4× | 7.7, 158.3 | 7.4, 158.4 | 6.5, 191.6 | 6.9, 166.7 |
| stress | 1× | 18.1, 66.7 | 17.3, 66.7 | 16.2, 75.0 | 16.5, 75.0 |
| stress | 4× | 10.5, 116.7 | 10.8, 108.4 | 11.1, 108.3 | 11.0, 100.1 |

**Decision: DC-200** (the pick's fallback): with 300 lasting pools the dying-horde scene loses 1.8 FPS at 1× and its
p95 goes two frame steps up at 4× (+33 ms); with 200 it stays within 2 FPS of master in every row (−1.3 … +0.5) and its
p95 within one frame step (+8.4 … +16.7 ms). Blood still stays until the wave ends (pools, gloss and kill drops,
then a 1 s fade); the 200 cap is master's value, so `balance.version` is unchanged by 9.5. Before the two optimizations
(every lasting part redrawn every frame) DC-300 measured 9.0 FPS at 1× (9.1 after: the saving is small in this scene,
which is dominated by drawing the parts).
**The +1 ms p95 bar cannot be resolved here**: at 7–18 FPS (software GL, no GPU) a frame is 55–140 ms, so p95 moves in
whole frame steps. The rounds also vary by up to ±1.5 FPS (`stress` 1× 9.5: 17.4 / 15.0). **Not measured:** a real
phone / GPU, where the sprite drawing these scenes are bound by moves off the CPU.

### Story 9.4 review L3: the dying firefight with long windows

`COUNT_MS=45000` (288–477 frames per window), `SCENES=gunkill`, master `198f570` vs 9.4 with the review fixes
(`cc75ab3`), 2 rounds, load 4.2 → 1.4 (round 1 overlapped the end of a test run), 4 cores.

| CPU | master FPS (r1 / r2) | mean | p95 ms | 9.4 FPS (r1 / r2) | mean | p95 ms |
| --- | --- | --- | --- | --- | --- | --- |
| 1× | 10.3 / 9.6 | 9.9 | 133.3 | 10.6 / 10.0 | 10.3 | 116.7 |
| 4× | 7.3 / 6.4 | 6.8 | 183.3 | 6.9 / 6.7 | 6.8 | 175.1 |

p95 at or under master's at both rates. Headless frame times come in 16.7 ms steps (60 Hz rAF), so "+1 ms" can only
read as "not one step worse": met.

### Stories 9.4 / 9.5: the bake's main-thread cost, memory, first load (the 9.13 way)

`window.__charBake` on release builds with `?stress=150` running (150 Walkers drawing during the bake), 844 × 390, DPR 2,
3 repetitions each, median (min–max); load 1.9–2.5. Pump = the longest bake work in one frame (landings taken in, at most
one sheet upload); landing = one picture written into its sheet; upload = one sheet's GPU refresh. Memory from the bake's
own counters once every sheet is made.

| build | CPU | pump ms | landing ms | upload ms | whole bake | GPU sheets | kept CPU pixels | first load |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| master | 1× | 3.9 (3.0–7.9) | 3.1 (3.0–3.3) | 2.2 (2.1–7.7) | 8.1 s (123 pictures) | 23.7 MB | 7.4 MB | 5.23 MB |
| 9.4 | 1× | 5.2 (3.8–6.3) | 3.4 (3.0–4.6) | 2.8 (2.6–5.3) | 11.1 s (180) | 27.2 MB | 9.7 MB | 5.24 MB |
| 9.5 | 1× | 5.4 (3.1–5.8) | 3.1 (2.2–4.3) | 2.3 (2.1–4.4) | 12.9 s (284) | 31.0 MB | 12.1 MB | 5.24 MB |
| master | 4× | 15.0 (14.8–16.0) | 9.7 (8.4–14.7) | 8.8 (8.1–8.9) | 17.1 s | | | |
| 9.4 | 4× | 14.3 (12.1–18.0) | 10.4 (9.4–11.1) | 8.4 (7.7–9.0) | 22.1 s | | | |
| 9.5 | 4× | 17.0 (12.7–17.4) | 9.0 (8.4–9.3) | 12.3 (7.8–12.4) | 24.7 s | | | |

The bake's ≤ 6 ms at 1× is a maximum: one of the three 9.4 runs peaked at 6.3 ms, 0.3 ms over it (9.5's worst run
5.8 ms). Measured the same way, master's own worst run is 7.9 ms, and the medians are 3.9 ms (master) vs 5.2 ms (9.4):
the 6.3 ms is run-to-run noise of this software-GL box, not a regression. At 4× all three are alike (9.13 recorded 10.5 ms there). A landing costs the same as master's (one picture each). GPU: +3.5 MB (9.4),
+3.8 MB more (9.5); first load unchanged (+10 KB of code: the pictures are drawn and baked at runtime, nothing new is
downloaded; every sheet ≤ 512 px). The bake ends later (+3 s, +1.8 s at 1×): the new pictures land last, after every
9.13 picture, and a strike / death plays only once its look's pictures are in (before that the zombie vanishes as before).

## Story 9.24: living rooftops, 2026-12-24

`tools/perf/fxCompare.cjs`, 844 × 390, DPR 2, headless Chromium with software WebGL, 4 cores, nothing else running. master =
`ea39f51`, branch = `502822f` (the client code of the PR). The plain stress view is the crossing: **no roof fan or
chimney is in it**, so the new `roofs` scene holds the survivor at the busiest roof view (Downtown 35, 25.5: 15 fans, up to 49
puffs; city 22273 at 56, 46.5: 32 fans, up to 98 puffs). `stress` in Downtown ran on release builds, the others on
development-mode builds of both (`?city` and `window.__game` exist only there). Every completed round is listed.

| scene | CPU | master FPS (rounds) | mean, p95 | branch FPS (rounds) | mean, p95 | change | load |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Downtown `stress` | 1× | 11 / 12 / 11.8 | 11.6, 105.6 | 11.9 / 11.4 / 11.5 | 11.6, 105.6 | 0 | 1.3–1.8 |
| Downtown `stress` | 4× | 8.1 / 8.3 / 7.2 | 7.9, 161.2 | 7.9 / 9.3 / 8.1 | 8.4, 139.0 | +0.5 (+6 %) | 1.4–1.8 |
| Downtown `roofs` | 1× | 12.4 / 12.8 / 11.9 | 12.4, 105.6 | 12.3 / 12.2 / 11.9 | 12.1, 100.0 | −0.3 (−2 %) | 1.4–1.7 |
| Downtown `roofs` | 4× | 8.5 / 8.1 / 7.9 | 8.2, 155.5 | 8 / 7.3 / 7.3 | 7.5, 172.2 | −0.7 (−9 %) | 1.4–2.2 |
| city `stress` | 1× | 9.6 / 9.8 / 9.8 | 9.7, 127.8 | 9 / 9 / 9.4 | 9.1, 133.4 | −0.6 (−6 %) | 1.6–2.4 |
| city `stress` | 4× | 6.4 / 5.5 / 5.9 | 5.9, 205.5 | 5.6 / 5.8 / 5.3 | 5.6, 216.7 | −0.3 (−5 %) | 1.6–2.1 |
| city `roofs`, cut-off run | 1× | 10.8 / 11.9 | 11.4, 108.4 | 10.3 / 10.3 | 10.3, 116.7 | −1.1 (−9 %) | 1.4–2.0 |
| city `roofs`, cut-off run | 4× | 6.1 | 6.1, 216.6 | 6.3 / 5.6 | 6.0, 216.7 | −0.1 (−2 %) | 1.4–2.0 |
| city `roofs`, 12:32 run | 1× | 11.4 / 10.6 / 10.3 | 10.8, 116.7 | 10.4 / 8.7 / 9.1 | 9.4, 133.4 | −1.4 (−13 %) | 1.3–1.6 |
| city `roofs`, 12:32 run | 4× | 6.3 / 6.6 / 5.7 | 6.2, 200.0 | 5.4 / 5.8 / 5.3 | 5.5, 227.8 | −0.7 (−11 %) | 1.4–1.8 |
| city `roofs`, extra run | 1× | 9.4 / 11.1 / 10.6 | 10.4, 116.7 | 9.1 / 9.6 / 10 | 9.6, 127.8 | −0.8 (−8 %) | 1.3–1.5 |

The cut-off run hit a 30-minute limit of the box in round 2; the extra run was added because of the 12:32 one, not in place of it.
All eight 1× city `roofs` rounds together: 10.8 → 9.7 FPS (−10 %), p95 mean 114.6 → 127.1, worst 133.3 → 150.0.

**The bar** (mean within 2 FPS, p95 at most one 16.7 ms step above master's spread): the FPS half holds in every row. **The p95
half is missed**: in the 12:32 run at 1×, one round of the busiest city view had 150.0 against master's 116.7
in all three, two steps. (Pooled over all eight rounds of that view it is one step above master's worst; the miss stands.)

**What costs it** (one page, city `roofs`, variants switched every 3 s and compared in pairs, 16 pairs, mean ± standard error):

- all the roof sprites on vs off: **+3.5 ± 1.3 ms** on a 93 ms frame (about 4 %);
- the same number of sprites, shrunk to almost nothing, vs off: +1.9 ± 1.4 ms (sprite count); full size vs shrunk: +1.6 ± 1.7 ms
  (overdraw; the sprites cover about 5 % of the view). The two halves are within each other's noise;
- script: `RoofLifeView.update` takes 0.12–0.15 ms; the 322 pooled sprites hidden vs off the display list (24 pairs): no
  measurable difference (90.3 vs 90.5 ms).

So the rest of the gap in the table is not the roofs' drawing: there the plain city view is 5–6 % slower with none of them in
view.

**Is the plain city view really slower? Five builds, interleaved** (after the review; city 22273 `stress`, 1×, run seed 4242, order
reversed every other round, 14:20–14:49 UTC, nothing else running; master = `b318ba2`, branch = the review fixes merged with it):

| build | FPS (rounds) | mean | p95 (mean) | load |
| --- | --- | --- | --- | --- |
| master | 9.5 / 8.5 / 7.7* / 9.7 / 10.5 / 11 | 9.5 | 133.4 | 1.3–1.6 |
| master, second copy | 9.8 / 8.3 / 7.5* / 10.3 / 10.2 / 10.9 | 9.5 | 133.3 | 1.4–1.9 |
| branch | 9.2 / 8.3 / 8.8 / 9.7 / 9.8 / 10.5 | 9.4 | 130.6 | 1.7–2.1 |
| branch, `RoofLifeView` never made | 9.8 / 8.4 / 9 / 8.8 / 10.1 / 11.1 | 9.5 | 127.8 | 1.3–2.1 |
| branch, no chimneys in the bake | 9 / 8.6 / 8* / 9.2 / 10.7 / 9.7 | 9.2 | 133.4 | 1.5–2.1 |

\* under the tool's 100-frame minimum even after its one automatic rerun: the machine was slow in rounds 2 and 3 for every build.
Kept, because dropping them would pick rounds. (Reruns also happened for the second master and the branch in round 2, and the branch in round 3.)

No slowdown shows: the branch's mean is 0.1 FPS from both masters, and making the view or drawing the chimneys changes nothing
measurable. The limit of this test: paired by round against the two masters, the branch's frame is +0.1 ± 3.7 ms (standard
error) of 107 ms, so a real cost of a few ms can't be ruled out. The earlier runs (5–6 % slower above; the reviewer's 12.1 and
11.6 for two masters vs 10.8) were not reproduced and stay unexplained (`deferred-work.md`).

**Savings looked at, none taken:** off-screen fans and plumes are already skipped. Cropping the transparent rims of the pictures
would cut their pixels by about a quarter, so about 0.4 ms. One sprite per fan can't give the same picture, since the blades
turn between a still well and a still shade and grille. **Not measured:** a real phone or GPU.
