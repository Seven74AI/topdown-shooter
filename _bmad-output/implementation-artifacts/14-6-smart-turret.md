# Story 14.6: Smart turret

Status: in-progress

The rules are built (this file); the art is a separate session, its look is the designer's pick.

## Story

As a player, I want to upgrade a turret so that it picks its targets well, so that turrets stay useful against Screamers and Riot zombies.

## Acceptance criteria

From `epics.md` › Story 14.6 (agreed by the designer):

1. A placed Auto-turret can be upgraded for $350 more ($600 in total), from the start of every run, without a Supplies unlock.
2. The Smart turret has 7 damage per bullet instead of 3 (decided after the bench), 5 shots per second and 300 HP as today; range 10 m instead of 8 m.
3. It shoots, in this order: a Screamer that is warning, Spitters, whoever attacks a player or the turret itself, the nearest zombie.
4. It skips a Riot zombie whose raised shield would stop the bullet, unless there is nothing else to shoot.
5. The basic Auto-turret keeps shooting the nearest zombie, shield or not.
6. Its look is the designer's pick (art session).

## Numbers agreed (designer, 2026-12-24)

Those in the acceptance criteria. All in `config/balance/buildings.json › types.smart_turret` (schema: `balanceSchema.ts › turret.smart`; the price must be the basic turret's plus the upgrade).

Accepted the same day:

| What | Value |
| --- | --- |
| Upgrade | back to full health, only the owner, only in a build phase (the barricades' rules) |
| Repair | half the price of the whole turret: $300 (basic: $125), whatever the damage |
| Sell | $600 back in the same build phase, $300 later |

## Choices the designer has not seen

| What | Value |
| --- | --- |
| Keeps its target | among equals the current target counts as 0.5 m nearer; a better kind of target always wins at the next shot (0.2 s) |
| "Attacks" | a Brute or Riot zombie pulling back to strike; or a zombie that has hit within its last attack interval and is still within 0.3 m of touching a standing player or this turret |
| Not an attack | hitting a barricade or the survivor to escort, unless it is also within 0.3 m of the turret or a player; a Bloater swelling. These are ordinary zombies |
| The Behemoth | an ordinary "nearest" target, as for the basic turret; it goes before a raised shield |
| In the way | another zombie or shield between turret and target can still stop the bullet (today's line of sight: only walls and solid things count) |
| Dark, fog, power cut | no effect, as for the basic turret |
| Bots | upgrade a turret when they have the $350; they never save up for it |
| Words | panel: "→ Smart turret · 10 m range, picks targets" (two lines at 568 px); hub line of the Auto-turret: "Shoots the nearest zombie; can be upgraded" |
| Until the art lands | today's turret with a blue head |

## Tasks

- [x] Type, prices, schema checks (AC 1, 2)
- [x] Target choice and shield check (AC 3, 4); the basic turret pinned by a recording made before the change (AC 5)
- [x] Upgrade by the owner without unlocks, repair, sell, bots, input log (AC 1)
- [x] Network, save, client mirror (solo and online)
- [x] Panel words, blue head
- [ ] Art (AC 6)

## How it is built

- `buildings/smartTurret.ts`: `smartTarget` (choice), `smartPriority` (one zombie's priority). It asks before every shot. The shield is asked with the shot's real direction, lead included, against the shield's direction now.
- `buildings/turretAim.ts`: the lead, moved out of `turret.ts` so that both use the same.
- The bullet flies 11 m from the muzzle (0.5 m out), so it reaches past 10 m; the schema refuses a shorter one.
- `Building` got `targetZombie`, `targetGen`, `targetTick`. Save version 5 (unreleased) has them; the 4 → 5 step gives older turrets "no target".
- Network (version 8, unreleased): the type `smart_turret` in the building record; event 23 `turret.fired` has a fourth element `1` on the first shot at a new target. Other shots are as before.

## What the art reads (solo and online alike)

| Name | Meaning |
| --- | --- |
| `Building.type === "smart_turret"`, or `turretStats(balance, b.type)?.smart` | the tier |
| `Building.aimX`, `aimY` | unit direction of the last shot |
| `Building.targetTick` | the tick a new target was chosen, −1 = none seen yet |
| `SimHost.renderTick` | the tick on screen: time since the choice = `max(0, renderTick − targetTick)` ticks of 50 ms |
| event `turret.fired` › `newTarget` | true on the first shot at a new target |
| event `building.upgraded` | the upgrade |

A target is "chosen" when the first shot at it leaves; a target lost and found again counts as new. Someone who joins or reconnects sees the direction from the next shot on.

## Art

Built from the approved plan (`docs/art/14-6/plan.html`). Stills from the real game: `docs/art/14-6/game/`; made with `docs/art/14-6/game-shots.mts`.

- **Files:** `render/turretPlan.ts` (numbers, look and part from the turret's id, motion over time), `render/city/turretDraw.ts` (drawings), `turretFrames.ts` + `turretBoxes.ts` (14 sheets), `turretBake.ts` + worker, `render/TurretView.ts` (what is shown), `TurretLooseParts.ts` (brass, chips, bands), `city/turretIcons.ts` (build bar, upgrade button). `city/sheetBake.ts` and `sheetBakeWorker.ts` are 14.5's bake made general; both use it. `SMART_HEAD` and `drawTurretIcon` are gone.
- **Only a view:** no shot is moved or delayed (test: the same shots with and without the view). The gun is on the shot's line in the frame of the shot. Between shots the part, then the gun, turn to the zombie `smartTarget` would choose now on the drawn World, solo and online alike.
- **Only what is in play is baked,** in the worker; until it is in, a plain turret stands there. The two basic looks are baked in the first build phase, once the city's own bakes are done (two looks, 30 frames apart); a turret's smart pictures when it is placed; the damaged ones at the first wave.
- **Health bar:** `BuildingView`, above the turret. Picture and bar change at the same health (60 %, 30 %).
- **Owner marks:** the foot lies under the owner's corner tab. The owner's dot lies over the turret, on the corner that is clear of the barrel and of the camera or dish (`dotCornerX`, `dotCornerY`; still 14).

**Differences from the plan**

- The bands of an upgrade and a repair are square on turrets. The game's own are made for a 2 x 0.5 m wall and cut across the turret.
- The camera's light cone has its soft sides drawn, not blurred with a canvas filter (Safari has none).
- A zombie seen from 10 to 12 m is followed with the dim light; full light means the gun can reach it.
- The muzzle flash, the bullet and the splinters of a destroyed turret are the game's own, unchanged.

**Measured** (4 cores, Chromium headless, drawn in software)

| | |
| --- | --- |
| Bake on an empty page, one worker | a look 1.2 to 1.5 s, a part 0.4 to 0.5 s, all 14 sheets 8.7 s (load 3 to 4) |
| Bake of all 14 inside the running game | 34 to 57 s (load 1.3 to 6.5) |
| Longest bake work in one frame | 1.1 ms empty page, 2 to 10 ms in the game |
| Memory | 5.5 MB with every sheet; one basic look whole 0.8 to 1.0 MB |
| 24 turrets firing, 34 zombies | `TurretView` 0.34 ms a frame; whole frame 21.6 → 28.5 ms, shots and rules included; draw calls 27 → 66 (load 2 to 3) |

**Checked by eye in the real game, solo:** every look and part, idle, new target, firing, placed, upgraded, both damage steps, destroyed, 24 turrets, walls, blackout, fog with low effects, the Behemoth, 568 x 320 and 844 x 390.
**Tests:** `turretPlan.test.ts` (the plan's own functions at the same moments), `TurretView.test.ts`, `city/turretArt.raster.test.ts`. `gate:fast` passes (6,472 passed, 62 skipped). Slow tests of DOM layout, buildings, replay, knockback, events, boss, zombies and netsim: red as before are knockback fuzz layout 16 (and its count of 16) and the Riot and Screamer pictures in `feedbackArtDomLayout`; all else passes.

**Not checked:** a phone, Safari, a real online game in a browser, the placement square (its code is unchanged), burnt marks beside a turret.

**Light review of the art** (approved after small fixes), each fix with a test that fails without it:

- **M1:** online, the camera or dish saw no zombie until a shot flew. `NetSimHost.update` now refreshes the zombie grid after the horde, in a wave with a Smart turret standing, at most once per update.
- **M2:** the part hid the owner's dot. Depth 4.9; at the old place it covered half of the dish, so on turrets it moved to the free corner.
- **L1:** turrets 1 to 5 were all patrol cars, 6 to 10 all drum lids. The id is mixed once more, in the plan's source too. `plan.html` was not rebuilt: it uses the function only for its own checks.
- **L4:** a tab that wakes up no longer plays upgrades, repairs and wrecks older than 0.5 s, only shows their result.
- **L3** (health bars in a packed 3 x 3 block): accepted as it is.
- **Earlier baking,** measured in a new solo game left in its first build phase (load 2.4): the city's bakes end at 13.2 s (12.8 s without the early bake, which starts only after them), the drum lid is in at 17.1 s, the patrol car at 20.9 s. 3.7 s in the worker, 1.7 ms the longest frame, 1.8 MB, also in a run where nobody buys a turret.
- **Checks,** on the tree merged with aad95cb: `gate:fast` passes (6,584 passed, 62 skipped); slow tests of netsim and DOM layout all pass (468), `feedbackArtDomLayout` included. Netaudit and buildings passed before that merge.
- Seen, older than this story: a barricade's art hides most of its owner's dot.

## Measured

**At the first 3 damage.** Same money, waves 4 to 9, Downtown, 2 god-mode bots that buy everything but turrets, turrets on fixed spots with full health every wave, the $100 change not spent. Mean per run of 20 seeds (24 run; 4 left out because a bot run got stuck in one of the variants).

| Per run | 1 Smart ($600) | 2 basic ($500) | none |
| --- | --- | --- | --- |
| Shots | 1,063 | 1,565 | 0 |
| Kills by turrets | 205 | 278 | 0 |
| of them Spitters | 31 | 28 | 0 |
| Bullets stopped by shields | 50 (5 %) | 191 (12 %) | 0 |
| Screamers killed by turrets while warning | 0.7 | 0.6 | 0 |
| Screams that went off | 17.2 | 16.5 | 19.4 |

**At 3 damage it hardly ever stops a scream alone.** A Screamer has 40 HP and warns for 1.5 s; one turret does at most 24 damage in that time. On top, only about a fifth of the warnings were in its range and line of sight (49 of 224). It helps only when the Screamer is already hurt, or with a second turret or a player.

**Other damages** (`tools/sims/smartTurret.ts`, with 14.3's newer bots, 24 seeds). Alone against a full-health Screamer at 4 / 7 / 9.5 m, kills in time out of 80: damage 5: 32 / 0 / 0, damage 6: 80 / 64 / 48, damage 7: 80 / 80 / 80. At 9.9 m and more none does: the hits push it out of range. Turret kills per god-mode run: 198 at damage 3, 265 at 5, 294 at 6, 312 at 7, two basic ones 273. Waves cleared without god mode (2 / 4 bots): 5.6 / 6.9 at 3, 7.1 / 7.8 at 6, 7.2 / 7.9 at 7, two basic ones 6.5 / 7.8, none 4.5 / 5.8. The designer chose 7. Even then most warnings still end in a scream (12.6 of 16.6 per run), because most are out of its range or sight: the game's words promise nothing about screams.

Cost of all buildings per tick, 150 zombies (mean / 99th percentile, load 1.6 on 4 cores): 24 basic 0.022 / 0.094 ms, 24 smart 0.051 / 0.28 ms; 6 smart 0.016 / 0.07 ms. No objects made per tick beyond each shot's event; a Smart turret allocates less than a basic one.

## Senior Developer Review (AI)

Independent review of `599d485` (2026-12-24): approved, no high or medium, 5 lows.

- **L1, known limit:** a target standing behind another zombie's shield is still shot at (1.4 % of shots in bot runs). The shield check only asks about the target's own shield. Code unchanged.
- **L2, fixed:** the words on barricade attackers say that one also within 0.3 m of the turret or a player does count.
- **L3, test added:** a new zombie in the current target's slot gets no stickiness.
- **L4, tests added:** exact ties in both grid orders, for two new targets and for the current one against a lower slot.
- **L5, fixed:** a version 5 save made before 14.6 resumes with "no target" (`restore.ts`), with a test.

## Open

- Designer: the choices above.
- Not checked: a phone, a real online game in a browser, how it feels.

## Dev Agent Record

Tests: `smartTurret.test.ts` (priorities and edges), `turretGolden.test.ts` (basic turret), `smartTurretRunSim.test.ts` (whole runs, replay), `migrations.test.ts`, `RunRoom.upgrade.test.ts`, `NetSimHost.turret.test.ts`, `botShop.test.ts`, `repairPanel.test.ts`. Pins changed: `carCorner.test.ts` (balance version only, checked), saved shape 5 (the three fields only, checked).
Checked in Chromium at 568 × 320 and 844 × 390, solo: panel before and after the upgrade, the blue head.

`gate:fast` passes. `test:slow`: 6 files red on this branch. As on the starting commit: knockback fuzz layout 16, eventsRunSim seed 5, feedbackArtDomLayout. New in the full run: replay.test (a pinned list of command kinds, updated, passes now); bossRunSim seed 1 and tenWaveSim seed 1, where god-mode bots get pinned between three Riot zombies (the jam 14.4 describes; the upgrades change the course of the run). With `story-14-3-rules` merged (scratch copy, its bots) all of these but feedbackArtDomLayout (not run there) pass.

After the review fixes and the merge of `claude/inspiring-noether-nfiqm1` (`034b7afb`): `gate:fast` passes (6,440 passed, 62 skipped). Slow tests of buildings, replay, boss, events, objectives, economy, save, bots and knockback: only the knockback fuzz layout 16 is red, as before. `carCorner.test.ts › GOLDEN_DIGEST` pinned again: only the balance version changed (checked).

Notes for the merge: `story-14-3-rules` changes the same digest; pin it again when it lands.

After the change to 7 damage and the merge of `4b6cb166`: `gate:fast` passes (6,441 passed, 62 skipped). The same slow tests: knockback fuzz layout 16 as before, and `replay.test.ts` needed another seed (34 → 49: seed 34's bots no longer reroll); it passes now.
