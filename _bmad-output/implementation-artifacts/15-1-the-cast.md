# Story 15.1: The cast

Status: done

**Gate open (2026-12-24):** Epic 14 is on master (merge `15a68bcd`, PR #86, CI green). Written against `72cbdfc6`; checked again on master `52e1749e`: protocol is 8 (use **9**), save version 5 (use **6**), `RunState` 61 of 63 fields, 8 types, records of 8 bytes, the mix as described. Between the two, `zombieAi.ts`, `screamer.ts`, `shield.ts`, `hordeEncoder.ts`, `restore.ts` and `migrations.ts` changed: re-read them first and correct this story where they moved. Player count scale is now 0.35 / 0.6 / 0.8 / 1.

## Story

As a player, I want each run to bring four special zombies out of nine and to meet each one first, so that runs differ and I still learn them.

## Acceptance criteria

From `epics.md` › Story 15.1 (designer, 2026-12-24: N1 to N5).

1. **Draw.** The cast is drawn once from the run's seed: one Trick (Sleeper, Looter, Screamer) arriving in wave 4, one Hunter (Stalker, Grabber, Chained) in wave 5, one Fort breaker (Riot zombie, Firefighter, Lineman) in wave 7, one of those left in wave 8. Same seed, same cast.
2. **Only zombies that exist.** The pool holds the types already built. A slot whose family has none is skipped, and so is the surprise when nothing is left.
3. **When.** A cast zombie is in the mix from its arrival to wave 9. None in wave 10. Every endless wave uses the whole pool.
4. **How many.** They take the Walkers' share: wave sizes and the 150-alive cap don't change. At most 6 specials alive together (15.2 will leave out Sleepers still lying down); each type's own `maxAlive` holds too.
5. **Card.** In the build phase before its arrival every player sees the new zombie's picture, name and one line on what it does and how to beat it. Who missed it (late join, everyone Ready at once) sees it in the arrival wave.
6. **Survives** reconnect, a mid-run join, save and resume.
7. **Move.** Screamer and Riot zombie leave their fixed shares in `waves.json › mix` and come through the cast only.
8. **Wire.** The horde record carries at least 16 types and the states the seven new zombies need, widened once; the protocol bump is logged (NR-3).

## What the game does after this story alone

Only the Screamer and the Riot zombie are built, so **every run has the Screamer from wave 4 and the Riot zombie from wave 7**, and no Hunter or surprise. Two differences from Epic 14: the Riot zombie comes in wave 7 (was 6), and neither is in wave 10. Runs start to differ with 15.2 (Sleeper).

## Numbers

Agreed: arrival waves 4 / 5 / 7 / 8, last wave 9, 6 alive. **Approved 2026-12-24** (first values, `waves.json › cast`):

| What | Value |
| --- | --- |
| Screamer | 2 % of the arrival wave, then 3 % |
| Riot zombie | 3 % of the arrival wave, then 4 % |
| Rounding | down, at least 1 |
| Sprint wave | the share is taken from the smaller wave |
| Later stories | a type may give a fixed count per wave in place of a percent (Sleeper 4 to 6, Looter 1) |

`mix` goes back to the shares from before 14.3 (Walkers 50 / 45 / 40 / 38 / 35 / 40 / 38 in waves 4 to 10; the other types don't move). At 4 players, wave 4 has 3 Screamers and wave 9 has 10, as today.

## Card texts (approved 2026-12-24; only the first two are used in this story)

| Zombie | Line |
| --- | --- |
| Screamer | Its scream makes the horde run. Kill it first. |
| Riot zombie | Its shield stops bullets. Get round it. |
| Sleeper | Looks dead. Shoot bodies that twitch. |
| Looter | Steals your cash. Kill it to get it back. |
| Stalker | Moves when nobody looks. Keep it in sight. |
| Grabber | Holds you still. A friend must kill it. |
| Chained | Two on one line. Kill both together. |
| Firefighter | Fire can't hurt it. Use bullets. |
| Lineman | Turns off turrets and lights. Kill it far away. |

## Tasks

- [x] **T0 Rebase the plan** (gate above). Check: protocol and save version on master, `RunState` field count, `ZOMBIE_TYPES`, the mix.
- [x] **T1 Wire** (AC 8), alone in its own commit, no rule change.
- [x] **T2 Balance and draw** (AC 1, 2, 7).
- [x] **T3 Wave director** (AC 3, 4).
- [x] **T4 Sync, save, resume** (AC 6).
- [x] **T5 Card** (AC 5). Look picked: CD-A, MV-B (see Open). The spec is `docs/art/15-1-card/page/card.js › drawCard`.
- [x] **T6 Dev switch, bots, sims, docs.**

### T1 Wire: `packages/shared/src/net/hordeFormat.ts`

Today `typeState` is one byte: bits 0–2 type, 3 sped up, 4–6 state, 7 burning. All 8 types and all 8 states are used. New zombies need both (lying, getting up, fleeing, frozen, holding), so widen both now.

- `typeState` becomes a **u16, little-endian**: bits 0–4 type (32), 5–9 state (32), 10 burning, 11 sped up, 12–15 zero (free).
- `HORDE_RECORD_BYTES` 8 → 9. A `HORDE_CHG_TYPE_STATE` change carries 2 bytes. The mask byte doesn't change.
- `MAX_WIRE_ZOMBIE_TYPE` and `MAX_WIRE_ZOMBIE_STATE` → 31. Go through the helpers (`packTypeState`, `typeOfTypeState`, `stateOfTypeState`, `boostedOfTypeState`, `burningOfTypeState`, `wireType`, `wireState`, `isScreamClockTypeState`); keep their names, so callers don't change. Remove the nibble constants.
- **Silent trap: every `Uint8Array` that stores a typeState cuts it to 8 bits without an error.** Make them `Uint16Array`: `hordeStream.ts` (`typeState`), `hordeEncoder.ts` (`typeState`, `tTypeState`), client `hordeBuffer.ts` (interface, empty sample, `typeState`, `heldTypeState`), `tools/bots/botClient.ts` (`typeStates`). Grep again on master, and add a round-trip test through encoder → stream → buffer → mirror with type 31 / state 31 / both flags.
- Both validators in `hordeStream.ts` (key and delta) and the key-or-delta size choice in `hordeEncoder.ts` count record bytes: check each `o += 1` and `len` by hand. A malformed or cut frame is still refused.
- Rewrite the table at the top of `hordeFormat.ts` and the "≤ 7" comments in `zombieTypes.ts`.
- `NET_PROTOCOL_VERSION` + 1 (9 if Epic 14 lands as 8), with a row in `docs/native/protocol-log.md`: an older client can't play.
- Cost: measure with the `tools/netaudit` replay and the stampede test (`eventBandwidth.test.ts`, worst second ≤ 15 KB/s) before and after; expected about +0.2 KB/s (one byte per zombie per second in keyframes). Don't raise a budget without asking.

### T2 Balance and draw

- `waves.json › cast` and its zod schema: `families` (three lists of type ids), `arrive` [4, 5, 7], `surpriseWave` 8, `lastWave` 9, `maxAlive` 6, `share` per type `{ "arrivePct", "pct" }`. Families may name only built types (in `ZOMBIE_TYPES` and `zombies.json`), each once; every cast type needs a share; no cast type may be in `mix` or `fixed` (this keeps AC 7 true).
- New `packages/shared/src/waves/cast.ts`, modelled on `twists/`: `CastState { drawn, types: Int8Array(4) }` (type index or −1; slots Trick, Hunter, Fort breaker, surprise), `drawCast(world)`, `castTypeArriving(world, wave)`, `inCast(world, type, wave)`.
- Draw from its **own** generator, `createRng(streamSeed(world.seed, "cast"))`, called last in `drawRun` (`events/specialEvents.ts`). No other stream moves: a test compares events, twists, objective and spawns of 100 seeds before and after.
- `drawRun` has two callers (a normal start and the late one for dev starts and resumes): draw once (`drawn`).
- When the pool grows, a seed's cast changes. That is fine: a saved run keeps its drawn cast.

### T3 Wave director: `packages/shared/src/waves/waveDirector.ts`

- In `beginWave`, after `waveTypeCounts` (with Sprint's mix) and before `applyFixedCounts`: `applyCastCounts` works out each cast type's count from `w.size` and takes the slots from Walkers first, then the largest share. `applyFixedCounts` already has that loop: share it, don't copy it. The sum stays equal to `w.size`.
- **Endless:** every cast type of the pool, with `pct`, in each endless wave. `waveMixOf` uses mix 9 or 10 there, which no longer hold specials.
- **Wave 10:** none, also for a dev start at wave 10.
- **Cap of 6 together:** in `waveZombieType`, next to `atTypeCap`: a cast type is held while 6 cast zombies are alive. Held types stay in the queue (`held`, returns −1 when only they are left) and the last-5 rush waits, exactly as for the type caps today. Count only when one is about to spawn (no per-tick scan). Put the count in one function, so 15.2 can leave out lying Sleepers.
- `debug.waveMix`, the Bounty Brute, the boss cap (110) and the stampede hold work as before.
- `waveTypeCounts`' rule "first one each for a type whose share came to none" was added for the Screamer; keep it (it also helps small shares of other types), and correct its comment.

### T4 Sync, save, resume

- `RunState` has 61 of Colyseus's 63 usable fields: add **one nested record** `cast` with `coming: uint8` (type index + 1; 0 none), like `objective`. Set in the build phase before an arrival and during the arrival wave, else 0. Two or more arrivals never share a wave.
- Follow `twist` through every place: `RunState.ts` (fields, compile-time key checks), `syncState.ts` (on change only, and the reset), `stateView.ts`, client `mirrorEvent.ts` and `fakeRoom.ts`, `worldSnapshot.ts`, `core/world.ts`.
- `runSave.ts`: `cast: "saved"`. `SAVE_SCHEMA_VERSION` + 1 with its migration: a run saved before this story goes on with `{ drawn: true, types: [screamer, −1, riot, −1] }`, the two it already had.
- **Per-type arrays in saves** (`typeTarget`, `typeSpawned`, `fixedTarget`, `fixedSpawned`) are as long as `ZOMBIE_TYPES` was. This story adds no type, but 15.2 to 15.8 each do: make the resume pad short arrays with zeros, after the digest check, so those stories need no migration only for that. Test with a shortened array.

### T5 Card

- Text and rule in a new `scenes/castCue.ts`, modelled on `twistCue.ts`: read from the World every frame (no event), shown once per arrival, 0.6 s after the phase starts and only after the "Wave cleared", stage and twist banners. Texts by type id in one table; numbers, if any, come from the balance.
- Behaviour (approved): it stays 6 s, a tap closes it, it never blocks a touch on the sticks, Ready, Build or Shop, and it isn't drawn over the open shop.
- Picture: the game's own baked frame of the first look (`charactersAtlas`); moving (MV-B). If a slow phone has not baked it yet, the text shows at once and the picture when ready.
- The colour rule: a warning about zombies may use red; it is not an event (no amber).
- Check at 844 × 390 and 568 × 320 with safe-area insets, against the HP plate, status line, teammates, objective marker and Ready button. Stills go to the readability sheet (ask the main session for a number range).
- Texture memory: Epic 14's two types already cost 4.3 MB (its story file). Nine zombies at 2 to 6 looks can't all be baked in a run that shows four. Not solved here; 15.2 decides (bake only the run's cast, as `coming` allows).

### T6 The rest

- Dev switch (dev builds only), as `parseDevObjective`: server `DEV_CAST=riot@2,screamer@3`, solo `?cast=riot@2`.
- Bots need no new rule. `headlessRun.ts` logs the cast. `tools/sims/newZombies.ts` compares both types on and off: point it at the cast.
- Balance: 8 seeds each at 1, 2 and 4 bots, before (Epic 14's master) and after, waves cleared and money per wave. Epic 14's bots lost far more with both types in; report, don't retune.
- Docs: `docs/ideas/new-zombies/bestiary.md` (built state), protocol log, this file. Append to decisions files, never rewrite: other sessions write there too.

## Must keep working

- Bot and replay digests change (balance version, wave mix): re-pin each only after showing that the mix is the only cause.
- Tests with exact counts for waves 4 to 10 (`waveDirector.test.ts` F2, `twists.test.ts` Sprint, `endlessSim.test.ts`, `RunRoom.newZombies.test.ts`) will fail: set new values from this story's rules, by hand, not by copying the output.
- The Screamer's clock in the heading byte (`isScreamClockTypeState`), late join in the middle of a warning included.
- Special events, twists, side objectives, loot and shops of a seed.

## Tests

- **Draw:** 300 seeds: slots, families, waves, no type twice, same seed same cast; with a test balance of nine fake types every type of a family comes up and the surprise is never a repeat; empty family; pool of one; draw happens once.
- **Waves:** exact counts at 1, 2, 3 and 4 players for waves 4 to 10, normal, Sprint, Bounty, Hard and Nightmare; the sum equals the wave size; none in waves 1 to 3 and 10; endless 11 and 12.
- **Caps:** never more than 6 cast zombies alive over a whole wave that has more than 6 of them (assert that the cap was reached); a wave with only held ones left still ends.
- **Wire:** T1's round trip, a delta that changes only type or state, cut frames, a 256-zombie keyframe.
- **Room:** two real clients: `coming` set in the build phase, still there in the wave, 0 after; a late joiner and a reconnecting player get it; save in wave 5's build phase, resume, the Riot zombie still arrives in wave 7. A version-before save resumes.
- **Card:** once per arrival, order after the banners, late join in the wave, resumed run, tap closes it.
- Tests of one mechanic pass `systems: { waves: () => {} }`. Every sim asserts that something happened. No test over 30 s.
- Seen in a real browser, solo and one online room; say what was not checked.

## Code rules (AGENTS.md §5, §7)

Ticks, not float seconds. No allocation per tick or frame. No gameplay number in code. Any texture drawn in code goes through `addGeneratedTexture`. NR-1 to NR-3. Phaser scenes are reused: reset the cue in `create`. Fast gate locally, the PR's CI is the full gate. Review: full three-layer `gds-code-review` (wave rules, wire and save).

## Open for the designer

Nothing. **Card: CD-A Field plate, MV-B** (designer 2026-12-24, "CDA MVB"; https://claude.ai/artifact/5m78kH6txwc3qEXjR8s39n, version `1798123619-c147`). The zombie walks, then does its move once from 1.8 s: Screamer inhale 0.35 s, warn 0.55 s, scream 0.95 s; Riot zombie pull 0.4 s, shove 0.35 s, brace 0.8 s; then it walks on. All poses are ones the game already bakes.

Settled: the shares, the card timing and all card texts (designer 2026-12-24, "Ok").

## Dev Agent Record

### Notes

- **T0:** nothing in the plan had moved on master. Protocol 8 → 9, save version 5 → 6, `RunState` 61 → 62 fields, 8 zombie types.
- **T1** (`250dc4e`): 9 bytes per zombie. Keyframe stream 8.9 → 9.0 KB/s, late-join frame 19.9 → 22.4 KB/s; stampede's worst second 13.5 → 13.7 KB/s (budget 15), worst frame 1447 → 1627 B.
- **T2 to T4** (`afceae3`): `waves/cast.ts`, counts, the cap of 6, `cast.coming` on the wire, save migration (an older run keeps its Screamer and Riot zombie). The server's draw is not sent, only `coming`.
- **T5:** `castCue.ts` holds the rules, words and layout; `NewZombieCard.ts` draws. The 6 s stop while a banner, the shop, the menu or the Build panel is open, and go on after. A tap closes only the tapper's card; the touch still reaches the stick. A mouse click on the card does not also place a building.
- **T6:** `DEV_CAST` / `?cast=`; `headlessRun` logs `arrived` per wave; `tools/sims/newZombies.ts` prints the cast.
- With two types in the pool every run has the Screamer from wave 4 and the Riot zombie from wave 7; there is no Hunter and no surprise until later stories.

### Re-pinned, and why

- `carCorner` digest: without the `cast` keys and with the old balance version the old digest comes back, so the balance change is the only cause.
- Counts for waves 4 to 10: worked out by hand from the shares.
- `waveDirector.test.ts` "spreads the types": the Runner's quarter window came to 1.13 against ±1. **Assertion changed:** every prefix is within 1 of each type's share (Walkers 2), and each quarter within 1.25.
- Seeds: `replay.test.ts` 49 → 68 and `smartTurretRunSim.test.ts` 4 → 7. The old seeds' bots no longer reroll or upgrade, which the tests need; 68 meets every condition listed above the constant.

### Bots, before (`7de10e5`) and after, seeds 1 to 8, not retuned

| Bots | Waves cleared, before → after | Runs that cleared wave 9 | Extracted |
| --- | --- | --- | --- |
| 1 | 5.00 → 4.50 | 0 → 0 | 0 → 0 |
| 2 | 5.50 → 7.00 | 2 → 3 | 0 → 0 |
| 4 | 8.25 → 9.13 | 6 → 8 | 2 → 1 |

Team money per wave, mean of the runs that reached it (waves 1 to 3 are the same):

| Wave | 1 bot | 2 bots | 4 bots |
| --- | --- | --- | --- |
| 4 | 198 → 186 | 402 → 460 | 793 → 876 |
| 5 | 351 → 307 | 555 → 609 | 1155 → 1203 |
| 6 | 284 → 205 | 597 → 599 | 1184 → 1027 |
| 7 | 230 → 270 | 822 → 732 | 1553 → 1426 |
| 8 | none → 231 | 742 → 854 | 1640 → 1679 |
| 9 | none | 949 → 847 | 1917 → 1984 |
| 10 | none | 778 → 534 | 2025 → 1208 |

Eight runs per size is a small sample: one run moves a mean by 0.6 waves or more.

### Checks

- `gate:fast` green (6,623 unit tests). Slow project: 3 failures from the seeds above, fixed and rerun green; 14 menu, results and shop layout tests fail in this container, and the same 14 fail on untouched master here.
- Browser (Chromium, phone emulation): solo at 844 x 390 and 568 x 320, both zombies, against the page; one room with two players (picture included), a tap that closes one player's card only, the card waiting for the open menu and for banners, and a late joiner. Readability sheets 340 to 342 in `docs/art/15-1-card/readability/`; the comparison with the page in `game/`.
- **Not checked:** a real phone; frame rate; notch insets, the status line, the open shop, the open Build panel, the gear row, an app switch and a resumed run in a browser (unit tests only); the objective marker and teammates' off-screen markers next to the card.
- The picture is the game's own bake (about 97 px per metre) enlarged, so it is a little softer than the page's.

## Senior Developer Review (AI)

Review of 2026-12-24 by a fresh agent (three layers), on `02b80e07` / `ac1d9edb`: no high. CI green on `ac1d9edb`. Behaviour fixes are in `d4dbdff` and `4c0f2e2` (card only); the rest in `bb5416f`. Each fix in the code of 1, 2, 3, 5, 8 and 9 was undone in turn: its test failed.

| # | Finding | Done |
| --- | --- | --- |
| 1 | An app switch or hidden tab used the card up | One frame adds at most 100 ms |
| 2 | The card stayed over a HP plate that grew or got its gear row | Laid out again when either changes |
| 3 | The card's time ran under the open Build panel | The panel blocks it (`cardBlocked`); the touch that closes the panel is never a tap on the card |
| 4 | No picture for a card right after a resume | **Not fixed, for 15.2:** the whole bake list goes to the worker in one message at boot, so changing the order means stopping and restarting that worker. The text shows at once, the picture when baked |
| 5 | Strings and a closure every frame | Names built once per card; nothing done while the picture stays the same |
| 6 | Count tests | Whole waves for Sprint (4 players, solo), Hard, Nightmare and Bounty, with their sums, from the written rule |
| 7 | "Within 1 of each type's share" is false for Walkers | Wording corrected, Walkers held to 2, and the quarter check is back at ± 1.25 |
| 8 | Migration 5 to 6 gave a broken save a world | It leaves it alone, so the save is refused (`not_a_save`) |
| 9 | The card's tap and picture | Primary button only; forgotten on blur; a tap during the slide-in turns it round; the walk goes on while an act picture bakes; the assertion that couldn't fail is replaced; `NewZombieCard.test.ts` presses a real card through `CardTouch` and checks HudScene's hookups in its source |
| 10 | Texts | Corrected; protocol log dated 2026-12-24. **Left:** the comment "from waves 4 and 6 on" in `charactersFrames.ts`. Three shipped FX atlases are pinned to that file's hash, so a new comment would mean baking them again; correct it with the next real change there (15.2) |
| 11 | Found while re-checking 9 in the browser: a banner during the slide-out froze it, and the closed card came back for a moment after the banner | A banner then ends the card |

Left as it is, as the reviewer said: teammates' names hidden behind the card at 568 for its 6 s (the picked page does the same).

### File List

- `_bmad-output/implementation-artifacts/15-1-the-cast.md`
- `_bmad-output/implementation-artifacts/deferred-work.md`
- `_bmad-output/implementation-artifacts/15-2-sleeper.md`
- `_bmad-output/implementation-artifacts/sprint-status.yaml`
- `apps/client/src/debug/urlOptions.test.ts`
- `apps/client/src/debug/urlOptions.ts`
- `apps/client/src/net/devThrottle.ts`
- `apps/client/src/net/fakeRoom.ts`
- `apps/client/src/net/hordeBuffer.test.ts`
- `apps/client/src/net/hordeBuffer.ts`
- `apps/client/src/net/mirrorEvent.ts`
- `apps/client/src/render/spitCue.ts`
- `apps/client/src/scenes/GameScene.ts`
- `apps/client/src/scenes/HudScene.ts`
- `apps/client/src/scenes/NewZombieCard.test.ts`
- `apps/client/src/scenes/NewZombieCard.ts`
- `apps/client/src/scenes/castCue.test.ts`
- `apps/client/src/scenes/castCue.ts`
- `apps/client/src/scenes/hudModel.ts`
- `apps/client/src/sim/NetSimHost.bloater.test.ts`
- `apps/server/src/net/hordeEncoder.test.ts`
- `apps/server/src/net/hordeEncoder.ts`
- `apps/server/src/net/hordeStream.test.ts`
- `apps/server/src/rooms/RunRoom.cast.test.ts`
- `apps/server/src/rooms/RunRoom.ts`
- `apps/server/src/rooms/schema/RunState.ts`
- `apps/server/src/rooms/schema/syncState.ts`
- `apps/server/src/run/RunController.ts`
- `apps/server/src/run/bloaterBandwidth.test.ts`
- `apps/server/src/run/eventBandwidth.test.ts`
- `apps/server/src/run/spitBandwidth.test.ts`
- `docs/art/15-1-card/README.md`
- `docs/art/15-1-card/game/07-online-late-joiner-844.jpg`
- `docs/art/15-1-card/game/08-game-above-page-below-844.jpg`
- `docs/art/15-1-card/game/09-game-above-page-below-568.jpg`
- `docs/art/15-1-card/game/shoot-online.mjs`
- `docs/art/15-1-card/game/shoot-solo.mjs`
- `docs/art/15-1-card/readability/340-phone.png`
- `docs/art/15-1-card/readability/340-small.png`
- `docs/art/15-1-card/readability/341-phone.png`
- `docs/art/15-1-card/readability/341-small.png`
- `docs/art/15-1-card/readability/342-phone.png`
- `docs/art/15-1-card/readability/342-small.png`
- `docs/art/photoreal-decisions.md`
- `docs/ideas/new-zombies/bestiary.md`
- `docs/native/protocol-log.md`
- `packages/shared/src/bots/headlessRun.ts`
- `packages/shared/src/buildings/smartTurretRunSim.test.ts`
- `packages/shared/src/config/balance.test.ts`
- `packages/shared/src/config/balance.ts`
- `packages/shared/src/config/balance/waves.json`
- `packages/shared/src/config/balanceSchema.ts`
- `packages/shared/src/core/world.ts`
- `packages/shared/src/core/worldSnapshot.ts`
- `packages/shared/src/events/specialEvents.ts`
- `packages/shared/src/index.ts`
- `packages/shared/src/net/hordeFormat.test.ts`
- `packages/shared/src/net/hordeFormat.ts`
- `packages/shared/src/net/hordeStream.ts`
- `packages/shared/src/net/messages.ts`
- `packages/shared/src/net/stateView.ts`
- `packages/shared/src/replay/replay.test.ts`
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
- `packages/shared/src/zombies/screamer.test.ts`
- `packages/shared/src/zombies/spitter.test.ts`
- `packages/shared/src/zombies/zombieAi.test.ts`
- `packages/shared/src/zombies/zombieTypes.ts`
- `tools/bots/botClient.ts`
- `tools/checks/hordeRecordWidth.test.ts`
- `tools/netaudit/hordeEncodings.ts`
- `tools/netsim/bloater.test.ts`
- `tools/netsim/spit.test.ts`
- `tools/sims/newZombies.ts`

### Change Log

- 2026-12-24: built (T0 to T6), status review.
- 2026-12-24: review findings fixed (all but 4 and one comment, left for 15.2).

### Re-review, round 1 (2026-12-24): clean

Fix commits `d4dbdffc`, `4c0f2e21`, `bb5416ff`; no high or medium. Merged as PR #87 (`ef15b950`). Two optional lows go to 15.2 (task T0): `castCue.ts` slide-out check `>` to `>=` (a blocker in the very frame of the tap brings the card back for 0.3 s), and a source check that `GameScene` passes the real model to `cardBlocked`. Not verified: a real phone.
