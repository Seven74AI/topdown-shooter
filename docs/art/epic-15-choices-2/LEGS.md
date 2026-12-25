# The Stalker's new legs (proposal, 432 to 436)

The designer on 421 (2026-12-25): "plz redo from scratch the legs looks really off". Nothing of this is in the game.

**Goal:** it is sprinting at you and reaching for you, readable at 568.

**Kept as picked:** head, arms, hands and colours of ST-A and ST-B, the 0.60 s windup, 5 m/s, 2.6 loops a second.

**Changed besides the legs:** the back and the gown are seen shorter, since it leans less (C a bit more than half as much as D); in D the head is nearer the shoulders and the hair down the back shorter. Reason: the game's Runner and Walker are upright: seen from above, a short oval with no legs at all. The Stalker's long flat back was half of why it looked like lying down.

## The takes

| | C, a lunge | D, more upright |
| --- | --- | --- |
| Length seen from above, ST-A, on average: run / blow (now: 1.16 / 1.14 m) | 1.03 / 0.97 m | 0.97 / 0.87 m |
| Ankle behind the hips at push-off | 0.38 m, last step 0.5 m | 0.32 m |
| A foot is down | 0.131 s | 0.108 s |
| Lands ahead of the hips | 0.32 m, last step 0.62 m | 0.27 m |

In both the right foot lands as the hands close. Thrown away: A (C without its last step, and the longest) and B (frog knees).

## How a leg works (`src/gait.ts`)

A thigh (0.42 m), a shin (0.40 m) and a foot in space, seen from straight above; the bones never change length, only their tilt. Feet run 0.08 m beside the middle line. A foot that is down stays put on the ground (0 mm of slide at 5 m/s). In the air: the shin folds up behind the knee, through under the hips, knee ahead, foot reaching. The order of a step is general knowledge of how sprinters run; no photo was used.

## Layers, bottom to top (`src/stalkerNew.ts`)

| Layer | Parts | How it moves |
| --- | --- | --- |
| shade on the street (new: no zombie has one in the game) | under the body; under each foot | straight below, so right at any heading; dark and tight under a foot that is down, almost none under one in the air |
| drip bag (ST-B) | hose, bag | swings behind; comes closer in the blow |
| the leg that is behind, then the one ahead | foot (heel, arch, ball, toes; or the dirty sole), shin with calf, thigh, knee, leg of the paper shorts | the step; what is near the ground is darker and smaller |
| arms | as picked | as picked |
| back, shorts | shorter | shoulders turn against the hips; leans over the foot that is down |
| gown | shorter; its shade falls on the legs | the front thigh lifts it from below as a ridge and takes the hem up |
| ties, hair, head | as picked | as picked |

## Files

- 432, 433: the blow, eight moments, ST-A and ST-B. 434, 435: one loop of the run. 436: run into blow at the phone's size.
- `strips/`: plain strips to play live: one row, equal square frames, see-through, 160 px a metre. `strips.json` has frames, ms a frame and px a frame. `now` = the game's. The end of a `run` strip goes straight into the start of its `blow` strip; the blow lands at frame 18 (counted from 0), the three after it are the hands staying closed.
- `node docs/art/epic-15-choices-2/game/legs.mjs pages <dir>` makes them all; `… film <dir>` plays it on the street at both phones' game size, at 1x and a quarter, and takes screenshots as it plays.

## If one is picked

- The run stays ten pictures. The blow needs more than its five, since the legs may not fade into one another: about 10 to 14 (an estimate; the bake's cost is not measured).
- On these strips the arms move from the run into the blow (0.14 s); in the game today that change is a fade.
- The build has to line the run's step up with the blow. Here it always fits, because the page chooses it.
- The still, near and death pictures keep the longer back: the change from standing to running and the fall have to be looked at.
- The shade: baked into its pictures, or left out like every other zombie's. To be decided.
