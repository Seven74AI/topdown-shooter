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
