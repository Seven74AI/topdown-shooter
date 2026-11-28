# Story 9.16: photoreal gunfire, hits and blood (stills)

The game's own looks after Story 9.16, to read beside the approved picks on the proposal page
(`docs/art/photoreal-5/compare.html`, family "gunfire": MZ-A, SG-G, TR-G, HT-G, BL-G, BT-G, ML-A, CS-A, BF-G).

`readability/<n>-phone.png` (844 × 390) and `<n>-small.png` (568 × 320), DPR 2, made by `shots.cjs` (solo dev build, the
loop stepped by hand at 60 Hz, real hits / kills / building damage from the shared sim). Readability sheet 156–165
(`docs/playtests/milestone-1/readability-sheet.md`, answers in `readability-key.md`).

| # | card | what it shows |
| --- | --- | --- |
| 156 | MZ-A, TR-G | pistol, SMG, rifle, turret firing: flash shapes, light pools, heads + one-frame tails (turret cyan, 0.67 m), smoke |
| 157 | SG-G | the shotgun 0.2 s after the shot: smoke at the gun, dust where the pellets stopped (5 m) |
| 158 | HT-G | four hits (Walkers, Runner, Crawler): the lit flash (brighter on the shooter's side), exit jets. The Brute: `brute-flash-none-fill-lit.png` (real time: no flash, today's FILL, the lit flash) |
| 159, 160 | BL-G | three kills thrown downrange (Brute pool bigger), fresh gloss; the same 5 s later, dried |
| 161 | BT-G | a Crawler's smear with alternating hand prints |
| 162 | ML-A | machete and fire axe half swept, glints |
| 163 | CS-A | the Chainsaw biting: wedge, streak sparks, blade light, drops that stay, smear |
| 164 | BF-G | repaired / upgraded outlines on the footprints, a trap's jaws |
| 165 | BF-G | a wood and a metal barricade destroyed: halves at the ends (4 s), splinters, metal pieces |

Not shown: `?fx=low` (halved counts: tested in `gunfireViews.test.ts`), the sold print (tested), the hidden-tab sleep / wake
(checked in the browser, see the story's Dev Agent Record).
