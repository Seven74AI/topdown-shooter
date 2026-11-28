# Story 9.17: Photoreal explosions, thrown rounds and fire

Status: done

<!-- Written 2026-11-28 with gds-create-story from the real code and the approved group-5 page (family "fire":
     src/fire*.ts). Correct-course: sprint-change-proposal-2026-11-28-photoreal-fx.md. After 9.6. -->

## Story

As a player,
I want blasts, rounds and thrown items in flight, burning cars and flame streams in the approved look,
so that I read where it burst, how far it reached, where a throw will land and where fire hurts.

## Designer decisions — the source of truth

`docs/art/photoreal-decisions.md` › FX group 5: **EX1-G, EX2-A, GR-R, FI-R, FS-A**; and the bottle's flight from
**MO-R** (its zone is Story 9.18).
- "Reco" 2026-11-28: **EX2-A's shock ring becomes pale concrete grey** (white = pick-ups / people).
- FI: "The fire cant be a circle if the car is a rectangle. Circle may represent the heat" → FI-B; then "FIB is good but
  I'd like to improve the circle, it's too much contrasting" → **FI-R**.
- GR: "GR shadows are strange, they more look like mirrored images" → **GR-R** (a flat blob, not a copy).
- EX1-G answered the amber-ring question by colour meaning: no ring (amber = events you can use).
- Look code: `docs/art/photoreal-5/src/fire.ts` (A takes: EX2-A, FS-A), `fire-kit.ts`, `fire-g.ts` + `fire-gkit.ts`
  (EX1-G), `fire-r2.ts` (GR-R, MO-R), `fire-car.ts` (FI-B and FI-R), `fire-gmo.ts` (MO-G/MO-R bottle), `carburnt_a.png`.

## Acceptance Criteria

Every look: textures from the `fire` atlas (9.6), pooled sprites, deterministic, no allocation per frame, today's look as
the per-run fallback (9.6 B2), **no sim number changed** (blast radius, damage, timings, flight, fire zone).

1. **EX1-G launcher blast.** Goal: "it burst HERE, it reached THIS far (2.5 m), and it is over". Flash 0.08 s (white-hot
   core, the brightest thing); a blast front of light reaching exactly R at 0.12 s and cooling white → orange →
   red-brown out by 0.4 s (3 temperatures, 256² each; replaces the amber edge ring `EDGE_RING_FIREBALL 0xffb060`);
   26 fireball flames inside the front (bright part stops 5 cm inside R), cooling by temperature, 0.35–0.7 s; a light
   pool to R for 0.5 s; 6 chunks hopping out, landing on their own shadows inside R; soot rising from the centre 0.1–3.2 s
   (may drift past R); a scorch whose rays end at R with embers dying in 1.5 s, staying 30 s (`SCORCH_FADE_S`) or to the
   next build. **Flying sparks cut.** Peak ≈ 51 sprites (30 ADD); `?fx=low` 13 flames, 4 smoke (≈ 37). By 0.7 s no
   light is left.
2. **EX2-A mine / hand grenade.** EX2-A's look: a harder, whiter flash 0.12 s; the dust ring as lit concrete dust (tan
   tops lit upper-left, shaded undersides) rolling out to exactly 2.5 m in 0.32 s; 18 chunks relit with shadows that meet
   them on landing; 14 short sparks; a lighter scorch with fewer embers; **the shock ring (today `EDGE_RING_SHOCK
   0xf2eee6`, grows to R in 0.25 s, fades 0.45 s) in pale concrete grey** (pick the grey from the page's dust palette,
   e.g. the lit top of the dust; say which). Same counts as today + ≤ 18 shadows + 1 ember sprite; `?fx=low` halves
   flames and dust puffs.
3. **Explosions honour `?fx=low`** (today `ExplosionView` always uses the full 96-particle pool): `fxLow()` halves the
   per-blast counts in `grenadeFx.ts › BlastParticles.burst`. **Debris has shadows** (today it floats).
4. **GR-R rounds and thrown items in flight.** Goal: "something is flying to THAT spot and bursts there in a moment; its
   shadow on the ground says where and how soon". The game's own round and hand grenade relit (GR-A: metal volume, a
   glint upper-left), sizes, arc (1.5 m, `lobArcM`), tumble (2.2 turns hand grenade, 1.6 bottle) unchanged; the launcher
   round's thin grey propellant trail (5 puffs, gone in 0.2 s; not on thrown items). The shadow is a **flat dark blob**
   of the item's footprint (sized from the relit body, the pin ring adds nothing), cool near-black (6, 8, 12): crisp and
   dark on the ground (alpha 0.80, penumbra 12 %), 38 % wider, soft and pale (≈ 0.49 peak: 0.38 × 1.3, as on the page) at the top of the arc, two blobs
   cross-faded by height (no step), offset (0.35, 0.45) m per metre (today's), meeting the item on landing. No additive
   sprite. **The Molotov bottle** uses the same blob rule, and **its rag flame is tinted orange** (today an untinted white
   fire mask: `GrenadeView` rag, `RAG_FLAME_HZ` 14) and lights the bottle from the front (a small warm pool 0.9 m, MO-A /
   MO-R's "the rag is the only light in the air").
5. **FI-R car fire.** Goal: "this car is burning, and inside this 2 m circle you get hurt (10 damage/s in 0.5 s pulses)".
   Flames on the car's own fuel (cabin tallest 18, engine 14, tyres 8, a fuel pool under the rear 14), leaning
   downwind, never a circle; 12 embers from the cabin downwind; black smoke from cabin + engine, born downwind of the
   flames (14); soot burnt into the asphalt under the car + the fuel stain; a flickering car light; **the circle only from
   heat**: a ground glow strongest at the car, 0.24 + 0.06 × flicker, fading over its last 0.3 m inside 2 m; a heat line
   as a soft pale haze (255, 170, 110), ≈ 0.17 m wide, its peak 0.12 m inside R, 5 % at R, alpha 0.22 at rest / 0.40 on
   each 0.5 s damage tick, broken by a slow shimmer (0.55–1). Bumpers stick out 0.25 m: their flames are held inside R.
   **This replaces CityView's car-fire ring** (`updateFireRing` :343-358, the 2 px orange line + 5 px ADD glow at depth
   1.5) and the ring of edge flames (Story 4.11's edge rule) for cars. Peak 78 sprites (61 ADD), half with `?fx=low`
   (today ≈ 200). Burning survivors / zombies (BurnView, FlameView.zombies) keep today's look (not on the page).
6. **FS-A flame streams.** Same rays, reach and cones (FS1 jet 6 m × 20°, FS2 torch 3 m × 60°; `flameJet.ts STYLE`):
   FS1's fuel burns white at the core cooling to amber and red-brown at the tips (24 flame steps); FS2 keeps a
   blue-white core (its own texture, today a flat `TORCH_BLUE` tint) then amber; a pilot light at each nozzle (0.45 m,
   ADD); the floor glow a warm pool; up to 6 thin soot wisps per flamer rising from the stream's end and drifting off for
   0.8 s after release. Pools as today (`maxFlameParticles` 96, `flameParticlesPerS` 90, halved with low).
7. **Perf.** `?stress=150&stressfx=1` (launcher + flamethrower) and a scene with 4 burning cars and 8 blasts in 2 s within
   2 FPS and +1 ms p95 of master at 1× and 4× CPU; texture memory added recorded (EX1 set ≈ 2.4 MB + front 768 KB,
   FS-A ≈ 1.5 MB, FI-R ≈ 470 KB, GR-R 137 KB); additive sprites cropped to their visible circle (9.15 B8).

## Tasks / Subtasks

- [x] T1 `docs/art/photoreal-5/src/atlas/fire.atlas.ts`; `npm run art:fx` (split into two atlases if > 2 MB: `fire`,
  `fire2`, both this story's).
- [x] T2 Explosions (AC 1–3): `ExplosionView` + `grenadeFx.ts` (BlastParticles counts per look, front sprite, shadows,
  `fxLow`), EX2's grey ring.
- [x] T3 Flight (AC 4): `GrenadeView` relit items, blob shadows, launcher trail, rag tint + light.
- [x] T4 Car fire (AC 5): `city/FireView.ts` car mode + `fireParticles.ts` car emitters by part; CityView ring → heat
  glow + line (`fireRing.ts` keeps `damageTickPulse`).
- [x] T5 Streams (AC 6): `FlameView` / `flameJet.ts` pictures, pilot, soot.
- [x] T6 Tests, gallery, readability sheet 166–173, stills in `docs/art/9-17/`, perf.

## Dev Notes

### The code today (read before touching)

- **`render/ExplosionView.ts`** (172): `explosion.happened` (kind, x, y, radiusM, ageS ≤ 0.5) and `build.started`
  (fade scorches); `blast(look, x, y, r, nowS)` :79 is the browser-check entry; depths SCORCH 0.95, GLOW 4.33, SMOKE
  4.37, FLAME 9.55, FLASH 9.6, RING 9.62, EMBER 11.62; `atlas_blastfx` (`ensureBlastFxAtlas`); pools from `combat.json ›
  explosion.fx` (maxExplosionParticles 96, maxLiveExplosions 8, maxScorchDecals 16); one Graphics for the rings; flash
  (2.2 / 2.6)·R; ignores `?fx=low`.
- **`render/grenadeFx.ts`** (612, pure) holds **both** `GrenadeFlights` (:28-179; `pose()` :163: z = 4·arcM·u(1−u)) and
  `BlastParticles` (:242; per burst fireball 34 flame / 10 smoke / 16 ember / 6 debris, shockwave 8 / 24 dust / 18 debris
  / 14 ember / 4 smoke; FLAME_CORE_FRAC 0.62), `BLAST_TIMES` :499, `Explosions` :510 (scorch ring, `ring()`),
  `blastLookFor` :207 (grenade, gas_leak → fireball; mine, bloater, hand_grenade → shockwave), `STALE_EXPLOSION_S` 0.5
  (GameScene :113 imports it). It also handles `molotov.ignited` (`burstAt`, ends the bottle's flight): **9.18 doesn't
  touch this file**. Tests `grenadeFx.test.ts`, `NetSimHost.grenade.test.ts`, `NetSimHost.consumables.test.ts`.
- **`render/GrenadeView.ts`** (207): rounds + thrown items + the landing markers (`drawMarker`, `drawThrowMarker`;
  **9.18 changes `drawThrowMarker` for the Molotov teardrop**: leave it to 9.18 or land your change first and say so).
  Depths ROUND 11.5 (rag 11.51), SHADOW 4.2, MARKER 4.25; ROUND_READ_SCALE 3, HAND 2.2, BOTTLE 1.5; HAND_TURNS 2.2,
  BOTTLE_TURNS 1.6; RAG_FLAME_M 0.26 at 14 Hz, ADD, alpha 0.85; shadow `fx_grenadeshadow_a` in `atlas_blastfx`
  (32 × 16 black ellipse at 0.55, `blastFxAtlas.ts:23 / :192-197`), offset 0.35 / 0.45 per m; items from `atlas_throwfx`
  (`city/throwArt.ts`).
- **`render/city/FireView.ts`** (313) is shared: car mode (CityView, 4 slots, `setFires` at bake) and **pool mode**
  (MolotovView, `CarFire.setPool`). Depths LIGHT 4.32, SMOKE 4.36, FLAME 4.38, EMBER 11.6. **Keep pool mode working**
  until 9.18 lands (9.18 stops using it; whichever of 9.17 / 9.18 lands second deletes the dead path).
- **`render/city/fireParticles.ts`** (725): caps FIRE_FLAMES_MAX 110, SMOKE 26, EMBERS 24, EDGE_* (the ring of edge
  flames), WIND (0.55, 0.32), `CarFire` (setCar, setPool …), `BodyFire` (BurnView: keep). `halfCap(cap, low)`.
- **`render/city/fireRing.ts`** (70): FIRE_RING_WIDTH_PX 2, COLOR 0xff7828, ALPHA 0.55, GLOW 5 px / 0.1 / pulse 0.08,
  `damageTickPulse` (exp(−5·phase)), `SCORCH_FULL_FRAC` 0.9 (drawCity). Used by CityView (ring), FireView (radius),
  MolotovView (colour), drawCity.
- **CityView** owns the car ring: `CityView.ts:22`, :143-144 (`fireRing`, `fireRingGlow` ADD, depth 1.5), :343-358
  `updateFireRing`, :411 / :412 update; `FIRE_LIGHTS` 4. **9.20 edits CityView's rain block** (:414-451): keep to the
  fire-ring block.
- **`render/FlameView.ts`** (188) + **`render/flameJet.ts`** (219): JET lifeS 0.42–0.55, bloom 0.85; TORCH 0.3–0.42,
  blueFrac 0.28, `TORCH_BLUE` 0x9cc4ff; glow tint 0xff9a40 at 0.38 × flicker; MAX_FLAMERS 4; burning zombies ZFLAMES 2
  (max 40): keep.
- Sim numbers (unchanged): `weapons.json grenade_launcher` 40 dmg, 2.5 m, push 0.6, lob 20 m/s (min 0.25 s);
  `consumables.json` grenades 40 / 2.5 m / 12 m/s; `buildings.json mine` 80 (players × 0.5), 2.5 m; `decay.json fire`
  radius 2 m, 10/s, pulse 0.5 s; flamethrower 6 m × 20°, gas torch 3 m × 60°.

### Builder decisions (B-numbers; tell the reviewer)

- **B1 Two atlases if needed** (EX1 + FS-A ≈ 4 MB RGBA): split `fire` / `fire2` to stay ≤ 2 MB each (both this story's).
- **B2 Grey shock ring**: the colour chosen and why (from the dust palette).
- **B3 Car flames by part**: the car's rectangle and angle come from `FireRecord` + `carAngle` (FireView `setFires`);
  the part layout (cabin, engine, tyres, rear pool) is the page's `fire-car.ts` scaled to the car.
- **B4 Fire ring**: the new heat glow and line live in FireView (one per car slot) and CityView drops its two Graphics;
  `damageTickPulse` and `decay.fire.pulseS` stay the clock.
- **B5 BurnView / burning zombies unchanged** (not on the page): say so in the hand-back.

### Guardrails (AGENTS.md §5)

As 9.6. No change to `packages/shared` except `controls.json` caps if any (+ schema). `?fx=low` through `fxLow()`.

### Testing

- Pure: EX1-G front radius = R at 0.12 s and no bright pixel past R (sample the composed draw list); EX2 ring colour;
  `BlastParticles` low counts halved; GR-R shadow offset 0 at height 0, alpha 0.8 → ≈ 0.4 at 1.5 m, continuous (no
  step: sweep u at 0.001); FI-R no flame core past R, heat line peak 0.12 m inside, tick on the 0.5 s pulse.
- `grenadeFx.test.ts`, `fireParticles.test.ts`, `fireRing.test.ts`, `flameJet.test.ts`, `atlasLayout.test.ts` kept green
  (update where the look changed, say why).
- Browser: dev panel blasts of every kind, a thrown grenade and Molotov, a burning car at stage 3, both flamers; stills
  beside `compare.html`; `?fx=low`.

### Notes for the merge

- **Touches:** `render/ExplosionView.ts`, `render/grenadeFx.ts`, `render/GrenadeView.ts` (not `drawThrowMarker`),
  `render/city/FireView.ts` (car mode), `render/city/fireParticles.ts` (car emitters), `render/city/fireRing.ts`,
  `render/city/CityView.ts` (the fire-ring block only), `render/FlameView.ts`, `render/flameJet.ts`,
  `render/city/blastFxAtlas.ts` / `fireFxAtlas.ts` (fallback untouched unless needed), `render/fx/atlas/fire*.*`,
  `docs/art/photoreal-5/src/atlas/fire.atlas.ts`, tests, gallery, readability sheet, perf doc.
- **Overlaps:** 9.18 (MolotovView, molotovFx, `drawThrowMarker`, sim): no shared lines except FireView's pool mode
  (above). 9.20 (CityView rain block). 9.16 (FxView): none.
- **Net kinds:** 90–91 (none expected). **Readability sheet:** 166–173.

### References

- `docs/art/photoreal-decisions.md` (FX group 5); `docs/art/photoreal-5/src/fire*.ts`; `.claude/skills/dead-city-model/fx.md`
  (FX 4 lessons: additive light saturates; separate the read from the thing); 9.6 story file; 9.15 (B8 crop).

## Dev Agent Record

### Agent Model Used

Claude (Claude Code builder session, gds-dev-story), 2026-11-28.

### Debug Log References

- `npm run art:fx`: `fire: 91 frames, 2034 × 560, 1073 KB` (one atlas: B1 not needed). The other families' outputs are
  byte-identical (no drift).
- `npm run gate:fast` on the merged tree (master b77b602): typecheck and lint clean; the unit run 5562 passed, 1
  failed: `apps/server/src/rooms/RunRoom.reconnect.test.ts › downed when dropped → out after the return (F1),
  mid-wave` (a server test this branch doesn't touch; passed 3 / 3 run alone right after). Not labelled flaky (E8-A1:
  no deterministic repro made); left to CI. `npm run release:check` passed; `npm run test:changed` 19 files / 271 passed.
- Browser stills: `docs/art/9-17/shots.cjs` against a Vite dev server on port 5417 (headless Chromium, 844 × 390,
  DPR 2). Every scene: 0 page errors; the only console error is the dev server's 502 for `/api` (no game server
  running, a client-only dev server). The fallback scene also logs the 3 aborted `fire.webp` loads it blocks on purpose.
- Measured peaks (pure layouts, `fireLook.ts`): EX1-G 50 sprites (30 ADD), `?fx=low` 33 (17 ADD); FI-R per car 81
  (64 ADD) at full quality, 45 with `?fx=low` (story: 78 / 61; the 3 extra are the fuel stain, the cabin soot and
  the car light, counted here). In the game: EX1-G 43–48 sprites at 0.02–0.25 s, EX2-A 87–91 (its 96-particle pool:
  "same counts as today" + ≤ 18 shadows + 1 ember sprite), FI-R 35 per car on screen (stateless slots: not every slot
  is alive at once).

### Completion Notes List

**Per AC**
- **AC 1 EX1-G** (`fireLook.ts › layoutEx1`, ported from `fire-g.ts › ex1G`): stateless per blast from its age and a
  per-blast seed (`Explosions.started`), drawn by `ExplosionView` for 3.2 s per explosion slot (`photoStart`; today's
  `Explosions.active` ends at 0.7 s). Flash 0.08 s; the front reaches R exactly at 0.12 s and is gone by 0.345 s
  (3 temperatures, `fx_fire_front_0..2`); 26 flames held 5 cm inside R; light pool to R for 0.5 s; 6 chunks landing on
  their shadows; soot 0.1–3.2 s (may pass R); scorch (30 s / next build, `Explosions` scorch slots, now with
  `scorchLook`) with its rays at R and embers dying by 1.52 s. The amber edge ring and the flying sparks are gone in
  this look. A launcher blast no longer bursts `BlastParticles` in the atlas look.
- **AC 2 EX2-A** (`layoutEx2Particle`): today's shockwave particles in take A's pictures (lit concrete dust, soot,
  relit chunks with shadows that meet them on landing, sparks), the harder flash (2.6 R, alpha^0.7), the light pool,
  the lighter scorch (0.95 × 2R, 0.92) with fewer embers (0.5), the shock ring grey (**B2**: `EX2_RING_GREY 0x96989b`
  = the page's oldest dust tone (108, 104, 98) at its brightest lit point: × 1.17 key light × 1.275 detail × the cool
  light tint (0.93, 0.98, 1.06); a neutral pale grey, slightly cool, not white) with the page's 4 × wide, 25 %
  additive halo.
- **AC 3** `BlastParticles(capacity, seed, low)`: `?fx=low` (`fxLow()`, read once in `ExplosionView`) halves every
  per-blast count, in both looks. Debris has shadows in the atlas look.
- **AC 4 GR-R** (`layoutThrown`, `layoutTrailPuff`): the relit round, hand grenades and bottles (one per throw variant
  `throwVariant`), sizes, arc, tumble unchanged; two flat blob shadows (crisp, soft) cross-faded by height
  (`grShadow`: dark 0.80 → 0.38, crisp × (1 − hk), soft × hk × 1.3, 1 + 0.25 z wide: 38 % at 1.5 m, offset 0.35 / 0.45
  per m). The blob frames are baked by the atlas page from each item's relit picture (footprint = its opacity's
  second moments, offset and turned as the body is) on a canvas twice the item's: no runtime measuring. The launcher
  trail (5 soot puffs at past poses, `GrenadeFlights.pose` is pure in time). The bottle's rag is take A's orange
  flame step 1 at 14 Hz (no white mask any more) with its 0.9 m warm pool (additive) over the bottle.
- **AC 5 FI-R** (`layoutCarFire`, `FireView` atlas mode): flames on the car's cabin (18), engine (14), tyres (8) and a
  fuel pool under the rear (14), downwind, the bright part held 5 cm inside R (browser: `brightEdgeExcess()` = −0.050 m
  on two burning cars); 12 embers; 14 soot puffs born downwind; the fuel stain and the burnt-cabin soot; a flickering
  car light; the heat glow (0.24 + 0.06 × flicker) and the soft heat line (0.22 + 0.18 × `damageTickPulse`, the
  `decay.fire.pulseS` clock). The ring and the ring of edge flames are not drawn in this look. **B3**: the car's box
  comes from CityView at the bake (`setFires(fires, carOf)`: facing from `carStyle(...).front`, length / width /
  centre from the cover), the page's 4.5 × 2.0 m part layout scaled to it. **B4**: the ring and its glow Graphics moved
  from CityView into FireView's fallback (today's look keeps them); CityView only passes the zoom and the damage pulse.
  **B5**: BurnView and FlameView's burning zombies are unchanged.
- **AC 6 FS-A** (`FlameView` atlas mode): the same `FlameJets` (rays, reach, cones, caps, rates, `?fx=low` halves);
  each particle's ramp step (new `JetDraw.step`) picks take A's flame step (`streamStepA`), FS2's blue core its own
  `fx_fire_torch_*` texture; a pilot light (0.45 m, ADD) at the drawn nozzle; the warm floor pool (0.42 × flicker); ≤ 6
  soot wisps per flamer from the stream's end, drifting off for 0.8 s after release (`layoutWisps`, kept per flamer
  slot).
- **AC 7** perf: see `docs/perf/epic-9-fx.md` › Story 9.17. Texture memory: one atlas, 2034 × 560 = 4.56 MB on the GPU
  (all of EX1, EX2, GR-R, FI-R and FS-A together; the story's estimate summed ≈ 5.3 MB), 1.07 MB image, downloaded in
  the background (release dist +984 KB). Additive frames are cropped to their visible pixels by the tool (9.15 B8) and
  placed with `cropOrigin`.

**Builder decisions (for the reviewer)**
- **B1** one atlas (1.07 MB < 2 MB): no `fire2`.
- **B2** `0x96989b` (above).
- **B3 / B4 / B5** above.
- **B6 (new, reworked after review H1)** the soot under a burning car is the page's car-shaped stain, baked UNDER the
  car (`drawCity.ts › carSoot`, the page's 70 puffs, seed 19, (len + 0.9) × (wid + 1.0) m along the car, 0.9) in place
  of the round `scorch()` disc when the run draws the FI-R look (`CityScene.carSoot` = `fireView.atlas`). The fallback
  look keeps the round scorch. (First version: no under-car stain at all, relying on the round scorch, which drew a
  dark disc with the heat line as its bright rim: review H1.) The view draws the fuel stain and the burnt-cabin soot.
- **B7 (new)** a generic `FrameLayer` (`render/fx/frameLayer.ts`, an `FxSink`) draws any atlas layout: images made
  lazily up to the layer's cap (the peak makes them once; no allocation after), sizes given for the full page canvas
  and scaled to the crop, `cropOrigin` placement. The layouts are pure (`fireLook.ts`, no Phaser, no allocation:
  `hash` streams instead of the page's `rng` closures) and are tested on a `DrawRecorder`.
- **B8 (new)** in the atlas look the views no longer build today's canvas atlases they don't draw from
  (`atlas_blastfx`, `atlas_throwfx` in ExplosionView / GrenadeView; FireView's `atlas_firefx`). Only these views used
  them (BurnView and FlameView ensure `atlas_firefx` themselves).
- Wisps are kept per flamer SLOT (the order flamers are drawn in a frame): if another player takes the slot within
  0.8 s of a release, that release's wisps end early. Cosmetic only.

**Tests**
- `fireLook.test.ts` (18): every frame in `fire.json`; EX1-G front = R at 0.12 s and nothing bright past R (swept
  every 5 ms, 4 seeds), no light by 0.7 s, peak ≤ 51 / low ≤ 13 flames / 4 soot, chunks on their shadows,
  deterministic; EX2 grey derived from the palette; `?fx=low` halves every kind in both looks; GR-R shadow at 0 / top,
  continuous over u at 0.001, meets the item on landing, the rag orange and additive; FI-R no flame core past R (every
  10 ms, 4 facings), heat line 0.22 / 0.40 on the tick, counts by part, rectangle not circle; FS-A steps and wisps.
- `fireViews.test.ts`: both paths of ExplosionView, GrenadeView, FireView and FlameView on a fake scene.
- Kept green unchanged: `grenadeFx.test.ts`, `fireParticles.test.ts`, `fireRing.test.ts`, `flameJet.test.ts`,
  `fxAtlases.test.ts` (the drift check covers the new page).
- Browser (Playwright, `docs/art/9-17/`): EX1-G and EX2-A at 0.02 / 0.12 / 0.25 / 0.6 / 1.5 s and their scorches,
  `?fx=low`, the fallback (image blocked: every view `atlas: false`, today's EX1), the three items in flight, a burning
  car (full and low), both flamers, the `stressfx` firefight. **Not verified:** a real phone / GPU; an online run (no
  game server in this container: the views take the same events online).

### Notes for the merge

- **Touches:** `render/ExplosionView.ts`, `render/grenadeFx.ts` (`BlastParticles` low, `Explosions.scorchLook`),
  `render/GrenadeView.ts` (`update` / constructor only: `drawThrowMarker` untouched), `render/city/FireView.ts`,
  `render/city/CityView.ts` (the fire-ring block removed, the `setFires` callback, the `fireView.update` call and
  `carSoot` in the bake inputs; not the rain block), `render/city/drawCity.ts` (`CityScene.carSoot`, `carSoot()`; the
  stage overlay's scorch line), `render/city/bakeTiles.test.ts`, `render/FlameView.ts`, `render/flameJet.ts` (`JetDraw.step`), new `render/fireLook.ts`,
  `render/fx/frameLayer.ts`, `render/fx/fxSink.ts`, `render/fx/atlas/fire.{webp,json}`,
  `docs/art/photoreal-5/src/atlas/fire.atlas.ts`, `docs/art/photoreal-5/src/fire-car.ts` (exports `fiRTextures`),
  tests, `docs/art/9-17/`, readability sheet / key 166–173, `docs/perf/epic-9-fx.md`.
- `fireRing.ts` is unchanged (its ring helpers are now used by FireView's fallback; MolotovView / drawCity as before).
- No `packages/shared`, balance or protocol change (no NR-3 row); no new saved data (NR-1); no URL (NR-2).
- `fire-car.ts` is pulled in by no other family's page; the molotov / other atlases are unchanged by this branch.
- Net kinds 90–91: none used.
- Sprint-status left to the main session.

### File List

- apps/client/src/render/ExplosionView.ts
- apps/client/src/render/GrenadeView.ts
- apps/client/src/render/FlameView.ts
- apps/client/src/render/flameJet.ts
- apps/client/src/render/grenadeFx.ts
- apps/client/src/render/fireLook.ts (new)
- apps/client/src/render/fireLook.test.ts (new)
- apps/client/src/render/fireViews.test.ts (new)
- apps/client/src/render/fx/frameLayer.ts (new)
- apps/client/src/render/fx/fxSink.ts (new)
- apps/client/src/render/fx/atlas/fire.webp (new)
- apps/client/src/render/fx/atlas/fire.json (new)
- apps/client/src/render/city/FireView.ts
- apps/client/src/render/city/CityView.ts
- apps/client/src/render/city/drawCity.ts
- apps/client/src/render/city/bakeTiles.test.ts
- docs/art/photoreal-5/src/atlas/fire.atlas.ts (new)
- docs/art/photoreal-5/src/fire-car.ts
- docs/art/9-17/ (new: shots.cjs and the stills)
- docs/playtests/milestone-1/readability-sheet.md
- docs/playtests/milestone-1/readability-key.md
- docs/perf/epic-9-fx.md
- _bmad-output/implementation-artifacts/9-17-photoreal-explosions-thrown-rounds-and-fire.md

### Change Log

- 2026-11-28: review fixes (H1 car-shaped soot in the bake, L2 the 4-car / 8-blast perf row, N3 CityView comment,
  N4 AC 4 text).

- 2026-11-28: built (EX1-G, EX2-A, GR-R, FI-R, FS-A from the `fire` atlas; today's looks kept as the per-run
  fallback).

## Senior Developer Review (AI)

Review of PR #55 (2026-11-28, fresh-agent review relayed by the main session): **Changes requested**: 1 high, 1 low,
2 nits. All four fixed on `story-9-17`.

### Action Items

- [x] **[High] H1: FI-R still drew a dark disc.** B6 relied on the bake's round `scorch()` (`drawCity.ts`: alpha 0.8,
  0.66 to 0.9 R, then a hard falloff at R). In the first car still the street was ≈ 27 just inside R against ≈ 50
  outside, with the heat line peaking ≈ 76 on the edge: a dark disc with a bright rim, against the designer's "The fire
  cant be a circle if the car is a rectangle".
  - Fix (commit e06e71b): `CityScene.carSoot` (= `fireView.atlas`, the per-run flag) makes the bake draw the page's
    car-shaped soft soot under the car (`carSoot()`: 70 puffs, seed 19, (len + 0.9) × (wid + 1.0) m along the car's
    long side, 0.9) in place of the round scorch. The car is drawn after it (over it), so the old "stain over the car"
    problem is gone. The fallback look keeps the round scorch, as does a fire whose car isn't found.
  - Test: `bakeTiles.test.ts` › "Story 9.17 review H1": with `carSoot` the round scorch's gradient is gone, the 70
    puffs are there and the car is drawn after them; without it (or with no car) the round scorch is drawn.
  - Measured on the same burning car at stage 3 (`docs/art/9-17/car-0.png`, mean grey over the arc away from the car,
    zone centre logged by `shots.cjs`): before 35.3 / 39.0 at 0.8 / 0.9 R, after **39.4 / 46.2**; outside at 1.1 /
    1.3 R 28.7 / 33.8 (unchanged). The inside is no longer darker than the street. The heat line peak at 0.95 R is
    56.6 (before 53.4), as on the page: the line is 0.22 additive (255, 170, 110) × the shimmer, the approved FI-R edge.
- [x] **[Low] L2: AC 7's scene not measured.** Fix (commit after e06e71b): `docs/art/9-17/perfCarsBlasts.cjs`
  measures four burning cars and eight blasts in 2 s on dev servers (master vs branch, 1× / 4×, 3 rounds) through
  `ExplosionView.blast`. Row in `docs/perf/epic-9-fx.md`: 7.2 vs 7.2 FPS at 1×, 5.9 vs 5.8 at 4×, p95 at or under
  master's. Within budget.
- [x] **[Nit] N3:** `CityView.ts`: the orphaned `FIRE_RING_DEPTH` doc comment above `VIGNETTE_DEPTH` deleted.
- [x] **[Nit] N4:** AC 4's text said "≈ 0.4" at the top of the arc; the code gives 0.38 × 1.3 ≈ 0.49, as on the
  page. The story text is fixed; the code is unchanged.

H1 goes to a narrow re-review (main session).

### Re-review round 1 (H1, 2026-11-28): one medium, fixed

- [x] **[Medium] the game's heat circle read stronger than the page's FI-R** (inside / outside 2.7 in the game vs 1.16
  on the page). The view's heat glow and line match the page exactly; the extra was the bake's two R-sized fire lights
  (`drawLightmap`'s `radial(f, R, "255,120,40", 0.45)` and `drawGlow`'s `oval(R, 0.12)`), a warm disc to R stacked
  on the additive heat glow.
  - Fix: with `cs.carSoot` (the FI-R look) the bake draws neither; FireView already lights the fire (the 3.2 m car
    light at 0.22 × flicker, the heat glow). The fallback keeps both. FI glow and line alphas unchanged (the designer's).
  - Test: `bakeTiles.test.ts` › "Story 9.17 re-review M": the flag on → no R-sized fire light in the lightmap or the
    glow; off → both (the strings the test looks for are proven present in the fallback).
  - Measured on `parked_car_2` at stage 3 (`docs/art/9-17/shots.cjs parked`: one 2 m fire on the car's centre, the
    survivor 3.4 m north; the "before" is the same scene with the previous `drawCity.ts`), mean grey on the car's open
    sides (the car is 4.5 m long and vertical, so up/down hits the car; right = up-right −40…−10°, left = 170…200°;
    smoke drifts down-right, a lamp-free street), outside = 1.1–1.3 R:

    | side | band | before | after |
    | --- | --- | --- | --- |
    | right | 0.7–0.8 R | 34.2 (× 2.81 of outside 12.2) | 28.4 (× 2.37 of 12.0) |
    | right | 0.8–0.9 R | 35.4 (× 2.91) | 30.2 (× 2.52) |
    | right | heat line 0.92–0.96 R | 67.5 | 59.6 |
    | left | 0.7–0.8 R | 36.5 (× 1.79 of 20.4) | 28.6 (× 1.40 of 20.4) |
    | left | 0.8–0.9 R | 30.8 (× 1.51) | 25.4 (× 1.24) |
    | left | heat line 0.92–0.96 R | 61.6 | 54.4 |

    The light added inside R falls from +16…+23 to +8…+18 grey levels. The rest is FI-R's own glow, line and car light
    (the page's alphas), and the right side also catches the smoke drifting downwind. The ratio is larger than the page's
    1.16 mostly because the game's street here is near black (12–20); the same added light gives a smaller ratio on
    the page's brighter street. Still: `docs/art/9-17/car-0.png`.

### Designer pick B (2026-11-28)

After the clean re-review round 2, the main session asked the designer whether to keep FI-R's heat glow / line alphas
(A) or make them fainter in the game (B). **Pick: B, "about half as strong".**
- `fireLook.ts`: `FI_GLOW_ALPHA` 0.24 → **0.12**, `FI_GLOW_FLICKER` 0.06 → **0.03**, `FI_LINE_ALPHA` 0.22 → **0.11**,
  `FI_LINE_PULSE` 0.18 → **0.09** (draw-time alphas only; the atlas textures, the car light pool and the flames are
  unchanged). AC 5's "0.24 + 0.06 × flicker" and "0.22 at rest / 0.40 on each tick" now read 0.12 + 0.03 and
  0.11 / 0.20 in the game.
- The proposal page's FI-R draw (`docs/art/photoreal-5/src/fire-car.ts`) uses the same halved alphas, so page and game
  agree. `npm run art:fx -- fire` re-run (the drift check hashes the page code): the image is byte-identical, only
  `fire.json`'s source hash changed.
- Test: `fireLook.test.ts` pins the four constants, the line at 0.11 at rest / 0.20 on the tick, and the glow within
  0.12–0.15.
- Measured on `parked_car_2` at stage 3 (`shots.cjs parked`, same scene and sectors as re-review round 1), mean grey,
  outside = 1.1–1.3 R:

  | side | band | A (page alphas) | B (half) |
  | --- | --- | --- | --- |
  | right (outside 12.0) | 0.7–0.8 R | 28.4 (× 2.37) | 24.4 (× 2.03) |
  | right | 0.8–0.9 R | 30.2 (× 2.52) | 23.9 (× 1.99) |
  | right | at R (the line, 0.92–0.96 R) | 59.6 (× 4.96) | 36.7 (× 3.06) |
  | left (outside 20.4) | 0.7–0.8 R | 28.6 (× 1.40) | 24.3 (× 1.19) |
  | left | 0.8–0.9 R | 25.4 (× 1.24) | 19.2 (× 0.94) |
  | left | at R | 54.4 (× 2.67) | 32.8 (× 1.61) |

  The heat line's lift over the street roughly halves (+47 → +25 right, +34 → +12 left). The right side keeps a higher
  ratio from its near-black street and the downwind smoke.
- Stills: `docs/art/9-17/car-0.png` (parked_car_2, stage 3) and `docs/art/9-17/car-0-fire-2x.png` (the fire, 2× crop).

### Main session (2026-11-28)

- Light review: CHANGES REQUESTED (H1 the dark scorch disc, L2, N3, N4). All four were fixed in e06e71b and 1ae2967.
- Re-review round 1: H1 clean. A new medium came from the comparison with the page: the bake's R-sized fire lights stacked on the heat glow. Fixed in 6255dd9.
- Re-review round 2: clean.
- Designer pick B (2026-11-28, "B"): the heat glow and line are halved in the game and on the page (2ddf810). The main session checked it:
  - only the four alphas in fireLook.ts and the page draw changed;
  - fire.webp is byte-identical (only fire.json's source hash changed);
  - the designer was shown a ×2 crop comparing A and B on the same frame.
- PR #55 CI green on 2ddf810; merged with a merge commit (daafc2c).
