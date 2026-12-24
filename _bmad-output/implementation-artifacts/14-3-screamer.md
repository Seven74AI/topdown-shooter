# Story 14.3: Screamer

Status: in-progress

## Story

As a player, I want a zombie I must kill first, so that the team has to call targets.

## Acceptance criteria

From `epics.md` › Story 14.3 (agreed by the designer):

1. 40 HP, from wave 4, at most 2 alive.
2. Near enough to players it stops for 1.5 s (warning), then screams: zombies within 15 m move at Runner speed for 5 s.
3. Killing it during the warning cancels the scream.
4. Its look and sound are the designer's picks (not in this build).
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
| A share that rounds to none | one of that type all the same |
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
- Client: PLACEHOLDER only, a Walker with a pale purple tint (`apps/client/src/render/artTypes.ts`).

## Open

- Designer: the proposed numbers, the look, the sounds (warning, scream).
- Art: the drawing, a clear warning, a mark on sped-up zombies (nothing shows it yet), then delete the placeholder.
- Not checked: a real browser, a phone, how it feels to play.

## Dev Agent Record

### How much harder waves 4 to 8 get (2026-12-24)

`npx tsx tools/sims/newZombies.ts --seeds 1-16` (about a minute): whole-run bots, 16 seeds per team, Normal, no god mode. Before = `85e3d051`. Bots never dodge and rarely call targets, so this shows the direction, not what people will feel.

| Players | Waves cleared, before | Screamers only | Riot zombies only | Both |
| --- | --- | --- | --- | --- |
| 2 | 8.6 | 6.0 | 7.9 | 5.4 |
| 4 | 9.1 | 8.0 | 9.2 | 8.0 |

Per wave, before → after (averages over the runs that reached the wave):

| Players | Wave | Runs that reached it | Runs lost in it | Length (s) | Downs | Damage taken |
| --- | --- | --- | --- | --- | --- | --- |
| 2 | 4 | 16 → 16 | 1 → 4 | 35 → 32 | 0.3 → 0.7 | 74 → 111 |
| 2 | 5 | 15 → 12 | 0 → 1 | 36 → 33 | 0.0 → 0.3 | 33 → 66 |
| 2 | 6 | 15 → 11 | 0 → 4 | 39 → 40 | 0.1 → 0.8 | 31 → 142 |
| 2 | 7 | 15 → 7 | 0 → 1 | 40 → 49 | 0.1 → 0.6 | 35 → 178 |
| 2 | 8 | 15 → 6 | 0 → 3 | 44 → 39 | 0.1 → 1.3 | 58 → 194 |
| 4 | 4 | 16 → 16 | 0 → 3 | 43 → 37 | 0.6 → 2.1 | 127 → 248 |
| 4 | 5 | 16 → 13 | 0 → 0 | 43 → 43 | 0.1 → 0.1 | 18 → 76 |
| 4 | 6 | 16 → 13 | 0 → 0 | 51 → 59 | 0.1 → 0.3 | 16 → 164 |
| 4 | 7 | 16 → 13 | 0 → 0 | 54 → 65 | 0.0 → 0.5 | 34 → 171 |
| 4 | 8 | 16 → 13 | 0 → 0 | 60 → 72 | 0.0 → 0.5 | 24 → 224 |

- Control: this code with `--without screamer,riot` gives the "before" numbers in waves 1 to 9, so the changes to the bots don't blur the comparison.
- The step is wave 4, and it is the Screamer: 7 of 32 runs end there (before: 1). For two bots the Screamer costs far more waves than the Riot zombie does.
- Bots let most screams through (4 players, wave 6: 5.1 warnings, 3.6 screams). If the playtest feels the same, first tries: 1 alive for small teams, or a shorter boost.

### Tests

- **Bug found by the slow tests and fixed (`zombieAi.ts`, pass 4):** a crowd at scream speed, squeezed between a player and a barricade, could be shoved 1.1 m in one tick, past the barricade's end and through its corner (`knockback.fuzz.test.ts` layout 16). Only the scream does it: from the recorded crowd, 338 bodies went through in 1,400 crowds with it, none without. A zombie whose way there goes through a wall now stays where it was, like a stuck body (not when it starts partly inside a wall: it must get out). 80 fuzz layouts pass (2 failed before). Test: `screamSqueeze.test.ts` (fails without the fix). The bot table came out the same after it.
- The asset feedback page put the two new zombies under "Other art": they now have their names there (`feedback/catalog.ts`).
- Re-pinned: `carCorner.test.ts` digest 1922521737 → 4267842997 → 970627947. Only the balance version string (and first the two extra places in the per-type counts) changed; checked by putting the old string back.
- Test results: see `14-4-riot-zombie.md`.
