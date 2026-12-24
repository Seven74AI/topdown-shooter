# Story 14.4: Riot zombie

Status: in-progress

## Story

As a player, I want a zombie that shooting head-on doesn't solve, so that we flank or use other weapons.

## Acceptance criteria

From `epics.md` › Story 14.4 (agreed by the designer):

1. 150 HP, from wave 6, at most 4 alive.
2. The shield stops bullets from the front; fire, explosions, melee, and shots from the sides or behind hurt as usual.
3. Its look and sound are the designer's picks (looks built: see Art; the sounds are not picked yet).
4. Zombie stats and the 150-alive cap never change with difficulty; wave sizes stay the same.

## Numbers agreed (designer, 2026-12-24)

With the acceptance criteria. All in `config/balance/zombies.json › types.riot`.

| What | Value |
| --- | --- |
| Walk speed | 1.0 m/s |
| Shield covers | 120° in front (60° each side) |
| Turns at most | 120° per second, also while it pulls back to shove |
| Shove | 0.35 s pull back, 15 damage, 1 m push, at most every 1.5 s |
| Being hurt | never stops it or drops the shield |

## Numbers proposed (not agreed yet)

| What | Value |
| --- | --- |
| Pushes it takes | half (50 %) |
| Shove details | the push takes 0.2 s; it reaches 0.3 m past touching |
| Reward | $20 |
| Body radius | 0.35 m |
| Share of the mix (`waves.json`), out of the Walkers' share | 3 % in wave 6, 4 % from wave 7 |
| Rounds that go through zombies, turret bullets | stop at the shield |
| A blocked bullet | no damage, no push, no credit for an assist |
| Chained Bloater blasts | hurt it from any side; it never blows up itself |

Riot zombies per wave for 1 / 2 / 4 players: W6 2/4/7, W7 3/6/11, W8 4/7/12, W9 5/8/14, W10 5/9/16.

## How it is built

- Rules: `packages/shared/src/zombies/shield.ts`; the check is one line in `combat/firing.ts`. The bullet's direction counts, not where the shooter stands. The shove is the Brute's swing with other numbers.
- The shield (`facing` in the pool) turns toward what it walks at, at most `turnDegPerS`. Lag compensation rewinds it with the position, so what the shooter saw is what counts, to about 1° (the phone gets the shield's direction in steps of 1.4°).
- Online: the horde record's heading is the shield's direction; event `zombie.shot_blocked` (142: place, direction, weapon, shooter or turret), sent only to players who can see it.
- Bots (`bots.json › flank…, heldS, openM, openWalkS`): see "Stand-offs".

## Art (built)

Looks RZ-A (riot police) and RZ-C (car door). Code, stills, bake and memory: `14-3-screamer.md` › Art.

- The body always points where the rules hold the shield (`facing`), also during the pull back. The shove follows the windup state: the blow plays when the rules let go.
- A blocked bullet: he ducks behind the shield and it sparks where the bullet met it. Never the hit flash, never the flinch; checked with real Pistol shots (150 HP before and after).
- A wound: the short twist, with the usual flash and blood.
- Death: knees, the shield tips over, he lies on it, with the Brute's dust. A burnt one falls the same way, charred, without dust.
- Drawn at a 0.42 m body radius, as approved; the rules use the same 0.42 m since 2026-12-24.

## Flanking, measured (test `shield.test.ts`)

People: they see everything 0.25 s late, move in 8 directions at walking speed, aim up to 6° off, and have a Pistol and 100 HP. The Riot zombie turns, walks and shoves for real. Seeds 1 to 4:

| Who | Time to kill it | Hits / blocked | HP lost |
| --- | --- | --- | --- |
| 1 player walking round it at 1.5 m | 24 to 26 s | 25 / 16 to 19 | 0 |
| 2 players, one backs off with it, one walks round | 24 to 38 s (both fire all the time) | 25 / 64 to 81 | 0 |

So 120° per second can be flanked. Alone it works only close: with perfect steering about half the shots land at 1.2 to 2 m, none at 2.5 m or more. This is one Riot zombie without a horde around it.

## Stand-offs (2026-12-24)

Seen before: about 3,441 blocked shots per run, a bot held between two Riot zombies while three others stood still, god-mode runs that never ended (reproduced on `ade6cf0c`: 2 of the first 13).

**It was the bots, not the game.** From the very spots, a player who holds one direction for 2 s gets 6 to 9 m away: a walking player pushes zombies along, so nobody is ever walled in. Even in a 1 m lane between two parked cars with a Riot zombie at each end, walking out takes 1.6 s and one shove (15 damage) (test).

What the bots did wrong, fixed in `botPolicy.ts`:

1. They circled where there is no room (between cars, corners, barricades), from wall to wall for ever. Now, after 5 s of it (`heldS`), they walk to open ground and fight there.
2. The others walked at the team's centre, into a wall, or stood still. Now they go round the walls to the last Riot zombies.
3. They shot at zombies standing behind a shield. Now they don't.
4. A held bot kept walking at a supply crate through a wall. Getting free goes first now.

After: 70 of 70 god-mode runs end (seeds 1 to 35, 2 and 4 bots), at most 793 blocked shots in a wave. The new bot tests fail on the old bot. The bots of `tools/bots` (over the network) have only the old circling; they can die, so they don't get stuck for good.

## Open

- Designer: the proposed numbers, the sounds (block, shove, steps). Until then the shove and the fall use the Brute's; a block is silent.
- Two Riot zombies at both ends of a lane can't be hurt by a lone player's bullets from inside: he has to walk out and takes about one shove.
- Not checked: a phone, a real online game in a browser, frame rate, how it feels to play, flanking inside a full horde with people.

## Dev Agent Record

How much harder the waves get, and the re-pinned digest: see `14-3-screamer.md`.

### Test results (2026-12-24, stories 14.3 and 14.4 together)

- Typecheck, lint and `release:check` pass.
- Slow project: all 1,018 tests pass.
- Unit project: 6,285 pass, 62 skipped, 3 fail. The 3 are `tools/checks/fxAtlases.test.ts`: `fire.json`, `matter.json` and `molotov.json` have an old `sourcesHash` (run `npm run art:fx`). They come from the art work and are left to its session.
- After the wall fix in `14-3-screamer.md`, 32 more god-mode runs (seeds 1 to 16, 2 and 4 bots) all ended.
