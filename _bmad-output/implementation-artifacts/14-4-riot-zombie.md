# Story 14.4: Riot zombie

Status: in-progress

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

Riot zombies per wave for 1 / 2 / 4 players: W6 2/4/7, W7 3/6/11, W8 4/7/12, W9 5/8/14, W10 5/9/16.

## How it is built

- Rules: `packages/shared/src/zombies/shield.ts`; the check is one line in `combat/firing.ts`. The bullet's direction counts, not where the shooter stands. The shove is the Brute's swing with other numbers.
- The shield (`facing` in the pool) turns toward what it walks at, at most `turnDegPerS`. Lag compensation rewinds it with the position, so what a player saw is what counts.
- Online: the horde record's heading is the shield's direction; event `zombie.shot_blocked` (142: place, direction, weapon, shooter or turret), sent only to players who can see it.
- Bots don't shoot at a shield held toward them; they circle it at 1.4 m (`bots.json › flank…`) and take the other way round when a wall blocks them.

## Art (built)

Looks RZ-A (riot police) and RZ-C (car door). Code, stills, bake and memory: `14-3-screamer.md` › Art.

- The body always points where the rules hold the shield (`facing`), also during the pull back. The shove follows the windup state: the blow plays when the rules let go.
- A blocked bullet: he ducks behind the shield and it sparks where the bullet met it. Never the hit flash, never the flinch; checked with real Pistol shots (150 HP before and after).
- A wound: the short twist, with the usual flash and blood.
- Death: knees, the shield tips over, he lies on it, with the Brute's dust. A burnt one falls the same way, charred, without dust.
- **Drawn at a 0.42 m body radius, as approved; the rules use 0.35 m.** The shield's edges and shoulders are up to 7 cm wider than what bullets and walls meet.

## Flanking, measured (test `shield.test.ts`)

| Who | Hits | Blocked |
| --- | --- | --- |
| 1 player circling at 1.2 to 1.8 m, 8 s | 11 to 13 | 9 to 11 |
| 1 player circling at 2 m | 10 | 12 |
| 1 player circling at 2.5 m or more | 0 | all 22 |
| 2 players standing 90° apart | 16 | 16 |
| 1 bot with a Pistol, only firing at the open side | dead in 11 s, 25 hits | 0 |

So alone it works only close, about 2 m or nearer.

## Open

- Designer: the proposed numbers, the sounds (block, shove, steps). Until then the shove and the fall use the Brute's; a block is silent.
- With god mode on, an immortal bot can be pinned between two Riot zombies in a narrow place and the wave never ends (2 of 8 god-mode runs); without god mode no run got stuck.
- Not checked: a phone, a real online game in a browser, frame rate, how it feels to play.

## Dev Agent Record

Bot runs and the re-pinned digest: see `14-3-screamer.md`.
