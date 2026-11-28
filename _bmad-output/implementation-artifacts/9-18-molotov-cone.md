# Story 9.18: The Molotov cone

Status: done

<!-- Written 2026-11-28 with gds-create-story from the real code (sim, net, client) and the approved group-5 card MO-R
     (docs/art/photoreal-5/src/fire-r2.ts › MO_R, sdCone, and fire-gmo.ts). Correct-course:
     sprint-change-proposal-2026-11-28-photoreal-fx.md. A GAME RULE CHANGE: full three-layer review. -->

## Story

As a player throwing a Molotov,
I want the fire to run forward along my throw as a cone that grows and stops at walls,
so that it feels real and I can aim it down a zombie lane.

## Designer decisions — the source of truth

- MO-R (designer 2026-11-28): "I like MOG, the fire and the cone, but our molotov is actually not a cone but a circle.
  Maybe we could rethink the Molotov shape to a more conic form, it would be more realistic, also we could make the fire
  grow for a bit, like 2m cone (I'm throwing random number) when it land and it grow to 3m or 4m after impact before it
  start to fade". This changes the game's zone shape.
- Numbers (round 3): "**Recommended. And yes should stop at walls**": 2 → 4.5 m in 1.0 s, 35° half-angle, back 0.8 m,
  hold to 3.4 s, fade by 4 s, damage unchanged; the cone is clipped at the first blocker along the throw.
- Measured on the card: full cone 16.4 m² (58 % of the 3 m circle's 28.3 m²); area × time 62 m²·s (55 % of 113); a
  zombie walking down the throw line crosses 5.3 m of fire (6 m today), one crossing the widest part 4.3 m (6 m); a zombie
  off to the side or behind is no longer hit; standing just behind the impact is now safe beyond the back.
- **Proposal Q4 (open, recommendation followed):** the aim marker shows the full-size teardrop along the throw, cut at
  the first blocker, in today's marker line.

## Acceptance Criteria

### Sim / balance (shared package): a game change

1. **Balance.** `consumables.json › molotovs`: `radiusM: 3` is replaced by `cone: { reachStartM: 2, reachEndM: 4.5,
   growS: 1, halfAngleDeg: 35, backM: 0.8 }` (`durationS` 4, `damagePerS` 8, `pulseS` 0.5 unchanged). `balanceSchema.ts`:
   a `molotov` needs `cone` (ranges: reach 0.5–8, growS 0–3, halfAngle 5–80, back 0.1–3, start ≤ end) and no longer needs
   `radiusM`; grenades unchanged (the throwable refine at :1257 split by kind). `balance.version` changes: re-pin the golden
   world digests and say which. **Every reader of a Molotov's `radiusM` moves to the cone** (grep `radiusM` across
   `packages/shared` and `apps`): today `render/molotovFx.ts:86` / `:94`, `render/MolotovView.ts:55 / :65 / :77`,
   `render/darkness/darknessPlan.ts:318`, `GrenadeView.drawThrowMarker` (:178, its `radiusM` argument from the throw
   stats), the bots' cluster radius, `debug/stressScenario.ts`, the HUD / shop text if it prints the radius.
2. **Shape.** The teardrop is MO-R's `sdCone` exactly (the page's "uneven capsule": back circle r0 = backM at the impact,
   front circle r1 = r0 + d·sin(half) at d = (reachEnd − backM) / (1 + sin(half)) ahead, i.e. d 2.35 m, r1 2.15 m at
   full size), in the zone's frame (x along the throw from the impact). It **grows self-similarly from the impact**:
   scale k(age) = (reachStart + (reachEnd − reachStart) · easeOut(age / growS)) / reachEnd with
   `easeOut(x) = 1 − (1 − clamp01(x))³` (the page's `kit.ts:156`), age in ticks × `TICK_DT_S`; a body of radius r burns
   when `sdCone(p / k) · k < r` (strict, like M-A today). Precompute the shape constants once; no allocation.
3. **Direction.** The throw direction is fixed at landing: `combat/grenades.ts › landConsumable` (:288-297) knows the
   throw's start and target (`target.x0, y0 → x, y`); `igniteMolotov(world, item, x, y, owner, dirX, dirY)` stores the
   unit direction per slot (pre-allocated `Float32Array`s in `MolotovZones`). A zero-length throw can't happen (minThrowM
   2) but falls back to (1, 0).
4. **Stops at walls.** At ignite, `clipM` = the distance from the impact along the throw to the first shot blocker
   (`shotBlockT(world, x, y, x + dirX·reachEnd, y + dirY·reachEnd)`; walls, cars, the bus, buildings; barricades and
   sandbags don't block, as M-D), stored per slot. A point burns only if its along-throw coordinate is ≤ `clipM`, **and**
   the M-D cover rule from the impact still applies (`molotovZoneAt` :73-92: clear line from the zone's centre, the
   `fireFaceToleranceM` face rule kept). A zone lit against a wall face (centre pulled back `faceBackoffM`) burns its back
   part and almost nothing forward: tested.
5. **Ticks.** The zone's life is `durationTicks` as today (M-C); the growth is a function of `world.tick − startTick`
   (store `startTick` per slot; `areaPool` already keeps the spawn tick: reuse it). Lifetime, the cap
   (`maxLiveMolotovZones` 8, oldest replaced), the per-body fire clock in `decay/fire.ts › updateFires` (M-B: one clock
   over car fires and zones, no double hit) and the build-start clear (`clearMolotovZones`) are unchanged.
6. **`molotovZoneAt`** keeps its signature and slot order (deterministic): the circle overlap becomes the teardrop test
   (AC 2) + the clip (AC 4) + cover (M-D). Callers `decay/fire.ts:99` (players) and :167 (zombies) unchanged. A cheap
   bounding-circle reject first (centre at d/2·k, radius (d/2 + r1)·k + r) so 150 zombies × 8 zones stays cheap.
7. **Net.** `molotov.ignited` (kind **40**, number kept) appends the direction as a u8 heading (`net/heading.ts ›
   quantizeHeading`) at index 6 and `clipM` in cm at index 7; decode reads them when present (older payloads: dir from the
   launch ring fallback, clip = reachEnd). SimEvent type (`core/simEvents.ts:211`) gains `dirX, dirY, clipM`. The client's
   heading-quantised direction is the one the **sim** uses too: quantise at ignite and store the quantised vector, so the
   drawn cone and the burning cone are the same to the bit. Round-trip test in `netEvents.test.ts`.
8. **Saves.** Zones are waves-only and cleared at build start; check `save/runSave.ts` / `restore.ts` for molotov slots
   (if stored, add the new per-slot fields and bump the save schema per its rule; if not, say so).
9. **Bots.** `bots/botPolicy.ts` (Story 5.12's densest-cluster throw, :216, :606): for a Molotov, aim so the cone covers
   the cluster: target = cluster centre − dir · (reach at ~0.5 s ≈ 2.3 m · ½), clamped to the throw range, dir = bot →
   cluster; test that a bot's Molotov burns more of a lined-up pack than a throw at the centre.

### Client

10. **The zone drawn as MO-R** (`render/MolotovView.ts` + `render/molotovFx.ts`; textures from the `molotov` atlas, 9.6).
    Goal: "it lands HERE; the fire runs forward in the throw's direction and grows from a 2 m to a 4.5 m cone in 1 s;
    inside it you burn; and now it's ending". One shape for all: fuel (a puddle where the bottle broke, a fan thrown
    forward that widens with the cone, fingers and drops at the front), flames on the fuel lit by a front running out at
    5 m/s (tall on the puddle and spine, low on the fingers, leaning downwind), the light pool held 0.3 m inside the edge,
    heat on the ground ending exactly on the edge (warmest along the spine, last 0.25 m faded inside), a heat line 0.1 m
    inside the edge brightening on each 0.5 s damage tick (FI-R's quieter style), glass shards and a 0.12 s ignition
    whoosh at the impact, thin soot downwind (may cross the edge); all scaled by the same k(t) from the event's age and
    cut at `clipM`. Fade: thin fuel goes out first over the last 0.6 s (`MOLOTOV_FADE_S`), the zone keeps its size to the
    end. A teardrop scorch stays after (its own mark pool, 8 slots, 30 s or the next build). **No ring and no edge flames**
    (today `FX_MOLOTOV_RING` at 0.55 and Story 5.12's edge flames; the ring popping off at the end is gone with it).
    Peak 69 sprites (54 ADD); `?fx=low` 28 flames, 4 smoke (≈ 40) (today MolotovView forces low: :34).
11. **Direction from the event** (AC 7): `molotovFx.ts` drops the launch-ring guess (`LAUNCH_RING` 64, z.dir from the
    matching launch point) except as the fallback; `MolotovZoneDraw` gains `clipM` and the scale function.
12. **Not FireView's pool mode** any more: MolotovView draws its own pooled sprites. Don't edit `city/FireView.ts` (9.17
    owns it); if 9.17 has landed, delete the dead pool-mode path (`setPool`, `setPoolBudget`, `setPoolSlot`,
    `CarFire.setPool / poolReach`) and its tests in this story; if not, 9.17 deletes it.
13. **Aim marker** (Q4): `GrenadeView › drawThrowMarker` draws the Molotov's full-size teardrop pointing from the thrower
    to the landing spot, cut where the sim would cut it (the client mirror's `shotBlockT`), in today's marker colours
    (`MARKER_OPEN` / `MARKER_BLOCKED`, `MARKER_LINE_M`); hand grenades keep their circle.
14. **Darkness.** The blackout's Molotov light (`darkness/darknessPlan.ts:315-319`, `inp.molotovs` = `molotovView.fires.live`)
    follows the cone: a disc at the cone's centroid with radius ≈ half its length (or the cone's light pool picture): say
    which.
15. **Readability.** "The fire is exactly where it is drawn" (M-A): the client's teardrop and the sim's agree at every
    tick of the growth and at the clip (shared test helper from the shared package, AC 16).

### Tests (every sim test asserts something happened)

16. **Shared:** `combat/consumables.test.ts` › "Molotovs (AC 6; M-A … M-C)" (:404) moved to the teardrop:
    - M-A at 0.01 m steps along and across the edge at ages 0, 0.25, 0.5, 1.0, 3.9 s (stateful sweep, not whole metres):
      in when `sd·k < r`, out otherwise; the back reaches 0.8 m only at full size (0.36 m at landing);
    - growth: reach 2.0 m on the ignite tick, 4.5 m from +20 ticks, ease-out between (checked tick by tick);
    - clip: a car 3 m ahead along the throw → nothing burns past the car's face; a wall to the side → M-D still shields;
    - M-B per-body clock and M-C lifetime / cap unchanged (existing tests green);
    - a scenario sim: 20 Walkers in a lane along the throw, one Molotov → ≥ N burn and some die (assert hits > 0 and
      `molotovStats.kills > 0`), the same pack off to the side → none.
    - `consumables.fuzz.test.ts` (random throws, directions and walls: no NaN, deterministic, zones end on time),
      `netEvents.test.ts` round-trip, `balance.test.ts`, `botPolicy.test.ts` (AC 9).
    - Whole-run sims (`economy/fiveWaveSim.test.ts`, `endlessSim.test.ts`, bot runs) still finish; record the money /
      kill shift from the smaller zone (for 10.8's balance pass), don't tune it.
17. **Client:** `molotovFx.test.ts` (direction and clip from the event; fallback), `NetSimHost.consumables.test.ts`, the
    darkness input test, and a browser check: a solo throw down a street, one at a car, one at a wall; stills of the
    growth (0, 0.25, 0.5, 1.0, 3.5 s) beside the MO-R card; online: two tabs see the same cone.
18. **Perf.** `?stress=150` with 8 live Molotov zones (`debug/stressScenario.ts:384` lights them round the survivor: give
    them directions) within 2 FPS and +1 ms p95 of master at 1× and 4× CPU; the sim's `molotovZoneAt` cost per tick
    with 150 zombies × 8 zones measured (`PERF_ASSERT=1`).

## Tasks / Subtasks

- [x] T1 Balance + schema (AC 1). *(T1–T5 may start before 9.6 lands.)*
- [x] T2 `hazards/molotov.ts`: per-slot dir, clip, start tick; `sdCone` + growth in a pure `hazards/molotovCone.ts`
  shared with the client (AC 2–6).
- [x] T3 `combat/grenades.ts` passes the direction (AC 3).
- [x] T4 Net (AC 7), saves (AC 8), bots (AC 9).
- [x] T5 Shared tests (AC 16).
- [x] T6 `docs/art/photoreal-5/src/atlas/molotov.atlas.ts`; MolotovView / molotovFx (AC 10–12) (after 9.6).
- [x] T7 Aim marker, darkness (AC 13, 14).
- [x] T8 Client tests, browser stills, perf, readability sheet 174–177, GDD already updated (check the wording).

## Dev Notes

### The code today (read before touching)

- **`packages/shared/src/hazards/molotov.ts`** (114): `MolotovZones { areas: AreaPool; owner; item; nextId }`;
  `igniteMolotov(world, item, x, y, owner)` :49-62 spawns `AREA_KIND.FIRE` with `s.radiusM` and
  `molotovTicksAt(...).durationTicks`, emits `molotov.ignited {zoneId, item, x, y, playerId}`; `molotovZoneAt(world, x,
  y, r)` :73-92 (strict circle overlap + M-D cover via `shotBlockT`, face tolerance); `ageMolotovZones` :95 (M-C);
  `clearMolotovZones`. Header :1-30 lists the fairness rules M-A…M-D (rewrite M-A for the teardrop). `areaPool.ts`
  (117) is shared with the acid puddles: **don't change its shape test**; the teardrop is molotov-only.
- **`combat/grenades.ts`** (355): `landConsumable` :288-297 (`igniteMolotov(world, item, spec.x, spec.y, …)`); the
  launch event :270-282 carries x/y (start) and tx/ty.
- **`decay/fire.ts`**: players :99 and zombies :167 call `molotovZoneAt` (one per-body fire clock, M-B).
- **`net/netEvents.ts`**: `K.MOLOTOV_IGNITED = 40` (:46); encode :319-321 `[40, zoneId, item, cm x, cm y, playerSlot]`;
  decode :573-574. Heading helper `net/heading.ts:9`.
- **`config/balance/consumables.json`** :21-34 (molotovs: radiusM 3, durationS 4, damagePerS 8, pulseS 0.5, throw 2–8 m
  at 12 m/s); `config/balanceSchema.ts:1229-1259` (consumable schema and refines). `maxLiveMolotovZones` 8.
- **Bots**: `bots/botPolicy.ts:63` (`consumableKind`), :216, :606 (densest cluster in throw range).
- **Stress**: `apps/client/src/debug/stressScenario.ts:384` (`igniteMolotov` round the survivor).
- **Client**: `render/molotovFx.ts` (157: `MolotovFires`, `LAUNCH_RING` 64, `spread = throwVariant`, `MOLOTOV_FADE_S`
  0.6, `envelope`), `render/MolotovView.ts` (97: FireView pool mode, `FX_MOLOTOV_RING` tinted `FIRE_RING_COLOR` at
  `FIRE_RING_ALPHA`, RING_DEPTH 4.34, budget from `consumables.json fx` {particleShare 0.25, smokeShare 0.1,
  edgeSpacingM 1.2, maxParticles 80, maxEdgeFlames 64, maxLights 1}), `render/grenadeFx.ts:70` (`molotov.ignited` →
  `burstAt`, ends the bottle: leave it), `render/GrenadeView.ts › drawThrowMarker` (warm marker when `stats.fire`),
  `sim/NetSimHost.ts:757` (re-emits the event), `darkness/darknessPlan.ts:315-319`. Tests `molotovFx.test.ts`,
  `NetSimHost.consumables.test.ts`, `darkness/darknessView.test.ts`.

### Builder decisions (B-numbers; tell the reviewer)

- **B1 Self-similar growth** (the page's `scaleAt`): the back grows with the cone (0.36 → 0.8 m). If the reviewer or the
  designer prefers a fixed 0.8 m back from landing, it is one constant; the page shows self-similar.
- **B2 Quantised direction in the sim** (AC 7): the sim stores the u8-quantised direction so solo and online agree to
  the bit; error ≤ 0.7°.
- **B3 Clip as a half-plane** along the throw at `clipM`, plus M-D cover: walls to the side are handled by cover, the
  wall ahead by the clip.
- **B4 Bounding-circle reject** before the exact test (AC 6).
- **B5 No new net kind** (kind 40 extended); range 92–93 reserved, unused.
- **B6 GDD** updated by the correct-course (Item and Upgrade System › Consumables); check it matches what you built.

### Guardrails (AGENTS.md §5)

Simulation timers count ticks; no per-tick allocation; no gameplay numbers inline (balance JSON); deterministic (slot
order); Colyseus rules unchanged (no new message); client never changes sim state; `bootTestServer()` for any server
test; own ports; `gate:fast` + `test:slow` (sims, fuzz, bots); every sim test asserts something happened; expect whole-run
sims to shift (5.12 zones are in many runs). Exact version pins.
**Native readiness (AGENTS.md §7):** prefer **no** `NET_PROTOCOL_VERSION` bump (kind 40 gains trailing fields, decoded by
length; `balance.version` already refuses old tabs). If you do bump, NR-3: add the row to `docs/native/protocol-log.md` in
the same PR (7 is reserved by Epic 11: take the next free number and say so).

### Testing

AC 16–18. Use stateful 0.01 m sweeps and oscillation at the edge (AGENTS.md §3), not whole-metre samples.

### Notes for the merge

- **Touches (shared):** `hazards/molotov.ts`, new `hazards/molotovCone.ts`, `combat/grenades.ts`,
  `config/balance/consumables.json`, `config/balanceSchema.ts`, `net/netEvents.ts`, `core/simEvents.ts`, `index.ts`
  (exports), `bots/botPolicy.ts`, maybe `save/*`; tests `combat/consumables*.test.ts`, `net/netEvents.test.ts`,
  `config/balance.test.ts`, `bots/botPolicy.test.ts`, golden digests.
- **Touches (client):** `render/MolotovView.ts`, `render/molotovFx.ts`, `render/GrenadeView.ts` (`drawThrowMarker`
  only), `render/darkness/darknessPlan.ts` (molotov input), `debug/stressScenario.ts:384`, `render/fx/atlas/molotov.*`,
  `docs/art/photoreal-5/src/atlas/molotov.atlas.ts`, client tests, gallery, readability sheet.
- **Overlaps:** 9.17 (GrenadeView flight, FireView pool mode: AC 12); 9.16 / 9.17 edit `controls.json`, this story edits
  `consumables.json` (no conflict) and `balanceSchema.ts` (keep-both); `balance.version` goldens re-pinned by whichever
  lands later (say so).
- **Net kinds:** 92–93 reserved (none used; kind 40 extended). **Readability sheet:** 174–177.

### References

- `docs/art/photoreal-decisions.md` (FX group 5, MO-R and round-3 numbers); `docs/art/photoreal-5/src/fire-r2.ts`
  (`MO_R`, `sdCone`, `scaleAt`, the MO-R look), `fire-gmo.ts`, `kit.ts:156` (`easeOut`); the MO card's findings (what
  the build touches, balance numbers, open points); GDD › Item and Upgrade System; Story 5.12's file (M-A…M-D).

## Dev Agent Record

### Agent Model Used

Builder session (gds-dev-story), 2026-11-28.

### Debug Log References

- `consumables.test.ts` › "walking lane" first read 0 ignites: the test's `run(…, next)` overwrote the tap input before
  the first step (a test bug, not the sim); fixed by stepping the tap tick on its own like `molotovAt`.

### Completion Notes List

**Phase 1 (T1–T5, sim / net / balance; before 9.6).** Phase 2 (T6–T8: look, aim marker, darkness) waits for 9.6.

- **T1 balance + schema (AC 1).** `consumables.json › molotovs`: `radiusM` → `cone { reachStartM 2, reachEndM 4.5,
  growS 1, halfAngleDeg 35, backM 0.8 }`. `balanceSchema.ts`: `cone` object (reach 0.5–8, growS 0–3 in whole ticks,
  halfAngle 5–80, back 0.1–3, start ≤ end, back < end; strict); the throwable refine split by kind: a grenade needs
  `damage` + `radiusM`, a molotov needs `cone` and must NOT have `radiusM`, only a molotov has a `cone`.
  `balance.version` changes (hash): golden re-pinned in `zombies/carCorner.test.ts` (4002033413 → 2893705487; no
  molotov in that scenario). `ThrowStats` gains `cone` (the shape, cached once per balance) and a molotov's
  `blastRadiusM` is now the cone's full reach (4.5; read only by the client's marker/ring until T6/T7).
  `radiusM` readers moved: `molotovFx.ts:86` now reads `throwStatsAt(…).blastRadiusM` (**interim**: the old ring at
  4.5 m until T6 replaces the drawing; `MolotovView.ts` / `darknessPlan.ts` read `z.radiusM` from there and move in
  T6/T7), bots (cone), `stressScenario.ts:384` (directions, inward). HUD / shop text print no radius (checked).
- **T2 `hazards/molotovCone.ts` (new, pure, AC 2) + `hazards/molotov.ts` (AC 3–6).** `molotovConeShape` precomputes
  r0, d, r1, the side-line constants and the bounding circle; `coneScaleAt` (ticks, ease-out), `sdConeFull` (the page's
  `sdCone`, sqrt instead of hypot), `sdMolotovZone` = max(sdCone(p/k)·k, u − clipM), `coneHeading/coneDirX/coneDirY`
  (u8 heading → vector, one formula for sim and client), `coneClipCm`. `MolotovZones` gains per-slot `heading`
  (Uint8Array), `dirX/dirY/clipM` (**Float64Array**, not Float32: the vectors must equal the client's cos/sin to the
  bit, B2), `cone` (shape reference). Growth uses `areaPool.bornTick` (no new start tick). `molotovZoneAt`: same
  signature and slot order; B4 bounding-circle reject, then the teardrop + clip (B3, half-plane), then M-D cover
  unchanged. The pool's `radiusM` holds the bounding reach (never used as a circle test for fire). Header rules
  rewritten (M-A teardrop).
- **T3 `combat/grenades.ts` (AC 3):** `updateGrenades` reads the round's start (x0, y0) before freeing it;
  `landConsumable` passes start → landing to `igniteMolotov`. A zero vector → heading 0 → (1, 0).
- **T4 net (AC 7):** kind 40 kept; appends heading (index 6) and clip cm (index 7); decode reads them when present
  (older 6-field payloads: no dir/clip; the client keeps its launch-ring guess, T6). SimEvent `dirX?, dirY?, clipM?`
  (optional only for those older payloads; the sim always sets them). **No `NET_PROTOCOL_VERSION` bump** (decoded by
  length; `balance.version` already refuses old tabs), so no NR-3 row. Impact x/y stay cm-rounded on the wire as
  before 9.18 (≤ 5 mm between sim and client; pre-existing).
  **Saves (AC 8):** zones are not saved: `save/runSave.ts:207` refuses a save while any zone is live and stores only
  `molotovsNextId`; no save schema change. **Digest:** `worldSnapshot` molotov rows gain `heading` and `clipM`.
  **Bots (AC 9):** a molotov counts its pack within the front circle's radius r1 (2.15 m), never picks a centre nearer
  than d/2 + r0 + its radius, and lands d/2 (1.18 m) short of it along bot → pack, clamped to [muzzle + minThrow,
  muzzle + range]. (AC 9 says "reach at ~0.5 s ≈ 2.3 m · ½"; I read 2.3 m as the front circle's distance d = 2.35 m,
  so the shift is d/2 = 1.18 m.)
- **T5 tests (AC 16):** `consumables.test.ts`: the 5.12 circle tests moved to the teardrop (inside / behind the back /
  past the tip / beside the impact; the car-face case now asserts the clip and the back burning; a new sandbags +
  side-car test) and a new describe "Story 9.18: the Molotov cone" — shape constants (d 2.35, r1 2.15) and bounding
  circle; **M-A at 0.01 m sweeps** along (4 lines) and across (5 lines) at ages 0, 0.25, 0.5, 1.0, 3.9 s for r = 0,
  zombie, player against an independent copy of the page's `sdCone` (hypot), back 0.356 m at landing / 0.8 m at full
  size, tip 4.5·k; ±0.005 m oscillation at the tip; growth tick by tick (bisection on the sim's own test: 2.0 m at
  tick 0, 4.5 m from tick 20, strictly rising, the ease-out); 46 directions (≤ 0.70° heading error); clip by a car
  3 m ahead (0.01 m sweep: nothing past the face; control without the car); a zone lit at a face; **lane scenario**
  (20 still Walkers along the throw → > 20 hits, kills > 0, ≥ 16 of 20 burnt; the same pack 3.2 m to the side → 0 hits)
  and a **walking lane** (AI on: Walkers walking down the throw line into the cone → hits > 10, kills > 0).
  `consumables.fuzz.test.ts (C)`: 8 Downtown layouts × random impacts/directions → finite dir/clip, clip ≤ the first
  shot-blocker point found by an independent 2 mm walk (and within 1 cm of it), 12,720 probes at random ages match
  the reference teardrop + clip + cover, two worlds identical, every zone ends after exactly 80 ticks (318 cones, 112
  clipped). `netEvents.test.ts`: all 256 headings × 4 clips round-trip to the bit; an old 6-field payload decodes
  without dir/clip. `balance.test.ts`: cone ranges, start ≤ end, whole-tick growS, no radiusM, grenade has no cone.
  `botPolicy.test.ts`: a bot's Molotov at a lined-up pack lands short of it and burns 10/10 vs 9/10 for a throw at
  the cluster centre.
- **Checks (phase 1):** `gate:fast` green (typecheck, lint, 5,307 unit tests, release:check). `test:slow` green
  (78 files, 774 tests, 509 s on 3 workers). Perf: `PERF_ASSERT=1 tickCostConsumables` (4 players, 150 Walkers,
  8 cone zones + grenades on Downtown): added tick p99 0.259 ms (1,049 burns), load 1.48 — under the 0.3 ms budget.
- **Balance impact (record for 10.8, not tuned):** full cone 16.4 m² vs 28.3 m² (58 %); area × time 61 m²·s vs 113
  (54 %). `fiveWaveSim` molotov runs (3 bots, Molotovs only, seeds 1–2): master 38 zones / 420 burns, seed 1 wiped W4
  (kills 286, earned 1,041), seed 2 wiped W5 (kills 425, earned 1,641); 9.18: 45 zones / 420 burns, seed 1 wiped W6
  (kills 629, earned 2,675), seed 2 wiped W4 (kills 304, earned 1,063). The runs diverge (bot runs are chaotic: the
  new bot aim and the smaller zone both change them), so no clean money/kill shift can be read from two seeds;
  burns per zone 11.1 → 9.3 (−16 %). Every whole-run sim still finishes.

**Phase 2 (T6–T8, after 9.6 merged; master merged at `121bbf9`).**

- **T6 the look (AC 10–12).** Atlas page `docs/art/photoreal-5/src/atlas/molotov.atlas.ts` → `npm run art:fx` →
  `apps/client/src/render/fx/atlas/molotov.{webp,json}` (41 frames, 2036 × 369, 640 KB): the five full-size MO-R
  teardrop textures (fuel, scorch, heat, line, pool, 40 px/m over the card's box), the shared flames (6 × 4) and soot
  (3 × 3), the glass shard, the whoosh glow, and `heatline` (heat + line pre-blended, the cheap tier below). The card's
  fuel field and flame spots (`sdCone`, `fuelAt`, `splashR`, `BOX`, `MOLOTOV_FADE_S`) moved unchanged from
  `fire-r2.ts` into the game (`apps/client/src/render/molotovArt.ts`); the card imports them back (one source; the atlas
  image is the same bytes as before the move). New `render/molotovConeLook.ts`: the card's `moR().draw` as a
  Phaser-free per-frame sprite list (stateless from time + zone seed, preallocated, no closures, `FxRand` reseeded):
  boxes scaled by k(t) from the impact and cut at the clip with `setCrop` (page px → frame px via `ox`), flames on the
  card's spots clamped inside the teardrop AND before the clip (room = min(−sd·k, clip − u) − 0.05), shards before the
  clip, the 0.12 s whoosh, soot downwind (may cross), the fade. `MolotovView` rewritten: `fxAtlasReady(scene,
  "molotov")` ONCE at creation (B2); frames and `cropOrigin` looked up then; one `SpritePool` per layer (eager), filled
  in index order each frame (a frame change only when it changes); camera cull on the bounding circle; scorch marks in
  their own pool (`maxLiveMolotovZones` marks, 30 s, last 5 s fading, dropped at a build start) from the zones that
  end (`MolotovFires.takeEnded`: life over or replaced at the cap). **Fallback** (atlas not ready this run): the same
  teardrop, scaled and clipped, as a warm fill + today's fire-ring line (Graphics; never blank). **No ring and no edge
  flames. FireView's pool mode is deleted** (main session 2026-11-28: 9.17 waits for 9.18, so this story deletes it):
  `FireView.setPoolBudget / setPoolSlot` and the pool slot fields, `CarFire.setPool / setPoolBudget / poolReach /
  updatePool` and the pool branches of `layEdge` / `edgeFlameDraw` (no tests used them). The proposal page's MO card
  ("Now" / "A": the 5.12 Molotov) and its other "Now" columns draw from a frozen copy of the pre-9.18
  `fireParticles.ts` (`docs/art/photoreal-5/src/frozen/fireParticles512.ts`); `compare.html` rebuilt (loads without
  errors). `throwArt`'s `FX_MOLOTOV_RING` frame is now unused (left in its atlas). `MolotovFires` (molotovFx.ts): direction + clip from the event, the launch-ring fallback for
  an older payload (else +x, no clip), `k` per frame (`coneScaleAt` on the age in ticks), the light, the ended ring.
- **B7 (new) caps and the cheap tier** (`consumables.json › fx`, replacing the FireView pool-mode shares):
  `coneMaxFlames` 64 and `coneMaxSmoke` 12 over ALL live zones (the card's 56 / 8 per zone, halved under `?fx=low`),
  and `coneMaxFull` 2: only the first two zones each frame draw the full look (light pool, scorch under the burning
  fuel, heat and heat line apart); the others draw fuel, the pre-blended heat + line (no flicker, no tick pulse),
  flames and soot, and leave their scorch when they end. Measured necessary: with 8 zones the uncut look ran at
  6.3 FPS vs master 10.2 (1×, headless software GL: fill-bound; the 5 full-teardrop quads per zone were the cost, a
  no-draw build ran 13.2). The 5.12 look had the same kind of rule (`maxLights` 1, `maxParticles` 80 shared).
- **B8 (new) the stress cones point outward** (`stressScenario.ts`): from the 5 m ring they cover 4.2–9.5 m out
  (≈ the band the 5.12 circles covered, 2–8 m); pointed inward they burned the whole crowd hugging the survivor (a
  heavier scene than master's: more burn cues and kills), which measured the crowd, not the drawing.
- **T7 aim marker (AC 13, Q4 A)** `render/molotovConeMarker.ts › ConeMarker` (allocation-free; used by
  `GrenadeView.drawThrowMarker` only): the full-size teardrop from the throw's start to its landing, direction = the
  sim's quantised heading, clip = the sim's `shotBlockT` floored to cm, outline from shared `coneOutline` /
  `clipConeOutline` (new, tested); today's colours and line. Hand grenades keep their circle. **Darkness (AC 14):**
  a disc at the drawn teardrop's centroid (full size, at the zone's clip: 0.1 m grid once per ignite) with radius half
  its length (back r0 to min(reach, clip)), both scaled by k(t); `DrawnZone` is now `{ lightX, lightY, lightR }`.
- **T8 tests:** `molotovFx.test.ts` (the cap test now also checks every drawn zone's direction and clip against the
  sim slot to the bit and its k against the sim's at the burning tick, 500+ comparisons; woken tab; growth; the
  ended ring; the light; the direction fallback), `molotovConeLook.test.ts` (art = the balance's teardrop to 1e-9 on
  a grid, spots inside, flames inside the edge and before the clip at every 0.05 s × 12 directions × 4 clips, boxes
  scaled and cut, the full-look tier, the timeline, the scorch; the marker = `igniteMolotov`'s direction and clip for
  200 throws round a car), `hazards/molotovCone.test.ts`, the darkness input test, `fxAtlases.test` /
  `bootStreetProps.test` (a family atlas now ships). Golden digest re-pinned again (`balance.version`: the fx keys):
  4002033413 → 666669115 (9.18 alone; 259652790 after merging 9.16).
- **Browser** (`docs/art/9-18/shots.cjs`, dev server on my own port, DPR 2, 844 × 390; each zone lit through the sim's
  `igniteMolotov`, the loop frozen at exact ages): growth at 0.02 / 0.25 / 0.50 / 1.00 / 3.54 s (16 → 64 sprites), the
  scorch after, a car 2.5 m ahead (clip 2.5: cut at its face), a thin wall right ahead (clip 0.1: the back only), a
  building face, `?fx=low` (41 sprites at 1 s), the fallback (atlas download blocked), the aim marker open and cut at
  a car (2.3 m). **Online** (`docs/art/9-18/online2tab.cjs`: real server + dev client on my own ports, two tabs, Molotovs
  bought through the host's shop call, a real throw with E): both tabs drew zone 1 with the same impact, direction and
  clip to the bit (it landed at the bus's face: clip 0.04, the back only, the marker cut the same).
- **Readability sheet 174–177** (sheet + key): landing, full size (where it hurts), at a car, the aim marker.

### File List

- `packages/shared/src/hazards/molotovCone.ts` (new)
- `packages/shared/src/hazards/molotov.ts`
- `packages/shared/src/combat/grenades.ts`
- `packages/shared/src/config/balance/consumables.json`
- `packages/shared/src/config/balanceSchema.ts`
- `packages/shared/src/economy/consumables.ts`
- `packages/shared/src/core/simEvents.ts`
- `packages/shared/src/core/worldSnapshot.ts`
- `packages/shared/src/net/netEvents.ts`
- `packages/shared/src/bots/botPolicy.ts`
- `packages/shared/src/index.ts`
- `packages/shared/src/combat/consumables.test.ts`
- `packages/shared/src/combat/consumables.fuzz.test.ts`
- `packages/shared/src/net/netEvents.test.ts`
- `packages/shared/src/config/balance.test.ts`
- `packages/shared/src/bots/botPolicy.test.ts`
- `packages/shared/src/zombies/carCorner.test.ts` (golden re-pinned)
- `apps/client/src/render/molotovFx.ts` (interim radius until T6)
- `apps/client/src/render/molotovFx.test.ts` (interim)
- `apps/client/src/debug/stressScenario.ts`
- Phase 2: `apps/client/src/render/city/FireView.ts`, `apps/client/src/render/city/fireParticles.ts` (pool mode
  deleted), `docs/art/photoreal-5/src/frozen/fireParticles512.ts` (new), `docs/art/photoreal-5/src/fire.ts`,
  `docs/art/photoreal-5/compare.html`, `docs/art/photoreal-5/src/atlas/molotov.atlas.ts` (new), `docs/art/photoreal-5/src/fire-r2.ts`,
  `apps/client/src/render/fx/atlas/molotov.webp` + `.json` (new), `apps/client/src/render/molotovArt.ts` (new),
  `apps/client/src/render/molotovConeLook.ts` (new) + `.test.ts` (new), `apps/client/src/render/molotovConeMarker.ts`
  (new), `apps/client/src/render/MolotovView.ts`, `apps/client/src/render/molotovFx.ts` + `.test.ts`,
  `apps/client/src/render/GrenadeView.ts` (`drawThrowMarker` + its marker field only),
  `apps/client/src/render/darkness/darknessPlan.ts` + `.test.ts`, `apps/client/src/render/fx/fxAtlases.test.ts`,
  `apps/client/src/scenes/bootStreetProps.test.ts`, `packages/shared/src/hazards/molotovCone.ts` (outline) +
  `molotovCone.test.ts` (new), `packages/shared/src/index.ts`, `packages/shared/src/config/balance/consumables.json`
  + `balanceSchema.ts` (fx caps), `packages/shared/src/zombies/carCorner.test.ts`, `docs/art/9-18/*` (stills and
  scripts, new), `docs/playtests/milestone-1/readability-sheet.md` + `readability-key.md`, `docs/perf/epic-9-fx.md`

### Change Log

- 2026-11-28: Phase 1 (T1–T5): the cone in the sim, balance, net, bots and shared tests.
- 2026-11-28: Phase 2 (T6–T8): the MO-R look from the `molotov` atlas, the aim marker, darkness, client tests,
  browser stills (solo and online), perf, readability sheet 174–177. Status → review.

## Senior Developer Review (AI)

- **Reviewer:** fresh-agent full three-layer `gds-code-review` in its own cloud session, on the merged tree
  (story-9-18 at dd8de51 with master), 2026-11-28. **Outcome: APPROVED** — no high or medium finding; 1 low, 1 nit.

### Action Items

- [x] **[Low] The darkness light of a clipped zone while it grows** (`molotovFx.ts › place` / `centroidOf`): the centroid
  and half length were computed once for the full shape cut at `clipM` and then scaled by k, but the clip is fixed in
  metres, so at scale k the drawn shape is the full-size one cut at clip / k (a car 2 m ahead at landing: the light at
  0.41 m / r 0.62 instead of 0.92 / 1.17). Only in a blackout, in a clipped zone's first second. **Fix:** a per-shape
  table (once, cached in a WeakMap) of the full-size teardrop's area by column along the throw as prefix sums (0.05 m
  cells); `place()` reads the centroid of the full shape cut at min(reach, clip / k) in O(1) with no allocation, scales
  it by k, and lightR = (min(reach, clip / k) + r0) / 2 × k. The open throw keeps the true centroid (the reviewer's
  midpoint alternative would have moved it). `centroidOf` and the per-zone `cu` / `halfLen` fields are gone.
  **Test** (`molotovFx.test.ts` › "review L"): clips 0.3 / 1 / 2 / 3 / 4.5 m × k = 0.44 / ≈ 0.7 / 1 against the drawn
  shape's centroid and length from a 0.02 m grid on the sim's own `sdMolotovZone`, ≤ 0.04 m; red on the old code
  (clip 0.3 at k 0.44: 0.081 m off), green on the fix.
- [x] **[Nit]** `MolotovView.ts`: `i === ConeLayer.Scorch ? cap : cap` → `cap`.


### Main session (2026-11-28)

- Narrow re-review of fix b323dff (the low: darkness centroid at clip / k; and the nit): CLEAN. The 0.01 m clip and 0.01° heading sweeps show no jump and no NaN. The optional nit (centroid drops its last column, ≤ 0.035 m) was skipped as invisible.
- PR #53 CI green on 25925a6; merged with a merge commit (e8994a0).
