---
baseline_commit: df459d2
---

# Story 15.5: Firefighter

Status: done

**Gate: 15.3 Looter is on master.** Read `epic-15-brief.md` first: it holds what every story of the epic does (type, wire, art bake, sounds, dev switch, standard tests, review). May be built beside 15.4.

## Story

As a player, I want a zombie fire doesn't solve, so that a fire-only team has to adapt.

## Acceptance criteria

1. 70 HP, 1.1 m/s, hits for 15 every 1.5 s, at most 2 alive.
2. No fire hurts it: flamethrower, gas torch, molotov, burning, car fires. Bullets, blades, traps and blasts do.
3. **Within 3 m of it fire goes out:**
   - a flamethrower or gas torch jet stops at the edge of the circle, for everybody: nobody inside or behind it takes flame damage or catches fire, the Behemoth and teammates included (behind the circle: main session's choice 16; the Behemoth and teammates: choice 18; designer's review pending; see "Changed against the plan");
   - burning zombies inside go out;
   - a molotov fire that reaches into the circle goes out for good in 0.5 s.
4. **Burning cars go out too, for good** (designer 2026-12-24: "No, shouldn't burn to."): when a car fire's edge is within 3 m of it, the fire dies in 0.5 s and never comes back in that run. The street there is darker in a blackout, and the way through is free for everyone.
5. When it dies, fire works again at once.

So every fire in the game gives way to it, as `epics.md` says.

## Rules in detail

- One helper, `inColdAir(world, x, y)` in `zombies/firefighter.ts`: false at once when none lives (a counter kept at spawn and death, no scan per tick). Zombies only: a body is inside when its centre is.
- `combat/flame.ts › flameTick`: a zombie inside, or one whose straight line from the flamer crosses the circle, is skipped (no pulse, no ignite) and its clock doesn't run. Teammates: the same. The Behemoth is hurt only when drawn flame reaches its body. (Molotovs and car fires never hurt it: 6.5 D4.) *(Was: "The Behemoth and teammates in the cone: unchanged". Corrected: the picture stopped the jet at the circle while the damage went on behind it.)*
- The jet's drawn length: cut at the circle on the same straight line from the flamer, computed by the phone from the zombies it draws; no wire. What counts is the rule above, with the rewound position for the shooter like every shot.
- `updateIgnites`: inside → `igniteTicks` = 0. The burning bit leaves the wire by itself.
- `decay/fire.ts › updateFires`: zombies inside take nothing from car fires or molotovs (the 0.5 s while they die).
- **Car fires:** use what is there. `world.decay.firesOut` is the mask of fires that are out: synced (`decayFiresOut`), saved, and read by the decay system at later stages. Set the fire's bit through `applyDecayStage(world, stage, variants, firesOut | bit)`, once per fire, never by editing `decay.fires`. Lights, zombie ways, damage, late joiners and resumed runs then follow by themselves; test each.
- **Two things that so far only happened between waves now happen in one:** `applyDecayStage` rebuilds the ways' fire costs, and the phone redraws the city picture (tens of ms, `CityView.ts`). Check that the call moves no cover, wall or building when only the mask changes, and that a phone doesn't stutter: if it does, take only the flames off at once and redraw the ground at the next build phase. Measure at 4× slowdown.
- A fire lit at a later decay stage is a new one and burns, until a Firefighter comes near.
- Molotovs: when a live zone's shape is within 3 m of it (`sdMolotovZone` at its centre < 3), set the zone's remaining time to at most 0.5 s and emit `molotov.doused` with the zone id. Zones have no state on the wire: a phone that missed the event would go on drawing a dead fire, so joining and coming back must get the shortened time too. A new molotov thrown at it burns its 0.5 s: the player sees why.
- Flow field: its way still avoids car fires (the shared field), so it puts out those it passes and doesn't go looking for them.

| Where | Firefighter |
| --- | --- |
| Last-5 rush, scream, car alarm | as a Walker; `hearsScream` true |
| Smart turret, aim assist | normal |
| Bots with a flame weapon | swap to their other weapon within 6 m of it; with no other weapon they keep away and a teammate shoots |

Fire-only players are never stuck: the starting pistol, blades and grenades work. Check that no loadout can be flame weapons only; if one can, tell the designer. *(One could: Gas torch bought over the Pistol, then a Flamethrower. main session's choice 14: a second flame weapon replaces the first. **Undone by the designer 2026-12-25, 14 B: "leave the shop as it is"; a player can own only fire. Bots keep the rule.**)*

## Art and sound

FF-A, FF-B, FF-C: `walk`, `smother` (fire within 3 m: the phone sees it itself), `strike`, `death`. Cold mist low on the ground to 3 m, thin and grey, never pick-up white, under the bodies; its edge is where fire ends. `?fx=low` keeps the edge only. FF1-B every 3 to 5 s when near, FF2-B when something goes out (at most one per second).

## Extra tests

- Every fire source against it, and against a Walker at 2.9 m and 3.1 m.
- Burning cars: out at 2.99 m from the edge and not at 3.01 m; still out after the next decay stage, a late join and a resume; the blackout light goes with it; no building or wall moves.
- Two of them overlapping; one dies in the middle of a jet.
- Kill pay of a burning zombie that is put out and shot later.
- A fight with only flamethrowers and pistols, 2 bots: waves still end.

## Open for the designer

The rules and numbers above were approved on 2026-12-24. Waiting for the designer's review, all built as the main session chose: 14 (a second flame weapon replaces the first), 16 (nobody behind the circle burns), 17 (the thin grey mist), 18 (the jet stops for the Behemoth and teammates too).

## Tasks / Subtasks

- [x] 1. The type: stats, schema, cast, alive list, `inColdAir`
- [x] 2. Fire gives way: jets, burning zombies, molotovs, car fires; bots; each rule with a Walker control
- [x] 3. Wire: `fire.doused`, `molotov.doused`, live molotov zones for who joins or comes back
- [x] 4. The city: flames off at once, ground at the next build phase if it stutters
- [x] 5. Art: looks, poses, cold mist, cut jets, card, feedback page
- [x] 6. Sounds
- [x] 7. Room tests, whole runs, bot runs, measurements, stills

## Dev Agent Record

### Notes

- **Rules:** `zombies/firefighter.ts` is the one place that knows the cold air: `inColdAir` (a point), `coldOnWay` (a straight line), `douseFires` (car fires and molotovs). A counter of living Firefighters makes it free when there is none. Numbers in `zombies.json › firefighter.cold`.
- **Jets:** for zombies and teammates the straight line from the flamer decides. The Behemoth is wide, so 65 rays over the part of the cone where flames are drawn look for one that reaches its body before the cold air. A flamer who stands inside the circle burns nobody.
- **Wire:** events 170 `fire.doused`, 171 `molotov.doused`, 172 `molotov.burning` (the living molotov fires, to one phone when it joins or comes back). Zombie type 11, protocol 12 → 13 after the merge with 15.4 (row in `protocol-log.md`). The save format stays 7: `firesOut` was saved already.
- **A car fire that goes out in a wave** no longer rebuilds the map: only its flames, light and way cost go. The city picture is not drawn again in the wave; where the ground shows the fire's light (flood, or the drawn fallback) that waits for the next build phase.
- **Sounds:** both credits checked at freesound (CC0). Gain as the Looter's; peaks within 2 dB of the scream's.

### Changed against the plan

- **An approved line changed: "The Behemoth and teammates in the cone: unchanged".** Now the jet stops for everybody (designer's 18 A). Reason: the picture stops the jet at the circle, and the boss behind it went on losing health with no flame on it. Now drawn flame on its body means damage, and none means none; the edge is tested. In still 383 it loses 0. Only the jet changed: molotovs and car fires never hurt the Behemoth, before or now (6.5 D4).
- **Zombies behind the circle** don't burn either, for the same reason (designer's 16 A).
- **The shop changed:** a second flame weapon replaces the first, at the shop and at the supply crate (main session's choice 14, own commit `cd823e6`; **undone for players 2026-12-25, designer's 14 B**). Before, Gas torch over the Pistol and then a Flamethrower gave a player only fire; since 14 B that is so again.
- **The mist** (designer's 17 A) rolls out when fire first comes near him and stays until he falls. It is thinner while it rolls out, so it is never pick-up white. Who joins later sees it roll out again.
- **The new-zombie card can't cover the boss bar in a real run:** new types arrive only in waves 4 to 9, never in endless; the Behemoth comes in wave 10 and every fifth after. `cast.test.ts` checks 300 seeds over 60 waves. Only the dev switch or an admin can bring both together.

### Found in the browser, not by a unit test

- **The Behemoth lost health with no flame on it** even with the straight-line rule: the damage cone is wider than the drawn jet. Hence `JET_FLAME_SHARE`, held to the drawing by a test.
- **Eyes in a blackout** sat behind the helmet. They are at its front edge now, for all three looks (still 388).

- **A white ball of mist at his feet** for the first half second, with all puffs of the page on one spot (90% of the street hidden). Fixed in `70378c1`; the first 384 stills were older than that and still showed it, and are taken again. Measured from the drawn puffs in every frame, for a burning zombie, a car, a jet, a molotov and a late joiner online: at most 17% hidden, no more while it rolls out than after. Two of him 1 m apart: 26%, also steady. A test holds the ceiling for each.

### The merge with 15.4 Stalker

- He is type 11 (was 10), protocol 13. Both lists kept everywhere; no rule of either story changed.
- One clash no conflict mark showed: both stories had taken number 6 for a pose (`NOW_SMOTHER`, `NOW_STILL`). His is 8 now.
- His two sounds stop with the others at the scene's end and when the page hides (`EPIC15_VOICES`); tested.
- New tests: a frozen Stalker in the cold air and in a molotov's fire, a bot facing both; and for 15.4, a new Stalker in the same slot, frozen at the same place, faces the player.
- **Behaviour, own commit:** the second picture of his backhand was baked and never shown (found by 15.6's builder). It shows now between the pull back and the hit; the blow is as long as before. Still 386 `backhand-out`.

### Tests changed, and why

- `carCorner` digest: only the balance version string and one more place in the per-type counts (checked again on the merge with 15.4: with master's string and 11 places master's 582302106 comes back; now 1179533882).
- `waveDirector` "F4": a cast has four places, so the new type gets a run of its own.
- `downtown.fuzz`: it draws from all zombie types, so a twelfth changes the layouts, and no Looter is shut in by barricades any more (checked: drawing from the first eleven gives master's seed 4134 again). In some layouts a Firefighter puts both burning cars out before the test's own end of the fires; it accepts that only when one was in the layout.
- `supplyDrop`: `crateOutcome` takes the balance too. `heavyMelee`: the rewound view holds the Firefighters' ids.
- `balance`, `cast`, `migrations`, `screamer`, `slow`, `waveDirector` and the look lists: one more type. `zombieAnimArt.raster`: 322 → 388 pictures.
- Every new guard was taken out once and its test failed. One guard in `mirrorDecay.ts` had no effect and was removed.

### Measured

| | Before (`6354d5c`) | After |
| --- | --- | --- |
| Characters, cast Looter, Riot, Sleeper: textures / kept copies | 48.6 / 25.8 MB | 48.6 / 25.8 MB |
| Cast Looter, Firefighter, Sleeper | | 55.2 / 30.8 MB |
| `?stress=150`, two rounds in turn | 44.3, 42.6 FPS | 43.4, 42.4 FPS |

FPS in this container without a GPU; frame work 2.0 to 2.1 ms (median) on both.

**A car fire going out in a wave, 4× CPU slowdown, 28 zombies** (`game/hitch.mjs`, frame work in ms, median / longest):

| Fire | Before | The 1.2 s it goes out | After |
| --- | --- | --- | --- |
| First | 17.0 / 36.4 | 18.9 / 35.1 | 18.9 / 30.8 |
| Second | 12.6 / 19.4 | 13.7 / 21.6 | 13.2 / 28.5 |

No stutter: its longest frame is no longer than the ones around it.

Bots, seeds 1 to 8 as in 15.3, not retuned (he changes the cast a seed draws, so these are not the same runs):

| Bots | Waves cleared | Downs per run | Lost per run | Cleared wave 10 |
| --- | --- | --- | --- | --- |
| 1 | 6.1 → 6.1 | 1.0 → 1.0 | 0.0 → 0.0 | 0 → 0 |
| 2 | 8.3 → 7.5 | 5.4 → 4.4 | 0.3 → 0.1 | 2 → 2 |
| 4 | 8.4 → 7.9 | 7.6 → 7.0 | 0.6 → 0.5 | 1 → 0 |

Eight runs are few, so seeds 9 to 24 as well:

| Bots | Waves cleared | Downs per run | Lost per run |
| --- | --- | --- | --- |
| 2 | 7.6 → 7.8 | 3.8 → 4.2 | 0.0 → 0.0 |
| 4 | 9.1 → 9.0 | 7.0 → 7.1 | 0.4 → 0.3 |

Over all 24 seeds the waves cleared are 7.8 → 7.7 (2 bots) and 8.9 → 8.6 (4 bots): no clear change. Fewer runs with 4 bots clear wave 10: 3 of 24 → 0 of 24. That is the cast draw and chance, not him: the reviewer ran seeds 25 to 48 too (4 clears with him, 4 without), and with his cold air shrunk to 1 cm the counts stay 0 and 4. Measured again after the review, when bots began to take their flame weapon back: only the downs and losses with 4 bots moved a little.

Whole runs with him in every wave (`firefighterRunSim`): 4 bots put car fires out for good; 2 bots with Flamethrower and Pistol change weapons and every wave ends, also with a Behemoth in waves 3 and 6.

**On the merge with 15.4**, bots, seeds 1 to 24, master (`302e43cc`) → with him:

| Bots | Waves cleared | Downs per run | Lost per run | Cleared wave 10 |
| --- | --- | --- | --- | --- |
| 1 | 5.6 → 5.5 | 1.0 → 1.0 | 0.0 → 0.0 | 0 → 0 |
| 2 | 7.8 → 7.9 | 4.4 → 4.3 | 0.1 → 0.2 | 3 → 3 |
| 4 | 9.0 → 9.0 | 8.3 → 8.0 | 0.5 → 0.3 | 5 → 6 |

All 72 runs came to an end; none stalled.

### Checks

- Browser (Chromium, phone emulation), solo at 844 x 390 and 568 x 320: every still in `docs/art/15-5-firefighter/`, low effects, blackout, the shop. Online: two phones and a third that joined later (car fire out on both, jet cut and mist on both, the same fires for who joined later). Run again on the final code. The Behemoth and a teammate behind the cold air were not played online in a browser.
- `gate:fast` green after the review fixes (6,985 tests, 62 skipped, build and cheat scan). The whole slow suite after them: 1,056 of 1,056. The feedback art check is green. On the merge with 15.4: `gate:fast` green (7,099 tests, 62 skipped); the whole slow suite 1,071 of 1,072, the one failure being the fuzz's list above, green since (49 of 49).
- After the review fixes, in a browser: a fire going out during a street bake and before its upload, and the cut jet in a blackout, solo. The other fixes are held by tests only; the stills were not taken again.
- After the merge: the backhand's four pictures in turn, a Stalker beside him, and the online script again (all of its checks pass), in a browser. The other stills were not taken again: their pictures did not change.
- **Not checked:** a real phone or GPU; the sounds by ear; in a browser: a drop and return (room test only), a teammate's flame beside him, an app switch, endless, the other cities.
- The wire bots of `tools/bots/botClient.ts` don't keep away from Firefighters or change weapons for them; the run bots do.
- `RunRoom.ping.test.ts` "P4" failed once: a race in that test, older than this story. Fixed in its own commit (`4c99d111`): red with a 120 ms wait before, green with the same wait after.

## Senior Developer Review (AI)

2026-12-25, a fresh agent: 0 high, 1 medium, 7 low. Rules, shop, art and speed hold. All fixed; each fix was taken out once and its test failed.

| | Finding | Fix |
| --- | --- | --- |
| [x] M1 | A teammate the cold air protects still showed the BURNING icon | The icon asks for the straight way from the flamer's centre, as the damage does. Solo and online; inside, behind, beside, and a flamer standing in it |
| [x] L1 | Online, the ring of a burning zombie behind the circle started again at every pulse | The same line, per jet |
| [x] L2 | With any Firefighter alive the Flamethrower lost its thin edge on the Behemoth | Only when some cold air reaches into the cone. Tested over a sweep of aims, both weapons |
| [x] L3 | Who came back in the build phase could keep old molotov fires on screen | They are told what burns in every phase of a run |
| [x] L4 | A hiss for a zombie that had burnt out while no Firefighter lived | What the view remembered is forgotten when none lives |
| [x] L5 | A bot never took its flame weapon back | It does once none is within 8 m (`bots.json`: `coldM` 6 + `coldBackM` 2), and only a weapon it put away itself |
| [x] L6 | A fire that went out during a sliced bake took the full path | Proven in a browser first: flames gone at once, the bake started again; at a waiting upload, two bakes in one frame. Now the flames fade, the bake goes on and uploads once (same browser run, and a test) |
| [x] L7 | In a blackout the jet's light was longer than the cut jet | It ends where the cold air begins |

**Guards that no test held** now have one each: the mirror's `noteCold` and `coldCount = 0`; the rewound view for the Behemoth, a teammate and a lying Sleeper; the torch's whole cone; the ages of `fire.doused`, `molotov.doused` and `molotov.burning`; the patch's variants; the next molotov's fade; the floor light's length; the burnt death a Firefighter never has; `live` on the hiss; mist off the screen; the ground made again later; `swapTicks`; `dyingTicks` in the digest. Removed as without effect: `obstacles.stage` in `mirrorDecay.ts` (it only changes together with `decay.stage`). The early way out in `flameOnBoss` became the rule of L2.

**Re-review, round 1** (commits `a5977f16`, `ab803d18`): no high or medium. Taken along: the light's disc still reached half its length into the cold air (L7, now it ends at its edge); tests for a sold flame weapon, the scene handing the cold air to the darkness, and the nozzle in the cone's reach. Checked by the main session.

The mist's ceiling for two Firefighters now really has two mists (128 puffs), for a jet too.

`carCorner` digest re-pinned: `coldBackM` changes the balance version, nothing else (with the old version string the old digest comes back).

### File List

- `_bmad-output/implementation-artifacts/15-5-firefighter.md`
- `apps/client/src/audio/animationSoundHooks.test.ts`
- `apps/client/src/audio/animationSoundHooks.ts`
- `apps/client/src/audio/busRouting.test.ts`
- `apps/client/src/audio/clips/clips.json`
- `apps/client/src/audio/clips/z_fire_doused.mp3` (new)
- `apps/client/src/audio/clips/z_firefighter_breath.mp3` (new)
- `apps/client/src/audio/placeholderSfx.ts`
- `apps/client/src/audio/recordedSfx.test.ts`
- `apps/client/src/audio/recordedSfx.ts`
- `apps/client/src/feedback/catalog.ts`
- `apps/client/src/net/mirrorDecay.test.ts` (new)
- `apps/client/src/net/mirrorDecay.ts`
- `apps/client/src/net/mirrorZombies.test.ts` (new)
- `apps/client/src/net/mirrorZombies.ts`
- `apps/client/src/render/FirefighterView.ts` (new)
- `apps/client/src/render/FlameView.ts`
- `apps/client/src/render/MolotovView.ts`
- `apps/client/src/render/ZombieView.ts`
- `apps/client/src/render/charAnim.ts`
- `apps/client/src/render/city/CityView.ts`
- `apps/client/src/render/city/FireView.ts`
- `apps/client/src/render/city/charSheetSize.test.ts`
- `apps/client/src/render/city/charactersAtlas.ts`
- `apps/client/src/render/city/charactersFrames.ts`
- `apps/client/src/render/city/firefighterArt.raster.test.ts` (new)
- `apps/client/src/render/city/firefighterArt.ts` (new)
- `apps/client/src/render/city/cityFiresOut.test.ts` (new)
- `apps/client/src/render/city/linemanKit.ts` (new)
- `apps/client/src/render/city/newZombieFrames.ts`
- `apps/client/src/render/city/slicedBake.ts`
- `apps/client/src/render/city/spriteArt.ts`
- `apps/client/src/render/city/spriteAtlas.ts`
- `apps/client/src/render/city/stageFilter.test.ts`
- `apps/client/src/render/city/stageFilter.ts`
- `apps/client/src/render/city/streetProps.json`
- `apps/client/src/render/city/zombieAnimArt.raster.test.ts`
- `apps/client/src/render/city/zombieAnimArt.ts`
- `apps/client/src/render/city/zombieAnimFrames.ts`
- `apps/client/src/render/coldAir.ts` (new)
- `apps/client/src/render/darkness/EyesView.ts`
- `apps/client/src/render/darkness/darknessPlan.test.ts`
- `apps/client/src/render/darkness/darknessPlan.ts`
- `apps/client/src/render/darkness/darknessView.test.ts`
- `apps/client/src/render/darkness/fakeScene.testkit.ts`
- `apps/client/src/render/eventMarkers.ts`
- `apps/client/src/render/fireViews.test.ts`
- `apps/client/src/render/firefighterPlan.ts` (new)
- `apps/client/src/render/firefighterView.test.ts` (new)
- `apps/client/src/render/flameJet.test.ts`
- `apps/client/src/render/flameJet.ts`
- `apps/client/src/render/fx/atlas/fire.json`
- `apps/client/src/render/fx/atlas/matter.json`
- `apps/client/src/render/fx/atlas/molotov.json`
- `apps/client/src/render/groanCue.ts`
- `apps/client/src/render/molotovConeLook.ts`
- `apps/client/src/render/molotovFx.test.ts`
- `apps/client/src/render/molotovFx.ts`
- `apps/client/src/render/newZombiePlan.ts`
- `apps/client/src/render/newZombiePoses.ts`
- `apps/client/src/render/stalkerView.test.ts`
- `apps/client/src/render/statusModel.probe.test.ts`
- `apps/client/src/render/statusModel.test.ts`
- `apps/client/src/render/statusModel.ts`
- `apps/client/src/render/zombieAnimPlan.ts`
- `apps/client/src/render/zombieDeath.test.ts`
- `apps/client/src/render/zombieGore.test.ts`
- `apps/client/src/scenes/GameScene.ts`
- `apps/client/src/scenes/NewZombieCard.ts`
- `apps/client/src/scenes/castCue.ts`
- `apps/client/src/sim/NetSimHost.fire.test.ts`
- `apps/client/src/sim/NetSimHost.ts`
- `apps/client/src/ui/ShopScreen.tsx`
- `apps/client/src/ui/shopStore.test.ts`
- `apps/client/src/ui/shopStore.ts`
- `apps/server/src/net/eventInterest.test.ts`
- `apps/server/src/net/eventInterest.ts`
- `apps/server/src/rooms/RunRoom.firefighter.test.ts` (new)
- `apps/server/src/rooms/RunRoom.ping.test.ts`
- `apps/server/src/rooms/RunRoom.ts`
- `docs/art/15-5-firefighter/README.md` (new)
- `docs/art/15-5-firefighter/game/hitch.mjs` (new)
- `docs/art/15-5-firefighter/game/mist-peak.mjs` (new)
- `docs/art/15-5-firefighter/game/shoot-online.mjs` (new)
- `docs/art/15-5-firefighter/game/shoot-shop.mjs` (new)
- `docs/art/15-5-firefighter/game/shoot-solo.mjs` (new)
- `docs/audio/audio-spec.md`
- `docs/ideas/new-zombies/bestiary.md`
- `docs/native/protocol-log.md`
- `packages/shared/src/bots/botPolicy.ts`
- `packages/shared/src/bots/botShop.test.ts`
- `packages/shared/src/bots/botShop.ts`
- `packages/shared/src/bots/headlessRun.ts`
- `packages/shared/src/combat/flame.ts`
- `packages/shared/src/combat/heavyMelee.test.ts`
- `packages/shared/src/combat/loadout.ts`
- `packages/shared/src/combat/rewind.ts`
- `packages/shared/src/config/balance.test.ts`
- `packages/shared/src/config/balance/bots.json`
- `packages/shared/src/config/balance/waves.json`
- `packages/shared/src/config/balance/zombies.json`
- `packages/shared/src/config/balanceSchema.ts`
- `packages/shared/src/config/constants.ts`
- `packages/shared/src/core/simEvents.ts`
- `packages/shared/src/core/worldSnapshot.ts`
- `packages/shared/src/decay/applyDecayStage.ts`
- `packages/shared/src/decay/decayState.ts`
- `packages/shared/src/decay/decaySystem.ts`
- `packages/shared/src/decay/fire.ts`
- `packages/shared/src/economy/flameOnlyLoadout.test.ts` (new)
- `packages/shared/src/economy/shop.ts`
- `packages/shared/src/economy/shopCards.ts`
- `packages/shared/src/events/carAlarm.test.ts`
- `packages/shared/src/events/supplyDrop.test.ts`
- `packages/shared/src/hazards/molotov.ts`
- `packages/shared/src/index.ts`
- `packages/shared/src/net/messages.ts`
- `packages/shared/src/net/netEvents.test.ts`
- `packages/shared/src/net/netEvents.ts`
- `packages/shared/src/net/stateView.ts`
- `packages/shared/src/player/slow.test.ts`
- `packages/shared/src/save/migrations.test.ts`
- `packages/shared/src/save/runSave.coverage.test.ts`
- `packages/shared/src/waves/cast.test.ts`
- `packages/shared/src/waves/waveDirector.test.ts`
- `packages/shared/src/zombies/carCorner.test.ts`
- `packages/shared/src/zombies/downtown.fuzz.test.ts`
- `packages/shared/src/zombies/firefighter.test.ts` (new)
- `packages/shared/src/zombies/firefighter.ts` (new)
- `packages/shared/src/zombies/firefighterRunSim.test.ts` (new)
- `packages/shared/src/zombies/screamer.test.ts`
- `packages/shared/src/zombies/zombiePool.ts`
- `packages/shared/src/zombies/zombieTypes.ts`
- `tools/audio/clips.py`
- `tools/bots/botClient.ts`
- `tools/checks/epic14SoundWiring.test.ts`
- `docs/art/15-5-firefighter/readability/` (new: 40 stills)

### Change Log

- 2026-12-25: built (tasks 1 to 7); merged master with 15.3; choices 14, 16, 17 and 18 built. Status: review.
- 2026-12-25: review findings fixed (1 medium, 7 low), uncovered guards tested, records put right.
- 2026-12-25: merged master with 15.4 (type 11, protocol 13); the backhand's second picture shows.

**After the reviews:** `c78b3958` (jet light, three tests) and `6328c523` (the backhand's second picture, same length) and the hand-resolved part of the merge with 15.4 were read by the main session.

**Merged** 2026-12-25 as `72743898` (PR #92, gate green on `d0fc3d05`). Not verified: a real phone, the sounds by ear.

### After the designer's review: PR #94 (2026-12-25, choices 4 B and 14 B)

- Reviewed by a fresh agent at `b630f6d7`: both answers built right for players; 0 high, 1 medium (bots only), 3 low (missing tests). Fixed in `c9d70504`.
- Re-review of `c9d70504`: a swap that begins late in the claim still lost the bot its gun. Fixed (`swapTicks === 0`) with a test over every tick of the claim; checked by the main session (AGENTS.md §3). Two forced cases left: `deferred-work.md`.
- For players, as the designer chose: alone with only fire, no grenade and no turret, a Firefighter can't be killed.
