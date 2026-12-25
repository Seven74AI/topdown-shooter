---
baseline_commit: 10247e5
---

# Story 15.7: Grabber

Status: done

**Gate: 15.6 Lineman is on master.** Read `epic-15-brief.md` first: it holds what every story of the epic does (type, wire, art bake, sounds, dev switch, standard tests, review).

## Story

As a team, I want a zombie that holds one of us, so that friends save each other.

## Acceptance criteria

1. 30 HP, 1.3 m/s, at most 2 alive. Only grabs players; hits barricades for 10.
2. **Warning:** a standing player within 1.15 m → it stops and opens its arms for 0.8 s.
3. **Snatch:** at the end, the nearest standing player within 1.15 m and in its front half is held. Nobody there: it missed, and stands helpless for 1 s.
4. **Held:** you can't walk or swap to get away; you lose 5 health a second. You face away from it and can still aim and shoot up to 60° either side of straight ahead, so never at it.
5. It lets go after 5 s, or after 2 s when no other player is standing. Then it is helpless for 1 s, and nobody can grab you again for 3 s.
6. Killing it frees you at once. Friends' bullets pass through you, as always.
7. On a slow line the held player doesn't jump.

In 0.8 s a survivor walks 3.6 m: whoever sees the arms gets out.

## Rules in detail

- Player state, three whole numbers: `holdTicks` (left), `holdDir` (heading away from it, one byte), `holdSafeTicks` (the 3 s). Same pattern as the Brute's knock (`player/knockback.ts`): on the wire, counted on applied inputs only, run by `movePlayers` on both sides.
- `movePlayers`: held → no step, no push-out change; the aim is clamped to the 120° fan and `facing` follows it. Only + − × ÷ and square root: clamp with vectors, no angles.
- **No jump (AC 7).** The phone is ahead of the server by its open inputs; a hold that starts "now" pulls the player back by up to 0.7 m at 150 ms. So the hold starts at a **coming input number**: the server sends `holdFromSeq` = last applied + the inputs that player has open (at most 6 ticks), and the phone stops on exactly that input. In between the Grabber's arms are closing (0.2 s, its picture). It then steps to 0.64 m behind the player, wherever they stopped. If the player is more than 2 m away by then: a miss.
- Damage: 1 every 0.2 s through `damagePlayerBy`, tag `zombie`. Going down ends the hold.
- Two Grabbers never hold the same player. A Brute's knock, a slow and a push don't move a held player; the hold doesn't end.
- Leaving, being held as a seat, the end of the wave, the extraction and the vote end the hold and clear all three numbers. Coming back: free.
- Held players can still bring a friend back up, use their quick item, and reload.
- Its own knock-back from bullets is 0 while it holds.

| Where | Grabber |
| --- | --- |
| Last-5 rush | rushes; the warning and the hold are left alone |
| Scream, car alarm | hurries when walking; never breaks a hold or a warning |
| Bear trap | the hold and the grab work from the trap; it can't step |
| Smart turret | first in line while it holds someone |
| Aim assist | for teammates: the holder comes first within the assist cone |
| Bots | nearest free bot shoots the holder first; a warned bot walks out |

## Art and sound

GR-B, GR-C: `walk`, `reach`, `snatch`, `hold` (under the player), `holdover` (over the player), `slip`, `death`. The two hold pictures are drawn at the player's **smoothed** place, not at the zombie's, or the arms slide off on a slow line. A clock ring runs round the held player, as on the page. Teammates off screen see the held player's marker in the team list as they do for a downed one: needs a still and a yes. GR1-B with the warning, GR2-A at the grab, GR3-B while it holds.

## Extra tests

- `?lag=150&loss=1`, 200 grabs of a running player at random moments: no correction over 5 cm when the hold starts or ends.
- A predicted run and the server's run end on the same millimetre with a hold in the middle.
- Aim swept across the clamp's edges; shots never hit the holder.
- Two players, the friend goes down during a hold: from 5 s it drops to 2 s in total, never below what is already served.
- Killed on the snatch tick, on the last hold tick, by the held player's own grenade.

## Open for the designer

Nothing before the build. All first values approved 2026-12-24 ("Ok"). Still to show as a still first: the held mark in the team list.

## Dev Agent Record

### Notes

- **Rules:** `zombies/grabber.ts` decides whom it warns, snatches and lets go; `player/grab.ts` holds the player's side and runs in `movePlayers` on the server and in the phone's prediction alike. Numbers in `zombies.json › grabber.grab`. States 14 snatching, 15 holding, 16 helpless (after the merge; before it 12 to 14).
- **Wire:** one text per player (`grab`), sent when something changes; the horde record is as wide as before. Protocol 14 → 15 (row in `protocol-log.md`). No new net event. The save version stays: a run is saved in a build phase or the vote, and a hold is never saved.
- **View:** `render/GrabberView.ts` draws the arm over the player, the warning ring, the clock and the loop. Body and arm stand at the player's drawn place. The ring uses the rule's own test (`grabTarget`).
- **Held teammate off the screen:** variant A, the arms sign with "held 4 s" (main session's choice 25; the designer's review is pending).

### Changed against the plan (confirmed by the main session, 2026-12-25)

- **The hold is timed by what the player has seen, not by a coming input number.** Every input already says which horde tick its phone had drawn (`viewTick`, Story 2.12). The arms snatch at tick T; the first input that has seen T decides whether the player is caught, 0.2 s later whether they are held, and the end works the same way. With `holdFromSeq` a player who got out on their own screen could still be held. The phone's view never passes its newest state, and the server waits at most 1.5 s (`lateS`) for a quiet phone (since the review much less for one whose view stands still, see M1). The fields are `grabTick`, `grabEndTick`, `grabDx/Dy`, `grabSafeTick` and a few more instead of `holdTicks`, `holdDir`, `holdSafeTicks`.
- **Four hold pictures instead of the page's six** (main session's choice 27, with the walk below)**:** the squeeze is the same going in and coming out.
- **The walk is drawn at 57 px/m,** softer than the other zombies: his long arms need a wide picture and a sheet has a size limit. **97 px/m since choice 27 B, below.**
- **(Main session's choice 26, with the swap tap below) A miss is not offered to a second player,** and a wall between the two is a miss. Its facing is fixed during the warning.
- **A swap tap while held is ignored,** not kept for later. A god-mode player is held without losing health.
- **Shared code:** `castSeen` (`charactersAtlas.ts`) now puts a special zombie's pictures first when it appears. A late joiner saw a hold in the walk picture for 20 s; now 11 s, with three browsers on one machine.

### Found while testing, fixed

- Setting the rings' depth every frame made Phaser sort its whole display list: 0.4 ms a frame at 150 zombies.
- The landing rings of a throw or a launcher followed the raw aim while held, not the aim the rule allows.
- A restored seat that is away lacked the hold's fields.
- The clock stayed red (damage comes every 0.2 s): it now beats once a second as on the page. The upper arm was hidden in a blackout. The card cut the arms off.

### Tests changed, and why

- `balance`, `cast`, `migrations`, `waveDirector`, `runSave.coverage`, `screamer`, `slow`, the look and sound lists: one more type, field or cue. `cast` "wave 5" draws the Stalker or the Grabber, half each.
- `waveDirector` "wave 5 at 4 players": its own thinning stopped with 4 capped zombies in the queue; two Grabbers wait there too, so 6. The wave itself was not stuck.
- `carCorner` digest: 1396523729 → 481590980, only the balance version and one more place in the four wave counts (with master's version string and 13 places the old one comes back).
- `downtown.fuzz`: no shut-in Looter with fourteen types (one, in seed 4105, with thirteen). Master's rule of one Looter a layout replaces mine.
- `replay.test` keeps master's seed 105. The radio's seed 16 → 14 in `objectiveRunSim`: with the Grabber in the pool seed 16 leaves the crate, without it the bots take it. Of the 12 radio runs in seeds 1 to 45, 5 leave the crate with the Grabber and 3 without.
- `hordeRecordWidth`: in states 14 to 16 the last bit means "one of the wave's last", as for a scream.
- **Every way out of a wave** frees a held player, each with a test: build phase, vote, results, extraction, a dropped seat and its return, a save made at the vote and restored, Restart in the middle of a hold.
- 58 guards were taken out one at a time (rules, server, mirror, `NetSimHost`, view); each time a test failed. 22 of them had no such test at first.

### The merge with 15.4 to 15.6

- **New numbers:** type 13, states 14 to 16, protocol 15, poses 10 to 12 (12 to 14, 14 and 8 to 10 were taken by the other three stories).
- **Two Hunters now:** wave 5 brings the Stalker or the Grabber, half each; the other one can still be the surprise.
- **Order of targets** (Smart turret and bots): the one that holds a friend first, then a warning Screamer, a Lineman, the rest.
- **A held player and a Stalker:** the look counts where the arms let them turn. Up to 95° from straight away (60° of aim and 35° of look) it freezes; behind them it comes.
- `grabberMeets.test.ts` (new): the Stalker, a Lineman beside a turret that would free the player, a Firefighter's cold air, a held bot with a flame weapon; Walkers as controls.
- The arms' sounds are in the list that stops with the scene and with a hidden page.
- Checked on the merged tree: gate:fast (7,275 tests), the slow suite (1,088), and seven rows of the prediction table below, with the same results.
- The other measurements below (traffic, memory, FPS, bots) are from before the merge; a run with both Hunters was not measured.

### Measured

**Prediction** (`tools/netsim/grabRun.ts`, 200 holds a row, a player who turns away at a random moment before the snatch):

| Line | Own screen and server disagree | Largest correction at a start / end | Over 5 cm |
| --- | --- | --- | --- |
| LAN | 0 | 0 / 0 m | 0 |
| 75 ms each way, 1 % loss | 0 | 0 / 0 m | 0 |
| 150 ms each way, 1 % loss | 0 | 0 / 0 m | 0 |
| the same, leaving in the last 120 ms | 0 | 0 / 0 m | 0 |
| the same, jitter 30 | 0 | 0.225 / 0 m | 1, and 10 away from holds |
| 50 to 250 ms each way, getting slower during the warning (review) | 0 | 0 / 0 m | 0 |
| the same, 1 % loss (review) | 0 | 0 / 0.225 m | 11, and 267 away from holds |
| jitter 15, 127 real drops in a hold | 0 | 0 / 0 m | 0 |
| jitter 15, 5 % loss, 127 kills in a hold | 0 | 0 / 0 m | 0 |

All rows were run again after the review's fixes: the others are unchanged. The growing line with loss gives the same row, number for number, with M1's limit taken out, so its corrections are the line's own.

The same jittery line without any Grabber makes 9 such corrections in the same time (11 with), so they are the line's own. Out of reach as drawn and still held: 0 or 1 in 200. Both sides end within 0.001 mm. Holds lasted 4.93 to 5.15 s on the player's screen. The harness does not show that holding the view back at the newest state is needed; `NetSimHost.grab.test.ts` only checks that it happens.

**Wire** (`grabberBandwidth.test.ts`): two holds at once 127 B/s of state against 100 B/s with two Walkers there; at most 89 B in one patch; nothing extra per tick during a hold.

| | Base (`10247e5`) | This story |
| --- | --- | --- |
| Characters, sheets / kept copies | 40.7 / 19.8 MB (cast with the Lineman) | 38.9 / 18.6 MB (cast with the Grabber) |
| `?stress=150`, FPS of each round | 54.0, 54.3, 50.1, 51.2 (median 52.6) | 52.7, 51.5, 54.4, 52.4 (median 52.6) |
| Frame work, median | 1.7 to 2.0 ms | 1.7 to 2.0 ms |

FPS in this container without a GPU, rounds in turn, both from the same kind of checkout. The scene has no Grabber.

**Bots, seeds 1 to 8, without → with a Grabber from wave 5** (`tools/sims/grabber.ts`):

| Bots | Waves cleared | Downs per run | Damage taken |
| --- | --- | --- | --- |
| 1 | 4.38 → 4.88 | 0.6 → 0.6 | 101 → 107 |
| 2 | 7.38 → 6.50 | 3.4 → 2.6 | 494 → 360 |
| 4 | 9.00 → 9.25 | 6.5 → 6.9 | 983 → 1046 |

Eight runs are few, and these differences are chance: **not one bot was held.** Bots shoot every Grabber before it is near (0.1 warnings a run). So these runs say nothing about how hard it is for people. `grabberRunSim.test.ts` puts each Grabber beside a bot: 13, 9 and 3 holds, 10 and 7 of them ended by a friend's kill. Seeds 1 to 40 with and without god mode, Grabbers from wave 1: 80 runs, 2,205 Grabbers killed, no run stuck. Five runs with a cast without a Grabber were the same as the base on every tick (one-off check, not a committed test).

### Found in code that isn't this story's, not changed

- **A bot can stand stuck in the corner of two of its own barricades** on its straight line to a crate (`errand` in `botPolicy.ts`). In the 12 radio runs of seeds 1 to 45 the crate was left lying in 2 on the base and in 4 here. Bots only.

### Checks

- Browser (Chromium, phone emulation), solo at 844 x 390 and 568 x 320, and one online room with a late joiner and a real drop and return: `docs/art/15-7-grabber/`. A friend sees the hold about 0.3 s after the held player does.
- `gate:fast` green (7,098 tests, 62 skipped, build and cheat scan). The whole slow suite once: 1,066 of 1,069; the three failures are the fuzz and the two seeds above, green since (their files run again: 63 of 63), not the whole slow suite a second time.
- **Not checked:** a real phone or GPU; the sounds by ear; the held mark on a running game online; in a browser: low effects, an app switch, a drop in the build phase, endless, the other cities. The wire bots (`tools/bots`) don't know the Grabber's rules. The drop in the browser happened near a hold, not surely inside one; the room test and the harness cover that.

### After the review

- `gate:fast` green (7,312 tests, 62 skipped, build and cheat scan). Slow suite once: 1,090 of 1,090.
- 42 fixes and guards were taken out one at a time: each time a test failed.
- `carCorner` digest 481590980 → 1183062659, only `viewSlackS` and `viewDrift` in the balance version (without the two in it the old one comes back).
- The three FX atlases that name `charactersAtlas.ts` as a source got new stamps; their pictures came out the same.
- Traffic, memory, FPS and bots were not measured again, and no browser was opened for these fixes: the screen's part is held by unit tests only.

### File List

- `_bmad-output/implementation-artifacts/15-7-grabber.md`
- `_bmad-output/implementation-artifacts/sprint-status.yaml`
- `apps/client/src/audio/animationSoundHooks.test.ts`
- `apps/client/src/audio/animationSoundHooks.ts`
- `apps/client/src/audio/busRouting.test.ts`
- `apps/client/src/audio/clips/clips.json`
- `apps/client/src/audio/clips/z_grabber_hold.mp3` (new)
- `apps/client/src/audio/clips/z_grabber_snatch.mp3` (new)
- `apps/client/src/audio/clips/z_grabber_warn.mp3` (new)
- `apps/client/src/audio/placeholderSfx.ts`
- `apps/client/src/audio/recordedSfx.test.ts`
- `apps/client/src/audio/recordedSfx.ts`
- `apps/client/src/feedback/catalog.ts`
- `apps/client/src/feedback/sounds.ts`
- `apps/client/src/net/fakeRoom.ts`
- `apps/client/src/net/hordeBuffer.test.ts`
- `apps/client/src/net/mirrorZombies.ts`
- `apps/client/src/net/prediction.ts`
- `apps/client/src/net/snapshots.test.ts`
- `apps/client/src/net/snapshots.ts`
- `apps/client/src/render/GrabberView.ts` (new)
- `apps/client/src/render/ZombieView.ts`
- `apps/client/src/render/charAnim.ts`
- `apps/client/src/render/city/charSheetSize.test.ts`
- `apps/client/src/render/city/charactersAtlas.ts`
- `apps/client/src/render/city/charactersBake.raster.test.ts`
- `apps/client/src/render/city/charactersFrames.ts`
- `apps/client/src/render/city/grabberArt.raster.test.ts` (new)
- `apps/client/src/render/city/grabberArt.ts` (new)
- `apps/client/src/render/city/newZombieFrames.ts`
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
- `apps/client/src/render/grabberPoses.test.ts` (new)
- `apps/client/src/render/grabberView.test.ts` (new)
- `apps/client/src/render/newZombiePlan.ts`
- `apps/client/src/render/newZombiePoses.ts`
- `apps/client/src/render/statusModel.ts`
- `apps/client/src/render/teammateMarkers.test.ts`
- `apps/client/src/render/teammateMarkers.ts`
- `apps/client/src/render/zombieAnimPlan.ts`
- `apps/client/src/render/zombieDeath.test.ts`
- `apps/client/src/render/zombieGore.test.ts`
- `apps/client/src/scenes/GameScene.ts`
- `apps/client/src/scenes/HudScene.ts`
- `apps/client/src/scenes/NewZombieCard.ts`
- `apps/client/src/scenes/castCue.ts`
- `apps/client/src/scenes/hudModel.ts`
- `apps/client/src/sim/NetSimHost.grab.test.ts` (new)
- `apps/client/src/sim/NetSimHost.ts`
- `apps/server/src/net/hordeEncoder.test.ts`
- `apps/server/src/net/hordeEncoder.ts`
- `apps/server/src/rooms/RunRoom.adminCheats.test.ts`
- `apps/server/src/rooms/RunRoom.grabber.test.ts` (new)
- `apps/server/src/rooms/schema/RunState.ts`
- `apps/server/src/rooms/schema/syncState.test.ts`
- `apps/server/src/rooms/schema/syncState.ts`
- `apps/server/src/run/grabberBandwidth.test.ts` (new)
- `apps/server/src/run/RunController.ts`
- `apps/server/src/run/grabberCheat.test.ts` (new)
- `docs/art/15-7-grabber/game/shoot-held-mark.mjs` (new)
- `docs/art/15-7-grabber/game/shoot-online.mjs` (new)
- `docs/art/15-7-grabber/game/shoot-solo.mjs` (new)
- `docs/audio/audio-spec.md`
- `docs/native/protocol-log.md`
- `packages/shared/src/boss/behemoth.ts`
- `packages/shared/src/boss/charge.ts`
- `packages/shared/src/bots/botPolicy.ts`
- `packages/shared/src/buildings/smartTurret.ts`
- `packages/shared/src/combat/aimAssist.ts`
- `packages/shared/src/combat/consumables.ts`
- `packages/shared/src/combat/damage.ts`
- `packages/shared/src/combat/firing.ts`
- `packages/shared/src/config/balance.test.ts`
- `packages/shared/src/config/balance/bots.json`
- `packages/shared/src/config/balance/waves.json`
- `packages/shared/src/config/balance/zombies.json`
- `packages/shared/src/config/balanceSchema.ts`
- `packages/shared/src/core/systems.ts`
- `packages/shared/src/core/worldSnapshot.ts`
- `packages/shared/src/decay/decaySystem.ts`
- `packages/shared/src/index.ts`
- `packages/shared/src/net/messages.ts`
- `packages/shared/src/net/stateView.ts`
- `packages/shared/src/objectives/objective.ts`
- `packages/shared/src/objectives/objectiveRunSim.test.ts`
- `packages/shared/src/player/downed.ts`
- `packages/shared/src/player/grab.ts` (new)
- `packages/shared/src/player/hold.test.ts`
- `packages/shared/src/player/hold.ts`
- `packages/shared/src/player/movement.ts`
- `packages/shared/src/player/player.ts`
- `packages/shared/src/player/slow.test.ts`
- `packages/shared/src/replay/replay.test.ts`
- `packages/shared/src/run/extract.ts`
- `packages/shared/src/run/runStateMachine.ts`
- `packages/shared/src/save/extractResume.test.ts`
- `packages/shared/src/save/migrations.test.ts`
- `packages/shared/src/save/restore.ts`
- `packages/shared/src/save/runSave.coverage.test.ts`
- `packages/shared/src/save/runSave.ts`
- `packages/shared/src/waves/cast.test.ts`
- `packages/shared/src/waves/waveDirector.test.ts`
- `packages/shared/src/waves/waveDirector.ts`
- `packages/shared/src/zombies/carCorner.test.ts`
- `packages/shared/src/zombies/downtown.fuzz.test.ts`
- `packages/shared/src/zombies/grabber.test.ts` (new)
- `packages/shared/src/zombies/grabber.ts` (new)
- `packages/shared/src/zombies/grabberMeets.test.ts` (new)
- `packages/shared/src/zombies/grabberRunSim.test.ts` (new)
- `packages/shared/src/zombies/screamer.test.ts`
- `packages/shared/src/zombies/screamer.ts`
- `packages/shared/src/zombies/grabberReview.test.ts` (new)
- `packages/shared/src/zombies/zombieAi.ts`
- `packages/shared/src/zombies/zombiePool.ts`
- `packages/shared/src/zombies/zombieTypes.ts`
- `tools/audio/clips.py`
- `tools/checks/epic14SoundWiring.test.ts`
- `tools/checks/hordeRecordWidth.test.ts`
- `tools/netsim/grab.test.ts` (new)
- `tools/netsim/grabRun.ts` (new)
- `tools/netsim/grabSim.ts` (new)
- `tools/netsim/hitsSim.ts`
- `tools/sims/grabber.ts` (new)
- `docs/art/15-7-grabber/README.md` (new)
- `docs/art/15-7-grabber/readability/`, `held-mark/` (53 stills, new)

## Senior Developer Review (AI)

Review of `fa7d28b` by a fresh agent, 2026-12-25: 0 high, 2 medium, 10 low, and rules no test held. 526 held cases without a violation. Fixed on the merged head.

- [x] **M1, a view that stands still bought time.** The server believed any view up to `lateS` old. Now it compares the view with the number of the input: a phone makes one input per tick of its own time, so the two run together however slow the line is, and an input's number can't be forged (only the next one is accepted). `grabLead` follows that lead until the snatch; from then until the arms are shut a view more than `viewSlackS` (0.15 s) behind it isn't believed. `viewDrift` lets the lead shrink by a quarter tick an input, for a line that gets slower. The review asked for "the delay from before plus a margin"; by delay an honest phone on a bad line needs up to 0.25 s of margin, by input number at most 0.12 s, so this is the tighter one. **What is left to a cheater:** see R1 below (the first version of this fix claimed 0.35 s at most, which was wrong). In a hold only `lateS` counts: a late view there costs only the player who sends it. `grabberCheat.test.ts` (through `RunController`, 40 seeds a case).
- [x] **M2, behind a full ring of Walkers it never warns.** Stays (main session's choice 28): whoever is ringed by six is in trouble enough. Pinned in `grabberReview.test.ts`.
- [x] **L1, the Behemoth moved a held player.** A charge that hits ends the hold (3 s safe, as after any). Its walk and an objective's prop leave a held player where they are. **One more than asked:** whoever is still inside such a prop when it turns solid has to be put out of it, and that ends the hold too; before, they were moved up to 1.6 m with the hold going on.
- [x] **L2, the ring round a safe player.** `grab` says until which tick they are safe.
- [x] **L3, no ring while the pictures bake.** The ring only needs the zombie to be drawn.
- [x] **L4, `castShown` leaked between runs.** Reset with the rest. Very likely also why Ben saw the walk picture after his reconnect: his pictures were not put first a second time. Not repeated in a browser.
- [x] **L5, L6, L10, the hold's time on the screen.** One test for all (`holdShown`): the clock, the arms, the sound and the held mark show only from the snatch to the end by this screen's tick, and never before the first view. L10: a later hold can reach the view (a phone that has just joined has nothing older), so it is not proven impossible; it is not drawn before its time.
- [x] **L7, a turret aimed ahead of its step.** Its last place is its place. No jump in the picture at three frames a tick; the encoder sends where a busy Grabber looks, not where it moved.
- [x] **L8, two held players count as each other's friend.** Stays (main session's choice 29), pinned.
- [x] **L9, `setDepth` every frame of a hold.** Only on a change.
- [x] **Rules without a test:** all those listed now have one: `grabberReview.test.ts`, `grabberPoses.test.ts`, `grabberView.test.ts`, and lines in six other files. One was not needed: `knockTicks = 0` stood twice, the one in `grab.ts` is gone.
- [x] **The 0.47 m arm gap** was real and needs no slow line: a phone glides the Grabber behind the player over a tick, while its state already says HOLD, and the "something keeps it back" rule then drew it where it still was. That rule now waits 0.15 s.
- **The grenade launcher's 0 damage from 4 m** is the weapon, not the Grabber: a shell flies as far as the stick is pushed (12 m at full), so it went over. Pushed a third of the way it does 40, to a holder and to a Walker alike; at full 0 to both.

### Re-review 1 (of `eba7c5e` and `d87e9bd`): 1 medium, 2 low, test gaps

- [x] **R1, M1 could still be beaten for about 25 ticks,** in three ways: a view that is always 29 ticks late; one that slides back a little on every input; a new tab, or a drop and return, in the middle of the snatch (the input numbers start again at 1 while `grabLead` belongs to the old ones).
  - Before the arms are shut a view on a new input is never believed more than `viewLateS` (1.0 s) late. `lateS` (1.5 s) stays for silent phones. The nine line rows were run again: the same, number for number.
  - When the input numbers start again (`restartGrabLead`, called by `resetInputs`, `cancelDrop` and `returnPlayer`), somebody who is being snatched is judged by the present until that is over. The lead is not set to the present tick: a new tab that sends its first input late would still be believed that much too old. Everybody else's lead is counted anew.
  - **What is left:** a view that stops at the snatch gains 0.15 s. A changed phone that claims a slow line all along, or slides into one, gains up to about 0.8 s against a normal line. Accepted by the main session (`deferred-work.md`): it can't be told from an honest slow line.
- [x] **R2 (low, accepted by the main session, no change):** the Behemoth's walk leaves a held player where they are, so its body could end up over them, and the first tick after the release would push them out in one step of up to about both radii (`behemoth.ts`). Found by reading only: in the reviewer's 12 probe runs it stopped beside them, and the largest step after a release was 0.11 m.
- [x] **R3 (low, accepted by the main session, no change):** a phone that hangs for 250 ms during the warning had 9 corrections over 5 cm (largest 0.70 m) with the view limit and 1 (0.45 m) without; who is held never differed. Three seeds, and the runs diverge, so only a hint. Measured by the reviewer, before `viewLateS`.
- [x] **Guards without a test:** the 3 s only for who was held, `breakGrab` on a free player, a view from the future, old inputs, the snapshot's safe time, the ring's tick, a reused slot in `GrabberView`, and the takeover in a real room. 13 more deliberate breaks, each fails a test. Not tested: that `GameScene` asks `holdShown` for the held mark (`holdShown` itself is).
- `carCorner` digest 1183062659 → 2295395964, only `viewLateS` in the balance version (without it the old one comes back).

### Re-review 2 (of `1b10c9f`, 2026-12-25): clean, one missing test

- The reviewer's numbers: a view that is always 29 ticks late, and one that slides back: held after 25 ticks (was 34), and shooting the Grabber in that time no longer works. A new tab in the snatch: held after 5 ticks, 40 of 40. What is left: at most 16 ticks (0.8 s) over an honest phone that is 4 ticks behind. 250 ms each way with 1 % loss, 189 holds: 1 disagreement, 4 corrections, the same without the cap.
- [x] **A new tab while the arms close (`GRAB.CAUGHT`)** had no test: added to `grabberCheat.test.ts`; it fails without that half of the condition in `restartGrabLead`.
- Master merged after it (PR #94, choices 4 and 14): one conflict, in `deferred-work.md` (both kept). The golden digest did not move.

## Choice 27 B (designer 2026-12-25): all six hold pictures, a sharper walk

- **The walk is as sharp as every other zombie's: 97 px/m (was 57).** He fills only a third of his square picture (long arms ahead, nothing behind). It is baked whole as before, and only that part goes into the sheet (`CharArt.crop`, `walkCrop`); the texture's frame is trimmed, so sizes, turns, middles and crops still count in the whole square. The two views that read the frame's own px (the card, the silhouette behind a wall) did not: see the review below. No higher limit, no second sheet: his sheets fit the same 512 x 512 as everybody's.
- **The hold already showed all six.** Four are stored because the page's six are four different ones: it squeezes and lets go through the same pictures (1 = 5 and 2 = 4, no pixel differs, both looks). A test now holds the game's six steps to the page's six. Real new in-between pictures would be new drawings: asked.
- **Measured** (`docs/art/epic-15-choices-2/game/shoot-grabber.mjs`, a run with the Grabber, this container, one run each): sheets 38.94 MB before, 38.92 after; kept copies 18.59 and 18.47 MB; all pictures baked in 21.3 s and 22.1 s at 844 wide, 16.3 s and 16.6 s at 568 (in the background; two runs before gave 21.3 and 20.8, so the difference is about the noise). Longest step on the main thread 2.3 to 6 ms before, 3.3 to 3.9 after.
- **Stills:** 420 (before and after, both looks, 844 and 568).
- **Tests** (`grabberArt.raster.test.ts`, `charSheetSize.test.ts`): the cut takes only empty pixels, of the picture and of its light layers; as dense as the others in fewer pixels; every layer trimmed at its own place; no wider sheet. Three deliberate breaks each failed one.
- **He stays in place** (`docs/art/epic-15-choices-2/game/check-trim.mjs`): the 20 cut pictures against the same pixels in their whole square, drawn by the game's renderer 240 times (up to 24 angles): the middle differs by at most 0.02 px, at most 1 pixel differs clearly. The warning, the snatch, the hold, the slip and the fall are not cut and did not change; the tests that nothing touches their edges still pass.
- **Not checked:** a real phone (load time and look); `makeSheet` calling `trimFrames` has no test of its own, it was seen in the browser.

### Review of choice 27 B (PR #97, 2026-12-25): two findings, fixed

One cause: Phaser's `setTrim` makes `frame.width` / `height` the size of the cut part (166 x 110), while `realWidth` / `realHeight` stay the whole square (238), and `setCrop` counts in the whole square.

- **M1:** the new-zombie card cut his hands and an arm off (`NewZombieCard.ts › cut`). It reads `realWidth` now.
- **M2:** his red silhouette behind a wall was missing (`WallSilhouetteView.ts`). It reads `realWidth` / `realHeight` now.
- **L1:** the claim that every view kept working was wrong; corrected here and in `charactersAtlas.ts` and `charactersFrames.ts`. **L2:** `check-power-online.mjs` says that it depends on load.
- **Every other reader of a character frame, searched again:** blackout eyes, sick bodies, the Grabber's upper half, deaths and lying bodies size by `displayWidth` / `setDisplaySize`, which count in the whole square. The asset gallery shows the part that lies in the sheet. `frame.width` in `HudScene`, `shopItemArt`, `BuildingView`, `EventView` is of other atlases, never trimmed.
- **Tests:** one per caller with Phaser's own `Frame`, whole and trimmed (`NewZombieCard.test.ts`, `WallSilhouetteView.test.ts`); the sheets a run really makes (`trimmedSheets.test.ts`: fails without the `trimFrames` call). Each fix taken back fails its test.
- **Seen in the real game**, before and after, 844 and 568: still 431.

## Change Log

- 2026-12-25: built (rules, prediction, wire, bots, art, view, sounds, tests, stills); ready for review.
- 2026-12-25: merged with master (15.4 to 15.6): numbers, digest, seeds and lists as above; crossing tests.
- 2026-12-25: addressed the code review: 2 medium, 10 low, the missing tests and the two loose ends (M2 and L8 stay as they are).
- 2026-12-25: addressed re-review 1 (R1 and the missing tests; R2 and R3 accepted).
- 2026-12-25: re-review 2 clean; its missing test added; master (PR #94) merged. Done.
- 2026-12-25: choice 27 B built (the walk; the hold pinned).
- 2026-12-25: review of choice 27 B fixed (the card, the silhouette).
