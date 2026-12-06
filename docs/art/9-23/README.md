# Story 9.23: art tidy-up (evidence)

Story file: `_bmad-output/implementation-artifacts/9-23-art-tidy-up.md`. All measured on this box (4 cores, headless Chromium,
SwiftShader WebGL), loads recorded per row.

## Item 1: the Brute cut by straight edges (9.4 review P1, still 323)

`readability/330-phone-before.png` (master) and `331-phone-after.png` (this story), 844 × 390 DPR 2: 9.4's still 323
scene (a Walker, a Runner and a Crawler biting, a Brute beside them), 300 ms after they spawn. The Brute's look is random
per run, so the two Brutes differ; the cut is what to look at. Readability sheet 330–331.

- **Cause:** Phaser 4.2.1's batched sprite shader picks a sprite's texture unit with an exact float test on an
  interpolated value (`outTexDatum == float(INDEX)`, `GetTexture-glsl.js`) and draws the fragment **transparent** when no
  unit matches. Where the rasterizer rounds that value (4.9999995 instead of 5), the sprite vanishes. SwiftShader rounds
  per screen tile, so whole screen-aligned blocks vanish, for single frames, only for sprites on a high texture unit:
  the strike sheets of the zombies biting next to it push the Brute's sheet up. Some phone GPUs round the same way.
- **Fix:** `apps/client/src/render/gfx/texSelectFix.ts`: the chain picks the nearest unit (`if (id < 0.5) … else if (id
  < INDEX + 0.5)`), applied to every Phaser `ProgramManager` texture addition before any shader compiles (`main.ts`).
  The art and the look are unchanged.
- **Probe** (`probes/bruteCut.cjs`, dev server): per frame, the full scene vs a re-render with only the Brute drawn,
  compared over the Brute's own pixels (a frame counts as cut when > 8 % of them differ).

  | build | runs × frames | cut frames |
  | --- | --- | --- |
  | master | 3 × 80 | 12 (4 per run) |
  | this story | 3 × 80 | 0 |
  | master, the Brute drawn alone | 40 | 0 |
  | master, canvas renderer | 40 | 0 |

  Bisect on a cut master frame: hiding the biting Walker or its strike layer (`chars_walker_a_x`) shrinks the cut; the
  compiled shaders: master 7 programs with the exact test, this story 7 with the rounded one, 0 exact.

## Item 2: the stage-4 upload frame at 4× (9.2 R2-L1 check)

`probes/sliceBakeRelease.cjs`: 9.2's `sliceBake.cjs` on a **production build** (a temporary, uncommitted patch exposed
`__game` and the shared module), and on the dev server (`BASE=…`). It also logs every bake in order.

| build | CPU | stage 4 upload frame (ms) | other stages (ms) | stage 4 change frame (ms) |
| --- | --- | --- | --- | --- |
| release (load 2.1–2.4) | 4× | 86, 93, 73 | 66–96 | 556–614 |
| dev (load 1.2–2.0) | 4× | 94, 74 | 70–86 | 527–732 |
| release (load 1.3–1.5) | 1× | 24, 17 | 16–24 | 135–165 |

543 / 744 ms doesn't reproduce. It is the size of a 4× **change** frame. `CityView.bakeMs` is written by every bake
(`finishStage` too), and the probe's stage-4 step first calls `applyDecayStage(3)` to find the fires that are out. That
starts its own one-shot bake (`SHOW`, 210–218 ms at 4×, logged), so a probe that reads `bakeMs` at the wrong moment
reports another bake. No code change.

## Item 3: the canvas-renderer sliced-bake diff (9.2 R2-L2)

`probes/canvasSliceCheck.cjs` (`SEQ`: A = the run's first change 1→2; I = `invalidateBake`; S = sleep / wake;
R = 5→4→5, each job replaced mid-way; WebGL hidden by script, or `R=flags ARGS="--disable-webgl --disable-3d-apis"`):

| tree | setup | runs | sliced vs one-shot |
| --- | --- | --- | --- |
| this story | A, DPR 1 | 6 | 7–17 bytes, ≤ 2/255 |
| this story | A, DPR 2, Chromium flags | 6 | 16 bytes, ≤ 1/255 |
| this story | A, cold start (no warm-up page), no wait | 6 | 7–17 bytes, ≤ 2/255 |
| this story | AISR, AR (the reviewer's "every time" sequence) | 4 | 41–45 bytes, ≤ 1/255 |
| 75a67a4 (before R2-L1) | A, AISR | 7 | 7–46 bytes, ≤ 2/255 |

The reviewer's ~50 k bytes (max 147/255) never came back in 29 runs: only the accepted per-step rounding is left.
There is no repro, so per E8-A1 it is not labelled flaky, and it is closed with this evidence. Their probe (`edge2.cjs`)
was never committed; if it is seen again, run the probe above with the steps that showed it.

## Item 6: Slow-4G double download (9.2)

`probes/slow4gDownloads.cjs` (release builds, Slow 4G, 1× CPU, `?solo`, per image: requests, aborted ones, landing) and
`tools/perf/load.cjs --profiles slow4g --cpu 1 --runs 3`, load 1.1–1.8:

| | master | this story |
| --- | --- | --- |
| background image requests (10 images) | 20 (10 aborted at the 12 s timeout; fire / matter / molotov 3 each) | 10 (0 aborted) |
| fire / matter / molotov landed (s) | 36.1 / 32.7 / 33.6 | 33.9 / 31.7 / 32.3 |
| first visit → playable (median of 3) | 7.80 s | 7.78 s |
| `?solo` → characters baked (median of 3, `load.cjs`) | 43.6 s | 43.9 s |
| characters baked (median of 3, `slow4gDownloads.cjs`) | 43.8 s | 43.1 s |

The `?solo` bytes column (2.39 → 6.33 MB) is not a regression. On master, CDP doesn't count the bytes of the aborted
attempts, and the retries report 0 encoded bytes. This story's number is the real one-pass size of the images.
