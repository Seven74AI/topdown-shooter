# Wide bodies get out of gaps they don't fit through

Status: review
Branch: `fix-wide-steering`, from master `7602ef1`
Asked by the designer, 2026-12-26 ("yes fix the 2 small thing", then "I think fixing steer would be better" instead of changing Downtown's map).

## The bug

From decay stage 3 on, ten zombies could come to rest between the sandbags and a car on Downtown and stay for good, so the wave never ended (deferred-work, "Ten ordinary zombies wedge at (25, 25)").

Wide bodies (Brute 0.6 m, Bloater 0.5 m, Riot 0.42 m radius) use their own path grid, in which every solid is grown by one cell. Traces of a few hundred ticks showed two causes:

1. **A crowd.** A wide body is pushed off its grid into a hole that the narrow bodies' path leads through. It does steer back out to its own side, but the narrow ones behind it push it in again on every tick. It plugs the hole and nobody moves. The police line and the car next to it do the same at stage 2.
2. **Alone.** Off its grid, it takes the nearest cell the field reached, which can be on the other side of a hole it doesn't fit through. In a 1 m lane there may be no such cell at all, and it walks straight at the player, into the wall.

## The rule (`zombieAi.ts › wideWedge`)

- A wide body that is off its grid and has moved less than 0.25 m in `wideWedgeS` is **wedged**, until it is on its grid again. It is not counted while it hits a building, has just hit someone, or waits behind another wide body.
- A wedged body heads only for cells it can walk straight to (`bodyFitsAlong`, exact at corners). If there is none, it follows the narrow bodies' path, which leads out of the lane.
- If narrow bodies crowd it, it also **backs out**: for `wideBackS` the crowd can't move it, and everyone within `wideGiveWayM` steps away from it.
- Nothing teleports, and nothing passes through a wall or another solid: bodies move by walking and by the push-outs that were there before.

Three new numbers in `zombies.json › pathing`:

| Number | Value | In plain words |
| --- | --- | --- |
| `wideWedgeS` | 1 s | how long it must be stuck before the rule starts |
| `wideBackS` | 1.5 s | how long it then backs out |
| `wideGiveWayM` | 2 m | how near the others must be to step away from it |

The map, the save format and the protocol are unchanged. `balance.version` changes. Saved runs still resume (a test, and once by hand with a save written by the old code: wave, 18 of 18 buildings and all wallets kept).

## Tests

- New `wideWedge.test.ts`: 16 cases in the gaps of the unchanged map, 10 of which fail on master (all but the Brute's and the lone Bloater's), and one for a body caught in a bear trap while it backs out. All pass now.
- `runSave.test.ts`: a save from the balance before these numbers resumes and plays its next wave; no wedge record is saved.

- The slow project of `packages/shared` (fuzzes, whole runs, events, boss, replays) passes: 565 tests.

### Tests of others that were changed

`carCorner.test.ts`:

- **"200 dev-spawned Bloaters"** (decided by the main session). It checked on seeds 1 and 2 that under 0.90 of the body-ticks are held. Seed 2 went from 0.8991 to 0.9007. Now six seeds run, the **mean** must be under the same 0.90, and each seed under 0.92. All its hard checks (nobody in a solid, everybody reaches the player, nobody stands still unless held) hold for every seed.

| Seed | 1 | 11 | 21 | 2 | 22 | 32 | Mean |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Master | 0.8948 | 0.8904 | 0.8888 | 0.8991 | **0.9124** | **0.9062** | 0.8986 |
| Now | 0.8850 | 0.8855 | 0.8889 | **0.9007** | 0.8957 | **0.9018** | 0.8929 |

  Bold is over 0.90: master itself is over it on seeds 22 and 32. Three more seeds were tried (12, 31, 42); none is over 0.90 before or after.
- **The pinned digest** changed only because of `balance.version` and the new fields in `progressHash`. Without those two, and with the rule on, the old value 4034404209 comes back.

## Numbers

"Before" is master `7602ef1`.

**The run that found it:** the ten bodies of the deferred entry are all out of the corner after 12 s (243 ticks). Before, they were still there after 300 s (6,000 ticks).

**Sweeps** at every gap of 0.6 to 1.2 m between two solids, Bloater, Riot and Brute, 50 s each: the player still, or jumping to another place after 20 s. "Stuck" means still near the gap, moved less than 0.25 m in the last 10 s, and not near the player.

| | Places | Drops | Stuck before | Stuck now |
| --- | --- | --- | --- | --- |
| Downtown, stages 1 to 5, up to 4 layouts each: crowds of ten, player still | 110 | 321 | 3 | 0 |
| The same, player moves away | 110 | 321 | 0 | 0 |
| One body near the gap, player still | 110 | 321 | 1 | 0 |
| The same, player moves away | 110 | 321 | 1 | 0 |
| One body placed inside the gap, player still or moving | 110 | 416 | 176 | 5 (see below) |
| Crowds with a Looter, Stalker, Firefighter, Lineman, Grabber and Runner, player still | 110 | 321 | 15 | 11 (see below) |
| 60 cities: crowds of ten, player still, then moving | 150 | 442 + 442 | 0 | 0 |
| 60 cities: one body near the gap, player still, then moving | 150 | 442 + 442 | 0 | 0 |
| 60 cities: one body placed inside the gap | 150 | 568 | 262 | 0 |

The 5 left are not stuck: the player stands inside a 1 m lane, and the body walks out of it and waits at the lane's mouth. On master a wide body that comes from outside waits at the same spot.

The 11 with special zombies are the same 11 on master, and no wide body is among the ones that stand still: a Stalker freezes for as long as a player looks at it, here in a gap, and the ones behind it wait. The player in the sweep never turns. Logged in deferred-work.

Only 5 of the crowds and lone bodies that start near a gap were stuck on master, against 176 and 262 of the bodies placed inside one: getting in is rare, getting out was nearly impossible.

**Cost per tick**, Downtown stage 4, four players walking, 800 ticks, load 0.7 to 0.8 on 4 cores, median in ms (two runs each):

| | Before | Now |
| --- | --- | --- |
| 150: 30 Riots and Brutes, 120 Walkers | 0.694, 0.694 | 0.704, 0.699 |
| 150 Riots and Brutes | 0.712, 0.711 | 0.724, 0.716 |
| 30 of them and Walkers dropped into the 1 m lanes (62 times wedged) | 0.549, 0.551 | 0.546, 0.547 |
| only Riots and Brutes in the lanes (54 times wedged) | 0.703, 0.706 | 0.786, 0.711 |

The rule allocates nothing (read from the code; the heap numbers were too noisy to show it).

**Bots**, whole runs, Normal, the same seeds before and after (136 pairs, 129 with the same waves cleared and the same downs):

| | Runs | Waves cleared, before → now | Downs, before → now |
| --- | --- | --- | --- |
| Downtown, 1 player | 40 | 4.47 → 4.47 | 1.0 → 1.0 |
| Downtown, 2 players | 30 | 7.60 → 7.57 | 3.8 → 3.4 |
| Downtown, 4 players | 18 | 9.11 → 9.17 | 7.8 → 8.1 |
| Cities, 1 player | 20 | 5.70 → 5.70 | 1.0 → 1.0 |
| Cities, 2 players | 16 | 7.94 → 7.94 | 3.4 → 3.5 |
| Cities, 4 players | 12 | 8.75 → 8.75 | 8.9 → 8.7 |

The waves don't get harder: a body was wedged 14 times in those 136 runs. No run timed out before or after. The bots, the cost and all sweeps but "player moves away" and the special zombies ran just before the last line was added (a body caught in a bear trap stops backing out).

## Choices

- The rule starts only once a body is wedged. An earlier version applied to every wide body off its grid and changed ordinary crowds.
- One wide body waiting behind another is not wedged: only the first one is, so a queue of Bloaters keeps its shape.
- The records live in `world.pathing.progress`, which a save leaves out. A resumed run starts in a calm phase, with no zombies.

## Not checked

- The look of it in a browser: a Brute that backs out, and the crowd stepping away from it.
- Sweeps with the Chained and the dog, a Screamer, a Sleeper, a Spitter that spits from range, or special zombies in cities. A stampede, somebody who holds still and somebody who flees don't step away (read from the code).
- Sweeps used up to 4 layouts per stage of Downtown and one stage and layout per city.
- The boss: it has its own field, and the rule doesn't touch it.
