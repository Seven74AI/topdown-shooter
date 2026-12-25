---
baseline_commit: b5d8d6b
---

# Story 15.6: Lineman

Status: done

**Gate: 15.4 and 15.5 are on master.** Read `epic-15-brief.md` first: it holds what every story of the epic does (type, wire, art bake, sounds, dev switch, standard tests, review).

## Story

As a team, I want a zombie that switches our fort off, so that someone has to go out.

## Acceptance criteria

1. 60 HP, 1.4 m/s, hits for 15 every 1.5 s, at most 2 alive.
2. **Auto-turrets, Smart turrets and floodlights within 4 m of it switch off**, also through walls. A turret off doesn't aim or shoot; a floodlight off gives no light.
3. A flash runs from the machine to the Lineman when it goes off (it says who did it) and back when it comes on.
4. Machines come back **2 s** after the last Lineman in reach dies or leaves.
5. Med stations, traps and mines keep working.
6. Every player sees the same machines off, late joiners too.

An auto-turret reaches 8 m and does 15 damage a second. The Lineman crosses from 8 m to 4 m in 2.9 s and takes about 43 of its 60 HP: one auto-turret alone loses, two win, and in a crowd both are busy with others. A Smart turret (10 m, 35 a second) stops it alone.

## Rules in detail

- Distance: centre of the machine to centre of the Lineman, 4.00 m.
- New `zombies/lineman.ts › updateLinemen`, run before the turrets in the same tick. Per machine one tick counter `offTicks`: set to 2 s while a Lineman is in reach, counted down otherwise; off while above 0. So flicker at the edge of the circle can't happen: leaving always costs the full 2 s.
- With no Lineman alive and no counter running it does nothing (one flag, no scan).
- `turret.ts › updateTurret`: off = the same path as outside a wave (cooldown idles, `clearTarget`). Shots already in the air fly on.
- `lightState.ts`: leave a dark floodlight out of the list. **Its rebuild key is `buildings.version`; don't raise that version** (the flow field would be rebuilt at every flicker): add a `powerVersion` beside it.
- A machine that is off can still be hit, repaired between waves, sold and moved. Whenever he dies, the machines wait their 2 s, also when the build phase starts meanwhile (designer 2026-12-25, choice 24 B); only the results switch everything on at once.
- The power failure event, the side objective's generator and a blackout don't mix with it: the Lineman only adds "off".

| Where | Lineman |
| --- | --- |
| Way | as a Walker, toward players: it doesn't look for machines |
| Last-5 rush, scream, car alarm | as a Walker; `hearsScream` true |
| Smart turret | first in line from 10 m to 4 m, with the Screamer |
| Aim assist | normal |
| Bots | nearest bot within 12 m shoots it first |

## Wire

One bool `off` per building in the schema, written on change only; from it the phone's `lightState` and turret pictures follow, also for machines far off screen. Event `machine.off` / `machine.on` with building and zombie for the flash. Check the budget with 24 turrets round one Lineman.

## Art and sound

LM-D, LM-H, LM-I: `walk`, `drain` (a machine in reach; the phone knows it from the distance), `strike`, `death`: the bare ends go dark one by one and the last goes out at exactly 2 s, when the machines return. **The death picture and `offS` must stay equal: a test compares them.** Turret: stutters 0.35 s, barrel sinks, lamp black. Floodlight: flickers, dark, comes back with a flicker. Quiet blue ring at 4 m while it feeds, as on the page. LM1-A hum by distance, LM2-B once per group of machines (not 6 times at once), LM3-B at its hit.

Check in play: orange gloves against player two's orange, LM-H's yellow hat against event amber.

## Extra tests

- 3.99 m and 4.01 m; two Linemen, one dies; it dies and another arrives within the 2 s; it is pushed in and out every tick.
- A Smart turret drops its target and takes a fresh one after.
- Floodlight in a blackout: the light is gone in the rules' list and on the phone in the same moment.
- Teams that live on turrets: bot runs with 6 turrets, before and after.

## Open for the designer

Nothing before the build. All first values approved 2026-12-24 ("Ok").

## Tasks

- [x] Rules: `off` per machine, turrets, floodlights, the Smart turret's order, bots, numbers, saves
- [x] Wire: `off` in the room state, events 175 and 176, protocol 14, late joiner, drop and return
- [x] Art: walk, drain, strike, death in three looks; ring, flash, stutter, sunken barrel, dark lamp; the card
- [x] Sound: LM1-A, LM2-B, LM3-B, credits, levels, `audio-spec.md`
- [x] Tests, every guard taken out once; whole-run sims; bot runs with 6 turrets
- [x] Browser solo and online with a late joiner; stills; memory, FPS and wire measured

## Dev Agent Record

### Notes

- **Rules:** `zombies/lineman.ts` is the one place that decides. `Building.off` is null while a machine works; else it holds the countdown and who did it. Turrets, `lightState`, the pictures and the sounds all read it. The pool keeps a short list of living Linemen, so without one it costs one check. Numbers in `zombies.json › lineman.drain`.
- **Which types count:** anything that shoots or gives light (`isMachine`), not a list of names.
- **Wire:** one bool per building, events 175 `machine.off` and 176 `machine.on`. Protocol 13 → 14 (row in `protocol-log.md`). The save version stays: no save is made while a wave runs. Since choice 24 B the first 2 s of a build phase can have a machine that is off. A save that does hold a machine that is off keeps its clock.
- **On the phone** the synced `off` waits for the same moment as the horde (`net/mirrorPower.ts`), so a machine doesn't go dark before he is seen in reach.
- **Views:** `render/powerLook.ts` times the stutter once for turret, lamp and light. A machine first seen while off is dark at once, without a stutter (late joiner, return).

### Changed against the plan, for the main session to confirm

- **An auto-turret that is off is also drawn dull** (55 % brightness). The page blackens a lamp, but the game's plain auto-turret has none, so a sunken barrel alone was hard to see on a phone. Smart turrets are dulled too. Stills 393. Recommendation: keep.
- **Last zombie of the wave is a Lineman:** the build phase starts and switches everything on at once, while his body still counts down its 2 s ("A new build phase switches everything on", taken literally). Recommendation: keep. **Changed by the designer (24 B), see "Choice 24 B" below.**
- **In a blackout the floodlight's light doesn't stutter:** it goes and comes with the rule, as "Extra tests" asks for the same moment. The lamp itself still flickers.
- **The glow layer on his walking pictures is left out:** the game has one glow per look, and it would float beside the swinging cable ends. The blue sparks are in every picture.

### Found while testing, fixed

- A floodlight that was off looked lit until its dark picture had loaded.
- Part of the lamp's glass stayed bright when off: the dark bar was thinner than the glass in the game's picture.

### Tests changed, and why

- `carCorner` digest: only the balance version string and one more place in the per-type counts (checked: with the old string and count the old digest comes back).
- `downtown.fuzz`: it draws from all zombie types, so a twelfth changes the layouts. The one Looter shut in by barricades (seed 4134) is gone, so the list is empty (checked: drawing from the old eleven types gives 4134 again, 49 of 49). That failure hid a second one: its check of the light list counted every standing floodlight as lit. It now leaves out the ones a Lineman holds off, and asks that this really happened.
- `zombieAnimArt.raster`: 364 → 433 pictures (3 × 23). `waveDirector` "F4": the new type gets a run of its own.
- `balance`, `cast`, `migrations`, `runSave.coverage`, `screamer`, `slow`, `netEvents`, `eventInterest`, `syncState`, the sound and look lists: one more type, field, event or cue.
- Every new guard was taken out once and a test failed, except one: the skip of non-machines in `PowerLook` only saves work and can't change what is drawn.

### Measured

| | Base (`b5d8d6b`) | This story |
| --- | --- | --- |
| Characters, sheets / kept copies | 40.0 / 18.9 MB (cast with the Firefighter) | 40.7 / 19.8 MB (cast with the Lineman) |
| `?stress=150`, FPS of each round | 39.2, 39.7, 40.0, 39.2, 38.9, 39.3 (median 39.2) | 39.9, 35.4, 36.2, 38.7, 39.2, 38.2, 38.4 (median 38.4) |

FPS in this container without a GPU, rounds in turn, load average 2 to 3. The scene has no Lineman and no machine. The new build came out slightly lower and two of its rounds much lower; the last three pairs are level within about 1 FPS. Frame work is 2.6 to 3.2 ms against 2.6 to 2.8 ms (median). One more base round (38.5) is left out: another browser ran beside it.

**Wire, 24 turrets round one Lineman:** 101 bytes of state and 290 bytes of events, once, when all go off; nothing per tick while they are off. In and out in the worst rhythm: 0.51 KB/s (a Walker there costs 1.86 KB/s).

**Bots with 6 turrets, seeds 1 to 8, without → with Linemen** (`tools/sims/lineman.ts`):

| Bots | Waves cleared | Downs per run | Damage taken | Turret shots | Machines switched off | Time off |
| --- | --- | --- | --- | --- | --- | --- |
| 2 | 9.00 → 9.25 | 2.1 → 3.4 | 436 → 593 | 1941 → 2017 | 2.0 | 0.5 % |
| 4 | 8.63 → 8.63 | 5.5 → 6.6 | 790 → 968 | 2456 → 2570 | 4.3 | 0.9 % |

More downs and damage, the same waves. Bots kill nearly all of him before he reaches a turret; no run got stuck. Eight runs are few.

**Bots without those turrets, seeds 1 to 8, before → after** (he changes the cast a seed draws, so these are not the same runs):

| Bots | Waves cleared | Downs per run | Lost per run |
| --- | --- | --- | --- |
| 1 | 6.1 → 6.1 | 1.0 → 1.0 | 0.0 → 0.0 |
| 2 | 7.5 → 7.9 | 4.4 → 4.8 | 0.1 → 0.1 |
| 4 | 7.9 → 8.3 | 7.3 → 7.1 | 0.6 → 0.6 |

**Colours, median in the stills:** gloves hue 25, brightness 46 %; player two's ring hue 29, 91 %. Yellow hat hue 44, 55 %; event marker hue 36, 96 %. The hues are close; the signals are about twice as bright, and are lines and pins, not a hand or a head. Stills 397-amber, 398-online-second.

### Checks

- Browser (Chromium, phone emulation), solo at 844 x 390 and 568 x 320: every still in `docs/art/15-6-lineman/`. Online, one real room (`game/shoot-online.mjs`): both machines off on both phones, a third phone that joins late has them dark from its first picture, one that drops and comes back too; after his death all three have them on again after 2.0 s (first two phones 2.03 s, the late joiner 2.20 s, measured in the page from the first frame without him; one run).
- `gate:fast` green (7,021 tests, 62 skipped, build and cheat scan). The whole slow suite: 1,057 of 1,058, the one failure being the fuzz's light list above, green since (49 of 49); typecheck and lint run again after that test-only fix.
- **Not checked:** a real phone or GPU; the sounds by ear; in a browser: low effects, a drop and return in the build phase, an app switch, endless, the other cities.

### File List

- `_bmad-output/implementation-artifacts/15-6-lineman.md`
- `_bmad-output/implementation-artifacts/sprint-status.yaml`
- `apps/client/src/audio/animationSoundHooks.test.ts`
- `apps/client/src/audio/animationSoundHooks.ts`
- `apps/client/src/audio/busRouting.test.ts`
- `apps/client/src/audio/clips/clips.json`
- `apps/client/src/audio/clips/z_lineman_hum.mp3` (new)
- `apps/client/src/audio/clips/z_lineman_strike.mp3` (new)
- `apps/client/src/audio/clips/z_machine_off.mp3` (new)
- `apps/client/src/audio/placeholderSfx.ts`
- `apps/client/src/audio/recordedSfx.test.ts`
- `apps/client/src/audio/recordedSfx.ts`
- `apps/client/src/feedback/catalog.ts`
- `apps/client/src/feedback/sounds.ts`
- `apps/client/src/net/hordeBuffer.test.ts`
- `apps/client/src/net/mirrorPower.ts` (new)
- `apps/client/src/net/mirrorZombies.ts`
- `apps/client/src/render/BuildingView.ts`
- `apps/client/src/render/FloodlightView.ts`
- `apps/client/src/render/LinemanView.ts` (new)
- `apps/client/src/render/TurretView.test.ts`
- `apps/client/src/render/TurretView.ts`
- `apps/client/src/render/ZombieDeathView.ts`
- `apps/client/src/render/ZombieView.ts`
- `apps/client/src/render/buildingPower.test.ts` (new)
- `apps/client/src/render/charAnim.ts`
- `apps/client/src/render/city/charSheetSize.test.ts`
- `apps/client/src/render/city/charactersAtlas.ts`
- `apps/client/src/render/city/charactersFrames.ts`
- `apps/client/src/render/city/linemanArt.raster.test.ts` (new)
- `apps/client/src/render/city/linemanArt.ts` (new)
- `apps/client/src/render/city/newZombieFrames.ts`
- `apps/client/src/render/city/spriteArt.ts`
- `apps/client/src/render/city/spriteAtlas.ts`
- `apps/client/src/render/city/streetProps.json`
- `apps/client/src/render/city/zombieAnimArt.raster.test.ts`
- `apps/client/src/render/city/zombieAnimArt.ts`
- `apps/client/src/render/city/zombieAnimFrames.ts`
- `apps/client/src/render/darkness/EyesView.ts`
- `apps/client/src/render/darkness/darknessView.test.ts`
- `apps/client/src/render/darkness/fakeScene.testkit.ts`
- `apps/client/src/render/fx/atlas/fire.json`
- `apps/client/src/render/fx/atlas/matter.json`
- `apps/client/src/render/fx/atlas/molotov.json`
- `apps/client/src/render/linemanView.test.ts` (new)
- `apps/client/src/render/newZombiePlan.ts`
- `apps/client/src/render/newZombiePoses.ts`
- `apps/client/src/render/objectiveView.testkit.ts`
- `apps/client/src/render/powerLook.ts` (new)
- `apps/client/src/render/statusModel.ts`
- `apps/client/src/render/zombieAnimPlan.ts`
- `apps/client/src/render/zombieDeath.test.ts`
- `apps/client/src/render/zombieGore.test.ts`
- `apps/client/src/scenes/GameScene.ts`
- `apps/client/src/scenes/NewZombieCard.ts`
- `apps/client/src/scenes/castCue.ts`
- `apps/client/src/sim/NetSimHost.power.test.ts` (new)
- `apps/client/src/sim/NetSimHost.ts`
- `apps/server/src/net/eventInterest.test.ts`
- `apps/server/src/net/eventInterest.ts`
- `apps/server/src/rooms/RunRoom.lineman.test.ts` (new)
- `apps/server/src/rooms/schema/RunState.ts`
- `apps/server/src/rooms/schema/syncState.test.ts`
- `apps/server/src/rooms/schema/syncState.ts`
- `apps/server/src/run/linemanBandwidth.test.ts` (new)
- `docs/art/15-6-lineman/README.md` (new)
- `docs/art/15-6-lineman/game/shoot-online.mjs` (new)
- `docs/art/15-6-lineman/game/shoot-solo.mjs` (new)
- `docs/audio/audio-spec.md`
- `docs/ideas/new-zombies/bestiary.md`
- `docs/native/protocol-log.md`
- `packages/shared/src/bots/botPolicy.ts`
- `packages/shared/src/bots/headlessRun.ts`
- `packages/shared/src/buildings/buildingSystem.ts`
- `packages/shared/src/buildings/buildings.ts`
- `packages/shared/src/buildings/smartTurret.ts`
- `packages/shared/src/buildings/turret.ts`
- `packages/shared/src/config/balance.test.ts`
- `packages/shared/src/config/balance/bots.json`
- `packages/shared/src/config/balance/waves.json`
- `packages/shared/src/config/balance/zombies.json`
- `packages/shared/src/config/balanceSchema.ts`
- `packages/shared/src/core/simEvents.ts`
- `packages/shared/src/core/worldSnapshot.ts`
- `packages/shared/src/decay/lightState.ts`
- `packages/shared/src/index.ts`
- `packages/shared/src/net/messages.ts`
- `packages/shared/src/net/netEvents.test.ts`
- `packages/shared/src/net/netEvents.ts`
- `packages/shared/src/net/stateView.ts`
- `packages/shared/src/player/slow.test.ts`
- `packages/shared/src/run/runStateMachine.ts`
- `packages/shared/src/save/migrations.test.ts`
- `packages/shared/src/save/restore.ts`
- `packages/shared/src/save/runSave.coverage.test.ts`
- `packages/shared/src/save/runSave.ts`
- `packages/shared/src/waves/cast.test.ts`
- `packages/shared/src/waves/waveDirector.test.ts`
- `packages/shared/src/zombies/carCorner.test.ts`
- `packages/shared/src/zombies/downtown.fuzz.test.ts`
- `packages/shared/src/zombies/lineman.test.ts` (new)
- `packages/shared/src/zombies/lineman.ts` (new)
- `packages/shared/src/zombies/linemanRunSim.test.ts` (new)
- `packages/shared/src/zombies/screamer.test.ts`
- `packages/shared/src/zombies/linemanMeets.test.ts` (new)
- `packages/shared/src/zombies/zombiePool.ts`
- `packages/shared/src/zombies/zombieTypes.ts`
- `tools/audio/clips.py`
- `tools/checks/epic14SoundWiring.test.ts`
- `tools/sims/lineman.ts` (new)
- `docs/art/15-6-lineman/readability/*.png` (new, sheets 390 to 398)

## Senior Developer Review (AI)

2026-12-25, a fresh agent on `e111a7e8`. No high. The power rule (32,400 ticks against a second implementation, 0 mismatches), the online picture, speed and memory hold. All findings below are fixed.

| | Finding | Fix |
| --- | --- | --- |
| F1 medium | The endless vote opened with machines off and nothing brought them back; a save made there restored them off, also after Stay | `openEvacVote`, `endRun` and `startExtract` switch every machine on, as `startBuild` does. A restored machine that is off keeps its clock (`someOff`). The comments that said "never saved" are corrected |
| F2 | His fall showed picture 2, 3, 2, 3 | After the fall it never goes back to an earlier picture |
| F3 | The first shot after the power came back was drawn 20 degrees aside | The barrel is on the shot's line as soon as the turret has fired |
| F4 | A lamp coming back beside a lit one made the shared light flicker | The shared light is as bright as the brightest lamp in it |
| F5 | The machines' end was heard once a second for the whole map, at the last machine | Once a second for each Lineman, at the machine nearest to him |
| F6 | A change for a machine not yet in the World was marked as shown | It waits until the machine is there |

**Tests added:** the order Lineman before turrets, the second Lineman's generation, `off` written on change only, state bytes while off, the machine's place in the events' reach (also one sold in the same tick), the hum's end (dying while feeding; his slot taken over), the lamp's dark bar (gone with the lamp, lifted with it), the turret's glow untinted, more dying lamps than pools, through walls (AC 2), a car alarm, off during the last-5 rush, a Smart turret at 9.99 and 10.01 m, a power failure with and without the Generator. Fuzz: seed 4134 with the first eleven types is a case of its own, so the check for shut-in Looters keeps a positive example.

26 deliberate breaks, one for each fix and nearly every new test: 22 failed a test at once, the other 4 after the tests were tightened. Not broken on purpose: the car alarm, rush and power failure cases (they check that rules work together) and the byte limit.

**Small ones:** `POWER.dyingS` and `LINE.flash.aheadM` are gone (nothing read them; it is dark after 0.28 s). The second picture of his hit, baked and never shown, is now shown between the pull back and the arms across. `BuildingView.update` has its comment back. The README says which stills exist only at 844. The sounds stay at factor 2.1 instead of the page's 2.4: with 2.4 the machines' end and his hit peak 2.8 dB above the Screamer's scream, over the epic's limit of 2 dB.

**A fort that nobody leaves (the reviewer's measurement: 30 Walkers, 60 s):**

| Turrets | Off for |
| --- | --- |
| 1 or 2 auto-turrets | 52 to 54 s |
| 4 auto-turrets | 5.5 s |
| 6 auto-turrets | 3.4 s |
| Smart turrets | never |

Mostly the turrets kill him themselves before he is in reach.

**Checks after the fixes:** `gate:fast` green (7,042 tests, 62 skipped, build and cheat scan); the whole slow suite, 1,059 of 1,059. Browser again: solo 844 x 390 (off, his death, his hit) and the online room, all ok, machines back after 2.0 s (the script's own timer says 1.6 to 1.8 s: it starts late). The stills stay: none was taken at a moment that the fixes change. Not looked at in a browser: the endless vote, two lamps sharing a light, the first shot after the power is back (tests only); the sounds were not listened to.

**Re-review, round 1 (2026-12-25, `2d435d9` and `5ba23bc`):** clean. F1 to F6 are fixed, and the 2.0 s confirmed (39 to 40 ticks). Three low test gaps, closed, each test failing without its guard: the barrel part-way up with nobody to shoot at; a machine that goes off within the second isn't heard late; a new Lineman in a reused slot is heard in his own right.

## Merge with 15.4 and 15.5 (2026-12-25)

**Numbers:** zombie type 11 → 12, protocol 13 → 14, pose `NOW_FEED` 7 → 9 (the Stalker has 6 and 7, the Firefighter 8). Events 175 and 176, eye kind 5, sheets 390 to 398 and the save version were free and stay. No new bit in the horde record.

**Resolved by hand, beyond keeping both lists**

- `newZombiePlan.ts`: the blow of both men is one function now, with 15.5's timing (pull back, wide, across, home). Sampled every millisecond: the Firefighter's is the same as master's, the Lineman's the same as before the merge (up to rounding).
- `charactersFrames.ts`: the picture density of the Stalker, the Firefighter and the Lineman comes from one place (`walkPxPerR`).
- `botPolicy.ts`: the Lineman's rank sits inside 15.4's new order; staring at a Stalker and putting the flame weapon away are untouched.
- `smartTurret.ts`: a Lineman counts like a running Stalker (the nearer one first) and comes before a frozen one.

**Behaviour changed in the merge:** his flash and his hit now stop with Epic 15's other sounds when the scene ends or the page is hidden.

**New tests** (`linemanMeets.test.ts`): a frozen Stalker beside a turret leaves it on, with a Lineman it goes off; the Smart turret's order; the last two of a wave are a Stalker and a Lineman and a bot ends it; a burning car and a floodlight go dark in one tick, each by its own zombie.

**Pinned again, with the cause**

- `carCorner` digest 1179533882 → 1396523729: only `balance.version` and a 13th place in the per-type counts (with master's version string and 12 places the old one comes back).
- `migrations`, `waveDirector`: a 13th place. `busRouting`: 8 loops. `zombieAnimArt.raster`: 388 + 69 = 457 pictures.
- `downtown.fuzz`: with thirteen types layout 4105 drew two Looters, one shut in an alley by a barricade. Looters share one way round walls (`wayOut.ts`), because a wave has only one, so the other waited for ever (taken alone it arrives after 521 ticks). The fuzz now draws one Looter at most, as a wave does. The shut-in one stays, as the list's example, checked with a second search. Seed 4134 with eleven types still holds.

**Checks:** `gate:fast` green on the merge (7,190 passed, 62 skipped, build and cheat scan). Slow suite once: 1,076 of 1,077, the one being the fuzz's list above; that file alone after its change: 50 of 50. After `gate:fast` only that slow test, a still script and this file changed. Browser: solo 844 (off, death, hit) and the online room with a late joiner and a return, all ok. The stills stay: no picture changed. Not measured again after the merge: FPS, texture memory, bot runs.

## Choice 24 B (designer 2026-12-25): the machines wait the 2 s

"They still wait the 2 seconds, same as in the middle of a wave."

- `runStateMachine.ts`: the build phase, the vote and the extraction no longer switch everything on (`allMachinesOn`); the clock of each machine runs on. The vote and the extraction don't run the buildings, so `updateRun` counts the clocks there. The results still switch everything on at once: nothing runs any more.
- No new event, no new number, no new protocol or save version.
- **Tests** (`lineman.test.ts` "24 B", `linemanRunSim.test.ts`, `RunRoom.lineman.test.ts`): exactly 2 s into the build phase; a skipped build phase, staying after the vote, the extraction, the results; saved and restored in the build phase and in the vote; moved and sold; online, and who joins in that build phase. Four deliberate breaks each failed a test.
- **Seen in the real game** (`docs/art/epic-15-choices-2/README.md`, stills 424 and 425): solo all three machines back 2.00 s after his death, in one tick, his last cable end dark at the next drawn step; Restart in those 2 s starts with machines on; online back after 1.99 s and 2.02 s on two phones (there the wave was ended by a cheat as he died).
- **Not checked:** by ear; on a real phone; the vote and the extraction in a browser (tests only).

## Icon above a turret that is off (designer 2026-12-25, "Add an icon above turret downed"): proposal

Not in the game. Three code-drawn icons over the real game (stills 422, 423, 426, 427, `docs/art/epic-15-choices-2/`): A crossed-out plug, B crossed-out bolt, C power sign (recommended). Choice 23 A stays. The designer picked **36 B** (the crossed-out bolt) and **37 A** (floodlights too) on 2026-12-25.

## Choices 36 B and 37 A: the icon, built

- **Picture:** `fx_status_nopower_a` in the status icons' atlas (`docs/art/photoreal-5/src/status-off.ts`, `npm run art:fx`; the 20 older pictures are the same pixel for pixel). Badge and sign in one picture, one sprite a machine. It goes on the graphics card through `addGeneratedTexture`, as the whole atlas does.
- **Against the picked still:** same badge, bolt, stroke, size, place and blue. At 568 the first drawing could read as a star, so the bolt is fuller, taller and all white, the stroke plain blue and longer, the gap thinner (still 428, side by side).
- **When:** `PowerLook` (the machine's own flicker) says it: it pops in from 0.28 s, as the last light goes, in 0.12 s; it fades in 0.15 s when the power is back. Off for less than that: no icon. Who joins or comes back sees it at once.
- **Where** (`MachineOffIcons.ts`, drawn by `LinemanView`): on the top edge of every turret and floodlight that is off, 0.48 m above its middle (choice 39, below); over the darkness, like the status icons; not through the fog, where the machine doesn't show either.
- No rule, number, event, protocol or save change. If the atlas didn't load, there is no icon and the machine still goes dark.
- **Tests** (`machineOffIcons.test.ts`, 14): nine deliberate breaks each failed at least one.
- **Seen in the real game:** 844 and 568, lit and unlit, normal wave and blackout, whole and damaged, coming and going (428, 429), with `?fx=low`; online on two phones and one that joined while they were off (430).
- **Not checked:** a real phone; in the fog in a browser (test only).

### Review of PR #98 (2026-12-25), fixed

- **M1, choice 39:** at 0.92 m (1.24 m when damaged) the icon of the lower of two stacked turrets stood on the upper one. Now 0.48 m, whole or damaged. Two machines 1 m apart have their middle at 0.5 m, so it must stay under that to be nearest to its own. A damaged turret's bar stays free above the icon, a lamp's below it: no special case is left. Tests with two stacked machines; heights of 0.52, 0.57 and 0.92 fail them. Still 437; 428 and 429 taken again.
- **L1:** `check-no-power-online.mjs` waits on each phone until its machines are dark. **L2:** the README's title. **L3** (under the HUD near the top of the screen): accepted.

## Change Log

- 2026-12-25: built (rules, wire, art, sound, bots, tests, stills, measurements).
- 2026-12-25: review findings fixed (F1 to F6, missing tests, small ones).
- 2026-12-25: master merged (15.4 Stalker, 15.5 Firefighter): type 12, protocol 14.

**Merged** 2026-12-25 as `c60ad708` (PR #93, gate green on `a28332dc`). The hand-resolved part of the merge with 15.4 and 15.5 was read by the main session. Not verified: a real phone, the sounds by ear.
- 2026-12-25: choice 24 B built.
- 2026-12-25: choices 36 B and 37 A built (the icon over machines that are off).
- 2026-12-25: review of PR #98 fixed; choice 39: the icon sits on its own machine.
