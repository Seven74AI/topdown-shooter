# Story 14.4: Riot zombie

Status: done (merged 2026-12-24, PR #86)

## Story

As a player, I want a zombie that shooting head-on doesn't solve, so that we flank or use other weapons.

## Acceptance criteria

From `epics.md` › Story 14.4 (agreed by the designer):

1. 150 HP, from wave 6, at most 4 alive.
2. The shield stops bullets from the front; fire, explosions, melee, and shots from the sides or behind hurt as usual.
3. Its look and sound are the designer's picks (looks built: see Art; sounds picked 2026-12-24 and wired: `docs/audio/audio-spec.md` › Epic 14).
4. Zombie stats and the 150-alive cap never change with difficulty; wave sizes stay the same.

## Numbers agreed (designer, 2026-12-24)

With the acceptance criteria. All in `config/balance/zombies.json › types.riot`.

| What | Value |
| --- | --- |
| Walk speed | 1.0 m/s |
| Shield covers | 120° in front (60° each side) |
| Turns at most | 120° per second, also while it pulls back to shove |
| Shove | 0.35 s pull back, 15 damage, 1 m push, at most every 1.5 s; only a player in front of the shield (the same 120°): beside or behind him you are safe (2026-12-24) |
| Today's turrets | keep shooting at a raised shield, on purpose (2026-12-24); a turret with better targeting may be its own story |
| Being hurt | never stops it or drops the shield |

## Numbers proposed (not agreed yet)

| What | Value |
| --- | --- |
| Pushes it takes | half (50 %) |
| Shove details | the push takes 0.2 s; it reaches 0.3 m past touching |
| Reward | $20 |
| Body radius | 0.42 m, as he is drawn; he takes the Brute's wider paths (gaps of 1.5 m or more; a narrower one he breaks open or stands before) |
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
| 1 player walking round it at 1.5 m | 22 to 24 s | 25 / 23 to 26 | 0 |
| 2 players, one backs off with it, one walks round | 20 to 26 s (both fire all the time) | 25 / 54 to 75 | 0 |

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

- Final tree (`f5cf4530`, with Stories 14.5 and 14.6, turret art and sounds): slow project 1,028 of 1,028 passed, `eventsRunSim` seed 6 and `eventRunSim` seed 2 included (they stalled before).
- `gate:fast` green on it: unit 6,536 passed, 62 skipped; typecheck, lint, `release:check`.
- Seeds moved, assertions unchanged, because the bots play those runs differently now: `smartTurretRunSim` 4 → 9 (a Smart turret chose a warning Screamer 48 times over seeds 1 to 16, 44 before).
- Re-pinned: `turretGolden` (one blocked bullet became a hit: the 0.42 m body; at 0.35 m the old numbers come back); `carCorner` digest (only `balance.version`).
- Whole god-mode runs, 2 bots, 120 seeds, before Story 14.6: side objectives finish as often as before (72 of 81, before 68 of 82), but the truck (30 s hold) 3 of 9 times, before 6 of 11: too few to call, worth watching.
- Every guard of this round was removed once to see its test fail (`shieldShove`, `screamer`, `hordeEncoder`, `hordeBuffer`, `carAlarm`: the shield while lured by a car alarm had no test either).

## Senior Developer Review (AI), 2026-12-24

Independent review of `85e3d051..452fd9c0`: 2 high, 6 low.

| Finding | What was done | Test |
| --- | --- | --- |
| H1 Bots and Riot zombies block each other for ever | Fixed, see "Stand-offs". The push of the shove stays off in god mode: that is a developer cheat, and the bots no longer need it. 48 god-mode runs (1, 2 and 4 bots, seeds 1 to 16) all end | `botPolicy.test.ts`, the red sims |
| H2 A Runner moved 1.15 m through a barricade corner | Fixed in the movement, see `14-3-screamer.md` | `screamSqueeze.test.ts`, `knockback.fuzz.test.ts` |
| L1 A trapped Screamer hits a wall while it warns or screams | Fixed: `isBusy` in `zombieAi.ts` | `screamer.test.ts` |
| L2 A rushing Screamer loses its mark while it screams | Fixed on the server and the phone: `isRushing`, `SCREAM_RUSH_BIT` | `screamer.test.ts`, `hordeEncoder.test.ts`, `hordeBuffer.test.ts` |
| L3 Turrets shoot a raised shield | Designer: B, stays | - |
| L4 The shove hits someone behind him | Designer: A, fixed: starts on and lands on only someone in the shield's arc; otherwise he keeps turning toward them | `shieldShove.test.ts` (0.01° steps, one player circling, standing at his back) |
| L5 Four guards without a test | Tests added | `shieldShove.test.ts`, `screamer.test.ts`, `carAlarm.test.ts` |
| L6 The phone's shield direction up to 6.3° off | Fixed: sent exactly, one byte per tick at most for each Riot zombie | `hordeEncoder.test.ts` |
| Radius 0.42 m (art) | Set. The wide paths were made for bodies of 0.5 m or more: 3 of 240 Riot zombies leaned on a barricade for ever. Fixed for bodies under 0.5 m only, so Brutes and Bloaters are unchanged | `wideBody.fuzz.test.ts` |

### Re-review, 2026-12-24 (of `6f3623b1`, `69e708b3`, `c27b17bb`)

| Finding | What was done | Test |
| --- | --- | --- |
| M1 A bot strafes for ever 6 to 9 m from a held shield | Fixed: rule 2c gives way to the way round | `botPolicy.test.ts` |
| M2 The bot steers at a point behind a wall's end | Fixed: it looks ahead only as far as it can walk straight | `botPolicy.test.ts` |
| (found with M1) Turned round by a wall while circling, the bot turned back at once, for ever | Fixed: it keeps that side for 2 s (`flankKeepS`) | `botPolicy.test.ts` |
| L2 `pushStuck = true` after the squeeze fix | Removed. No test tells the two apart: 601 squeezed crowds came out the same | - |
| L1 A zombie can be held at a closed wall corner while a player stands still almost on top of it | Written down: it is free 3 ticks after they leave | - |

Bots only, still open: of 120 random Downtown spots (an immortal bot, an immortal teammate standing still, the last one or two Riot zombies at the teammate) 14 were not cleared in 2 minutes; 21 before `flankKeepS`. Looked at five: the Riot zombie's back is to a wall and the still teammate keeps it turned, or a wall stands between it and the bot closer than 6 m. Three small fixes for that were measured; none helped, one made it 30. 48 of 48 god-mode runs end (1, 2 and 4 bots, seeds 1 to 16); the second re-review found one of 74 others that doesn't (1 bot, seed 33, wave 8, see `deferred-work.md`).

### Second narrow re-review (2026-12-24, at f5cf4530, with 14.3 and 14.5's last fixes): can land

0 high, 0 medium, 2 low, both logged in `deferred-work.md` (two still survivors on each side of him; one bot run). Probed: never in or through a wall (169,920 body-ticks), always reaches a player or a building (Downtown 349 spots, 1 miss: a 1 m slot between two parked cars, as agreed; 99 random cities), rush mark for late joiners (116,040 comparisons), props pay once (288 runs), returning players (1,656), loot bags (19,200), sidewalk places (2,984). 426 tests of the touched files pass.
