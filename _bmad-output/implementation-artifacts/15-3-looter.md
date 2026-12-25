---
baseline_commit: 306260c2
---

# Story 15.3: Looter

Status: done

**Gate: 15.2 Sleeper is on master.** Read `epic-15-brief.md` first: it holds what every story of the epic does (type, wire, art bake, sounds, dev switch, standard tests, review).

## Story

As a team, I want a thief to chase, so that we choose between our position and our money.

## Acceptance criteria

1. One per wave, 20 HP. It never attacks a player or a building.
2. **Sneaks:** 2 m/s toward the fight, stops 3.5 m from the nearest standing player.
3. **Steals:** when a zombie dies within 5 m of it, everything that kill would have paid (killer and helpers) goes into its bag, up to $60. What goes over $60 is paid as usual. The notes fly from the kill to the bag, with the amount in pale text.
4. **Runs** at 3.5 m/s when the bag holds $60, or 8 s after its first theft, or when only the last 5 zombies are left (even with an empty bag). It heads for the way out farthest from the players.
5. **Gone** 12 s after it started to run, with the money: it fades out in the last 0.5 s. A pale ring round it empties over the 12 s.
6. **Killed:** every player gets back exactly what was taken from them, and the kill pays $30 as any other kill (helpers get half).
7. The wave can always end: a Looter never keeps it open for more than 12 s once the last 5 are left.

A survivor runs 4.5 m/s, so it can be caught.

## Rules in detail

- **Money** (`economy/economy.ts`): one gate in `payKill`, the only place kills are paid (weapons, turrets, burning, molotov). It splits the payments between bag and wallets in the order they are paid today. The bag keeps an amount **per player seat**. Wave bonus, revives, the Bounty and events can't be stolen.
- Stolen money isn't in `earned`; returned money is added with a new `MoneyReason` `returned` (append only). Test: over a run, wallets + bag + lost = what the kills would have paid.
- A held seat gets its share back; a player removed from the run loses theirs. A Looter killed by nobody (car fire) still gives the shares back, and pays no $30.
- `levelKillPay` (Hard, Nightmare) doesn't shrink the $30: there is one Looter at every level, as with Brutes.
- The Looter's own kill can't go into a bag. Kills in the same tick as its death: its death counts first, they pay normally.
- **Way out:** the spawn point farthest from all standing players, chosen when it starts to run and again when it gets there early. Path: one flow field of its own, seeded there, built once per choice in the shared budget (the car alarm's lure field is the pattern, `flowField.ts › requestLureFields`; don't reuse that field, both can be on). Until it is built: straight away from the nearest player.
- Closed in by barricades with no way out it stands in the farthest corner, and is gone at 12 s all the same.
- Leaving uses `removeZombie`, not `killZombie`: no pay, no kill count, no blood; emits `looter.escaped` with the amount.

| Where | Looter |
| --- | --- |
| Last-5 rush | not marked as rushing; it runs away (AC 4) |
| Scream, car alarm, stampede | ignored while it runs; a scream doesn't hurry it (`hearsScream` false) |
| Bear trap, spikes, mines | work: a trap holds it while the 12 s go on |
| Smart turret | priority as a Spitter while it runs |
| Aim assist, bots | normal target; the bots' nearest shooter prefers a running Looter within range, nobody chases |
| Red arrows and red chevrons | never: it doesn't hurt you |

## Wire

States `FLEEING`, `STEALING` (0.5 s, picture only). The horde's heading byte is needed for its way, so the 12 s ring runs from the first tick the client sees it fleeing; for late joiners the nested `cast` record carries `looterLeft` (seconds, u8) and `looterBag` (dollars, u8). Events `looter.stole` (place of the kill, amount), `looter.escaped`, `looter.returned` (amount per player from `money.earned`).

## Art and sound

LO-A, LO-B, LO-C: `sneak`, `steal`, `flee`, `death`; the bag slack or full, plus the notes trail, ring and amounts of the page's three actions. Notes are a shade darker than pick-up white; they can't be picked up. Sounds LO1-B at each theft (at most one per 0.4 s), LO2-B while it runs, LO3-A or B when it dies with money.

## Extra tests

- Shares: 4 players, kills with helpers, turret kills, molotov kills, a $25 Brute into a bag with $50 in it.
- A player who leaves for good, one held, one who comes back before the Looter dies.
- No random city, Downtown or the Ruins where it is stuck running on the spot (200 cities, seeded).
- Money per wave with 1, 2 and 4 bots, before and after.

## Open for the designer

Nothing before the build. All first values approved 2026-12-24 ("Ok").

## Dev Agent Record

### Notes

- **Rules:** `zombies/looter.ts` (sneak, steal, run, gone, killed) and `zombies/wayOut.ts` (its way out and own flow field). Numbers in `zombies.json`. Two counters per Looter, in ticks: `spitTicks` (the 8 s from its first theft, then the 12 s of its run) and `stealTicks` (the half second a theft shows).
- **Money:** `economy.ts › payKill` is the one gate; the bag keeps an amount per seat. `returned` counts in `earned`, `refund` still doesn't.
- **Wire:** events 160 to 162, states 10 and 11, protocol 10 → 11 (row in `protocol-log.md`). The save format stays 7.
- **Look:** page and game match, but not to the pixel: at most 40 colour values a picture differ, by at most 15 of 255 (metres against pixels, rounding).
- **Sounds:** gain 2.4, so the peaks stay within 2 dB of the scream's.

### Changed against the plan

- **Way out:** when it gets there early it picks another at least 8 m of walking away, otherwise it would stand still at the first. Only places it can walk to count. No random numbers and no retries: one pass over the spawn points, the farthest from the players wins; with none left it goes to the farthest corner.
- **An empty bag has its own fall,** not on the page: the same fall with the slack bag and no notes. The page's fall has notes lying round the bag, which promised money. No notes fly, no till sound, no amount (stills `365-dies-empty`, `365-dies-full`).
- **Fewer pictures:** a run with an empty bag uses the sneak pictures, faster. A theft that doesn't fill the bag shows the first three steal pictures; the bag swells as it starts to run.
- **"+$N" over the bag** = my own money back plus my own pay for the kill, and is then left out of the HUD's "+N". It takes the place of a "−$N" still showing. When the place is off screen or I never saw it, the HUD shows it as usual.
- **Sheets:** its bag makes the pictures wide. The walk lies on one long sheet (936 x 268, less than a full 512 x 512), the run on two.
- A kill by a weapon and the Looter's own death by fire on one tick count as stolen, then returned; the wallets are exact.

- **Sneaking round walls:** the horde's field goes through walls whose detour is over 12 m, because the horde breaks them. A Looter breaks nothing and stood there for good. Now it walks round (`wayOut.ts › sneakRound`, on the field it later runs by). Shut in with no open way, it stands and waits; the last-5 rule sends it off.

### Found in the browser, not by a unit test

- **A sheet over the size limit** stopped the game on the first picture bake of a run with a Looter. Fixed; `charSheetSize.test.ts` now packs every character sheet.
- **A killed banker (LO-C) vanished without a fall:** the death view gave every newer zombie two looks. Fixed; a test now starts the fall of every look of every type.
- **Invisible until baked:** the Looter was missing from the list of zombies whose first picture is copied from the ready-made atlas. Who joined mid-wave saw an empty card, and no Looter in the street, for the first seconds. The list now comes from the zombie types; a test covers every type (still `369-online-late`).
- **The bag burst on the wrong side** when it ran left: its picture is hidden before the event comes. Fixed (`shownRecently`), with a test that fails without it.

### Tests changed, and why

- `carCorner` digest: only the balance version string and ten places instead of nine in the per-type counts (checked: with the old string and nine places the old digest comes back). Again in the review, when three numbers moved into the JSON (checked the same way: only the version string).
- `decay`, `fire`, `panic` (every zombie reaches a player): a Looter counts as arrived at 3.6 m instead of 3 m, because it stops at 3.5 m.
- `fire`: the Looters walk in a batch of their own, as the Brutes do. In the mixed crowd any one more body per spawn, a plain Walker too, shoves a Spitter into the fire (seed 4, 1 of 189).
- `downtown.fuzz`: 3.6 m as above. One Looter (seed 4122) starts in an alley shut by a barricade; the test lets off a Looter only when no open ground leads to a player, and pins that to this one case.
- `waveDirector` "F4: zombies never get tougher": its run is given all four new types by hand (`debug.cast`), because a real run draws only two of the three from the first family and the test wants to see every type.
- `waveDirector`, `slow`, `migrations`, `balance`, `cast` and the look lists: one more type. `cast.test.ts`: `looter` is now built, so the "not built" case uses `tank`.
- `fiveWaveSim`, `tenWaveSim`: their sum of the reasons money is earned for now includes `returned`; without it they were short by just that amount.
- `cityRunSim` (Story 11.5) took 29.8 s of 30 s on one CI run. Not this story: 26.8 s on master, 22.2 and 29.8 s on two commits with the same game code. Its two whole runs are now played in five parts each (`headlessRunSteps` stops after every wave); same checks.
- `zombieAnimArt.raster`: 229 → 298 pictures.

### Measured

| | Before (`354d947`) | After |
| --- | --- | --- |
| Characters, cast Screamer, Riot, Sleeper: textures / kept copies | 41.6 / 20.2 MB | 41.6 / 20.2 MB |
| Cast Looter, Riot, Sleeper | | 48.6 / 25.8 MB |

A run with the Looter costs 7.0 MB more textures and 5.6 MB more kept copies than the largest run before: three looks, a second loop, a second fall.

Bots, seeds 1 to 8, not retuned (8 runs a size is a small sample; the Looter changes the cast a seed draws, so these are not the same runs):

| Bots | Waves cleared | Downs per run | Lost per run | Extracted |
| --- | --- | --- | --- | --- |
| 1 | 5.0 → 6.1 | 1.0 → 1.0 | 0.0 → 0.0 | 0 → 0 |
| 2 | 7.9 → 8.3 | 4.3 → 5.4 | 0.1 → 0.3 | 1 → 2 |
| 4 | 9.3 → 8.4 | 8.5 → 7.6 | 0.8 → 0.6 | 2 → 1 |

One run with 4 bots (seed 7, no Looter in it) ended in wave 4; without it the others cleared 9.1.

Team money in a cleared wave (runs that cleared it):

| Wave | 1 bot | 2 bots | 4 bots |
| --- | --- | --- | --- |
| 1 to 3 | same | same | same |
| 4 | 203 (6) → 228 (8) | 446 (8) → 455 (7) | 864 (8) → 761 (7) |
| 5 | 347 (4) → 353 (6) | 610 (7) → 610 (7) | 1181 (8) → 1230 (7) |
| 6 | 306 (3) → 295 (5) | 562 (7) → 591 (7) | 1020 (8) → 1047 (7) |
| 7 | 383 (1) → 380 (4) | 797 (7) → 817 (7) | 1390 (8) → 1367 (7) |
| 8 | 518 (1) → 502 (2) | 980 (5) → 986 (6) | 1731 (8) → 1779 (7) |
| 9 | 594 (1) → none | 1003 (4) → 1107 (6) | 1960 (8) → 1961 (7) |
| 10 | none | 1376 (1) → 1421 (2) | 2344 (2) → 2252 (1) |

**Bots say little about the thief itself:** they shoot it before it runs (about $10 stolen a wave). `looterRunSim.test.ts` therefore also plays a run with a tough Looter that does get away.

### Checks

- Browser (Chromium, phone emulation), solo at 844 x 390 and 568 x 320: card, sneaking, theft, run, fade, loss, burst, look C, stage 5, blackout. Online, with real touch aiming: two phones with the same bag, ring and seconds, and a third that joined while it ran.
- After the review fixes: `gate:fast` green (6,871 tests, 62 skipped), feedback art check and the touched slow tests green (228), still 368 taken again at both sizes; the other fixes were not looked at in a browser.
- **Not checked:** a real phone or GPU; frame time; the sounds by ear; in a browser: a rejoin (room test only), a kill by a teammate, look B's run, an app switch, endless, the other cities.
- Known, not this story's: the heap test of `RoofLifeView.test.ts` fails when run alone, on master too (`deferred-work.md`).

### File List

- `_bmad-output/implementation-artifacts/15-3-looter.md`
- `_bmad-output/implementation-artifacts/deferred-work.md`
- `_bmad-output/implementation-artifacts/sprint-status.yaml`
- `apps/client/src/audio/animationSoundHooks.test.ts`
- `apps/client/src/audio/animationSoundHooks.ts`
- `apps/client/src/audio/busRouting.test.ts`
- `apps/client/src/audio/clips/clips.json`
- `apps/client/src/audio/clips/z_looter_paid_a.mp3` (new)
- `apps/client/src/audio/clips/z_looter_paid_b.mp3` (new)
- `apps/client/src/audio/clips/z_looter_run.mp3` (new)
- `apps/client/src/audio/clips/z_looter_steal.mp3` (new)
- `apps/client/src/audio/placeholderSfx.ts`
- `apps/client/src/audio/recordedSfx.test.ts`
- `apps/client/src/audio/recordedSfx.ts`
- `apps/client/src/feedback/catalog.ts`
- `apps/client/src/feedback/sounds.ts`
- `apps/client/src/net/fakeRoom.ts`
- `apps/client/src/net/mirrorEvent.ts`
- `apps/client/src/net/mirrorTwist.test.ts`
- `apps/client/src/render/LooterView.ts` (new)
- `apps/client/src/render/ZombieDeathView.ts`
- `apps/client/src/render/ZombieView.ts`
- `apps/client/src/render/charAnim.ts`
- `apps/client/src/render/city/charSheetSize.test.ts` (new)
- `apps/client/src/render/city/charactersAtlas.ts`
- `apps/client/src/render/city/charactersFrames.ts`
- `apps/client/src/render/city/looterArt.raster.test.ts` (new)
- `apps/client/src/render/city/looterArt.ts` (new)
- `apps/client/src/render/city/looterKit.ts` (new)
- `apps/client/src/render/city/newZombieFrames.ts`
- `apps/client/src/render/city/spriteArt.ts`
- `apps/client/src/render/city/spriteAtlas.ts`
- `apps/client/src/render/city/streetProps.json`
- `apps/client/src/render/city/zombieAnimArt.raster.test.ts`
- `apps/client/src/render/city/zombieAnimArt.ts`
- `apps/client/src/render/city/zombieAnimFrames.ts`
- `apps/client/src/render/fx/atlas/fire.json`
- `apps/client/src/render/fx/atlas/matter.json`
- `apps/client/src/render/fx/atlas/molotov.json`
- `apps/client/src/render/darkness/EyesView.ts`
- `apps/client/src/render/darkness/darknessView.test.ts`
- `apps/client/src/render/looterPlan.ts` (new)
- `apps/client/src/render/looterView.test.ts` (new)
- `apps/client/src/render/newZombiePlan.ts`
- `apps/client/src/render/newZombiePoses.ts`
- `apps/client/src/render/statusModel.ts`
- `apps/client/src/render/zombieAnimPlan.ts`
- `apps/client/src/render/zombieDeath.test.ts`
- `apps/client/src/render/zombieGore.test.ts`
- `apps/client/src/scenes/GameScene.ts`
- `apps/client/src/scenes/NewZombieCard.ts`
- `apps/client/src/scenes/castCue.ts`
- `apps/client/src/sim/NetSimHost.mateAge.test.ts`
- `apps/client/src/sim/NetSimHost.ts`
- `apps/server/src/net/eventInterest.test.ts`
- `apps/server/src/net/eventInterest.ts`
- `apps/server/src/rooms/RunRoom.cast.test.ts`
- `apps/server/src/rooms/schema/RunState.ts`
- `apps/server/src/rooms/schema/syncState.ts`
- `docs/art/15-3-looter/README.md` (new)
- `docs/art/15-3-looter/game/shoot-online.mjs` (new)
- `docs/art/15-3-looter/game/shoot-solo.mjs` (new)
- `docs/audio/audio-spec.md`
- `docs/ideas/new-zombies/bestiary.md`
- `docs/native/protocol-log.md`
- `packages/shared/src/bots/botPolicy.ts`
- `packages/shared/src/bots/headlessRun.ts`
- `packages/shared/src/buildings/smartTurret.ts`
- `packages/shared/src/config/balance.test.ts`
- `packages/shared/src/config/balance/waves.json`
- `packages/shared/src/config/balance/zombies.json`
- `packages/shared/src/config/balanceSchema.ts`
- `packages/shared/src/core/simEvents.ts`
- `packages/shared/src/core/world.ts`
- `packages/shared/src/core/worldSnapshot.ts`
- `packages/shared/src/decay/decay.test.ts`
- `packages/shared/src/decay/fire.test.ts`
- `packages/shared/src/decay/fire.ts`
- `packages/shared/src/decay/panic.test.ts`
- `packages/shared/src/economy/economy.ts`
- `packages/shared/src/economy/tenWaveSim.test.ts`
- `packages/shared/src/economy/fiveWaveSim.test.ts`
- `packages/shared/src/events/carAlarm.test.ts`
- `packages/shared/src/events/carAlarm.ts`
- `packages/shared/src/index.ts`
- `packages/shared/src/net/messages.ts`
- `packages/shared/src/net/netEvents.test.ts`
- `packages/shared/src/net/netEvents.ts`
- `packages/shared/src/net/stateView.ts`
- `packages/shared/src/player/hold.ts`
- `packages/shared/src/player/player.ts`
- `packages/shared/src/player/slow.test.ts`
- `packages/shared/src/save/migrations.test.ts`
- `packages/shared/src/save/runSave.coverage.test.ts`
- `packages/shared/src/save/runSave.ts`
- `packages/shared/src/waves/cast.test.ts`
- `packages/shared/src/waves/waveDirector.test.ts`
- `packages/shared/src/waves/waveDirector.ts`
- `packages/shared/src/zombies/carCorner.test.ts`
- `packages/shared/src/zombies/downtown.fuzz.test.ts`
- `packages/shared/src/zombies/flowField.ts`
- `packages/shared/src/zombies/looter.test.ts` (new)
- `packages/shared/src/zombies/looter.testkit.ts` (new)
- `packages/shared/src/zombies/looter.ts` (new)
- `packages/shared/src/zombies/looterGuards.test.ts` (new)
- `packages/shared/src/zombies/looterLag.test.ts` (new)
- `packages/shared/src/zombies/looterReview.test.ts` (new)
- `packages/shared/src/zombies/looterRunSim.test.ts` (new)
- `packages/shared/src/zombies/looterWayOut.test.ts` (new)
- `packages/shared/src/zombies/looterWayOut.testkit.ts` (new)
- `packages/shared/src/zombies/looterWayOut1Sim.test.ts` (new)
- `packages/shared/src/zombies/looterWayOut2Sim.test.ts` (new)
- `packages/shared/src/zombies/spit.ts`
- `packages/shared/src/zombies/wayOut.ts` (new)
- `packages/shared/src/zombies/zombieAi.ts`
- `packages/shared/src/zombies/zombiePool.ts`
- `packages/shared/src/zombies/zombieTypes.ts`
- `tools/audio/clips.py`
- `tools/checks/charactersBakeWiring.test.ts`
- `tools/checks/epic14SoundWiring.test.ts`
- `tools/sims/balancePass.ts`
- `packages/shared/src/map/gen/cityRunSim.test.ts`
- `docs/art/15-3-looter/readability/` (27 stills, new)

### Change Log

- 2026-12-24: built (rules, money, wire, look, sounds, tests, stills). Status: review.
- 2026-12-25: an empty bag has its own fall; every look has its fall; "+$N" takes the place of "−$N"; the whole-run sim asserts a theft, an escape and a death with money.
- 2026-12-25: the Looter shows before its bake is in (who joins mid-wave).
- 2026-12-25: review findings fixed (2 medium, 6 low, the missing tests, three numbers into the JSON).

## Senior Developer Review (AI)

2026-12-25, fresh agent. No high, 3 medium, 6 low; money, rules, wire, frame rate and memory hold. All fixed; each fix has a test that fails without it.

| | Finding | Fix |
| --- | --- | --- |
| M1 | Who joins mid-wave sees no Looter and an empty card | The two lists in `charactersAtlas.ts` are one pattern made from the zombie types (for the second list the test reads the source) |
| M2 | A Looter that leaves my view and comes back shows the wrong ring (12 s with 3 s left; or it vanishes at 11 s with no fade) | More than half a second over what the server says: the server's number |
| L1 | In a blackout its eyes are on its bag | Its own place, and the smaller size of the Screamer's thrown-back face, because its head is that small (still 368) |
| L2 | The thief out of my view: its notes fly to (0, 0) | No flight; "−$N" still comes up at the kill |
| L3 | The server's bag is empty some frames before the Looter dies on my screen: it drops back to the sneak pictures | A bag never gets lighter while its thief lives (`LooterBag`); also for the trail and for which fall it gets |
| N2 (medium, added later) | Online, one that dies with money falls with the empty bag | The same cause as L3 and the same fix |
| L4 | A bag with only a leaver's money plays the till for $0 | It counts as lost; no event |
| L5 | A Looter shut out by walls searched its way every half second | It searches again only when the player's cell or the walls change, or its way no longer leads from where it is |
| L6 | "$N LOST" and the burst notes show through the fog | They follow the fog; "+$N" (my own money) doesn't |

**L5, measured** (Downtown, 6,144 cells, this container, load 1.4): one search 0.23 ms (median; p95 0.27), a look that keeps the old way 0.003 ms. Each search also asked for a new field: 3 turns of the budget all the paths share.

**Numbers into `zombies.json`** (same values): `minWalkM` 8 (was twice `nextWayOutM`), `betterCornerM` 1, `roundM` 0.3.

**Tests added:** `looterReview.test.ts` (it runs once; a held player's kill is robbed, a leaver's isn't; the last step to 3.5 m; nobody stands; ways out by decay stage; a wall put up this tick; a lane between two map walls; 5 or 4 others left; shut in until its 12 s are over, and the wave ends), the mirror, the age of its three events, the cackle at the scene's end, and a real drop and return in a room. Sleeper and Looter are now in the type lists of `zombieDeath`, `zombieGore` and `zombieAnimArt.raster`. `RunRoom.cast.test.ts` no longer compares the seconds left outside `waitFor`. 24 guards and fixes were taken out one at a time: a test failed each time.

**One check removed:** `nearestPlayer` asked again whether a player stands. Its list holds only those who do, and nobody goes down while it is read, so no test could tell the difference.

**Decided by the main session** (`epic-15-choices.md`, 10 to 12): it sneaks round walls; a Spitter's stand-off ignores it. Choice 11 (it follows downed players too) was withdrawn: the approved rule stands, the nearest standing player, like the other zombies.

**Narrow re-review, round 1** (2026-12-25, same reviewer): clean. Played in real rooms: five deaths in a row with and without money, 10 of 10 falls right on two phones; the ring within 0.1 s of the server after a return to view (0.7 to 0.9 s too high in the first sample); a mid-wave joiner sees the Looter in the street and on the card. The skipped way search compared with "always search" over 150 layouts: same distances. Known and left: the parts of the split city run test depend on each other, so one part alone (`-t`) fails.

**Merged** 2026-12-25, PR #89, `e0b1507d`; master's CI run 51700018787 green. Not checked: a real phone, the sounds by ear.
