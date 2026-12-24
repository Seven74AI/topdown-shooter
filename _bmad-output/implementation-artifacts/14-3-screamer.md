# Story 14.3: Screamer

Status: in-progress

## Story

As a player, I want a zombie I must kill first, so that the team has to call targets.

## Acceptance criteria

From `epics.md` › Story 14.3 (agreed by the designer):

1. 40 HP, from wave 4, at most 2 alive.
2. Near enough to players it stops for 1.5 s (warning), then screams: zombies within 15 m move at Runner speed for 5 s.
3. Killing it during the warning cancels the scream.
4. Its look and sound are the designer's picks (looks built: see Art; sounds picked 2026-12-24 and wired: `docs/audio/audio-spec.md` › Epic 14).
5. Zombie stats and the 150-alive cap never change with difficulty; wave sizes stay the same.

## Numbers agreed (designer, 2026-12-24)

With the acceptance criteria. All in `config/balance/zombies.json › types.screamer`.

| What | Value |
| --- | --- |
| Walk speed | 1.5 m/s |
| Stops to scream when a player is within | 10 m |
| Scream lasts, then stands | 0.8 s, then 0.4 s (the horde speeds up at the end of the warning) |
| Scream to scream | at least 12 s |
| Claw | 8 damage, at most every 1 s, never while it warns or screams |

## Numbers proposed (not agreed yet)

| What | Value |
| --- | --- |
| Reward | $8 |
| Body radius | 0.35 m |
| A car or wall between it and the player | it doesn't stop to scream (a barricade doesn't count) |
| Share of the mix (`waves.json`), out of the Walkers' share | 2 % in waves 4 and 5, 3 % from wave 6 |
| Sped up | Walker, Crawler, Spitter (`hearsScream`) |
| Not sped up | Runner, Brute, Bloater, Screamer, Riot zombie, stampede Runners, Behemoth |
| A sped-up zombie in a slowing trap | slowed by the same percent |
| Two screams | the longer time left counts, the speed doesn't add up |

Screamers per wave for 1 / 2 / 4 players: W4 1/1/3, W5 1/2/4, W6 2/4/7, W7 2/5/8, W8 3/5/9, W9 3/6/10, W10 4/7/12.

## How it is built

- Rules: `packages/shared/src/zombies/screamer.ts` (a clock in ticks per zombie, no randomness, so no new random stream). States: WINDUP = warning, new SCREAM (7) = scream and the moment after it. `boostTicks` in the pool = sped up.
- `maxAlive` per type: the wave director holds a capped type back and spawns the others; the wave keeps its size. While capped zombies are held back, the "last zombies rush" waits for them.
- Online: state and "sped up" travel in the horde record without a byte more (bit 3 of the type nibble). Types 0 to 7 are now all used: a ninth zombie type needs a wider record. Events `screamer.warned` (140) and `screamer.screamed` (141).
- How far it is: while it warns or screams, the record's heading byte is the ticks since that began (exact in every frame), so a player who joins or comes back in the middle has it at once. Client and solo read it with `screamElapsedTicks(world, id)` (−1: neither; the state says which). The view turns the Screamer to the nearest standing player then, as it does for a Spitter, so no heading is needed.
- Protocol 8 and save version 5 extended, not bumped again. The per-type wave counts of an older save are padded in migration step 4. Saves are only made between waves, so none is ever made in the middle of a warning.
- Bots shoot a warning Screamer first when it is in range.

## Art (built; shared with Story 14.4)

Looks SC-A (the mourner) and SC-C (the steward), both in the game, picked by the zombie's id and kept for its life. Spec: `docs/art/14-3/src/plan.ts` (approved action plan). Stills of the real game: `docs/art/14-3/game/`, made by `docs/art/14-3/game.mts`.

- Code: drawings `render/city/{screamerArt,riotArt,newZombieKit,newZombieFrames}.ts`; times `render/newZombiePlan.ts`; what each zombie is doing `render/newZombiePoses.ts`; ring, wave and shield sparks `render/NewZombieFxView.ts`.
- The warning and the scream follow `screamElapsedTicks` (at most one tick ahead), so a phone that joins in the middle shows the middle. Killed in the warning, the ring is gone in 0.1 s.
- Sped-up zombies have no mark, as in the plan: they run, and their legs keep up because steps follow the distance moved.
- Any weapon: the same whole-body fall. Fire chars it, with smoke; axe, Chainsaw, Shotgun and blasts add heavier blood. No severed parts.
- Blackout: during the warning and the scream the glowing eyes sit in the sockets of the thrown-back face (`EyesView`; they were at the corners of the mouth).
- Differences from the plan page: pictures are 34 px per body radius as for every zombie (the page shows 84), so STAFF and POLICE can't be read; the moving gloss and the night tint make colours a little paler; two frames are slightly bigger than planned because a hand and a baton tip were cut (`heap` 1.8, `pull` and `kneel` 1.6 radii).
- Bake and memory: headless Chromium on a 4-core box, dev server, two runs each taken in turn at load 1.4 to 1.9. Before (85e3d051) → after: whole bake 16.0 and 17.1 s → 17.7 and 18.6 s; what wave 1 needs 8.1 and 8.7 s → 8.5 and 8.8 s; pictures 284 → 352, all baked in the worker; sheets 70 → 78, 31.0 → 35.3 MB of texture (the two new types: 4.3 MB); kept copies 12.1 → 15.1 MB. The budget tests pass.
- Checks (2026-12-24): `gate:fast` green (6278 passed, 62 skipped), the 6 slow test files related to the client changes green (46 tests). Every still was read against the plan's picture; also 100 zombies, the wave 9 blackout with late decay, fog, low effects and decay stages 2 to 5.

## Open

- Designer: the proposed numbers, the sounds (warning, scream). Until then its hit uses the Walker's sounds and the warning is silent.
- In the fog twist (7 m) a Screamer 7 to 10 m away warns and screams unseen: a rules question.
- Not checked: a phone, a real online game in a browser (joining in a warning is covered by a unit test), frame rate, how it feels to play.

## Dev Agent Record

Whole-run bots, seeds 1 to 8, no god mode (bots never dodge and rarely call targets: weak evidence). Average waves cleared:

| Players | Before | Screamers only | Riot zombies only | Both |
| --- | --- | --- | --- | --- |
| 2 | 9.0 | 6.4 | 8.0 | 5.4 |
| 4 | 9.0 | 8.2 | 8.6 | 7.8 |

"Before" is this code with the new types' share given back to the Walkers. Two bots lose three of eight runs in wave 4 or 5 to Screamers. If the playtest feels the same, first tries: 1 alive for small teams, or a shorter boost.

Re-pinned: `carCorner.test.ts` digest 1922521737 → 4267842997. Only the balance version string and the two extra places in the per-type counts changed; with the old string and 6 places the old value comes back.
