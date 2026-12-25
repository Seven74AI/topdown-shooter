# Epic 15, the designer's second page of choices (2026-12-25): stills 420 to 448

In the game (choices 24 B, 27 B, 36 B, 37 A and 39):

| Still | What |
| --- | --- |
| 420 | 27 B: the Grabber's walk before (57 px/m) and after (97 px/m), both looks, 844 and 568 wide |
| 424 | 24 B, solo: the last zombie was a Lineman; the build phase has started, three machines still off; then all back |
| 425 | 24 B, online: the same on two phones |
| 428 | 36 B, 37 A: the crossed-out bolt over turrets and floodlights, the game beside the picked drawing |
| 429 | How it comes and goes in the game |
| 430 | Online: on the first phone, and on one that joined while the machines were off |
| 431 | 27 B, after its review: the Grabber's card and his silhouette behind a wall, before and after the fix |
| 437 | Choice 39: the icon lower, on its own machine: stacked 1 m apart, side by side, whole and damaged |

Proposals (B of 422 and the option 427 were picked and built, see 428):

| Still | What |
| --- | --- |
| 421 | 19 B: the Stalker's blow, old and new legs, ST-A and ST-B, eight moments over 0.60 s, enlarged and at game size |
| 432 to 436 | The Stalker's legs, redrawn from scratch after 421: takes C and D over the blow, the run, and at game size; plain strips in `strips/`; how they work in `LEGS.md` |
| 440 to 448 | 35 D in the game: the legs and the shorter back (list and numbers at the end of `LEGS.md`) |
| 422 | The icon above a turret that is off: A crossed-out plug, B crossed-out bolt, C power sign; lit and unlit, normal wave and blackout; plain and Smart turret, side by side, whole and damaged |
| 423 | How the icon comes and goes |
| 426 | Whole screens with C |
| 427 | Option: the same icon on floodlights too |

Scripts (`game/`): `shoot-grabber.mjs` and `walk-sheet.py` (420), `stalker-strip.mjs` (421), `shoot-icons.mjs` and `icon-sheets.py` (422, 423, 426, 427), `check-power.mjs` (424), `check-power-online.mjs` (425), `shoot-card-wall.mjs` and `card-wall-sheet.py` (431), `shoot-no-power.mjs` and `no-power-sheets.py` (428, 429), `check-no-power-online.mjs` (430), `shoot-legs.mjs` and `legs-sheets.py` (440 to 447). The proposals' drawings are in `src/`.

## 24 B, measured

- Solo: the build phase starts 0.05 s after his death with three machines off. All three are back 2.00 s after it, in one tick, with the flash back; the last bare end in his death picture goes dark at the next drawn step (2.05 s). Restart in those 2 s: the new run's machines are on.
- Online, two phones: back 1.99 s and 2.02 s after his death, both machines together. The wave was ended by the `skip_wave` cheat as he died (the same `endWave`).
- His death has no sound of its own that lasts 2 s, and the machines' return has none (as before): only the pictures had to stay in step.
