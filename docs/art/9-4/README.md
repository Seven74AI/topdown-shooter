# Story 9.4: zombie attack and death animations (stills)

The game's own looks after Story 9.4, to read beside the approved picks on the proposal page (`docs/art/9-4-9-5/compare.html`:
AT-W/R/C/P/B, DE-W-A, DE-R-A, DE-C-A, DE-P-A, DE-B-A, DE-X, AN-A, ZC-A, CAP-A).

`readability/<n>-phone.png` (844 × 390) and `<n>-small.png` (568 × 320), DPR 2, made by `shots.cjs` (solo dev build, every
character picture baked first, the loop stepped by hand at 60 Hz, real kills from the shared sim, real bite events).
Readability sheet 320–325 (`docs/playtests/milestone-1/readability-sheet.md`, answers in `readability-key.md`).

| # | card | what it shows |
| --- | --- | --- |
| 320 | DE-W-A, DE-R-A, DE-C-A, DE-P-A, DE-B-A | five types shot dead, 0.3 s: Walker folding, Runner pitching, Crawler going flat, Spitter (glow out) curling, Brute on its knees |
| 321 | ZC-A, layer order | the same at 0.7 s: down, darkened, on their pools, under a living Walker and Crawler |
| 322 | ZC-A | 1.5 s: the bodies have faded, the pools stay |
| 323 | AT-W, AT-R, AT-C, AT-B, AT-P, AN-A | a Walker, a Runner, a Crawler biting (strike held), a Brute's blow, and a Spitter's release after its own AI's real windup and spit (review H1) |
| 324 | DE-X | a Bloater 4.5 s after it was shot: its empty skin in the bile (the gas cleared) |
| 325 | DE-P-A, AT-P | a Spitter dying (glow out, folding, 0.2 s) beside one winding up |

Not shown: the Brute's fall dust as a still (it rolls out 0.62 → 1.2 s, visible in 321 to the Brute's left), `?fx=low` (halved
caps: tested in `zombieDeath.test.ts` / `zombieCaps.test.ts`).
