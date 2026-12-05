# Epic 9 Downtown (Story 9.2): frame rate, city bake, download, load

Story 9.2 draws Downtown in the approved DT-A look: the materials from a pre-rendered atlas (`cityMaterials.webp`,
`npm run art:city`), the line work, decals and placement in code at the stage bake (`downtownTake.ts`), the light
unchanged. It also redraws the helicopter (HE-A), the crew chief (CR-A, relit in slices) and moves a few depths.
Nothing new runs per frame except up to five shop-front flicker glows (stages 2–3) and, during the extraction only,
the helicopter's shadow and beam sprites.

## Method

Release builds of master (198f570, its own worktree) and of the branch, served in-process by `tools/perf/serveDist.cjs`
(bundle-checked). Playwright Chromium (headless, SwiftShader: the CPU draws, the frame is fill-bound) at 844 × 390, DPR 2,
CDP CPU throttle 1× and 4×, 8 s warm-up, 12 s count. Stage 3: `tools/perf/fxCompare.cjs` scene `stage3`
(`?stress=150&stressstage=3`, the rain wave); stage 5: `tools/perf/fps.cjs` scene `wave9`
(`?stress=150&stressstage=5&blackout=10`, blackout + fog, power out). Two runs of two rounds each (A before B12, B on the
final build; the order reversed in round 2). 4 cores; 1-min load 1.3–2.5 throughout. p95 is quantized by the rAF clock
(16.7 ms buckets at these frame rates). A probe build checked that the stress runs draw the new look (the materials image
is in before the stress run builds its city, at 1× and 4×).

## Frame rate, 2026-12-05

| scene | CPU | master FPS (4 rounds) | mean | branch FPS (4 rounds) | mean | Δ FPS | master p95 mean | branch p95 mean |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| stage 3 rain | 1× | 11.8 / 13.5 / 11.4 / 12.4 | 12.3 | 13.1 / 12.7 / 12.3 / 10.9 | 12.3 | **0.0** | 104 | 117 (one 150 ms round) |
| stage 3 rain | 4× | 8.2 / 8.1 / 7.1 / 7.2 | 7.7 | 9.1 / 8.9 / 7.1 / 7.5 | 8.2 | **+0.5** | 167 | 158 |
| stage 5 blackout | 1× | 10.0 / 8.7 / 8.7 / 9.2 | 9.2 | 9.6 / 9.6 / 8.9 / 9.4 | 9.4 | **+0.2** | 146 | 133 |
| stage 5 blackout | 4× | 6.9 / 6.0 / 6.2 / 5.7 | 6.2 | 6.3 / 6.4 / 6.2 / 6.5 | 6.4 | **+0.2** | 208 | 196 |

Within 2 FPS everywhere. p95 is the same or one bucket better, except stage 3 at 1× in run B, round 2 (150 ms vs master
100 ms; run A had 100 / 100 for both): one round, one bucket, inside this box's run-to-run noise. The per-frame work is
unchanged by the take (the bake is a static texture).

## City bake (`CityView.bakeMs`, dev builds, `?stress=150&stressstage=N`)

| stage | CPU | master: run start / full re-bake (×3, 2 rounds) | branch: run start / full re-bake |
| --- | --- | --- | --- |
| 3 | 1× | 134, 125 / 116–160 | 176, 189 / 126–170 |
| 3 | 4× | 603, 614 / 552–635 | 1025, 844 / 565–735 |
| 5 | 1× | 226, 212 / 195–254 | 300, 275 / 212–258 |
| 5 | 4× | 1152, 1285 / 785–1249 | 1368, 1433 / 858–1237 |

A full re-bake (base + overlay + light) is in master's class. The run-start bake is +40–75 ms at 1× (patterns made on
the first bake).

**Since re-review R1-M1 (commit 86a0622):** the change frame composites the old base with the new stage's overlay, light
and dynamic parts and uploads it (master's stage-change work: 53–92 ms at 1×, 396–485 ms at 4×), so every new solid is on
screen at once; the new ground then bakes in slices (median ~3 ms at 1×, the composite's overlay step up to ~55 ms), and
the upload runs alone (14–17 ms at 1×, 68–81 ms at 4×). The table below is the M3 version (before R1-M1).

**Since re-review R2-L1 (commit 47f99f3):** the change frame draws the new overlay once, into a transparent overlay
layer per tile (+10.8 MB, allocated at run start), and the sliced composite lays that layer instead of drawing the
overlay again. `docs/art/9-2/game/sliceBake.cjs`, dev build, stages 2–5 per run, 2 rounds each, 8 changes per row (load
1.2–2.3); "extra" = the frame time above the median frame before the change, summed until the new ground is shown.

| CPU | build | longest slice | upload frame | change frame | extra time per change (mean) | frames > 100 ms |
| --- | --- | --- | --- | --- | --- | --- |
| 1× | before (9b4a782) | 11–98 ms (stages 4–5: 40–98) | 13–21 ms | 49–103 ms | 167–1450 ms (705) | 1–7 |
| 1× | after (47f99f3) | 11–20 ms | 12–18 ms | 50–102 ms | 284–800 ms (528) | 1–3 |
| 4× | before | 49–400 ms (stages 4–5: 299–400) | 63–91 ms | 223–887 ms | 0.9–3.9 s (2.11 s) | 11–52 |
| 4× | after | 49–67 ms | 59–77 ms, but 543 / 744 ms at stage 4 (both rounds) | 230–682 ms | 1.1–2.2 s (1.60 s) | 1–31 |

The overlay step is gone from the slices (4× longest slice 49–67 ms, was up to 400), and the total extra time drops by a
quarter at both rates. At 4× the stage-4 upload frame was long in both rounds after the fix (not before); the longest
frame of that change is no worse (783 / 1100 ms vs 1000 / 1067 ms before). Headless frame times are quantised (16.7 ms).
Pixels with the layer: sliced vs one-shot ≤ 58 of 7.5 M bytes, ≤ 2/255, stages 2–5, WebGL and canvas renderer
(`docs/art/9-2/game/sliceCheck.cjs`; the same before the fix).

**Stage change, sliced (review M3, B13; `docs/art/9-2/game/sliceBake.cjs`, dev build, load 1.1–2.6).** The take's new
base is baked in ~100–125 steps over frames (2 ms a frame + at most one step) into a back buffer; the old tile stays
shown until the last step, then the overlay + light run in one frame, as on master's stage change.

| CPU | slice median | slice p90 | slices over 6 ms / change | longest slice | swap frame (overlay + light) | whole switch |
| --- | --- | --- | --- | --- | --- | --- |
| 1× | 2.5–3.3 ms | 3.7–6.8 ms | 0–5 of 25–40 | 5.5–13 ms | 46–119 ms | 1.3–2.2 s (headless ~30 fps) |
| 4× | 3.0–7.3 ms | 13–21 ms | 17–45 of 41–84 | 22–48 ms | 221–717 ms | 4.0–8.6 s (headless ~10 fps) |

Before slicing a stage change was one 100–210 ms task at 1× (440–1200 ms at 4×). The stage-4 collapse dust burst (2 s)
starts in the change frame, which is now light; the swap lands near its end at 1× and after it at 4×. A sliced change matches
a one-shot bake (stages 2–5; in Chromium ≤ 58 of 7.5 M bytes differ by ≤ 2/255, from the base drawn step by step). Memory: +10.8 MB (the 2016 × 1344 back buffer, allocated at run start).

## Download and memory

| item | value | budget |
| --- | --- | --- |
| `cityMaterials.webp` | 787 924 B (1930 × 642, 12 tiles, lossless) | ≤ 2 MB, ≤ 2048² |
| whole `dist`, raw | 9 968 557 B (master 9 125 749) | first load < 15 MB |
| decoded image + 12 cut tile canvases | ≈ 5.0 MB + 5.0 MB (CPU) | — |
| `atlas_heli` | 610 × 500 (was 562 × 476) | ≤ 2048² |
| `atlas_crew` | 194 × 96 | ≤ 2048² |

## Load (`tools/perf/load.cjs`, Slow 4G, 1× CPU, median of 3)

| build | first visit → playable | return visit → playable | `?solo` → run | `?solo` → characters baked |
| --- | --- | --- | --- | --- |
| master | 7349 ms | 1643 ms | 10211 ms | 33187 ms |
| branch (materials in the first batch) | 7451 ms | 1642 ms | 10312 ms | **54426 ms** |
| branch (B12: after the first batch, Boot's loader) | 7520 ms | 1659 ms | 10755 ms | 33686 ms |
| branch (review M1: page timer + plain Image) | 7448 ms | 1641 ms | 10308 ms | 32987 ms (master 32783 in that run) |

Page-load-to-title (first visit → playable) +0.17 s: within +1 s. The first branch build delayed the characters' bake by
21 s: the extra image in Boot's first batch kept the bake worker's request waiting for a connection until its timeout,
and the bake fell back to the main thread (`docs/art/9-2/game/loadTimeline.cjs` shows the resource timeline). The final
build starts the materials download when Boot's first batch has settled (B12); since review M1 from a page timer (Boot's
loader lost the start when a run began first), and on Slow 4G `?solo` the image now downloads during the run (27→38 s). With Fast 4G the image is in about
6.5 s after the page opens; a run started before draws today's Downtown (B1).

Noticed (not this story): on Slow 4G every background image times out at 12 s and is fetched again (each appears twice
in the resource timeline), so the first copy's bytes are wasted.

## Crew relight

`pumpCrewRelight` ≤ 4 ms a frame (CR-A, two 96 px pictures; the raster test drives it in slices). Not timed in the
browser separately; it runs from each run's start and is done long before an extraction.

## Not verified

No phone or GPU (SwiftShader only); iOS Safari not tried (the pattern transform uses a plain matrix object, the shadow
frame uses `shadowBlur`, no canvas filters).
