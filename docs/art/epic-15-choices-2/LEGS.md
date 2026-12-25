# The Stalker's new legs (proposal, 432 to 436; built: 440 to 448)

The designer on 421 (2026-12-25): "plz redo from scratch the legs looks really off"; on this proposal: "Epic 15, the Stalker's legs: 35D". D is in the game (see the end); the text up to there is the proposal's. Its scripts compare with the game as it was then: run `legs.mjs` and `stalker-strip.mjs` at commit `ccf4646a`.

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

## Built (35 D)

Game files: `render/city/stalkerGait.ts` (the steps), `render/city/stalkerArt.ts` (the drawing), `newZombieFrames.ts` (which pictures, their crops), `newZombiePlan.ts` (`reachAt`, `blowStep`), `ZombieView.ts` (the legs under the blow).

- **Run:** ten pictures, now at full density, trimmed. They don't fade into each other (each foot is 19 cm further on in the next one: a fade shows four legs).
- **Blow:** two pictures on each other. Under: only the legs, 20 pictures of one loop. Over: the rest of it, 14 up to the hit and 3 as the hands let go. No fades. So whatever step it is in goes on into the blow.
- **A foot lands as the hands close,** within 25 ms. The legs follow the ground and go a little faster or slower, spread over the 0.6 s. That costs some slide in the blow: on average 0.23 m of leg travel, at most 0.46 m, spread over the 2.7 to 3 m it runs. In the run a foot that is down stays put, but a picture stands for 38 ms, so on the screen it goes along up to 10 cm either way before the next picture puts it back (the same on the strips).
- **Whoever stands still stops it** (the rules': it can't walk through them): then the legs end the step they are in, at most half a loop, without the body moving.
- **One body:** near, falling and dead have the same short back, gown and head place. The standing picture already had them (its gown is 0.26 m, the running one's 0.29): only its feet are new.
- **No shade on the ground,** as every other zombie.
- **Eyes in a blackout** 21 cm ahead of its middle (were 28), where the head is now.

| | before | after |
| --- | --- | --- |
| Pictures, both looks | 44 | 108 |
| All sheets of a run with him, on the GPU | 34.67 MB | 36.21 MB |
| Kept copies | 15.03 MB | 16.32 MB |
| All pictures drawn (this container, no phone) | 18.0 s, 14.3 s | 18.0 to 21.4 s |

Stills: 440, 441 the blow beside the strip; 442 the run beside the strip; 443, 444 standing, near, falling and dead, before and after; 445 wall, blackout, app switch; 446 fx=low; 447 the card; 448 online. Scripts: `game/shoot-legs.mjs`, `game/legs-sheets.py`; online: `docs/art/15-4-stalker/game/shoot-online.mjs`.
