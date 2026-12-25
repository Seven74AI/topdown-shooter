---
baseline_commit: 70977696648cfb0723ff3f0ccdafb8a029d62a74
---

# Story 15.8: The Chained

Status: done

**Gate: 15.7 Grabber is on master.** Read `epic-15-brief.md` first: it holds what every story of the epic does (type, wire, art bake, sounds, dev switch, standard tests, review). Two pull requests: **A** the rope pair, **B** the owner and the dog.

## Story

As a team, I want two zombies to kill together, so that we have to count down out loud.

## Acceptance criteria

1. Two bodies, 40 HP each, 1.8 m/s, tied by 4 m of line. One pair alive. They hit for 10 like a Walker.
2. **Spread:** they pass on both sides of the nearest player until the line is tight (3.6 m or more apart).
3. **Sweep:** a tight line that moves over a standing player knocks them 1 m the way the line moves, with no damage, at most once every 1.5 s per player.
4. The line does nothing when it hangs loose or when a wall or car lies between the two. Barricades don't stop it.
5. **Berserk:** when one dies, the other rears up for 0.7 s, then runs at 4 m/s and hits for 15, dragging the line. Killed within those 0.7 s: no berserk.
6. Each pair is at random two people on a rope or an owner with a dog on a leash (from part B on).
7. The wave can always end.

## Rules in detail

- **Two zombies in the pool**, spawned together at one spawn point or not at all (two free slots, both within the caps). They count as 2 in the wave, in the cap of 6 and in "Zombies N". Types: `chained` (people and the owner), `chained_dog`.
- The link: `partner` per slot with its generation. It ends with a death; a slot used again never inherits it.
- **Line = straight from body to body.** Hit = the player's circle touches it while it is tight and the touching point moved at least 0.02 m this tick across the line. Direction: that movement. Check the area swept since the last tick, not only the new line (a 4 m/s swing would jump over a player). Then `knockPlayerDir` (same fields on the wire as a Brute's knock, so the phone slides it as today). Never into fire, never through walls: that code sees to it.
- **Walking:** each aims at a point 2 m left or right of the player across the pair's way, then on past them; 3 s later they turn and come back. Contact: normal hits.
- **Never more than 4 m apart:** the one in front waits; a push that would stretch it further is cut. Held in a bear trap, one anchors the other.
- **Round corners:** when a wall or car cuts the line, both follow the normal field and the one farther from the player walks to its partner until the line is free. After 3 s cut they walk in single file. No random city may leave a pair stuck (200 cities).
- Berserk: straight to the nearest player by the normal field at 4 m/s; the line is a picture only.
- Doors, objectives, buildings: the line never pushes or blocks anything but players. Zombies aren't touched.

| Where | Chained |
| --- | --- |
| Last-5 rush | rush means: no more spreading, both walk straight at the players, the line still sweeps |
| Scream | `hearsScream` false (two bodies at different speeds tear the pair apart) |
| Car alarm, stampede | both or none |
| Smart turret | nearest rule; the berserk one first |
| Bots | shoot the one with more HP; report how often both die within 0.7 s |

## Wire

One pair at a time, so the nested `cast` record holds `pairA`, `pairB` (slot + 1, u16; 0 none) and `pairKind`. The phone draws the line between the two bodies as it shows them (interpolated), so line and hands agree. A view reaches 4 m past the screen, so a body off screen is still known; if it isn't, draw no line. State `BERSERK_WINDUP`, `BERSERK`.

## Art and sound

RP-A, RP-B, RP-C and DG-A, DG-B, DG-C: bodies from the bake, the line drawn live from `rope-kit.ts` (one mesh per pair, no texture per frame): loose on the road, lifting with its shadow when tight, bending at the hit, dragging behind the berserk one. The tight line must be readable at game size: check at 568 × 320 and in a blackout; the page says a tight and a low rope look close.

- **Dog (part B):** its body is long; the 0.35 m circle leaves nose and tail out. Bullets test 15.2's capsule, 0.9 m long. From above a howl is small: CH4-A tells it. (It was to hop back 0.3 m too; the designer took the hop out, 2026-12-25, choice 34B.)
- CH1-F when the line goes tight near a player, CH2-D at the hit, CH3-B a person goes berserk, CH4-A the dog, CH5-A the dog growls while walking.

## Extra tests

- A line swept at every speed and angle over a standing and a walking player: never missed, never twice within 1.5 s, always the right way.
- Knocked toward a wall, a car, a fire, the map's edge.
- `?lag=150&loss=1`: the slide starts within the same limits as a Brute's knock.
- Second kill at 0.69 s and 0.71 s; both on one tick; one killed while the other is in a bear trap.
- A pair that can't get both bodies (one slot free) waits in the queue and the wave ends.

## Open for the designer

Nothing before the build. All first values approved 2026-12-24 ("Ok"). The dog's hop back was shown as a still and refused (34B: no hop).

## Dev Agent Record

### Part A, the rope pair: notes

- **Rules:** `zombies/chained.ts` (the link, the walk, the line, berserk) and `zombies/pairLine.ts` (a moving line against a moving circle). Numbers in `zombies.json › chained.tie`. Order in a tick: the Behemoth moves, then the line's length is settled, then the sweep looks (`core/systems.ts`), so what a charge does to the line or a player is seen on the same tick.
- **Wave:** the pair is spawned in `waveDirector.ts › spawnWaveZombie`, two at once or not at all. An odd share loses one to the Walkers. No type goes over its own count, so a pair can't take a fixed Brute's place (tested beside laid-down Sleepers).
- **Every way out of a wave** ends the link (`clearPair`): build phase, vote, results, extraction, Restart, and a save made at the vote and restored; each has a test.
- **View:** `render/ChainedView.ts` draws the line between the two bodies as this screen draws them, with the sim's own rule for "tight" (`lineTight`). Pooled, nothing made per frame, a depth is set only when it changes.
- **Dev switch:** `?cast=chained@N`, `DEV_CAST=chained@N`.

### Changed against the plan

- **Wire:** `pairA` and `pairB` are the horde's net ids (slot and generation), not slot + 1: so a phone can never tie the wrong zombie in a slot that is used again. All 16 bits are in use, so "none" is `pairKind` 0. A new net event 185 `chained.swept` (who, where, which way) for the bend of the line and the sound. Protocol 15 → 16. The save version stays.
- **Who is hit is decided by what that player saw** (as for shots, 2.12, and holds, 15.7), at most 0.75 s back (`lateS`). A view that jumps is swept through, one that stands still is moved on.
- **A pair that gets nowhere counts as cut.** If their middle moves less than 0.5 m in 3 s, they walk in single file, and one that doesn't get on for 1 s goes first instead. City 141 (one shut in) never lets a pair go without it. (This line said 118 s before; the review couldn't reproduce that.)
- **Whoever waits comes along on the line** (from the review): the way round a car can lead away from the partner first, and at 4 m the one waiting held the other like a post.
- **They go for players only,** as a Looter and a Grabber do: a survivor to rescue is none of theirs.
- **They don't spread** in the last rush, in single file, or called by a car alarm. A player near one of the two draws both off the car. (This line also said "when tied right beside a player": wrong, they always spread there.)
- **The tight line has its own strip:** a little wider and lighter, about 2 pixels at 568 x 320. In a blackout the dark hides it like the bodies (designer 2026-12-25, choice 30B; first built over the dark). Going tight is still heard there.
- **God-mode players aren't knocked** by the line (no zombie harms them either). So the god-mode runs prove "the wave ends", not the sweep; `chainedRunSim.test.ts` uses bots that can be hit. It puts its pairs beside the bots itself and asks for 8 waves, so it shows that a wave with pairs ends, not how often one gets that near.
- **The line and a Grabber:** who is held can't be knocked. Who is still sliding when the arms close is held if they are within 2 m of the Grabber then, and otherwise it has missed: the Grabber's own rule for one who walks.

### Found while testing, fixed

- A late joiner's torn line blinked every other frame when the second of the two was the one left.
- The bend at a hit could move the hands: the catch point now stays between 10 % and 90 % of the line.
- Whichever of the two came into view first wore another body until its partner was known too.

### Tests changed, and why

- `carCorner` digest 2295395964 → 1473131908: only the version and one more place in the four wave counts (with master's version string and 14 places the old one comes back).
- `replay.test` seed 105 → 120 and the radio's seed 14 → 16 in `objectiveRunSim`: with the Chained out of the cast both old seeds still pass (14 of 14). With them, seed 105's bots no longer reroll and seed 14's leave the crate. Of the 18 radio runs in seeds 1 to 59 five leave it.
- `balance`, `cast`, `migrations`, `waveDirector`, `slow`, `fire`, the look, sheet and sound lists: one more type, field or cue.

### Measured

The bot runs, the god-mode runs and the comparison with master are from the merged tree (4f04c470 in it). The 200 cities, the slow line and the traffic were measured before that merge; their tests pass on the merged tree. Memory and frame time are from before it too.

**Never stuck.** `chained.fuzz.test.ts` gives each of 200 random cities with forts one of three cases: one of the two in a trap, one shut in, or neither (this record said all three, wrongly). After the review all three were run on 340 cities (1 to 200 and 1000 to 1139): every pair arrives but in city 131 with one shut in, where an untied zombie doesn't arrive either. Cities 141, 199, 1037 and 1130, shut in, each fail without one of the rules and are named in the test. Whole runs with god mode, seeds 1 to 40: 1 and 2 bots 40 of 40, 4 bots 39 of 40. The one (seed 10, wave 7) is ten ordinary zombies wedged at a kerb with no Chained alive; it happens on master too (`deferred-work.md`).

**The hit on a slow line** (`tools/netsim/chainedSim.ts`, 24 seeds a row, 60 s each; the first record had two seeds and said 0 everywhere):

| Line (each way) | Hits | Unfair | Missed | Wrong way |
| --- | --- | --- | --- | --- |
| 40 ms | 177 | 0 | 0 | 0 |
| 75 ms, 1 % loss | 168 | 0 | 0 | 0 |
| 150 ms, 1 % loss | 172 | 4 | 1 | 0 |
| 150 ± 40 ms, 2 % loss | 176 | 9 | 0 | 0 |
| 5 % loss, stalls of 500 ms | 202 | 92 | 7 | 0 |

A stall longer than `lateS` (0.75 s) can't be judged by what the player saw; it stays at 0.75 (main session). The two "wrong way" hits the review found were the sim's: it took the line's direction over two ticks, and the line had just turned.

Control: judged by the server's present instead of the player's view, more than half are unfair. Both sides end within 0.0011 mm.

**Bots**, seeds 1 to 40, waves cleared without → with the Chained, no run stuck (again after the review: before it 4.42, 6.53 and 8.20):

| Bots | Waves | Pairs a run | Second killed within 0.7 s | Berserks a run | Hits by the line |
| --- | --- | --- | --- | --- | --- |
| 1 | 4.55 → 4.38 | 2.0 | 0.7 | 1.2 | 0.0 |
| 2 | 7.47 → 6.53 | 5.2 | 2.1 | 3.0 | 0.0 |
| 4 | 8.30 → 8.22 | 7.7 | 2.8 | 4.9 | 0.0 |

Bots shoot nearly every pair before it reaches them, so these runs say nothing about how hard the line is for people.

**Wire** (`chainedBandwidth.test.ts`): 11 bytes for a pair in all; 101 against 100 B/s of room state.

**Runs without the Chained** (cast Screamer, Grabber, Riot) equal master's (4f04c470) tick for tick on the merged tree: seeds 1 to 3 with 1, 2 and 4 players.

**Memory:** character sheets 43.9 MB and kept copies 21.4 MB with the Chained in the cast (the Grabber's: 38.9 and 18.6).

**Frame time** at `?stress=150`, four alternating rounds, 844 x 390, headless on a 4-core machine: FPS median 39.8 with a tight pair beside the player, 41.8 without, 40.7 on 15.7. CPU a frame 3.3, 2.8 and 2.95 ms. The line itself costs about 0.1 ms (switched on and off in one page). The rest is two more moving bodies near the player: two Walkers there cost the same (measured by the review).

**Loudness:** tight -20.0 LUFS, hit -19.6, berserk -17.7.

**One room, three browsers** (`game/shoot-online.mjs`): two phones, one that joins while the pair is there, one that drops for a second and comes back: the same two bodies, the same line, the same berserk one on all; tight within about 20 ms of each other.

### Not checked

- No real phone, no real slow network (the browser room ran on one machine).
- How the sounds feel in play.
- How hard the pair is for people. With 2 bots the mean falls by almost one wave (7.47 → 6.53): several runs end at wave 4 or 5 instead of 9.

### Choices made while building (to be logged by the main session)

1. Who the line hits is decided by what that player saw, at most 0.75 s back.
2. A pair whose middle moves less than 0.5 m in 3 s counts as cut: single file, and they change roles when stuck.
3. (Taken back: they do spread when tied right beside a player.)
4. God-mode players aren't knocked.
5. An odd share of the Chained in a wave loses one to the Walkers.
6. One taken off the map without a kill: the other walks on, not berserk.
7. The rope's "tight" sound is heard at most once in 1.5 s of slack.
8. The card says "Two on one line. Kill both together."

### Checks

`gate:fast` green on the merged tree: 7,446 passed, 62 skipped, build and cheat scan. The whole slow suite: 1,121 of 1,121. 44 guards were taken out one at a time (rules, wave, bots, turret, mirror, `NetSimHost`, event reach, view); each now fails a test, and guards that nothing could reach were removed.

### File list

**New:** `apps/client/src/audio/clips/z_chained_berserk.mp3`, `apps/client/src/audio/clips/z_chained_hit.mp3`, `apps/client/src/audio/clips/z_chained_tight.mp3`, `apps/client/src/render/ChainedView.ts`, `apps/client/src/render/chainedAnchors.ts`, `apps/client/src/render/chainedLine.test.ts`, `apps/client/src/render/chainedLine.ts`, `apps/client/src/render/chainedView.test.ts`, `apps/client/src/render/city/chainedArt.raster.test.ts`, `apps/client/src/render/city/chainedArt.ts`, `apps/client/src/render/city/chainedKit.ts`, `apps/server/src/rooms/RunRoom.chained.test.ts`, `apps/server/src/run/chainedBandwidth.test.ts`, `docs/art/15-8-the-chained/README.md`, `docs/art/15-8-the-chained/early-tight-loose-568.png`, `docs/art/15-8-the-chained/game/measure-fps.mjs`, `docs/art/15-8-the-chained/game/shoot-online.mjs`, `docs/art/15-8-the-chained/game/shoot-solo.mjs`, `packages/shared/src/waves/chainedWave.test.ts`, `packages/shared/src/zombies/chained.fuzz.test.ts`, `packages/shared/src/zombies/chained.test.ts`, `packages/shared/src/zombies/chained.ts`, `packages/shared/src/zombies/chainedMeets.test.ts`, `packages/shared/src/zombies/chainedRunSim.test.ts`, `packages/shared/src/zombies/chainedStuck.testkit.ts`, `packages/shared/src/zombies/chainedWalk.test.ts`, `packages/shared/src/zombies/pairLine.test.ts`, `packages/shared/src/zombies/pairLine.ts`, `tools/netsim/chained.test.ts`, `tools/netsim/chainedSim.ts`, `tools/sims/chained.ts`, `docs/art/15-8-the-chained/readability/` (63 stills)

**Changed:** `_bmad-output/implementation-artifacts/15-8-the-chained.md`, `_bmad-output/implementation-artifacts/deferred-work.md`, `apps/client/src/audio/animationSoundHooks.test.ts`, `apps/client/src/audio/animationSoundHooks.ts`, `apps/client/src/audio/clips/clips.json`, `apps/client/src/audio/placeholderSfx.ts`, `apps/client/src/audio/recordedSfx.test.ts`, `apps/client/src/audio/recordedSfx.ts`, `apps/client/src/feedback/catalog.ts`, `apps/client/src/net/fakeRoom.ts`, `apps/client/src/net/mirrorEvent.ts`, `apps/client/src/render/ZombieView.ts`, `apps/client/src/render/charAnim.ts`, `apps/client/src/render/city/charSheetSize.test.ts`, `apps/client/src/render/city/charactersAtlas.ts`, `apps/client/src/render/city/charactersBake.raster.test.ts`, `apps/client/src/render/city/charactersFrames.ts`, `apps/client/src/render/city/newZombieFrames.ts`, `apps/client/src/render/city/spriteArt.ts`, `apps/client/src/render/city/spriteAtlas.ts`, `apps/client/src/render/city/streetProps.json`, `apps/client/src/render/city/zombieAnimArt.raster.test.ts`, `apps/client/src/render/city/zombieAnimArt.ts`, `apps/client/src/render/city/zombieAnimFrames.ts`, `apps/client/src/render/darkness/EyesView.ts`, `apps/client/src/render/darkness/darknessView.test.ts`, `apps/client/src/render/fx/atlas/fire.json`, `apps/client/src/render/fx/atlas/matter.json`, `apps/client/src/render/fx/atlas/molotov.json`, `apps/client/src/render/newZombiePlan.ts`, `apps/client/src/render/newZombiePoses.ts`, `apps/client/src/render/statusModel.ts`, `apps/client/src/render/zombieAnimPlan.ts`, `apps/client/src/render/zombieDeath.test.ts`, `apps/client/src/render/zombieGore.test.ts`, `apps/client/src/scenes/GameScene.ts`, `apps/client/src/scenes/NewZombieCard.ts`, `apps/client/src/scenes/castCue.ts`, `apps/client/src/sim/NetSimHost.mateAge.test.ts`, `apps/client/src/sim/NetSimHost.ts`, `apps/server/src/net/eventInterest.test.ts`, `apps/server/src/net/eventInterest.ts`, `apps/server/src/rooms/RunRoom.adminCheats.test.ts`, `apps/server/src/rooms/schema/RunState.ts`, `apps/server/src/rooms/schema/syncState.ts`, `docs/audio/audio-spec.md`, `docs/native/protocol-log.md`, `packages/shared/src/bots/botPolicy.ts`, `packages/shared/src/buildings/smartTurret.ts`, `packages/shared/src/combat/damage.ts`, `packages/shared/src/config/balance.test.ts`, `packages/shared/src/config/balance.ts`, `packages/shared/src/config/balance/waves.json`, `packages/shared/src/config/balance/zombies.json`, `packages/shared/src/config/balanceSchema.ts`, `packages/shared/src/core/simEvents.ts`, `packages/shared/src/core/systems.ts`, `packages/shared/src/core/world.ts`, `packages/shared/src/core/worldSnapshot.ts`, `packages/shared/src/decay/fire.test.ts`, `packages/shared/src/events/carAlarm.ts`, `packages/shared/src/index.ts`, `packages/shared/src/net/messages.ts`, `packages/shared/src/net/netEvents.test.ts`, `packages/shared/src/net/netEvents.ts`, `packages/shared/src/net/stateView.ts`, `packages/shared/src/objectives/objectiveRunSim.test.ts`, `packages/shared/src/player/slow.test.ts`, `packages/shared/src/replay/replay.test.ts`, `packages/shared/src/run/runStateMachine.ts`, `packages/shared/src/save/extractResume.test.ts`, `packages/shared/src/save/migrations.test.ts`, `packages/shared/src/save/runSave.ts`, `packages/shared/src/waves/cast.test.ts`, `packages/shared/src/waves/waveDirector.test.ts`, `packages/shared/src/waves/waveDirector.ts`, `packages/shared/src/zombies/carCorner.test.ts`, `packages/shared/src/zombies/flowField.ts`, `packages/shared/src/zombies/zombieAi.ts`, `packages/shared/src/zombies/zombiePool.ts`, `packages/shared/src/zombies/zombieTypes.ts`, `tools/audio/clips.py`, `tools/checks/epic14SoundWiring.test.ts`

### Part B, the owner and the dog: notes

- **Rules:** the dog is type `chained_dog`, the other half of an owner's pair; everything in `zombies/chained.ts` holds for it too. Its own rules are in `zombies/chainedDog.ts`: bullets meet a capsule of 0.9 m along the way it points (15.2's), it turns by at most a radian per 0.3 m walked (not by a push that is longer than its own step or goes against its way; one from the side can still turn it a little), berserk and at a player it faces whom it bites, and when its owner dies it turns to the nearest player within 0.15 s, braces and howls until it runs. No hop (the designer's 34B).
- **Which pair comes:** half and half (`tie.leashPct` 50), drawn for each pair of each wave from a stream of its own, so no other draw moves.
- **Wire:** the dog's heading is sent exactly, as a shield's, because bullets are judged by it; it is rewound with its place. No event of its own: the howl and the growl come from states and pair kind the phone already has.
- **Protocol 18** for part B (part A brought 16, Story 16.2 17): type 15 with its exact heading, `pairKind` 2 to 4. Part A had no dog, so a client of part A can't play it.
- **Drawings:** ported from the picked page; the dog is drawn 8 cm further back than there, so that its middle is the middle its circle has in the game.
- **My own choices** (the page doesn't say): those 8 cm; the growl's times (1 s, then 4, 5.5 and 4.7 s in turn); how fast the dog turns (a radian per 0.3 m, 0.15 s in the howl); the dog is drawn under people; the owner uses the person's cry; the hands that hold the line change sides as the two turn.
- **Tests of others that were changed, and why:** the raster limit of `chainedArt.raster.test.ts` (60 for the rope pair, now 65 for all twelve bodies: owner C's bigger outline differs by 61 pixels at most); the digest in `carCorner.test.ts` (it has the balance's version in it, which any new number changes; with the old version put back the digest is the old one); the 200 cities of `chained.fuzz.test.ts` have a dog in every even one, so city 1130 is in there twice, once with a rope.
- **View:** the leash is one more look of `ChainedView`. The end that tears off a dog has the hook of its collar. The dog growls (CH5-A) 1 s after the pair is seen, then every 4 to 5.5 s while both live. Howl CH4-A when it goes berserk; the owner uses the person's cry (CH3-B).
- **Card:** "Two on one line. Kill both together." is true for both kinds.
- **Dev switch:** `?cast=chained@N` gives either kind, by the same draw.

### Part B: file list

**New:** `apps/client/src/audio/clips/z_dog_berserk.mp3`, `apps/client/src/audio/clips/z_dog_growl.mp3`, `apps/client/src/render/city/chainedDogArt.ts`, `apps/client/src/render/city/chainedOwnerArt.ts`, `packages/shared/src/zombies/chainedDog.test.ts`, `packages/shared/src/zombies/chainedDog.ts`, stills 415 to 419 in `docs/art/15-8-the-chained/readability/`.

**Changed:** `_bmad-output/implementation-artifacts/15-8-the-chained.md`, `apps/client/src/audio/animationSoundHooks.test.ts`, `apps/client/src/audio/animationSoundHooks.ts`, `apps/client/src/audio/clips/clips.json`, `apps/client/src/audio/placeholderSfx.ts`, `apps/client/src/audio/recordedSfx.test.ts`, `apps/client/src/audio/recordedSfx.ts`, `apps/client/src/feedback/catalog.ts`, `apps/client/src/net/cosmeticProjectiles.test.ts`, `apps/client/src/net/cosmeticProjectiles.ts`, `apps/client/src/render/ChainedView.ts`, `apps/client/src/render/ZombieView.ts`, `apps/client/src/render/chainedAnchors.ts`, `apps/client/src/render/chainedView.test.ts`, `apps/client/src/render/charAnim.ts`, `apps/client/src/render/city/chainedArt.raster.test.ts`, `apps/client/src/render/city/chainedArt.ts`, `apps/client/src/render/city/charSheetSize.test.ts`, `apps/client/src/render/city/charactersAtlas.ts`, `apps/client/src/render/city/charactersFrames.ts`, `apps/client/src/render/city/newZombieFrames.ts`, `apps/client/src/render/city/spriteArt.ts`, `apps/client/src/render/city/spriteAtlas.ts`, `apps/client/src/render/city/streetProps.json`, `apps/client/src/render/city/zombieAnimArt.raster.test.ts`, `apps/client/src/render/city/zombieAnimArt.ts`, `apps/client/src/render/city/zombieAnimFrames.ts`, `apps/client/src/render/darkness/EyesView.ts`, `apps/client/src/render/darkness/darknessView.test.ts`, `apps/client/src/render/fx/atlas/fire.json`, `apps/client/src/render/fx/atlas/matter.json`, `apps/client/src/render/fx/atlas/molotov.json`, `apps/client/src/render/newZombiePlan.ts`, `apps/client/src/render/newZombiePoses.ts`, `apps/client/src/render/statusModel.ts`, `apps/client/src/render/zombieAnimPlan.ts`, `apps/client/src/render/zombieDeath.test.ts`, `apps/client/src/render/zombieGore.test.ts`, `apps/client/src/scenes/GameScene.ts`, `apps/client/src/scenes/NewZombieCard.ts`, `apps/client/src/scenes/castCue.ts`, `apps/server/src/net/hordeEncoder.test.ts`, `apps/server/src/net/hordeEncoder.ts`, `apps/server/src/rooms/RunRoom.chained.test.ts`, `apps/server/src/run/chainedBandwidth.test.ts`, `docs/art/15-8-the-chained/README.md`, `docs/art/15-8-the-chained/game/shoot-online.mjs`, `docs/art/15-8-the-chained/game/shoot-solo.mjs`, `docs/audio/audio-spec.md`, `docs/native/protocol-log.md`, `packages/shared/src/combat/firing.ts`, `packages/shared/src/config/balance/zombies.json`, `packages/shared/src/config/balanceSchema.ts`, `packages/shared/src/core/systems.ts`, `packages/shared/src/core/worldSnapshot.ts`, `packages/shared/src/decay/fire.test.ts`, `packages/shared/src/index.ts`, `packages/shared/src/player/slow.test.ts`, `packages/shared/src/save/extractResume.test.ts`, `packages/shared/src/save/migrations.test.ts`, `packages/shared/src/waves/cast.test.ts`, `packages/shared/src/waves/cast.ts`, `packages/shared/src/waves/chainedWave.test.ts`, `packages/shared/src/waves/waveDirector.test.ts`, `packages/shared/src/waves/waveDirector.ts`, `packages/shared/src/zombies/carCorner.test.ts`, `packages/shared/src/zombies/chained.ts`, `packages/shared/src/zombies/chainedStuck.testkit.ts`, `packages/shared/src/zombies/zombiePool.ts`, `packages/shared/src/zombies/zombieTypes.ts`, `tools/audio/clips.py`, `tools/netsim/chainedSim.ts`, `tools/sims/chained.ts`.

### Part B: measured

On the final code, master (PR #96) merged in.

**Never stuck.** 340 cities (1 to 200, 1000 to 1139) × 3 cases, a dog in every even one: only city 131 with one of the two shut in never arrives, as in part A. God-mode runs, seeds 1 to 40: 40, 40 and 39 of 40 end (1, 2 and 4 bots); the one is seed 10, the wedged crowd in `deferred-work.md`, with nobody of the Chained alive.

**Runs without the Chained** equal the master of before the story in every zombie, player and event: seeds 1 to 3 × 1, 2 and 4 bots, 9 of 9 (`chained` not in the cast).

**The line on a slow line, owner and dog** (24 seeds a row):

| Each way | Hits | Unfair | Missed |
| --- | --- | --- | --- |
| 40 ms | 177 | 0 | 0 |
| 75 ms, 1 % lost | 168 | 0 | 0 |
| 150 ms, 1 % | 172 | 4 | 1 |
| 150 ± 40 ms, 2 % | 176 | 9 | 0 |
| 5 %, breaks of 500 ms | 202 | 92 | 7 |

The same as for the rope pair: while tied, the dog walks by the same rules.

**Bots, waves cleared** (seeds 1 to 40):

| Bots | Without | Chained (either) | Rope only | Leash only |
| --- | --- | --- | --- | --- |
| 1 | 4.55 | 4.38 | 4.38 | 4.35 |
| 2 | 7.47 | 6.55 | 6.53 | 6.63 |
| 4 | 8.30 | 8.22 | 8.22 | 8.30 |

**What costs two bots almost a wave? Mostly the luck of those 40 seeds.** Two bots, seeds 1 to 120, against the same seeds without the Chained (± one standard error):

| Variant | Waves cleared | Difference |
| --- | --- | --- |
| Without | 7.64 | |
| Chained | 7.22 | -0.42 ± 0.18 (seeds 1 to 40: -0.93 ± 0.37; 41 to 120: -0.16 ± 0.20) |
| Chained that hurt nobody and whose line doesn't knock | 7.26 | -0.38 ± 0.18 |
| Chained whose line doesn't knock | 7.22 | -0.42 ± 0.18 |
| Berserk one at walking speed | 7.11 | -0.53 ± 0.20 |
| Chained with 1 HP that hurt nobody | 7.42 | -0.23 ± 0.21 |
| The Grabber instead | 7.11 | -0.53 ± 0.22 |

So it is not the berserk one, the bites or the line: a pair that does no harm costs the same. What is left is having them in the wave at all (shots spent on 80 HP, another crowd). No bot rule and no number was changed.

**Memory:** characters with the Chained in the cast 56.6 MB of sheets and 30.6 MB of kept copies, 622 pictures (with the Grabber 38.9, 18.5 and 356): two kinds of pairs, three looks each. More than any other zombie of the epic. Every sheet is within 512 × 512.

**Frame time** at `?stress=150`, a pair with a tight line in the picture, 9 runs each without a pair, with a rope and with a leash (this container, no phone): median CPU time 3.1, 3.6 and 3.7 ms (4 runs of the master before the story: 3.1). The order changed in five of the nine rounds only, and the leash came first in the other four; in those five alone: 3.0, 3.5 and 3.4 ms, fps 39, 37 and 38. Runs differ by up to 2 ms.

**Wire:** 11 bytes for a pair's tie, either kind. **Sound:** the howl is at -15.0 LUFS, the person's cry at -17.7.

**Merge with master after the measurements** (PR #99, #100, #101): every conflict was a list both sides had made longer; both kept, the three effect stamps rebuilt by script. One bug of master fixed here: the Stalker's step in its blow read its loop's length at `ti * 4 + v`, but the table is `MOST_LOOKS` wide (6 on master, so another zombie's length; 9 with the owners, so nothing at all). The simulation is untouched by that merge, so the runs above still hold; frame time was not measured again (memory was: the same).

**After the review's fixes** the dog's heading changes when a player pushes it, and nothing else in the simulation: who walks where and whom the line hits is as before. The bot runs, the 340 cities and the slow line above were not run again; the 200 cities of the test and its named ones were.

The online room was played again with a rope and with a leash (two phones, one that joins late, a drop and a return, one dies, both die): all as it should be. All stills but the card's were taken again: the old ones showed the line in the far hand.

### Part B: not checked

- No real phone, no real slow network.
- How the howl and the growl feel in play.
- How the change of hand looks in play while the line is tight (stills and tests only).
- How hard an owner and a dog are for people; bots shoot nearly every pair before it reaches them.

## Senior Developer Review (AI)

**Part A, 2026-12-25**, by a fresh agent on 3eaa1b1e: changes needed, ten findings. All fixed; each fix has a test that fails without it.

| # | Finding | Fix |
| --- | --- | --- |
| 1, high | A changed phone (its view stands still, goes back, jumps) walks through the tight line | The step is judged from where the player really was once the view was moved on |
| 2, medium/high | Near a wall or the map's edge the pair often didn't turn and come back | They turn when the 3 s are over, however near the player is. A line hit at 45 city spots (90 s each): 1.0 → 5.4 near an edge, 2.9 → 9.3 elsewhere. The corner left open here is closed by the re-review below |
| 3, medium | A torn line can stay for good | It goes when the berserk one leaves the view |
| 4, medium | A berserk one isn't marked as one of the wave's last | One shared rule (`saysRushing`) for screen, wire, mirror and bots; no second protocol number |
| 5 | "0 unfair hits" held for two seeds | 24 seeds a row in the record, with bounds in the test; the "wrong way" hits were the sim's |
| 6 | City 1130: roles for ever; city 1037: "lost its link" | 1037: a street fire killed one of the two in the kit. Both then stood still for another reason: the one waiting held the other at 4 m. It now comes along |
| 7 | "Tight" is heard at each return into view | The view remembers which pair it heard |
| 8 | Alarm per body, `swapS` of a tick, closures, numbers in code, the survivor | Both or none; no recursion left; none per tick; in the balance; rule written down (players only) |
| 9 | Five lines of the record | Corrected |
| 10 | Guards that survived removal, weak tests | A test each. Two rules nothing needed are gone ("held back by the line", its trap exception); four cities named in the fuzz test |

**Re-review 1, 2026-12-25**, on 731c413e: two more, both fixed.

| # | Finding | Fix |
| --- | --- | --- |
| R1, high | The tight line can still be walked through: the view stands while one runs, then one input says nothing or one is skipped, and the way walked meanwhile was thrown away | Both cases now look at all of the way since the last look. Tested from every distance (0.45 to 1.6 m) and for every length up to the cap. Who is put somewhere else (moved out of a new solid, held and back within a tick) didn't walk there: `forgetWay` |
| R2 | In the map's corner a player is seldom reached | Main session's choice 38: with no room to spread they walk straight at the player and bite; the line doesn't hit there. Tested every 0.25 m from 1 to 3 m from both walls |

Found while testing R2, in a commit of its own: when the two come along an edge of the map, a player standing 1.25 to 1.75 m from it was hardly touched (nothing in 40 s at 1.5 and 1.75 m), because the edge squeezed them together and the line was never tight. The partner now moves over as far as the edge holds the other back: 5 line hits in 40 s at each of those distances. Where none of them can pass between the edge and the player (under about 1.1 m) nothing changes. Tested at all four edges. 14 guards of these three were taken out one at a time; each fails a test.

What it does to a player who stands still (hits by the line a minute, before → after the change beside an edge; 60 s each):

| Where | Line hits | Never touched | Turn-backs of the two |
| --- | --- | --- | --- |
| 60 spots in 30 cities, 0.5 to 3 m beside an edge | 3.2 → 3.4 | 0 → 0 | 13.2 → 13.7 |
| 60 spots in 30 cities, 1.25 to 1.75 m beside one | 3.1 → 3.9 | 0 → 0 | 12.1 → 12.5 |
| 60 spots elsewhere in those cities | 6.0 → 6.0 | 0 → 0 | 16.2 → 16.2 |
| Open ground, 1.25 to 1.75 m beside an edge | 4.0 → 9.3 | 3 of 9 → 0 | 19.2 → 19.2 |
| Open ground, elsewhere beside an edge | 8.1 → 8.5 | 0 → 0 | 19.6 → 19.7 |
| Open ground, the middle | 9.0 → 9.0 | 0 → 0 | 18.0 → 18.0 |

Two bodies turn back once per pass each, so nobody flips to and fro at an edge. Between two edges 5 or 6 m apart the line hits 3.0 → 8.3 and 3.0 → 9.0 times. Between edges 2.5 to 4 m apart one of three spots is never touched, before and after; no map has such a place. (The 1.0 → 5.4 and 2.9 → 9.3 of review 2 are hits in 90 s at other spots.)

**Re-review 2, 2026-12-25** (the last round): R1, `forgetWay` and the edge fix are good. One medium, from the corner fix: 4 to 7 m from both walls the pair shivered, because past the player the two spots move along with them and the corner rule went on and off. In the corner the way past the player now ends at once (`pastTicks` 1). Ticks with a step back in 50 s at (4.5, 4.5): 205 → at most 20 (the test's limit). One low is in `deferred-work.md` (a pinched pair trembles).

**Merge with master** (PR #97 and #98): in `runStateMachine.ts` master no longer switches the machines on when a build phase or the extraction starts (choice 24B: their 2 s run on), so only `clearPair` stays there; the file is master's plus one `clearPair` for each way out of a wave. The stamps of fire, matter and molotov were rebuilt with `npm run art:fx`; their pictures are the same bytes.

Measured again with these fixes in: 340 cities × 3 cases (only city 131 with one shut in never arrives, as before), god mode 40, 40 and 39 of 40, bots 4.38, 6.53 and 8.22 waves: the same as before the fixes. The slow line: 177, 168, 172, 176 and 202 hits, unfair 0, 0, 4, 9 and 92, missed 0, 0, 1, 0 and 7.

**Part B, 2026-12-25**, by a fresh agent on c98d1adc: no high, one medium, ten lows.

| # | Finding | Fix |
| --- | --- | --- |
| M1 | With the dog on the owner's left the leash is in the far hand (about half of all ticks). The rope pair the same | A body whose partner is on the other side is drawn mirrored (`mirrorOf`), and the line's end with it. It changes as they turn: not within 20° of straight ahead or behind, nor closer than 0.9 m, nor within 0.5 s of the last change (how often: see the re-review below). Half a step on, so the feet stay. The dead one, the one left, the crossfade picture and the glow behind a wall follow. The change itself is a jump of the hand in one frame, also when the line is tight |
| L1 | A player who walks into the dog turns it away | A step against its own way doesn't turn it; berserk and at a player it turns to whom it bites |
| L2 | The growl's clock starts again at each return into view | The view keeps it for the same pair |
| L3 | Joining as they arrive: the dog is a still picture until its sheets are baked | `deferred-work.md` (not one line: the leash's looks are the last of the owner's sheets and all of the dog's) |
| L4 | Who joins when only one is left may see another body | What was sent tells it for the dog, not for a person (rope or leash?). So `pairKind` now says after a death what tied the last pair (3 rope, 4 leash). The same byte (protocol 18). Tested for all twelve bodies |
| L5 | The heading test passes without the howl | Turns are counted in the howl only |
| L6 | The run sim doesn't count dogs | Counted, and at least one leash must have come |
| L7 | Raster limit 80 | 65 |
| L8 | Balance | A leash needs a dog; `lengthM` at least twice `radiusM`; `turnS` not over `rearS` |
| L9, L10, L11 | Record and comments | Corrected, see the notes of part B |

**Part B, re-review 1, 2026-12-25** (code at e59dfd64): the fixes hold; three points.

| # | Finding | Fix |
| --- | --- | --- |
| R1, medium/low | Jostled, the two change hands to and fro, mostly with the line tight | After a change none for 0.5 s of play (a pause doesn't count; seen again it goes by the side at once). Measured with the game's own drawing code (solo), 12 cities x 40 s, changes and of those within 0.5 s of the last: leash with 12 Walkers 150 / 48 → 112 / 0, rope with 12 Walkers 177 / 64 → 125 / 0, without Walkers 100 / 0 and 103 / 0. That is 6 to 8 changes a minute for each of the two. Line in the far hand: at most 69 of 19,200 body-ticks |
| R2, low | The gloss of a mirrored body isn't mirrored | Mirrored, and the glow layer too |
| R3 | Stills | 411 and 416 with both sides, 844 and 568 |

Left as it is: a tied dog that a player walks into can want to go more than 90° from its nose for up to 3 s, as before the review.

**Part B, re-review 2, 2026-12-25** (dc77699f..89be6a69): clean. 24 cities x 60 s on five kinds of screen: no change of hands within 0.5 s of the last. The merge with Story 16.2 (2f120287, 1989ee8f) was read by the main session: one conflict, in the protocol log; Story 16.2's files are as on master. CI green, PR #102 merged as c2dca53f.

### Change log

- 2026-12-25: part A built, merged with master (15.7, PR #94), PR #96. Status → review.
- 2026-12-25: review of part A (code at 3eaa1b1e), ten findings, all fixed: a changed phone can't walk through the tight line (1); the pair turns and comes back also near walls and edges (2); a torn line never stays (3); a berserk one is marked as one of the wave's last (4); the slow line measured with 24 seeds (5); whoever waits comes along on the line, so cities 1037 and 1130 get free (6); the tight sound isn't heard again when the same pair comes back into view (7); the car alarm calls both or none, no closures per tick (8); the record (9); a test for every guard named (10).
- 2026-12-25: re-review 1: a silent or skipped input no longer hides the way walked (R1); in a corner they walk at the player and bite (R2, choice 38); beside an edge the line is still tight. Re-review 2: no shivering near a corner.
- 2026-12-25: the designer's 30B: the tight line lies under a blackout's dark.
- 2026-12-25: part A on master (PR #96). Part B built: the owner and the dog (`chained_dog`), 34B (no hop), measured on the final code.
- 2026-12-25: review of part B (code at c98d1adc), one medium and ten lows: fixed, but L3 (deferred).
- 2026-12-25: re-review 1 of part B: hands change at most every 0.5 s, the gloss is mirrored.
- 2026-12-25: merged with master (Story 16.2, the TV's seat). Part B has its own protocol number, 18. A TV, which has no player, gets the pair, the hits and the torn line (tests in `RunRoom.chained.test.ts` and `chainedView.test.ts`); where its line and its survivors may differ: `deferred-work.md`.
