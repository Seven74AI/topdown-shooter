# Story 9.22: Status icons

Status: done

<!-- Written 2026-11-28 with gds-create-story from the real code (sim statuses, net state, client views) and the
     approved group-5 card ST-A (docs/art/photoreal-5/src/telegraphs-r2-status.ts, telegraphs-r2.ts › stA / stCard).
     Correct-course: sprint-change-proposal-2026-11-28-photoreal-fx.md. A NEW FEATURE: full three-layer review. -->

## Story

As a player,
I want an animated icon above any body under a status I can act on, with its time left,
so that I see at a glance who is down, burning, slowed, trapped, stunned, protected or healing.

## Designer decisions — the source of truth

- CR-R (2026-11-28): "no need to show CRASH, but we should show a stun icons. We probably should make some animated status
  icon for both player and monsters because they could be affected by same statuses." → the ST card.
- Rules (round 3): "**Yes, 24 max, ordered by most important zombie. For example we should always display the ones of
  behemoth.**" Survivors and the Behemoth always show theirs; zombie icons are capped at 24, ordered by the zombie's
  importance (**Behemoth > Brute / Bloater / Spitter > Runner > Walker / Crawler, then nearest**), halved with `?fx=low`.
  Above the head, max 3 stacked, in priority order.
- "Reco" 2026-11-28: **ST-A picked**.
- Q5 (answered): "protected" = Story 8.1's protection (2 s after a return; everyone standing during the evacuation,
  12.75 s): no damage, no shooting.
- **Proposal Q2 (open, recommendation followed):** a zombie's icons show only when the zombie itself is visible;
  survivors' and the Behemoth's above the darkness. **Q3 (open, followed):** today's cues (tints, blink, flames, HUD glows,
  the boss bar's amber flash) all stay.

## Acceptance Criteria

1. **The set (ST-A).** One family of 8 icons, each a **dark badge 0.56 m** (20 px at 36 px/m; normal blend) + **one glyph of
   light** (ADD, a white-hot core cooling to its colour) looping on its cause's own clock + **a thin ring draining
   clockwise from 12 o'clock** over the real time left (a dim track under it; none for a zone status):

   | Icon | Glyph, colour | Loop | Ring | Bodies, cause (sim) |
   |---|---|---|---|---|
   | STUNNED | amber stars orbiting a dazed swirl | 1 orbit / 1.0 s (the stun breath) | `charge.stunS` 2 s | Behemoth after a crash (`boss/telegraph.ts`, STUN state) |
   | TRAPPED | amber jaws clenching | 2 / s | `bear_trap.holdS` 3 s (Brute × 0.5) | zombie in a bear trap (`buildings/bearTrap.ts`, `holdTicks`) |
   | BURNING | a flame, amber-orange | flicker on the 0.5 s pulse | zombie ignite 3 s (`flamethrower.igniteS`); none for a survivor in a fire zone | zombie `igniteTicks` (`combat/flame.ts`); survivor in car fire / Molotov / flame cone (zone) |
   | ACID | a yellow-green drop | one drop per 0.8 s (2 pulses) | none (zone) | survivor in a Spitter puddle |
   | SLOWED | yellow-green chevrons dragged back | — | Crawler bite 1 s (`crawler.biteSlowS`); gas: zone + 0.25 s | survivor (`player/slow.ts`, one slot, the stronger wins); zombie on spikes (zone, `slowPct`) |
   | DOWNED | a red heart beating | 1 / s | `downedS` 20 s (pauses while revived); a white revive ring fills outside it over `reviveS` 3 s (1.5 s with the kit) | survivor (`player/downed.ts`) |
   | HEALING | a white cross rising | — | none (zone) | survivor in med-station reach (+5 HP/s) |
   | PROTECTED | a white shield with a sheen | — | `returnProtectTicks` 40 (2 s) / the evacuation calm 12.75 s | survivor (`player/hold.ts`, `run/extract.ts`) |

   Not iconised (on purpose, card): knockback (0.2 s), the car-alarm lure (horde-wide), enraged (permanent: eyes + HUD),
   cooldowns, the chainsaw wielder's own slow.
2. **Placement.** Screen-up (north) of the body, 0.3 m over its edge (Behemoth × 1.5 = 0.45 m, icon × 1.5); a row centred
   on the body, 0.62 m apart, **at most 3**, order **downed > burning > acid > slowed > stunned > trapped > protected >
   healing**; never over the body or its gun; the row re-centres when one ends. Pop in 0.12 s (scale 0.6 → 1), fade out the
   last 0.15 s; a zone status ends when the body leaves (+ 0.15 s fade). Brightness: glyph core > ring > bloom > badge; no
   icon brighter than the boss's warnings (no full-bright red except DOWNED).
3. **Statuses from the sim** (pure `render/statusModel.ts`, no Phaser): for each body, the live statuses and their
   time left in **ticks** (shown as a fraction), from:
   - **local** (solo / host mirror): the World directly (`world.players`, `world.zombies` typed arrays `igniteTicks`,
     `holdTicks`, `slowPct`, `world.boss`);
   - **online**: survivors from the synced state (`net/stateView.ts`: `status`, `downedTicksLeft`, `reviveProgress` /
     revive ticks, `slowTicks`, `slowPct`, `protectTicks`), the boss from its synced state; zombies: **burning** from the
     horde stream's burning bit (`hordeFormat.ts:167-175`), **trapped** from `bear_trap.snapped` (kind 41: buildingId, x, y)
     + the zombie on that trap + `holdS` (Brute × 0.5), **spike slow** from the zombie's position over a spike trap's
     footprint (buildings are on the client); zone statuses of survivors (fire, acid, heal) from the client mirror's zone
     tests (`molotovZoneAt` / car fires / `acidFx` puddles / med reach) or the existing cues (`FireCue.burning`, the HUD's
     acid / gas glow sources).
   - **Never a guess the sim disagrees with**: the probe compares the online model with the server's truth over a scripted
     run (bear traps, spikes, a flamer, a Crawler, gas, a downed survivor, a return, the evacuation, the boss crash) and
     every disagreement over 1 tick (rings) / 2 ticks (on/off) is either fixed or carried on the wire (B2).
4. **Caps.** Survivors' and the Behemoth's icons always show. **Zombie icons ≤ 24** (`fx.maxZombieStatusIcons` 24;
   **12 with `?fx=low`**), chosen by importance **Behemoth > Brute / Bloater / Spitter > Runner > Walker / Crawler**, then
   nearest to the camera centre; the pass runs every 8 frames (like 9.13's caps) with no allocation; a zombie that drops out
   of the cap loses its icons at once (no fade). **A hidden zombie shows none** (fog, blackout: only when its body is drawn,
   Q2); survivors' and the boss's icons above the darkness (a new `ABOVE_DARK.status` slot between `rush` 11.765 and `ping`
   11.77).
5. **View.** `render/StatusIconView.ts`: badge and glyph sprites from the `status` atlas (1 badge + 17 glyph pictures of
   96², one 512² atlas), pooled for (4 survivors + 1 boss + 24 zombies) × 3 icons; rings drawn into one Graphics per frame
   (cleared and redrawn, no allocation) or pooled ring sprites (say which). ≤ 13 game objects per body, ≈ 1 m² of ADD.
6. **CR-R's stun icon** is this story's STUNNED icon over the Behemoth (9.21 only removes the CRASH word).
7. **Perf.** `?stress=150` with every zombie burning (a flamer sweeping) and 6 bear traps snapping within 2 FPS and +1 ms
   p95 of master at 1× and 4× CPU; the model's per-frame cost measured (`PERF_ASSERT=1`).

## Tasks / Subtasks

- [x] T1 `render/statusModel.ts` (pure; local sources) + tests. *(T1–T2 may start before 9.6 lands.)*
- [x] T2 Online sources + the probe (AC 3); B2 if needed. **B2 not needed** (probe below): no new event, no protocol change.
- [x] T3 `docs/art/photoreal-5/src/atlas/status.atlas.ts` (ST-A's `stBake`); `npm run art:fx` (after 9.6).
- [x] T4 `StatusIconView` + caps + placement + darkness slot (AC 2, 4, 5); GameScene wiring.
- [x] T5 Tests, gallery, readability sheet 202–209 (one item per icon + the cap), stills `docs/art/9-22/`, perf.

## Dev Notes

### The code today (read before touching)

- **Statuses in the sim** (`packages/shared/src`, 20 Hz): boss STUN (`boss/telegraph.ts`, `boss.json › charge.stunS` 2,
  `stunDamageMult` 1.5); zombie `igniteTicks` (`zombies/zombiePool.ts:81`, `combat/flame.ts`; the boss never ignites);
  `holdTicks` (:60, `buildings/bearTrap.ts`; Brute 50 %); `trapTicks` / `slowPct` (:56-59, spike traps,
  `buildings/trap.ts`); survivor slow (`player/slow.ts`, one slot), downed (`player/downed.ts`), protection
  (`player/hold.ts` `protectTicks`, `run/extract.ts`); zones: `decay/fire.ts` (car fires + Molotov zones, one fire clock),
  `zombies/spit.ts` (acid, survivors only), med station (`buildings` med reach, +5 HP/s).
- **Wire**: players' fields in `net/stateView.ts:22-76` (status, downedTicksLeft, revive progress / ticks, slowTicks,
  slowPct, protectTicks; server `apps/server/src/rooms/schema/syncState.ts`); the horde stream's burning bit
  (`net/hordeFormat.ts:158-175`, states ≤ 7); `bear_trap.snapped` kind 41 (`netEvents.ts:280-282 / :542-543`: buildingId,
  x, y — no zombie id); no zombie hold / spike-slow state on the wire.
- **Client cues today** (kept, Q3): `PlayerView` DOWNED / SLOWED tints, `protectBlink.ts`, `BurnView` (FireCue), the HUD's
  fire / acid / gas glows (GameScene :2472 `bloaterFx.inCloud`), `BossHud` amber stun flash, `FlameView.zombies`
  (burning zombies' flames, nearest first).
- **Visibility**: `ZombieView` draws a zombie only when visible (fog / blackout: `fog.visibility`, the eyes rule within
  14 m); reuse its visibility instead of recomputing. `render/darkness/aboveDark.ts` slots (DARKNESS 11.7; rush 11.765,
  ping 11.77).
- **9.13 caps pattern** (`ZombieView.ts:202-203`: `maxCharacterAnim` etc., halved by low, cap pass every 8 frames, nearest
  the camera centre first).

### Builder decisions (B-numbers; tell the reviewer)

- **B1 The model is pure and in ticks**; the view converts to seconds only for the loops.
- **B2 If the online derivation is wrong** (AC 3 probe), carry the missing zombie statuses on the wire: a new event
  `zombie.status` from this story's kinds **100–103** (e.g. trap hold start with the zombie net id; spike slow on/off), or
  one more bit in the horde state nibble (a protocol change: then bump `NET_PROTOCOL_VERSION`). Prefer the event; say which
  and why.
- **B3 Ignite ring online**: the burning bit has no time left; the ring restarts when the bit appears or the zombie is
  re-hit by a flame cone the client sees (`weapon.flame_*` + the cone test), and counts `igniteS` down. Exact locally.
- **B4 New cap** `fx.maxZombieStatusIcons` 24 (+ schema; `balance.version` changes: re-pin goldens).
- **B5 Importance table** in a client config (`statusModel.ts`), not the balance JSON.

### Guardrails (AGENTS.md §5)

As 9.6. Rendering never changes sim state; Colyseus rules (`this.net.guard`, no zod in `onMessage`) if a message is
added; `bootTestServer()` for server tests; per-client message guard (~10 non-input messages / s) not touched by a server
event; no per-frame allocation; deterministic. **Native readiness (AGENTS.md §7):** a new net event needs no
protocol bump; the horde-nibble option in B2 does, and then NR-3 applies (a row in `docs/native/protocol-log.md` in the
same PR; 7 is reserved by Epic 11).

### Testing

- Model, one test per status, solo **and** online (NetSimHost tests with a scripted server): times left exact (rings
  within 1 tick), priority order, max 3, re-centre, zone statuses on enter / leave, the revive ring pausing the downed ring,
  protection 2 s / 12.75 s.
- Caps: 40 burning zombies of mixed types → exactly 24 icons, Brutes / Bloaters / Spitters first, then Runners, then the
  nearest Walkers / Crawlers; 12 with low; survivors and the boss never dropped; hidden zombies none.
- A sim / bot run asserts icons really appeared (bear trap snapped → TRAPPED seen; Crawler bite → SLOWED seen; the boss
  crash → STUNNED for 2 s).
- Browser: every icon on a survivor, a zombie and the Behemoth (× 1.5) at 844 × 390 DPR 2, a blackout and fog wave; stills
  beside the ST card.

### Notes for the merge

- **Touches:** new `render/statusModel.ts`, `render/StatusIconView.ts`, `render/darkness/aboveDark.ts` (one slot),
  `scenes/GameScene.ts` (wiring), `render/fx/atlas/status.*`, `docs/art/photoreal-5/src/atlas/status.atlas.ts`,
  `controls.json` + schema (keep-both), maybe `net/netEvents.ts` + server forwarding (B2), tests, gallery, readability
  sheet, perf doc.
- **Overlaps:** 9.16 edits `ZombieView.flash()` only (this story reads visibility); 9.18 changes the Molotov zone test
  (the survivor's BURNING zone status uses `molotovZoneAt`, so it follows 9.18 automatically); 9.21 removes the CRASH word.
- **Net kinds:** 100–103. **Readability sheet:** 202–209.

### References

- `docs/art/photoreal-decisions.md` (CR-R, ST rules round 3, Q5 protection, "Reco" 1); `docs/art/photoreal-5/src/telegraphs-r2-status.ts`
  (ST_ORDER, ST_MAX 3, BADGE_M 0.56, STACK_M 0.62, ABOVE_M 0.3, POP_S 0.12, OUT_S 0.15, colours `COL`),
  `telegraphs-r2.ts › stA / stCard` (goalFirst, perf, findings); GDD › Art Style › Status icons; Story 8.1 (protection).

## Dev Agent Record

### Agent Model Used

Claude (gds-dev-story, cloud builder session).

### Debug Log References

- Probe: `STATUS_PROBE_LOG=1 npx vitest run --project unit --silent=false apps/client/src/render/statusModel.probe.test.ts`.

### Completion Notes List

**Phase 1 (T1–T2), 2026-11-28.** Branch `story-9-22`, before Story 9.6.

- **T1 model** (`apps/client/src/render/statusModel.ts`, pure, ticks, no per-frame allocation): `StatusModel.update(world, sources)`
  writes per survivor and the Behemoth a `BodyStatus` (mask, ticks left and ring length per status, the revive ring) and
  per zombie slot `zMask` / `zLeft` / `zTotal`; `orderedIcons` gives the shown row (priority order, max 3);
  `ZOMBIE_IMPORTANCE` is B5's table. Local sources read the World (`worldStatusSources`); online the NetSimHost mirror
  plus `ClientStatusSources` (the client's `MolotovFires` pool — a new read-only `areas` getter — and `AcidFx`
  puddles, with the sim's own zone rule incl. the shot-blocker face tolerance).
- **T2 probe** (`statusModel.probe.test.ts`): a server World runs scripted fights; every tick a mirror World is written
  from what the wire carries (synced player fields as `syncState` + NetSimHost copy them, horde records in cm with the
  burning bit through the real `mirrorZombies`, buildings' `trap` through `mirrorBuildings`, the boss record through
  `mirrorBoss`, the server's events into `MolotovFires` / `AcidFx`, flame cones from the flamers' facing); the online
  model on the mirror is compared with the local model on the server World. Worst disagreement per status (ticks):

  | Status (bodies) | Seen | On/off | Ring |
  |---|---|---|---|
  | TRAPPED (zombies: Walkers + Brute, 10 bear traps) | 207 | 1 | 0 |
  | SLOWED (zombies, 4 spike traps) | 753 | 1 | — (zone) |
  | BURNING (zombies, 3 flamer bursts) | 1014 | 0 | 0 |
  | DOWNED + revive | 99 | 0 | 0 |
  | SLOWED (survivors: Crawler bite, Bloater gas) | 281 | 0 | 0 |
  | PROTECTED (return 40 ticks; evacuation 255) | 449 | 0 | 0 |
  | BURNING (survivor, thrown Molotov) | 74 | 0 | — |
  | ACID (survivor, Spitter puddle) | 170 | 1 | — |
  | HEALING (med station, incl. the last HP) | 48 | 0 | — |
  | STUNNED (Behemoth) | 39 | 0 | 1 |

  Limits: the wire's content, not a Colyseus room (latency / batching are NetSimHost's own tests); the stun is set
  between ticks (a real crash sets it inside the boss system: the local test sees 40 ticks). `statusModel.online.test.ts`
  checks the model on the REAL NetSimHost mirror (fake room + horde frames).
- Probe findings fixed in the model (not on the wire): (1) the ignite ring restarted on every tick in a cone, off by up
  to a whole ring at a burst's start (35 ticks) → B3 below; (2) HEALING ended up to 4 ticks early online on the last HP
  (the wire rounds HP up) → B6; (3) a probe bug (one disagreement counter shared by all survivors hid (2)) fixed.

**Builder decisions (phase 1):**
- **B1** as written: the model is pure and in ticks.
- **B2 not needed**: every status agrees within the AC's limits without a wire change (no event from 100–103 used, no
  `NET_PROTOCOL_VERSION` bump, NR-3 not triggered).
- **B3 (refined)**: online, the client keeps a copy of the sim's per (zombie, flamer slot) flame clock (FR-C: a pulse on
  the first tick in a cone, then every `pulseS` of exposure; kept while outside; 0 on spawn and at a build start), so
  the ignite ring restarts on the server's pulse; a burning bit with no pulse seen (a missed cone, a late join) starts
  it at once. The scene must fill `ClientStatusSources.setCone` each frame from the flame cues (T4). Exact in the probe
  with exact cones; with real latency it is as good as the drawn cones.
- **B6 (new)**: HEALING shows while the HP the player sees (rounded up) is below full, in both modes: the sim heals
  the last fraction for ≤ 4 ticks (0.2 s) after the bar reads full; online that is invisible, so both end on the full bar.
- **B7 (new)**: rings of SLOWED and PROTECTED take their length from the last refresh (a bite 20 ticks, gas 5 while
  inside + the linger, a return 40, the evacuation calm 255 = 12.75 s, which drains like the sim's counter).
- **B8 (new)**: a downed survivor shows DOWNED only; out or aboard the helicopter: nothing; fire and acid show no icon
  on a protected body (they hurt nothing); fire and heal only in build / wave (the sim's phases).
- **B9 (new)**: online, a bear trap's hold is counted from the patch its synced state turned HOLDING and its zombie is
  the lowest-slot one on the plate (the sim's catch rule; 2 cm margin for the cm rounding), locked until the trap
  springs. A frame that never saw that patch (a hidden tab) starts the ring at first sight.
- Online stun: counted from the patch the boss state turned STUN (a late join mid-stun: from then).

**Phase 2 (T3–T5), 2026-11-28**, after Story 9.6 (master 307e39b merged in).

- **T3 atlas:** `docs/art/photoreal-5/src/atlas/status.atlas.ts` exports ST-A's own `stBake()` pictures as 20 frames
  (`fx_status_badge_a`, `star`, `swirl`, `flame_0–2`, `drop`, `splash`, `chevron`, `jaw_top` / `jaw_bot`, `heart`, `plus`,
  `shield`, `sheen_0–5`); `npm run art:fx` → `apps/client/src/render/fx/atlas/status.{webp,json}` (1180 × 100, 115 KB).
  Two 9.6 tests assumed no family ships an atlas (`fxAtlases.test.ts`, `bootStreetProps.test.ts`): updated to "the
  families found by glob" / "the FX atlases queue after the street props".
- **T4 view:** `render/statusIconPlan.ts` (pure: placement, order, pop / fade, the cap pick) + `render/StatusIconView.ts`
  (Phaser): `fxAtlasReady` once in the constructor, frames + `cropOrigin` cached; atlas missing → no icons for the run
  (today's cues stay, Q3 A). Two `SpritePool`s (badges normal, glyphs ADD) + one ring `Graphics` per layer, all
  re-placed each frame (`releaseAll` + `take`), no tween, no allocation. Wired in `GameScene` (survivors' drawn positions
  and, online, the flame cones from the player loop; zombies' drawn positions from `ZombieView.drawnXs/drawnYs`; the
  boss at `bossAt`), `controls.json › fx.maxZombieStatusIcons` 24 (+ schema; `halfCap` under `?fx=low`).
- **Builder decisions (phase 2):**
  - **B10 (Q2 A in a blackout):** zombies' icons are drawn just UNDER the darkness (`ZOMBIE_ICON_DEPTH` 11.66, above every
    other world depth ≤ 11.62), so a blackout darkens them exactly like the body they sit over; survivors' and the
    Behemoth's are in the new `ABOVE_DARK.status` slot 11.767 (glyphs +0.0005, rings +0.001; below `ping`). Fog: a zombie
    the fog hides is not drawn (`ZombieView.drawn`) → no icons. Found in the browser: with every icon above the
    darkness, burning zombies in an unlit street were revealed.
  - **B11 (the downed countdown):** the HUD's "13 s" above a downed survivor (kept, Q3 A) sat exactly where the row goes:
    a downed survivor's row is lifted `DOWNED_LABEL_LIFT_M` 0.55 m to clear it.
  - **B12 (the Behemoth):** the row sits over its drawn body top (the card's `BOSS_TOP_M` 3.0 m), not its 2 m hit circle
    (the picture is wider): at 2 m the stun icon covered the body.
  - **AC 5 "say which":** rings are ONE `Graphics` per layer (two in all), cleared and redrawn every frame.
  - Zombie icon positions are the ZombieView's drawn positions; the cap pass runs every 8 frames (between passes a zombie
    whose statuses end shows none; a new one waits ≤ 8 frames for a seat).
- **T5:** tests `statusIconPlan.test.ts` (placement, order, pop / fade, re-centre, the cap: 40 mixed → 24, big types
  first, Runners, then the nearest; 12 low; hidden none) and `StatusIconView.test.ts` (fake scene: both atlas paths,
  24 / 12 + survivors and the boss never dropped, depths, ≤ 13 objects per body, a real bear-trap snap showing
  TRAPPED); model cost (`PERF_ASSERT=1`) 0.005 ms / frame with 150 zombies. Golden `carCorner.test.ts` re-pinned (B4:
  `balance.version` only; checked by removing the key). Gallery: nothing to add (9.6's collector loads every atlas).
  Readability sheet 202–209 and 12 stills in `docs/art/9-22/` (844 × 390 and 568 × 320, DPR 2): survivors (two sets:
  every survivor icon), zombies (burning / trapped / spike-slowed, the cap), the stunned Behemoth, a stage-5 blackout,
  `?fx=low` (12). Stills were made on a solo stress run with statuses set on the World and the sim paused (the icons
  animate on real time); not verified in the browser: an ONLINE run (the online derivations are covered by the probe
  and the NetSimHost test, the flame cones' wiring by typecheck only), fog of war (the fog hides the zombie → no icon
  by `ZombieView.drawn`, unit-tested, not screenshotted), and a real phone.
- **Perf** (`docs/perf/epic-9-fx.md` › Story 9.22): every row inside AC 8 (FPS −0.1 … −0.5; p95 within master's spread
  + one display tick); the `fx` crowd's ~24 icons cost ≈ 0.4–0.5 FPS on the 4-core box.
- `gate:fast` green (5369 tests); `vitest --project slow --changed origin/master` 546 passed.

### File List

- `apps/client/src/render/statusModel.ts` (new)
- `apps/client/src/render/statusModel.test.ts` (new)
- `apps/client/src/render/statusModel.online.test.ts` (new)
- `apps/client/src/render/statusModel.probe.test.ts` (new)
- `apps/client/src/render/molotovFx.ts` (read-only `areas` getter)
- `apps/client/src/render/statusIconPlan.ts`, `statusIconPlan.test.ts` (new)
- `apps/client/src/render/StatusIconView.ts`, `StatusIconView.test.ts` (new)
- `apps/client/src/render/darkness/aboveDark.ts` (the `status` slot)
- `apps/client/src/render/ZombieView.ts` (`drawnXs` / `drawnYs` getters)
- `apps/client/src/scenes/GameScene.ts` (wiring)
- `apps/client/src/render/fx/atlas/status.webp`, `status.json` (new, `npm run art:fx`)
- `docs/art/photoreal-5/src/atlas/status.atlas.ts` (new)
- `packages/shared/src/config/balance/controls.json`, `balanceSchema.ts` (`fx.maxZombieStatusIcons`)
- `apps/client/src/render/fx/fxAtlases.test.ts`, `apps/client/src/scenes/bootStreetProps.test.ts` (a family atlas now ships)
- `packages/shared/src/zombies/carCorner.test.ts` (golden re-pinned: balance.version)
- `docs/playtests/milestone-1/readability-sheet.md` (202–209), `docs/art/9-22/` (stills), `docs/perf/epic-9-fx.md` (perf)

## Senior Developer Review (AI)

**Review 1** (full three-layer, fresh session, PR #49 at b47789a): CHANGES REQUESTED, 2 medium, 6 low, no high. Every finding
fixed by the builder (2026-11-28), each with a test that failed before the fix:

| # | Finding | Fix | Test (failed before) |
|---|---|---|---|
| M1 | Online ignite ring clamps to 0 while the burning bit is on when the client misses the server's refresh (a teammate's cone drawn off, a woken tab): a flaming zombie shows no icon; `burnStart` not reset on a new generation. | `statusModel.ts`: bit on and the ring run out → restart (`burnStart = tick`, `igniteMax`); the generation branch of `flamePulses` resets `burnStart`. Commit 8e4f21d. | Probe "missed cones" (460 empty-ring ticks → 0); unit "reused slot starts fresh" (28 → 59). |
| M2 | A survivor in a teammate's flame cone gets no BURNING (friendly fire, flame.ts `flamePlayer`). | `statusModel.ts player()`: survivors tested against the flame cones — solo / host from the World's flamers (exact: `flaming`, facing, the active flame weapon), online the scene's cones; protected / phase rules kept; the flamer's own cone is behind its muzzle. Commit faa56fe. | Unit (solo) and probe (a survivor walking across the cone: on/off ≤ 0 ticks after). |
| L1 | Stale `chosen` seats on dead slots: a reused slot shows icons unpicked, over the cap for ≤ 7 frames. | `pickZombieIcons`: `chosen.fill(0)` before each pick. | Plan test (a stale seat cleared). |
| L2 | A zombie's last status never fades (`zMask === 0` → forget). | Forget only when out of the cap or not drawn; the cap pass also keeps a FADING zombie's seat (`plan.fading`), else the next pass would cut the fade. | View test (fading after the end and after a cap pass; verified failing without the seat rule). |
| L3 | Fading icons restart their loop (`ageS = 0`): HEALING vanishes, others jump. | `statusIconPlan.ts`: the loop's age is kept at the end and carries on through the fade. | Plan test (age 0.5 → 0.55 while fading). |
| L4 | Survivor plan keys are list indexes: a leaver's icons ghost-fade on the next survivor; keys ≥ playerCount never forgotten. | `StatusIconView`: a key whose survivor id changed, or that is empty, forgets at once. (The survivor that moves up a key pops its icons in once more: harmless.) | View test (only the remaining survivor's shield). |
| L5 | (plausible → confirmed) A bite then gas: `slowTot` stays 20, the ring sticks at ~20 %. | `slowTot` also re-learns when the slow stops draining between two ticks (tick-aware: several frames in one tick change nothing). | Model test (ring > 0.8 in the gas; 0.2 before). |
| L6 | At the fog edge the icon is full alpha while the body fades; `ZOMBIE_ICON_DEPTH` 11.66 above `FOG_DEPTH` 11.65. | The view takes the body's alpha (`ZombieView.drawnAlpha`) and multiplies the zombie's icons by it; `ZOMBIE_ICON_DEPTH` 11.64 (under fog and darkness, above every world depth ≤ 11.62). | View test (alpha 0.3, depth < FOG_DEPTH). |

The lows are one commit (see the PR). M1, M2 and the behaviour-changing lows (L2, L4, L5, L6) go to a narrow re-review.

**Re-review round 1** (narrow: M1, M2, L1–L6 fix commits): NOT CLEAN, 1 medium + 1 low (L1, L3, L4, L5, L6 clean; the L2
nit needs no action). Both fixed (2026-11-28), each with a regression test that failed before:

| # | Finding | Fix | Test (failed before) |
|---|---|---|---|
| RR1-M | (from M2, online) A running flamer showed BURNING on itself: the cone starts at the DRAWN body (lerped, up to 0.225 m behind at 4.5 m/s), so its origin fell inside the flamer's own circle. | Each cone carries its flamer's player id (`FlameConeRec.ownerId`: the World's flamer solo / host, `GameScene`'s player id online); a survivor never tests its own cone (flame.ts `q === p`). Commit a25c2e1. | Running flamer, lerped origin, alpha swept 0…1 in 0.05 steps × 20 positions: 240 BURNING frames before, 0 after; a teammate in the cone still burns. |
| RR1-L | (from M1, online) A drifted client cone's last pulse lands 1–2 ticks before the server's: the ring hit 0 just before the bit dropped, M1 restarted it → a full-ring flash at the end of most burns. | `BURN_GRACE_TICKS` 3: past its end the ring holds at 1 tick and restarts only after staying out 3 ticks (a truly missed refresh still restarts: the "missed cones" probe stays at 0 empty-ring ticks). | Probe, client cones twisted 0–1° in 0.1° steps (stateful sweep), zombies walking across the cone edges, 3 bursts each: 6 full-ring-in-the-last-3-ticks frames before, 0 after. |

**Re-review round 2** (the last one, AGENTS.md cap): CLEAN, one nit, fixed (2026-11-28) and checked by the main session:
the grace held for run 0, −1, −2 and restarted at −3 (2 ticks tolerated, not 3) → `run < -BURN_GRACE_TICKS`. Test: a
burn 3 ticks past the client's ring keeps an emptying ring ([1, 1, 1]; was [1, 1, 59]); 4 ticks past restarts it.

**Merge of Story 9.18 (master e8994a0), 2026-11-28 — a real overlap, fixed:** 9.18 made a Molotov zone a teardrop
(`cone` replaces `radiusM`; `molotovZoneAt` tests `sdMolotovZone` at the zone's growth `k`, clipped, with the face rule).
The solo / host path follows automatically (it calls `molotovZoneAt`, as the notes for the merge said). The ONLINE
path still tested circles on `MolotovFires`' area pool: the probe caught it (survivor BURNING on/off off by 11 ticks
after the merge). Fix: `ClientStatusSources` takes `MolotovFires.live` (9.18's zone records, `k` updated every frame) and
runs the sim's own test (bounding circle, `sdMolotovZone`, clip, shot-blocker face tolerance); my `MolotovFires.areas`
getter and `circleInZonePool` are gone (molotovFx.ts no longer differs from master). Probe after: ≤ 1 tick. The solo
PROTECTED test now lights a real zone with the sim's `igniteMolotov` (a hand-made circle is no zone in 9.18).

### Main session (2026-11-28)

- Grace nit a810d06 (`run < -BURN_GRACE_TICKS`), checked by the main session under the re-review cap. The test is red before and green after.
- Fix 03676e2 after the merge with 9.18: online Molotov BURNING now uses 9.18's teardrop zone test. A behaviour fix after the cap, so the main session checked it:
  - `ClientStatusSources.inMolotov` matches the sim's `molotovZoneAt` line for line (bounding circle, `sdMolotovZone` at k, clip, face tolerance).
  - `MolotovFires.live` is a stable array, rebuilt in place.
  - statusModel (unit / online / probe) + molotovFx: 4 files, 36 tests pass. The probe goes from 11 ticks off before the fix to ≤ 1 tick after.
- PR #49 CI green on 03676e2; merged with a merge commit (e64521c).
