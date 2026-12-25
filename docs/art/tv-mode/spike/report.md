# Story 16.1 spike report: delay and split-screen cost (2026-12-25)

**Verdict: go, with a named fix.** The server must forward each controller's input to the TV as it arrives, and the TV walks the survivors itself. Drawn the way teammates are drawn today, TV mode misses the 150 ms target on a normal line.

Script: `delay.ts` (throwaway, not game code). A real game server and two clients, "phone" and "TV", each on its own simulated line (round trip and jitter below are per device). The stick flips at random moments, 60 times per line. The time runs from the flip to the first TV frame where the survivor has turned back by 2 cm.

Median / 95th percentile, ms:

| Line (round trip, jitter, loss) | Server acts | Drawn as today | Smoothing cut to 50 ms | **Input forwarded** |
| --- | --- | --- | --- | --- |
| 20 ms ± 5, clean | 71 / 103 | 141 / 180 | 92 / 131 | **50 / 83** |
| 50 ms ± 10, clean | 140 / 174 | 221 / 255 | 173 / 210 | **87 / 111** |
| 80 ms ± 15, clean | 151 / 187 | 249 / 274 | 201 / 233 | **120 / 151** |
| 50 ms ± 10, 1 % of packets stall 200 ms | 198 / 302 | 413 / 530 | 283 / 422 | **94 / 264** |

- An earlier run without the forwarding gave 173, 186, 246 and 377 ms (medians) for "drawn as today": the server's input queue settles differently from run to run, by up to about 35 ms. The order never changed.
- Cutting the smoothing also runs the picture out of data in 15 to 37 % of frames: it would stutter. Rejected.
- With forwarding, the survivor stood still in 4 to 15 % of frames where it should have moved. 16.4 needs a small buffer to smooth this, which will cost some of the gain.

## Limits

- Simulated lines on one machine: no real Wi-Fi, no touch-screen delay, no TV delay (use the TV's game mode).
- Walking in an open street only: no zombies, no collisions, no corrections when the TV and the server disagree. The game's own prediction code already handles those for one player; it must run for four.
- Zombies and hits still show with today's smoothing. Muzzle flashes can be forwarded like movement; hit results can't.

# Part 2: the cost of several views

**Verdict: go.** Four views in the real game cost little extra work for the processor and about twice the graphics work.

Script: `views.cjs` (throwaway). The dev build at 1280 × 720 with 150 zombies in view, with extra Phaser cameras on the running scene. No graphics card: the processor drew the picture, so read the ratios, not the milliseconds. Medians of about 25 frames.

| Layout | Evening, whole frame | Full blackout, whole frame | Blackout, game code only |
| --- | --- | --- | --- |
| 1 view | 39 ms | 67 ms | 2.2 ms |
| 2 straight | 47 ms (× 1.2) | 69 ms (× 1.0) | 3.5 ms |
| 4 straight | 55 ms (× 1.4) | 87 ms (× 1.3) | 4.9 ms |
| 2 diagonal | 68 ms (× 1.7) | 102 ms (× 1.5) | 3.1 ms |
| 4 diagonal | 81 ms (× 2.1) | 119 ms (× 1.8) | 4.1 ms |

- "Diagonal" was drawn as the rectangles around the slanted views, without cutting them to shape: that step adds a little more. Skipping what lies outside the slant can win some back.
- Every view showed the same place with one shared darkness and fog. Story 16.5 needs them per view, which adds work not measured here.
- No frame rate can be promised from this. The game's own quality steps, then straight splits, are the fallbacks. The real number comes at the game night (16.9).

# What the next stories take from this

1. 16.2: the server forwards each controller's input to the TV as it arrives.
2. 16.4: the TV predicts all four survivors; views are Phaser cameras on one scene, cut to a slanted shape; straight splits stay as the fallback.
3. 16.5: darkness and fog per view, measured again with `views.cjs`'s method.
