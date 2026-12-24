# Story 15.2: Sleeper

Status: in-progress

**Gate open (2026-12-24):** 15.1 is on master (`ef15b950`). This story was written against Epic 14 before that: re-read every file it names first and correct it where the code moved.

## Story

As a player, I want some bodies on the ground to be alive, so that I look where I walk.

## The gap this story closes

A Sleeper hides among dead bodies, and **the game has none**: a killed zombie fades after about 1.5 s (Story 9.4, ZC-A) and the city has no bodies. A Sleeper alone on an empty street is a zombie lying down. So this story also puts still bodies in the streets, and a Sleeper is always one of them: **a body you have already walked past gets up.** Nothing ever appears on screen from nowhere.

## Acceptance criteria

From `epics.md` › Story 15.2; all numbers approved 2026-12-24.

1. **Bodies.** 12 still bodies lie in the streets from the start of **every** run, Sleepers or not, in the Sleeper's own drawings (SL-B, SL-C). They do nothing: no collision, no blocked shots or buildings, no count anywhere. **A bullet over an ordinary body and over a Sleeper looks and sounds the same** (a puff off the wet cloth), so spraying the street doesn't tell them apart; only the kill does.
2. **Sleepers.** In a wave with Sleepers, 4 of those bodies (1 or 2 players), 5 (3 players) or 6 (4 players) are Sleepers, in the same place, look and direction. They take Walkers' slots; the wave size doesn't change.
3. **The tell.** Only one hand moves: a jerk, a weaker one, then still, every 3 s, with pale rings on the rainwater, and a quiet throat rattle (SL1-E) for who is close.
4. **Waking.** A standing player within 2.5 m with no wall or car in between: it gets up in 1 s (SL2-B), then walks and hits like a Walker (10 HP).
5. **Spotted first.** Lying down it has 40 HP of its own, so stray bullets don't clear it (designer 2026-12-24: "Need more than one bullet to be killed while lying down, because player basically run while firing even if no zombie in sight"). Damage is forgotten 2 s after the last hit. Bullets fly on over it: it stops none. It can be hit along its whole length. Up on its feet it has a Walker's 10 HP.
6. **Nothing gives it away.** Aim assist, turrets, bots, arrows, eyes in the dark, status icons and other zombies treat a lying Sleeper as an ordinary body.
7. **The wave can end.** When only lying Sleepers are left and none is queued, they all get up and rush.
8. Lying Sleepers don't count toward the 6 specials alive (15.1); once up, they do.
9. Survives reconnect, mid-run join, save and resume. Its card, from 15.1: "Looks dead. Shoot bodies that twitch."

## Numbers (`zombies.json › sleeper`, `waves.json › cast`, new `bodies` block)

| What | Value |
| --- | --- |
| HP, speed, damage, interval, radius, reward | a Walker's: 10, 1.2 m/s, 10, 1 s, 0.35 m, $2 |
| Wakes within / gets up in | 2.5 m / 1 s |
| Per wave | 4 / 4 / 5 / 6 at 1 / 2 / 3 / 4 players; endless the same |
| Never picked within | 6 m of a standing player at the wave start |
| Bodies / apart / refilled only when | 12 / at least 5 m / every player is out of sight of the place |
| HP while lying | 40, forgotten 2 s after the last hit. To kill: pistol 7 bullets, SMG 10, assault rifle 4, hunting rifle 2, shotgun one full blast (8 pellets), fire axe 2, machete 4, grenade 1 |
| Hit shape while lying | a capsule 1.7 m long, 0.3 m round |
| `hearsScream` | true once it walks; a scream doesn't wake one that lies |

A Runner covers 4 m/s and a survivor 4.5 m/s: in the 1 s it takes to stand, a player who reacts is out of reach.

## Tasks

### T0 Left over from 15.1 (own small commit)

- `scenes/castCue.ts › CastCue.update`: `this.ageMs > CARD_IN_MS + CARD_HOLD_MS` becomes `>=`; test with a blocker starting in the same frame as the tap.
- A source check that `GameScene` passes the real model to `cardBlocked` (as the HudScene one in `NewZombieCard.test.ts`).
- The card's picture after a resume: see the note 15.1's builder left in this file.

### T1 Bodies: new `packages/shared/src/bodies/` (state, placement)

- State: 12 places (x, y, rotation, look) and one u16 mask "a body lies here". Places come from the map and the run's seed (`createRng(streamSeed(seed, "bodies"))`, no other stream moves), so no client needs them sent: **only the mask is synced** (one field, in the nested `cast` record of `RunState`, 61 of 63 fields used).
- A place: street or sidewalk, clear of walls, cars and **everything a later decay stage puts there** (rubble, police line, cars, fires), 2 m from spawn points, 5 m from each other, reachable on the nav grid. `objectives/placement.ts` shows how later stages are read. Runs once; must find 12 on Downtown, the Ruins and 200 random cities, or fewer without failing (log it).
- A body under a player building or a side objective can't be a Sleeper; it stays drawn under it.
- When a Sleeper gets up its place empties. At the start of each build phase, an empty place is filled again only if every player is farther than half the view plus 2 m on either axis (`VIEW_WIDTH_M`, `VIEW_HEIGHT_M`). A Sleeper killed where it lay stays as a body.

### T2 Sleeper rules: new `packages/shared/src/zombies/sleeper.ts`, modelled on `screamer.ts`

- `ZOMBIE_TYPES` += `sleeper` (append only). `ZOMBIE_STATE` += `LYING: 8`, `RISING: 9` (fit since 15.1). Add `isLyingState`, and use it everywhere below: one meaning, one function.
- Spawned at the wave start in `beginWave` (not from the queue's spawn points): seeded pick among the filled, eligible bodies; `typeSpawned`, `queued` and `remaining` stay right. Fewer eligible bodies than Sleepers: the rest go back to Walkers.
- `updateSleepers` before anyone moves (beside `updateScreamers`): wake check (`playerNear` with `shotLineClear`: share it, don't copy it), the 1 s clock on `spitTicks`, then CHASE, or RUSH when the wave rushes.
- RISING stands still and doesn't hit; it takes damage by its walking HP and its normal circle.
- Lying HP: `sleeper.lieHp`, reset by a tick counter since the last hit (`lieForgetS`). Endless `hpMult` applies to both HP values.
- The puff on bodies: the client tests its own shots' lines against the bodies it draws, for ordinary bodies and Sleepers alike; the server sends no `zombie.hit` for a lying one (it would give it away).

### T3 Everything that looks at zombies

`updateZombies` and these files read `aliveIds` or the zombie grid; each needs a decision, with a test:

| Where | A lying Sleeper |
| --- | --- |
| `zombieAi.ts` passes 1 to 4 | doesn't move, push, get pushed or bite; players and zombies walk over it |
| `aimAssist.ts`, `turret.ts`, `smartTurret.ts`, `botPolicy.ts` | never a target |
| `mine.ts`, `bearTrap.ts`, `trap.ts` | doesn't set them off |
| `firing.ts`, `melee.ts`, `flame.ts`, `explosion.ts`, `decay/fire.ts` | hit by the capsule, damage goes to its lying HP; a bullet uses no pierce on it and flies on; no push |
| `rewind.ts` | the capsule at its (unmoving) place; one that was lying in the shooter's past counts as lying |
| `carAlarm.ts`, `stampede.ts`, knockback, `screamer.ts` | ignored |
| `freeSpot.ts`, `objective.ts` push-out, building checks | ignored; if a prop or building covers it, it gets up beside it when it wakes |
| `waveDirector.ts` rush | not marked and not woken by the last-5 rush; AC 7's check runs on the same few ticks as the Spitter one |
| Client: `EyesView`, `StatusIconView`, `BloodTrailView`, `statusModel`, edge arrows | nothing drawn |

The capsule: one helper `lyingHitT` (segment against segment, with radius), used by all weapons. The grid query must be widened by half the body's length, only while a Sleeper lies (else every shot pays for it).

- **Known and accepted:** the horde stream says "lying" and the run seed is public, so a cheater could see Sleepers. Same as every other zombie today.
- The HUD's zombie count includes them, as they are part of the wave.

### T4 Art

- `docs/art/new-zombies/src/z/sleeper.ts` (looks SL-B and SL-C; SL-A was not picked) and its kit move to `render/city/sleeperArt.ts`; `lie`, `rise`, `walk`, `strike`, `death`, `body`, `bed`, drawn and relit as Epic 14's `newZombieFrames.ts` does. `bed` (water, mud, the shape of the body) stays on the road when it gets up, and fades with the wave.
- Bodies: the `body` picture, in one static layer under all characters and above blood pools and street decals. The Sleeper is drawn at the same depth and at exactly the same pixel until RISING, then moves to the zombies' depth. Test: body and `lie` frame 0 are the same picture.
- The drawings are in the picked page's style: compare game and page side by side before review. Water rings only while a player is within the view; `?fx=low` drops them.
- **Texture memory (left open by 15.1):** nine types can't all be baked. Bake the types of the run's cast only. The bodies need just 2 pictures in every run. The cast is drawn at the first build phase, so the bake is asked for then, before wave 4; solo, joining and resuming too. In endless waves (whole pool) all built types are needed: bake the rest during the vote. Measure MB before and after, with the Screamer and Riot zombie moved to the same rule.
- **The coming type first (left open by 15.1; the designer was told it is fixed here, 2026-12-24):** after a resume in the build phase just before a new type's first wave, its card stands without a picture until the bake gets there. Bake `world.cast.coming` first. Check in a browser: resume such a save, the picture shows while the card stands. Also correct the comment "from waves 4 and 6 on" in `charactersFrames.ts` (FX atlases are pinned to that file: `npm run art:fx`). Details: `deferred-work.md`, "From Story 15.1".

### T5 Sound

SL1-E on the second jerk, only for bodies within 6 m of the listener and at most one at a time, quiet by design (−14); SL2-B at the wake (−4). Files and levels: `docs/audio/new-zombies/recipes.py › PICKS`. Wire as Epic 14's sounds are.

### T6 Sync, save, bots, dev

- The body mask in the nested `cast` record; `NET_PROTOCOL_VERSION` + 1 with a row in `docs/native/protocol-log.md`. Saves are taken in calm phases, so no live Sleeper is saved: only the mask. `SAVE_SCHEMA_VERSION` + 1; older saves get all 12.
- Reconnect or join in the middle of a RISING: the client starts the animation from when it first sees the state; it ends with the state, never later.
- `?cast=sleeper@2`, `DEV_CAST`. Bots don't see lying ones and walk into them; report what 15.1's bot runs change (8 seeds, 1, 2 and 4 bots).

## Tests

- **Places:** 12 on every map and 200 random cities, at every decay stage, none in a wall, car or spawn; same seed, same places; events, twists, spawns and shops of 100 seeds unchanged.
- **Sameness:** at the tick a wave starts, nothing moves: each Sleeper has the place, rotation and look of the body it replaces, and the mask drops that bit on the same tick.
- **Waking:** 2.51 m no, 2.49 m yes; behind a wall no; a downed player no; 1 s to the tick; several at once.
- **Hits:** each weapon at the head, the feet and just past them; a lying one dies on the 7th pistol bullet and not on the 6th, and not on 6 + a 2 s pause + 6; a bullet that crosses it still hits the Walker behind; waking resets to 10 HP; rewound shots around the moment it wakes; two players' shots on one tick pay once.
- **Never given away:** a table test over every row of T3 with a lying Sleeper as the only zombie: no target, no trigger, no picture.
- **Wave end:** only Sleepers left, 1 to 6 of them: the wave ends in a bot-free run where the player stands far away, and again with none woken before; Sprint, Bounty, Fog, boss waves off.
- **Whole run:** 10 waves, 4 bots: Sleepers woke, bit and died (assert counts above zero).
- **Room:** two real clients: join mid-wave with lying, rising and walking ones; save, resume, same bodies.
- **Browser:** solo and one online room, 844 × 390 and 568 × 320, stage 1, stage 5 and blackout: stills of bodies and Sleepers side by side for the designer. Say what was not checked. FPS at `?stress=150` with 12 bodies.

## Code rules

AGENTS.md §5 and §7. Ticks, not float seconds; no allocation per tick or frame; no gameplay number in code; `addGeneratedTexture`; the game shows nothing the picked page didn't without asking with a still. Review: full three-layer `gds-code-review`.

## Notes for the merge

Touches `zombieAi.ts`, all weapon hit tests, `waveDirector.ts › beginWave` and `RunState`: don't build beside 15.3 (Looter) or any story in the wave or weapon code.

## Open for the designer

Nothing. The 40 HP while lying and the 2 s are approved ("Ok"). Known limit: a player who runs straight at one while firing non-stop can still kill it before 2.5 m with a fast gun. Settled (designer 2026-12-24, "Every run, ok"): still bodies in **every** run, with or without Sleepers; 12 bodies, 4 / 4 / 5 / 6 Sleepers, a twitch every 3 s, "any hit kills" replaced the same day by more than one bullet (AC 5).

## Dev Agent Record

(empty)
