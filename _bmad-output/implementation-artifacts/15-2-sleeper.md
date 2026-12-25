# Story 15.2: Sleeper

Status: done

**Gate open (2026-12-24):** 15.1 is on master (`ef15b950`). This story was written against Epic 14 before that: re-read every file it names first and correct it where the code moved.

## Story

As a player, I want some bodies on the ground to be alive, so that I look where I walk.

## The gap this story closes

A Sleeper hides among dead bodies, and **the game has none**: a killed zombie fades after about 1.5 s (Story 9.4, ZC-A) and the city has no bodies. A Sleeper alone on an empty street is a zombie lying down. So this story also puts still bodies in the streets, and a Sleeper is always one of them: **a body you have already walked past gets up.** Nothing ever appears on screen from nowhere.

## Acceptance criteria

From `epics.md` › Story 15.2; all numbers approved 2026-12-24.

1. **Bodies.** 12 still bodies lie in the streets from the start of **every** run, Sleepers or not, in the Sleeper's own drawings (SL-B, SL-C). They do nothing: no collision, no blocked shots or buildings, no count anywhere. **A bullet over an ordinary body and over a Sleeper looks and sounds the same** (a puff off the wet cloth), so spraying the street doesn't tell them apart; only the kill does. No body lies within 6 m of where a player starts (designer 2026-12-24, "A").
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
| No body within | 6 m of each player's start point, from the body's middle (`bodies.startClearM`; designer 2026-12-24, "A") |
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

- State: 12 places (x, y, rotation, look) and one u16 mask "a body lies here". Places come from the map and the run's seed (`createRng(streamSeed(seed, "bodies"))`, no other stream moves), so no client needs them sent: **only the mask is synced**, and beside it `cast.types`, which types are in the run (a phone bakes only those; both in the nested `cast` record of `RunState`; corrected: 62 of 63 fields are used since 15.1).
- A place: anywhere open on the walkable map (corrected: not only street or sidewalk; a yard or a parking lot has bodies too), clear of walls, cars and **everything a later decay stage puts there** (rubble, police line, cars, fires), 2 m from spawn points, 5 m from each other, reachable on the nav grid. `objectives/placement.ts` shows how later stages are read. Runs once; must find 12 on Downtown, the Ruins and 200 random cities, or fewer without failing (the server writes `bodies_short` in its log).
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

The capsule: one helper `lyingHitT` (segment against segment, with radius), used by all weapons. Corrected: lying ones are not in the zombie grid at all, so no query is widened; the pool keeps a short list of them (`lyingIds`, 6 at most) that each weapon goes through.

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

Nothing. The 40 HP while lying and the 2 s are approved ("Ok"). Known limit: a player who runs straight at one while firing non-stop can still kill it before 2.5 m with a fast gun. Settled (designer 2026-12-24, "Every run, ok"): still bodies in **every** run, with or without Sleepers; 12 bodies, 4 / 4 / 5 / 6 Sleepers, a twitch every 3 s, "any hit kills" replaced the same day by more than one bullet (AC 5). Settled after the build (designer 2026-12-24, "A"): no still body within 6 m of where players start; still 12 bodies, 5 m apart. All 12 fit on Downtown (200 seeds), the Ruins and 200 random cities.

## Dev Agent Record

### Notes

- **T0** (`7a88833`): the card's `>=`, the `GameScene` source check, the outdated comment.
- **T1** (`18fce17`): `bodies/` (state, placement). `RunState` had 62 fields, not 61. Protocol 9 → 10, save version 6 → 7.
- **T2, T3** (`cead549`): `zombies/sleeper.ts`. The wake check is Epic 14's own, moved to `playerNear.ts` and shared.
- **T4:** page and game are the same to the pixel, every picture of both looks (`sleeperArt.raster.test.ts`). A lying Sleeper and a body are **one** picture object (`BodiesView`); `ZombieView` takes over when it gets up, from the same pixel.
- **T5:** both sounds from `recipes.py › PICKS`. Levels: about 3 dB lower than the page's relation to the other sounds, so the wake-up is as loud as the Screamer's scream and not louder (the review measured it up to 4 dB quieter; corrected, see below).
- **T6:** sync, save, dev switches, bots. No new net event kinds (160 to 164 stay free).

### Changed against the plan

- **What is sent is not the sim's mask.** The sim's mask drops a place on the tick a Sleeper lies down, as planned; sent as it is, that would show a client which bodies are Sleepers. `bodiesSeen` (mask plus lying ones) goes out, and changes only when one gets up.
- **Resumed run's card.** Baking the coming type first was not enough: the picture came 5.2 s into a 6 s card (this container). Now the card's own look goes first, and until its walk is baked the zombie stands still in the window: 0.1 s. This also covers the Screamer and the Riot zombie.
- **The two bodies are drawn plain at once**, then relit by the bake; otherwise the streets were empty for the first seconds.
- **Memory:** the pool holds three types today, so a run has all three. The rule starts to save when 15.3 adds a fourth.

### Tests changed, and why

- `carCorner` digest: the balance version string and the ninth type are the only cause.
- `objective*.test.ts`, `behemoth.test.ts`: these start a wave and hold its spawns; Sleepers lie down at the start anyway, got up and attacked. With no cast all 12 failures pass again.
- `spitBandwidth.test.ts`: its seed now draws a Sleeper. With master's cast the numbers are master's exactly (43 spits, 106.5 B/s).
- `syncState.test.ts` (2): the bodies' mask is sent once, on the first tick, which those tests took as idle. `difficulty.test.ts`: the wave's Sleepers are alive, not queued.

- `replay.test.ts` seed 68 → 84: with the old cast seed 68 still rerolls 3 times, with the Sleeper not at all; 84 meets every condition listed above the constant.
- `tenWaveSim.test.ts` counts spawned zombies as picks of a spawn point; a Sleeper lies in a body's place and picks none, so it is left out.

### Measured

| | Before (`696e5223`) | After |
| --- | --- | --- |
| Characters, cast Screamer + Riot: textures / kept copies | 35.3 / 15.1 MB | 35.7 / 15.4 MB |
| The same with the Sleeper too | | 41.6 / 20.2 MB |
| Cast Riot only | | 33.5 / 13.9 MB |
| `?stress=150`, software drawing, 12 bodies in the map | 38.7 to 40.0 FPS, 2.8 to 2.9 ms script | 34.5 to 37.9 FPS, 2.8 to 3.4 ms script |

With the bodies hidden the new build gave 38.6 and 39.9 FPS: they cost about 1 to 2 FPS here, where the processor draws every pixel.

Again after the review (bodies out of view not drawn; same page, both builds in turn on a quieter machine): before 44.7 and 44.6 FPS, 2.2 to 2.3 ms script; after 41.8 and 42.3 FPS, 2.2 to 2.4 ms script. Texture memory was not measured again: no picture changed.

Bots, seeds 1 to 8, not retuned (8 runs a size is a small sample):

| Bots | Waves cleared | Downs per run | Lost per run | Extracted |
| --- | --- | --- | --- | --- |
| 1 | 4.5 → 5.1 | 1.0 → 1.0 | 0.0 → 0.0 | 0 → 0 |
| 2 | 7.0 → 8.0 | 3.6 → 3.0 | 0.1 → 0.3 | 0 → 0 |
| 4 | 9.1 → 9.3 | 9.0 → 10.8 | 0.9 → 0.8 | 1 → 2 |

(Measured before the 6 m rule and the review's fixes; not run again.)

A bit easier for bots: a Sleeper takes a Walker's slot, or comes in wave 4 instead of the Screamer. **Bots say little about the Sleeper itself:** they hold one place, so nearly all Sleepers got up as the wave's last ones, and none bit a bot in 9 runs. In `sleeperRunSim.test.ts` one bot therefore walks up to one each wave.

### Checks

- Browser (Chromium, phone emulation), 844 x 390 and 568 x 320, solo: stage 1, stage 5, blackout, twitch, a real shot over a body and over a Sleeper, getting up, the print, the card. Online: two players and a late joiner (same 12 places, same cast), a run saved and resumed (same places, picture on the card). Stills: `docs/art/15-2-sleeper/`.
- **Not checked:** a real phone or GPU; the sounds by ear in the game; in a browser: an app switch, a wake-up seen online, endless and the vote's bake (unit tests only), the other cities.

## Senior Developer Review (AI)

Review of 2026-12-24 by a fresh agent, on `0315753d`: 0 high, 2 medium, the rest low. All behaviour fixes are in `7b88d20`; `04fda21` (no body within 6 m of the players' start) is the designer's "A", not a finding; `29fc7d5` is tests only. Every behaviour fix and every guard of M2 was taken out in turn: a test failed each time (not done for the log line of 14).

| # | Finding | Done |
| --- | --- | --- |
| M1 | A Sleeper killed just as it wakes vanishes, body and all (online) | It remembers its place (`liePlace`), so a kill on its lying HP always puts the body back there, also when it got up beside it. On a screen that still showed it lying the body stays; on one that showed it getting up it falls as usual, and the body is not put back while that place is in view |
| M2 | Eight guards had no test | One test each, with a Walker it does count (for `covered()`: the same place with nothing on it); a real Spitter stand-off; a Walker on the mine and traps; who comes back and who joins while one gets up, read from their own horde records (states 8 and 9) |
| 1 | The last-5 rush counted lying ones | It counts the others only |
| 2 | Events and fixed spawns can come up to 4 to 6 spawns early | **Fixed 2026-12-25** (designer's 4 B: they don't count, `waves/arrivals.ts`) |
| 3 | A teammate's lying kill out of my stream shed blood; `lies` stayed 1 | Counts as lying when a body lies at that very place; the mark goes with the kill |
| 4 | A riser moved aside was drawn twice; with no free spot the body vanished | Its place is known by who lay there; with no free spot it is removed while it still lies, so its body stays. **Left:** a phone that never saw it lying (it joined in that second) can still show both for up to 0.5 s |
| 5 | Seed 0 online: no bodies | 0 counts as a seed once a body is on the wire |
| 6 | 12 to 37 ms once per run (the places) | **Known, left** |
| 7 | A refill could put a body half under a wall | The first placement's 1 m rule |
| 8 | One bullet hitting twice on the waking tick | Real. A bullet remembers the lying ones it flew over (room for 8 more ids, so its pierce memory is not used up) |
| 9 | Facing at 240 Hz | Real. It turns after 2 cm from where it stood up, at any frame rate |
| 10 | The riser's eyes in a blackout | Real: they sat in the middle of its body. It has none until it stands (1 s) |
| 11 | Explosions check the line of sight only to the nearest point of a lying body, unlike melee and flame | **Known, left** |
| 12 | `forgetCast` leaves the worker's bake jobs running (wasted work only) | **Known, left** |
| 13 | Weapon tests | Every gun at head, feet and just past; both blades at the end of their reach; the pause with a real pistol; getting up it is really shot |
| 14, 15 | Log, texts, comment, still | `bodies_short` in the server's log; texts above corrected; the `capPass` comment is back at its function; still `352-body` |
| 16 | Cost of the bodies | Not drawn beyond the camera's view plus 2 m. **Not done:** trimming the lying picture. Tried: a quarter less area, no gain beyond the noise (39.7 to 44.7 FPS with, 41.1 to 42.3 without) |
| Sound | The wake-up was up to 4 dB quieter than the scream | Both now measure −5.05 LUFS (clip plus gain; the louder of the two screams −4.75); how, see R3 |

Re-review of the same day, on `306260c2`: the two mediums and all guards confirmed, 3 new lows, fixed in one commit, each fix taken out in turn with a failing test.

| # | Finding | Done |
| --- | --- | --- |
| R1 | A body hidden because I saw its Sleeper rise appeared before my eyes when the wave ended | Hidden until its place was out of view, wave or not. Known, very rare: a player who never looks away while a next wave's Sleeper lies there sees it only when it gets up |
| R2 | The culling used the camera's last frame: bodies missing for one frame after a camera jump | It gets this frame's view, after the camera is placed |
| R3 | At gain 4.24 the wake-up peaked at 0.98 of full scale | The game's copy of the clip has its short peaks held down by 7 dB (a tenth of its length is touched; `clips.py › E15_TAME`; the page's clip stays as picked), gain 2.33: the same −5.05 LUFS, peak 1.7 dB above the scream's, about half of full scale. Not checked by ear |

### File List

- `_bmad-output/implementation-artifacts/15-2-sleeper.md` (new)
- `apps/client/src/audio/animationSoundHooks.test.ts`
- `apps/client/src/audio/animationSoundHooks.ts`
- `apps/client/src/audio/clips/clips.json`
- `apps/client/src/audio/clips/z_sleeper_rise.mp3` (new)
- `apps/client/src/audio/clips/z_sleeper_twitch.mp3` (new)
- `apps/client/src/audio/epic14Sounds.ts`
- `apps/client/src/audio/placeholderSfx.ts`
- `apps/client/src/audio/recordedSfx.test.ts`
- `apps/client/src/audio/recordedSfx.ts`
- `apps/client/src/feedback/catalog.ts`
- `apps/client/src/net/cosmeticProjectiles.ts`
- `apps/client/src/net/fakeRoom.ts`
- `apps/client/src/net/mirrorEvent.ts`
- `apps/client/src/net/mirrorTwist.test.ts`
- `apps/client/src/render/BodiesView.ts` (new)
- `apps/client/src/render/BossView.ts`
- `apps/client/src/render/FxView.ts`
- `apps/client/src/render/ProjectileView.ts`
- `apps/client/src/render/TurretView.test.ts`
- `apps/client/src/render/TurretView.ts`
- `apps/client/src/render/ZombieView.ts`
- `apps/client/src/render/charAnim.ts`
- `apps/client/src/render/city/bodyKit.ts` (new)
- `apps/client/src/render/city/charactersAtlas.ts`
- `apps/client/src/render/city/charactersBake.raster.test.ts`
- `apps/client/src/render/city/charactersBakeWorker.ts`
- `apps/client/src/render/city/charactersFrames.ts`
- `apps/client/src/render/city/newZombieFrames.ts`
- `apps/client/src/render/city/newZombieKit.ts`
- `apps/client/src/render/city/sleeperArt.raster.test.ts` (new)
- `apps/client/src/render/city/sleeperArt.ts` (new)
- `apps/client/src/render/city/spriteArt.ts`
- `apps/client/src/render/city/spriteAtlas.ts`
- `apps/client/src/render/city/streetProps.json`
- `apps/client/src/render/city/zombieAnimArt.raster.test.ts`
- `apps/client/src/render/city/zombieAnimArt.ts`
- `apps/client/src/render/city/zombieAnimFrames.ts`
- `apps/client/src/render/darkness/EyesView.ts`
- `apps/client/src/render/darkness/fakeScene.testkit.ts`
- `apps/client/src/render/fx/atlas/fire.json`
- `apps/client/src/render/fx/atlas/matter.json`
- `apps/client/src/render/fx/atlas/molotov.json`
- `apps/client/src/render/gunfireViews.test.ts`
- `apps/client/src/render/meleeFx.ts`
- `apps/client/src/render/newZombiePlan.ts`
- `apps/client/src/render/newZombiePoses.ts`
- `apps/client/src/render/sleeperViews.test.ts` (new)
- `apps/client/src/render/statusModel.ts`
- `apps/client/src/render/zombieAnimPlan.ts`
- `apps/client/src/render/zombieDeath.test.ts`
- `apps/client/src/render/zombieGore.test.ts`
- `apps/client/src/scenes/GameScene.ts`
- `apps/client/src/scenes/NewZombieCard.test.ts`
- `apps/client/src/scenes/NewZombieCard.ts`
- `apps/client/src/scenes/castCue.test.ts`
- `apps/client/src/scenes/castCue.ts`
- `apps/server/src/net/hordeEncoder.ts`
- `apps/server/src/rooms/RunRoom.cast.test.ts`
- `apps/server/src/rooms/RunRoom.ts`
- `apps/server/src/rooms/schema/RunState.ts`
- `apps/server/src/rooms/schema/syncState.test.ts`
- `apps/server/src/rooms/schema/syncState.ts`
- `apps/server/src/run/spitBandwidth.test.ts`
- `docs/art/15-2-sleeper/README.md`, `docs/art/15-2-sleeper/readability/350` to `359` (new)
- `docs/art/15-2-sleeper/game/measure.mjs` (new)
- `docs/art/15-2-sleeper/game/shoot-online.mjs` (new)
- `docs/art/15-2-sleeper/game/shoot-solo.mjs` (new)
- `docs/audio/audio-spec.md`
- `docs/ideas/new-zombies/bestiary.md`, `_bmad-output/implementation-artifacts/deferred-work.md`, `sprint-status.yaml`
- `docs/native/protocol-log.md`
- `packages/shared/src/bodies/bodies.test.ts` (new)
- `packages/shared/src/bodies/bodies.ts` (new)
- `packages/shared/src/bodies/placement.ts` (new)
- `packages/shared/src/boss/behemoth.test.ts`
- `packages/shared/src/boss/bossDamage.ts`
- `packages/shared/src/bots/botPolicy.ts`
- `packages/shared/src/buildings/bearTrap.ts`
- `packages/shared/src/buildings/buildings.ts`
- `packages/shared/src/buildings/collision.ts`
- `packages/shared/src/buildings/mine.ts`
- `packages/shared/src/buildings/smartTurretRunSim.test.ts`
- `packages/shared/src/buildings/trap.ts`
- `packages/shared/src/buildings/turretGolden.test.ts`
- `packages/shared/src/combat/consumables.ts`
- `packages/shared/src/combat/explosion.ts`
- `packages/shared/src/combat/firing.ts`
- `packages/shared/src/combat/flame.ts`
- `packages/shared/src/combat/heavyMelee.test.ts`
- `packages/shared/src/combat/melee.ts`
- `packages/shared/src/combat/projectilePool.test.ts`
- `packages/shared/src/combat/projectilePool.ts`
- `packages/shared/src/combat/rewind.ts`
- `packages/shared/src/config/balance.test.ts`
- `packages/shared/src/config/balance/waves.json`
- `packages/shared/src/config/balance/zombies.json`
- `packages/shared/src/config/balanceSchema.ts`
- `packages/shared/src/core/world.ts`
- `packages/shared/src/core/worldSnapshot.ts`
- `packages/shared/src/decay/decaySystem.ts`
- `packages/shared/src/decay/fire.ts`
- `packages/shared/src/economy/tenWaveSim.test.ts`
- `packages/shared/src/events/carAlarm.test.ts`
- `packages/shared/src/events/carAlarm.ts`
- `packages/shared/src/index.ts`
- `packages/shared/src/meta/difficulty.test.ts`
- `packages/shared/src/net/messages.ts`
- `packages/shared/src/net/stateView.ts`
- `packages/shared/src/objectives/objective.ts`
- `packages/shared/src/objectives/testObjectives.ts`
- `packages/shared/src/player/freeSpot.ts`
- `packages/shared/src/player/slow.test.ts`
- `packages/shared/src/player/spawn.ts`
- `packages/shared/src/replay/replay.test.ts`
- `packages/shared/src/run/runStateMachine.ts`
- `packages/shared/src/save/migrations.test.ts`
- `packages/shared/src/save/migrations.ts`
- `packages/shared/src/save/restore.ts`
- `packages/shared/src/save/runSave.coverage.test.ts`
- `packages/shared/src/save/runSave.ts`
- `packages/shared/src/waves/cast.test.ts`
- `packages/shared/src/waves/cast.ts`
- `packages/shared/src/waves/waveDirector.test.ts`
- `packages/shared/src/waves/waveDirector.ts`
- `packages/shared/src/zombies/carCorner.test.ts`
- `packages/shared/src/zombies/playerNear.ts` (new)
- `packages/shared/src/zombies/screamer.test.ts`
- `packages/shared/src/zombies/screamer.ts`
- `packages/shared/src/zombies/sleeper.test.ts` (new)
- `packages/shared/src/zombies/sleeper.testkit.ts` (new)
- `packages/shared/src/zombies/sleeper.ts` (new)
- `packages/shared/src/zombies/sleeperGuards.test.ts` (new)
- `packages/shared/src/zombies/sleeperRunSim.test.ts` (new)
- `packages/shared/src/zombies/sleeperWaking.test.ts` (new)
- `packages/shared/src/zombies/spit.ts`
- `packages/shared/src/zombies/zombieAi.ts`
- `packages/shared/src/zombies/zombiePool.ts`
- `packages/shared/src/zombies/zombieTypes.ts`
- `tools/audio/clips.py`
- `tools/checks/epic14SoundWiring.test.ts`
- `tools/checks/hordeRecordWidth.test.ts`

### Change Log

- 2026-12-24: built, ready for review.
- 2026-12-24: no body within 6 m of a player's start (`bodies.startClearM`), sheet 358 retaken. `carCorner` digest re-pinned: only `balance.version` changed (checked).
- 2026-12-24: review findings fixed (`7b88d20` behaviour, `29fc7d5` tests), texts corrected, still `352-body`.
- 2026-12-24: re-review's R1 to R3 fixed.

### Re-review, round 1 and landing (2026-12-24)

No high or medium; three lows (R1 body popping in at the wave's end, R2 one frame without bodies at a camera jump, R3 the wake-up sound's peak) fixed in `426456ed`, that diff read by the main session (AGENTS §3 cap). Merged as PR #88 (`31dae260`), CI green.

Known, left: heavy-fight frame rate 44.6 to 41.8-42.3 in software drawing (limit is 2; to measure on a real phone); a place where a Sleeper got up in view and that never leaves the view can hide the next Sleeper there until it gets up; the zombie counter at the last-5 rush hints how many still lie.
