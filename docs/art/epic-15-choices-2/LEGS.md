# The Stalker's new legs (proposal, 432 to 436)

The designer on 421 (2026-12-25): "plz redo from scratch the legs looks really off". Nothing of this is in the game.

**Goal:** it is sprinting at you and reaching for you, readable at 568.

**Kept as picked:** head, hair, arms, hands, back, gown and colours of ST-A and ST-B, the 0.60 s windup, 5 m/s.

## How a leg works (`src/gait.ts`)

A thigh (0.42 m), a shin (0.40 m) and a foot in space, seen from straight above; the bones never change length on their own, only by how they tilt. A foot that is down stays put on the ground (measured: 0 mm of slide at 5 m/s). In the air: heel up behind with the sole showing, through under the hips, knee ahead and out beside the body, foot reaching.

No photo was used: the order of a step (push off, heel up, knee drive, reach, land under the body) is general knowledge of how sprinters run.

| Take | Steps a second | A foot is down | Lands ahead of the hips | Knees |
| --- | --- | --- | --- | --- |
| A long low stride | 5.2 | 0.135 s | 0.42 m | a little out |
| B short fast steps | 7.2 | 0.111 s | 0.36 m | wide, toes out |
| C a lunge | 5.2, the last step 0.1 s longer | 0.135 s | 0.38 m, the last 0.60 m | a little out |

In all three the right foot lands as the hands close.

## Layers, bottom to top (`src/stalkerNew.ts`)

| Layer | Parts | How it moves |
| --- | --- | --- |
| drip bag (ST-B) | hose, bag | swings behind; comes closer in the blow |
| the leg that is behind, then the one ahead | foot (heel, arch, ball, five toes; or the dirty sole), shin with calf and heel cord, thigh with kneecap or hollow of the knee, leg of the paper shorts | the step |
| arms | as picked | as picked |
| back, shorts | as picked | shoulders turn against the hips; leans over the foot that is down |
| gown | as picked | on the side of the thigh that goes ahead the hem comes up 0.13 m, with the thigh as a soft ridge; on the other it is pulled back 0.05 m |
| ties, hair, head | as picked | as picked |

## Files

- 432, 433: the blow, eight moments, ST-A and ST-B. 434, 435: one loop of the run. 436: run into blow at the phone's size.
- `strips/`: plain strips to play live: one row, equal square frames, see-through, 160 px a metre. `strips.json` has frames, ms a frame and px a frame. `now` = the game's. A `run` strip's end goes straight into its `blow` strip's start; the blow lands at frame 18 (counted from 0), the three after it are the hands staying closed.
- `node docs/art/epic-15-choices-2/game/legs.mjs pages <dir>` makes them all.

## If one is picked

- The run stays ten pictures. The blow needs more than its five, since the legs may not fade into one another: 10 to 14 for A or C, 14 to 18 for B (an estimate). The pictures are wider (toes up to about 0.9 m behind its middle), so cut like the Grabber's walk; the card and the wall silhouette read the whole square since #97.
- B's run loop is 3.6 a second, not 2.6: one number of the drawing, not of the balance.
- On these strips the arms move from the run into the blow (0.14 s); in the game today that change is a fade. The same pictures would carry it.
- The step must be in the right place as the blow begins: the build has to line the run's phase up. Here it always fits, because the page chooses it.
