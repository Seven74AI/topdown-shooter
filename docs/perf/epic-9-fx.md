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
