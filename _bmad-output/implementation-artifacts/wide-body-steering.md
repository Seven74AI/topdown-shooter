# Wide bodies get out of gaps they don't fit through

Status: done
Branch: `fix-wide-steering`, from master `7602ef1`
Asked by the designer, 2026-12-26 ("yes fix the 2 small thing", then "I think fixing steer would be better" instead of changing Downtown's map).

## The bug

From decay stage 3 on, ten zombies could come to rest between the sandbags and a car on Downtown and stay for good, so the wave never ended (deferred-work, "Ten ordinary zombies wedge at (25, 25)").

Wide bodies (Brute 0.6 m, Bloater 0.5 m, Riot 0.42 m radius) use their own path grid, in which every solid is grown by one cell. Traces of a few hundred ticks showed two causes:

1. **A crowd.** A wide body is pushed off its grid into a hole that the narrow bodies' path leads through. It does steer back out to its own side, but the narrow ones behind it push it in again on every tick. It plugs the hole and nobody moves. The police line and the car next to it do the same at stage 2.
2. **Alone.** Off its grid, it takes the nearest cell the field reached, which can be on the other side of a hole it doesn't fit through. In a 1 m lane there may be no such cell at all, and it walks straight at the player, into the wall.

## The rule (`zombieAi.ts › wideWedge`)

- A wide body that has moved less than 0.25 m off its grid for `wideWedgeS` is **wedged**, until it is on its grid again. It is not counted while it hits a building, has just hit someone, or waits behind another wide body.
- A wedged body heads only for cells it can walk straight to (`bodyFitsAlong`, exact at corners). If there is none, it follows the narrow bodies' path, which leads out of the lane.
- If narrow bodies crowd it, it also **backs out**: for `wideBackS` the crowd can't move it, and those within `wideGiveWayM` with no wall between step away. Who has something to do stays at it: at a player or a building, lured, rushing, wide itself, a Looter, a Stalker reaching out, the Chained.
- The crowd can also hold it on its grid, at the gap's edge. Then it backs out only after `wideStuckS` (2 s), and only where the narrow bodies' way goes against its own.
- **Never where its own way ends.** At the mouth of a lane the player stands in, it has nowhere to back out to, and moves exactly as before this change.
- At most `wideBackTries` back-outs at one spot, then it does as before this change. Attacking, swelling or a bear trap ends a back-out.
- Nothing teleports, and nothing passes through a wall or another solid: bodies move by walking and by the push-outs that were there before.

Four new numbers in `zombies.json › pathing`:

| Number | Value | In plain words |
| --- | --- | --- |
| `wideWedgeS` | 1 s | how long it must be stuck before the rule starts |
| `wideBackS` | 1.5 s | how long it then backs out |
| `wideGiveWayM` | 2 m | how near the others must be to step away from it |
| `wideBackTries` | 2 | how often it backs out at one spot before it stops trying there |

The map, the save format and the protocol are unchanged. `balance.version` changes. Saved runs still resume (a test, and once by hand with a save written by the old code: wave, 18 of 18 buildings and all wallets kept).

## Tests

- New `wideWedge.test.ts`, 22 cases on the unchanged map. In the 16 gap cases every body must reach the player, and where master fails (10 of them) the rule must have fired. The other 6 are for the lane (H1), two wide bodies (H2), who steps away (M1), attacking and swelling (M2) and the bear trap.
- `runSave.test.ts`: a save from the balance before these numbers resumes and plays its next wave; no wedge record is saved.

- The slow project of `packages/shared` (fuzzes, whole runs, events, boss, replays) passes: 565 tests.

### Tests of others that were changed

`carCorner.test.ts`:

- **"200 dev-spawned Bloaters"** (decided by the main session). It checked on seeds 1 and 2 that under 0.90 of the body-ticks are held. Seed 2 went from 0.8991 to 0.9007. Now six seeds run, the **mean** must be under the same 0.90, and each seed under 0.92. All its hard checks (nobody in a solid, everybody reaches the player, nobody stands still unless held) hold for every seed.

| Seed | 1 | 11 | 21 | 2 | 22 | 32 | Mean |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Master | 0.8948 | 0.8904 | 0.8888 | 0.8991 | **0.9124** | **0.9062** | 0.8986 |
| First version | 0.8850 | 0.8855 | 0.8889 | **0.9007** | 0.8957 | **0.9018** | 0.8929 |
| Now | **0.9002** | 0.8940 | 0.8962 | 0.8834 | 0.8995 | **0.9017** | 0.8958 |

  Bold is over 0.90: master itself is over it on seeds 22 and 32. Seeds 12, 31 and 42 were tried with the first version only; none was over 0.90 on master or with it.
- **The pinned digest** changed only because of `balance.version` and the new fields in `progressHash`. Without those two, and with the rule on, the old value 4034404209 comes back.

## Numbers

"Before" is master `7602ef1`, the same shared code as `5826406`. "Now" is the head after the review, all of it run again on that code.

**The run that found it:** the ten bodies of the deferred entry are all out of the corner after 12 s (243 ticks). Before, they were still there after 300 s (6,000 ticks).

**Sweeps** at every gap of 0.6 to 1.2 m between two solids, Bloater, Riot and Brute, 50 s each: the player still, or jumping to another place after 20 s. "Stuck" means still near the gap, moved less than 0.25 m in the last 10 s, and not near the player.

| | Places | Drops | Stuck before | Stuck now |
| --- | --- | --- | --- | --- |
| Downtown, stages 1 to 5, up to 4 layouts each: crowds of ten, player still, then moving | 110 | 642 | 3 | 0 |
| One body near the gap, player still, then moving | 110 | 642 | 2 | 0 |
| Crowds with two wide bodies, in the two corners that jammed | 2 | 99 | 4 | 0 |
| Crowds with three wide bodies, the same corners | 2 | 99 | 5 | 0 |
| One body placed inside the gap, player still or moving | 110 | 416 | 176 | 5 (see below) |
| Crowds with a Looter, Stalker, Firefighter, Lineman, Grabber and Runner, player still | 110 | 321 | 15 | 11 (see below) |
| 60 cities: crowds of ten, player still, then moving | 150 | 442 + 442 | 0 | 0 |
| 60 cities: one body near the gap, player still, then moving | 150 | 442 + 442 | 0 | 0 |
| 60 cities: one body placed inside the gap | 150 | 568 | 262 | 0 |

The 5 left are not stuck: the player stands inside a 1 m lane, and the body walks out of it and waits at the lane's mouth, its own way's end. A Riot or a Bloater alone that comes from outside waits at the same spot on master.

**A player in a lane** (the review's H1): Riot, Brute or Bloater with 12 Walkers at the mouth of the 1 m lane between two parked cars, 48 cases each, 150 s. The Walkers never reach the player in 34 of 144 on master and in the same 34 now; the first version made it 39. Those 34 are not freed: a player can still be safe behind a wide body that plugs a lane (deferred-work).

The 11 with special zombies are the same 11 on master, and no wide body is among the ones that stand still: a Stalker freezes for as long as a player looks at it, here in a gap, and the ones behind it wait. The player in the sweep never turns. Logged in deferred-work.

Only 5 of the crowds and lone bodies that start near a gap were stuck on master, against 176 and 262 of the bodies placed inside one: getting in is rare, getting out was nearly impossible.

**Cost per tick**, Downtown stage 4, four players walking, 800 ticks, median in ms, the middle of five runs each, before and now in turn (load 1.7 on 4 cores, a noisy machine: the five runs differ by up to 0.3):

| | Before | Now |
| --- | --- | --- |
| 150: 30 Riots and Brutes, 120 Walkers | 0.833 | 0.805 |
| 150 Riots and Brutes | 0.900 | 0.787 |
| 30 of them and Walkers dropped into the 1 m lanes | 0.659 | 0.614 |
| only Riots and Brutes in the lanes | 0.808 | 0.792 |

So no difference that can be measured. The rule allocates nothing (read from the code).

**Bots**, whole runs, Normal, the same seeds before and after (136 pairs, 126 with the same waves cleared and the same downs):

| | Runs | Waves cleared, before → now | Downs, before → now |
| --- | --- | --- | --- |
| Downtown, 1 player | 40 | 4.47 → 4.47 | 1.0 → 1.0 |
| Downtown, 2 players | 30 | 7.60 → 7.57 | 3.8 → 3.5 |
| Downtown, 4 players | 18 | 9.11 → 9.17 | 7.8 → 7.7 |
| Cities, 1 player | 20 | 5.70 → 5.70 | 1.0 → 1.0 |
| Cities, 2 players | 16 | 7.94 → 7.88 | 3.4 → 3.0 |
| Cities, 4 players | 12 | 8.75 → 8.75 | 8.9 → 8.8 |

The waves don't get harder: a body was wedged 33 times in those 136 runs. No run timed out before or after.

## Choices

- The rule starts only once a body is wedged. An earlier version applied to every wide body off its grid and changed ordinary crowds.
- One wide body waiting behind another is not wedged: only the first one is, so a queue of Bloaters keeps its shape.
- The records live in `world.pathing.progress`, which a save leaves out. A resumed run starts in a calm phase, with no zombies.

## Review (2026-12-26, full, on 954443a8)

| Finding | What was done |
| --- | --- |
| H1: a Bloater at a lane's mouth backed out for ever and kept the crowd off the player | No back-out where its own way ends, and at most two at one spot. |
| H2: a Brute and a Riot in the sandbags' corner stayed | The cause was not that each waited for the other. The Brute stood on its grid, held at the cell's edge, and only bodies off their grid were counted. Now it counts there too, after 2 s and only if the ways part. |
| M1: everyone near stepped away, whatever they did | The list in the rule above, and no wall between them. |
| M2: attacking or swelling froze the back-out | It ends the back-out. |
| M3: the tests didn't prove that the rule ran | They count the back-outs and check that everybody reaches the player. The thin margin in `carCorner` is in deferred-work. |
| Lows | Fixed: `wedgeGen` in the hash, upper limits for the two times, the lure's unused argument, the next cell is checked too, two that back out push each other, one list of who backs out per tick. Left: the step of up to 14.5 cm in one tick when a back-out starts. Other steps stay within twice the walking speed, the crowd's usual limit. |

**In a browser** (the ten bodies in the sandbags' corner, a frame every 0.3 s): the crowd turns and opens, the Bloater shuffles back about a metre, and they walk on through the gap. No jump could be seen in the frames; they are stills, not a phone at full speed.

## Re-review round 1 (2026-12-26, narrow, on c55ce4c8) and the merge

Clean: no high or medium. The reviewer's own probes on the head: the six lane cases are tick for tick as on master; the 144-case lane sweep is identical to master line by line (no back-out fires in it); Brute + Riot leaves the corner (1 back-out); 45 pairs of wide bodies in the corner, 120 s: master 29 stuck, head 0. The cap can't be farmed: a spot is the place of the first back-out and resets only more than 2 m away. Door, breach and barricade crowds (36 cases) are identical to master and the rule never fires there. Player held near the corner (324 cases): no place where the head keeps a crowd off. M2 confirmed by probe (a Bloater that swells stops its back-out on that tick). The branch changes no client code, so nothing in it can move `survivorPoseAlloc`.

Left, logged in `deferred-work.md`: a jittered corner crowd with three wide bodies (stage 5) stays stuck on master and on the head; ordinary bot runs differ a little more often (averages unchanged); the 14.6 cm first step of a back-out; `giveWay`'s line check per nearby body (cost not measured again in the re-review).

Not checked in the re-review: the new pinned digest, the builder's new sweep tables, cities, 1-player bots, cost, the look, special zombies, Riot and Brute windups by probe.

Merged as 909198ad (PR #113) on a green `gate` for c55ce4c8, 2026-12-26.

## Not checked

- Crowds with the Chained and the dog, a Screamer, a Sleeper or a Spitter at the gaps, and special zombies in cities.
- Two and three wide bodies anywhere but in the two corners, and in cities.
- Sweeps used up to 4 layouts per stage of Downtown and one stage and layout per city.
- The boss: it has its own field, and the rule doesn't touch it.
- A real phone.
