---
baseline_commit: df459d28b2bf7a6eb461b6576675420b9401b6d7
---

# Story 15.4: Stalker

Status: review

**Gate: 15.3 Looter is on master.** Read `epic-15-brief.md` first: it holds what every story of the epic does (type, wire, art bake, sounds, dev switch, standard tests, review). May be built beside 15.5.

## Story

As a team, I want a zombie somebody has to keep watching, so that we cover each other.

## Acceptance criteria

1. 80 HP, one alive at a time.
2. **Watched** = a standing player within 12 m has it within 35° either side of where they aim, and a bullet could fly from them to it. Then it stands frozen: no step, no breath, no push. Bullets hurt it.
3. **Not watched** = it runs at 5 m/s along the usual way to the nearest player.
4. **Hits** for 30: arms open for 0.55 s, then the blow (designer's choice 15; 0.25 s at first: on a slow line 19 of 200 players who had turned in time were still hit, with 0.55 s none). It runs on while they open, up to touching the player. Any player watching it during that time stops the blow.
5. From running to frozen in one frame, no blending. Closer than 3 m it freezes with its hands up (`near`).
6. After the last look it stays frozen 0.25 s more: a thumb that slips for a moment isn't punished, and a slow line isn't either.
7. The wave can always end.

It is faster than a survivor (4.5 m/s): turning round is the answer, not running.

## Rules in detail

- **"A bullet could fly"** uses `bulletLineClear`, so barricades, walls and cars block the look. Otherwise two players behind a barricade could freeze it for ever without being able to shoot it, and the wave would never end.
- Aim = `p.facing` (aim stick, else the way they walk). Turrets, downed players and the survivor of the rescue event don't watch.
- The dark, fog and blackout change nothing: the 12 m stay, so a player isn't punished for what they can't see.
- One check per tick (one Stalker, 4 players): `updateStalkers` beside `updateScreamers`.
- Frozen: skipped in pass 1; in passes 3 and 4 it is a fixed body, others slide round it (as a trap-held zombie, `holdTicks`). Bullet pushes move it 0 m. It can plug a narrow gap: accepted, shoot it.
- The 0.55 s blow is a windup (as the Riot zombie's shove, but it keeps running); a look ends it, and the next one starts from zero. The blow reaches 1.2 m past touching and needs a clear line: none through a barricade, a wall or a car's corner.
- It breaks barricades like the others when the way is shut (30 damage, 1.5 s).

| Where | Stalker |
| --- | --- |
| Last-5 rush | rushes, and still freezes when watched |
| Scream | not hurried (`hearsScream` false) |
| Bear trap, spikes, fire, blasts | work, frozen or not |
| Smart turret | first in line while it runs, last while frozen |
| Bots | the nearest bot within 12 m turns to it and shoots until it is dead; bots that can shoot nobody look away for 1.5 s every 15 s |
| Red chevrons | as every rushing zombie |

## A slow line

- The server decides, with the last aim it received. No prediction of the freeze on the phone: the body and the picture change on the same sample.
- What a player with 150 ms sees: they turn, and it stops about a quarter of a second later, up to 1.2 m closer. The 0.55 s windup covers the last step: a player who turned **before the arms opened on their own screen** is never hit. Test exactly that at `?lag=150&loss=1`, 200 tries at random moments; if it fails, lengthen the windup and say so.
- Interpolation must not slide a frozen body: the freeze position is exact, and the buffer holds it.

## Art and sound

ST-A, ST-B: `run`, `still`, `near`, `strike`, `death`. `still` and `near` are one picture each: no idle sway, no crossfade, no breathing scale from the common code. ST1-A at the freeze (at most every 0.6 s), ST2-A while it runs (placed left/right, heard from 12 m, because the screen shows only 6.75 m up and down), ST3-A now and then when frozen within 5 m.

## Extra tests

- Look at 34.9° and 35.1°, at 11.99 m and 12.01 m, through a barricade, past a car's corner; aim swept in 0.01° steps and swung back and forth across the edge.
- Two players, one looks away as the other looks: no gap of a tick.
- Watched for 60 s: it doesn't move by a millimetre in a full horde.
- Alone with Walkers on both sides: report how often a bot is hit (the page's own warning about single players).

## Open for the designer

Nothing before the build. All first values approved 2026-12-24 ("Ok").

## Tasks

- [x] 1. Rules: type, states, balance, `zombies/stalker.ts`, movement, turret, bots, cast; protocol 12; tests
- [x] 2. Online: sent to every phone, body and picture change on one sample, red mark while frozen; room and lag tests
- [x] 3. Look: art, frames, poses, death, eyes, card, feedback list; stills against the picked page
- [x] 4. Sounds: ST1-A, ST2-A, ST3-A
- [x] 5. Browser checks, measurements, stills 370 to 379, record

## Dev Agent Record

### Notes

- **Rules:** `zombies/stalker.ts` (who watches, freeze, thaw), run once a tick before the zombies move. States 12 `FROZEN` and 13 `FROZEN_NEAR`: the picture it froze with is part of the state, so it can't change while it stands. Numbers in `zombies.json › stalker`.
- **Blow:** the melee windup the Brute has, but it walks on (`zombieAi.ts › runsOn`). It stops at touching the player, as every zombie. The end of the windup is the Brute's `resolveSwing`: nearest player within reach, with a clear line.
- **Wire:** no new event. Protocol 11 → 12 (row in `protocol-log.md`): one more type, two more states, one bit for a frozen one that rushes. The save format stays 7.
- **Look:** drawn by the picked page's own code (ST-A, ST-B), compared picture by picture with the page (`stalkerArt.raster.test.ts`, 22 a look, still `379-beside-page`).
- **Sounds:** gain 1.95 for all three, so the run's peak (+0.1 dBFS) stays within 2 dB of the scream's.

### Changed against the plan

- **Windup 0.55 s instead of 0.25 s, and it runs on meanwhile** (designer's choice 15). Measured at `?lag=150&loss=1`, players who turned before the arms opened on their own screen: 19 of 200 hit with 0.25 s, none with 0.55 s.
- **The blow reaches 1.2 m past touching.** Running it touches the player anyway: a player running straight away is hit with 0.05 m too. The rest is for a body that something shoved.
- **An idle watcher counts:** a player who stands still and faces it holds it (the last aim stays).
- **Solid things still move a frozen one** (a gate, a building placed on it): it must not end inside a wall.
- **Bots:** the nearest one within 12 m turns to it, walks up to it by the route search and shoots. Bots that can shoot nobody look away from a frozen one for 1.5 s every 15 s (`bots.json`), all at once.
- **My own choices, not on the page:** the card's act (crawls, stops, crawls on), it is drawn over other zombies of its size (depth 5.6), its run pictures at 29 px per radius instead of 34 (ten of them fit one sheet).
- **Borrowed:** the blow and the fall sound like the Walker's; the page had no sounds for them.

### Found on the way

- **Runs of bots that never ended** (5 of them): bots and a frozen Stalker held each other, behind their own turret, shut in between their buildings, or in each other's way in a gap. Bots only: a person looks away. Hence the look away above; its test has a control that never ends.
- **Bots walked up to a screaming Screamer** of the last ones, in runs without a Stalker too: a side effect of this story, found because a replay seed changed more than the cast explained. Undone, with a test.
- **The feedback page test was red on 15.3's branch** (the Looter's empty-bag fall); green since the merge.

### Tests changed, and why

- `carCorner` digest: only the balance version string and eleven places instead of ten in the per-type counts (checked: with master's string and ten places master's digest comes back).
- `replay`: seed 84 → 97; with its old cast seed 84's run is master's, tick for tick.
- `downtown.fuzz`: the shut-in Looter is seed 4134 instead of 4122 (looked at: an alley with two barricades across its mouth). Drawn from the first ten types it is 4122 again.
- `waveDirector`, `slow`, `migrations`, `balance`, `cast`, `decay`, `fire`, `panic` and the look lists: one more type.

### Measured

**Slow line** (`tools/netsim/stalker.test.ts`, `?lag=150&loss=1`), the version that runs on while its arms open:

- 200 players who turned before the arms opened on their own screen: 0 hit. 100 who turned on the last possible step: 0 hit.
- It stands still on the screen 0.43 s after the turn (median), 0.77 s at most. No frozen picture slides; its place is within 0.7 cm of the server's.
- Turned too late, by 0.1, 0.2 and 0.3 s: 21, 68 and 83 of 100 hit.
- 100 who run straight away as the arms open: all hit.

**Perfect line, 10 s, it starts 4 m behind:** walking straight away 2 hits (the first after 7.1 s), running from the moment the arms open 4, in a circle 4, standing 5. With reach 0.05 m instead of 1.2 m the numbers are the same: it touches the player as the blow falls.

**Bots, seeds 1 to 8**, master (`8d260952`) → this story, not retuned (the Stalker changes the cast a seed draws, so these are not the same runs):

| Bots | Waves cleared | Downs per run | Lost per run | Extracted |
| --- | --- | --- | --- | --- |
| 1 | 6.1 → 4.5 | 1.0 → 1.0 | 0.0 → 0.0 | 0 → 0 |
| 2 | 8.3 → 7.1 | 5.4 → 5.4 | 0.3 → 0.5 | 2 → 2 |
| 4 | 8.4 → 8.6 | 7.6 → 10.5 | 0.6 → 0.8 | 1 → 3 |

Seeds 9 to 24 (this story only): 4.4, 6.9 and 8.9 waves. All 72 runs ended.

**A bot alone dies 1.6 waves sooner**, mostly in wave 5, where the Stalker comes. An earlier look at 16 such runs found that the Stalker itself hit none of them: acid, Runners and others hit the bot while it watches the Stalker. Without a Stalker a bot's run is the same as on master, tick for tick (4 seeds).

**Alone with Walkers on both sides** (`tools/sims/stalkerAlone.ts`, 100 tries each, 0, 4, 8 and 16 Walkers): the bot is never hit by the Stalker, with pistol or SMG. A player who only ever shoots the nearest zombie: 0, 0, 1 and 4 % with the pistol, never with the SMG. With no Walkers that player kills it in only 21 % (pistol) and 8 % (SMG) of the tries: it stands frozen out of range, one has to walk up to it.

**Memory and speed** (before the merge of 15.3, against its branch `df459d2`; the pictures didn't change since):

- Cast Looter, Riot, Sleeper, and the Screamer → the Stalker as fourth: 50.8 → 52.0 MB textures, 27.3 → 28.3 MB kept copies.
- `?stress=150` on this container without a GPU: 26.3 to 30.4 → 27.8 to 28.6 FPS. No difference seen.

### Checks

- Browser (Chromium, phone emulation), solo at 844 x 390 and 568 x 320: card, run, frozen, near, arms open, hands close, fall, dead, stage 5, blackout with the eyes on its head. Frozen: one picture, no slide, turn or fade for 151 frames.
- Online, with and without `?lag=150&loss=1`: two phones and one that joins while it stands. One picture, 0 m slide, the same place on both; it goes on when nobody looks. Who joins sees a run picture stand still until the frozen one is baked.
- The blow while it runs: six frames of one blow (`374-runs-on-filmstrip-small`). The hands close on the player's back; the picked `strike` pictures are used as they are, their legs don't step.
- Each guard was removed once and its test failed.
- `npm run gate:fast` green (6,966 unit tests, 62 skipped; release check 5), the whole slow suite green (1,063), on the last code commit.
- **Not checked:** a real phone or GPU; the sounds by ear; in a browser: a rejoin (room test only), an app switch, a kill by a teammate (view test only), endless, the other cities.

### File List

- `_bmad-output/implementation-artifacts/15-4-stalker.md`
- `apps/client/src/audio/animationSoundHooks.test.ts`
- `apps/client/src/audio/animationSoundHooks.ts`
- `apps/client/src/audio/busRouting.test.ts`
- `apps/client/src/audio/clips/clips.json`
- `apps/client/src/audio/clips/z_stalker_freeze.mp3` (new)
- `apps/client/src/audio/clips/z_stalker_run.mp3` (new)
- `apps/client/src/audio/clips/z_stalker_stands.mp3` (new)
- `apps/client/src/audio/placeholderSfx.ts`
- `apps/client/src/audio/recordedSfx.test.ts`
- `apps/client/src/audio/recordedSfx.ts`
- `apps/client/src/feedback/catalog.ts`
- `apps/client/src/feedback/sounds.ts`
- `apps/client/src/net/hordeBuffer.test.ts`
- `apps/client/src/net/hordeBuffer.ts`
- `apps/client/src/net/mirrorZombies.ts`
- `apps/client/src/render/StalkerSounds.ts` (new)
- `apps/client/src/render/ZombieView.ts`
- `apps/client/src/render/charAnim.ts`
- `apps/client/src/render/city/charSheetSize.test.ts`
- `apps/client/src/render/city/charactersAtlas.ts`
- `apps/client/src/render/city/charactersFrames.ts`
- `apps/client/src/render/city/newZombieFrames.ts`
- `apps/client/src/render/city/spriteArt.ts`
- `apps/client/src/render/city/spriteAtlas.ts`
- `apps/client/src/render/city/stalkerArt.raster.test.ts` (new)
- `apps/client/src/render/city/stalkerArt.ts` (new)
- `apps/client/src/render/city/stalkerKit.ts` (new)
- `apps/client/src/render/city/streetProps.json`
- `apps/client/src/render/city/zombieAnimArt.raster.test.ts`
- `apps/client/src/render/city/zombieAnimArt.ts`
- `apps/client/src/render/city/zombieAnimFrames.ts`
- `apps/client/src/render/darkness/EyesView.ts`
- `apps/client/src/render/fx/atlas/fire.json`
- `apps/client/src/render/fx/atlas/matter.json`
- `apps/client/src/render/fx/atlas/molotov.json`
- `apps/client/src/render/newZombiePlan.ts`
- `apps/client/src/render/newZombiePoses.ts`
- `apps/client/src/render/stalkerSounds.test.ts` (new)
- `apps/client/src/render/stalkerView.test.ts` (new)
- `apps/client/src/render/statusModel.ts`
- `apps/client/src/render/zombieAnimPlan.ts`
- `apps/client/src/render/zombieDeath.test.ts`
- `apps/client/src/render/zombieGore.test.ts`
- `apps/client/src/scenes/GameScene.ts`
- `apps/client/src/scenes/NewZombieCard.ts`
- `apps/client/src/scenes/castCue.ts`
- `apps/server/src/net/hordeEncoder.test.ts`
- `apps/server/src/net/hordeEncoder.ts`
- `apps/server/src/rooms/RunRoom.cast.test.ts`
- `docs/art/15-4-stalker/README.md` (new)
- `docs/art/15-4-stalker/game/measure.mjs` (new)
- `docs/art/15-4-stalker/game/shoot-online.mjs` (new)
- `docs/art/15-4-stalker/game/shoot-solo.mjs` (new)
- `docs/audio/audio-spec.md`
- `docs/native/protocol-log.md`
- `packages/shared/src/bots/botPolicy.ts`
- `packages/shared/src/buildings/smartTurret.ts`
- `packages/shared/src/combat/damage.ts`
- `packages/shared/src/config/balance.test.ts`
- `packages/shared/src/config/balance/bots.json`
- `packages/shared/src/config/balance/waves.json`
- `packages/shared/src/config/balance/zombies.json`
- `packages/shared/src/config/balanceSchema.ts`
- `packages/shared/src/decay/decay.test.ts`
- `packages/shared/src/decay/fire.test.ts`
- `packages/shared/src/decay/panic.test.ts`
- `packages/shared/src/events/carAlarm.test.ts`
- `packages/shared/src/index.ts`
- `packages/shared/src/net/hordeFormat.ts`
- `packages/shared/src/net/messages.ts`
- `packages/shared/src/player/slow.test.ts`
- `packages/shared/src/replay/replay.test.ts`
- `packages/shared/src/save/migrations.test.ts`
- `packages/shared/src/waves/cast.test.ts`
- `packages/shared/src/waves/cast.ts`
- `packages/shared/src/waves/waveDirector.test.ts`
- `packages/shared/src/waves/waveDirector.ts`
- `packages/shared/src/zombies/carCorner.test.ts`
- `packages/shared/src/zombies/downtown.fuzz.test.ts`
- `packages/shared/src/zombies/screamer.ts`
- `packages/shared/src/zombies/stalker.test.ts` (new)
- `packages/shared/src/zombies/stalker.testkit.ts` (new)
- `packages/shared/src/zombies/stalker.ts` (new)
- `packages/shared/src/zombies/stalkerGuards.test.ts` (new)
- `packages/shared/src/zombies/stalkerLag.test.ts` (new)
- `packages/shared/src/zombies/stalkerRunSim.test.ts` (new)
- `packages/shared/src/zombies/zombieAi.ts`
- `packages/shared/src/zombies/zombieTypes.ts`
- `tools/audio/clips.py`
- `tools/checks/epic14SoundWiring.test.ts`
- `tools/netsim/stalker.test.ts` (new)
- `tools/netsim/stalkerRun.ts` (new)
- `tools/sims/stalkerAlone.ts` (new)
- `docs/art/15-4-stalker/readability/` (26 stills, new)

### Change Log

- 2026-12-25: built (tasks 1 to 5); windup changed by the designer's choice 15; ready for review.
