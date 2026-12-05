<!-- Story file written by the 9.4 + 9.5 builder (session_01CgLgPVss3vPLwxC29QFdB2) from the real code and the approved page. -->

# Story 9.5: Gore and dismemberment

Status: review

Epic 9 (photoreal art). Branch `story-9-5`, cut from `story-9-4` (PR #68): this branch's PR holds 9.4's commits until
#68 merges. Depends on Story 10.1 (the gore setting: done) and 9.16 (the blood: done).

## Story

As a player,
I want heavy hits to tear zombies apart,
so that the fight feels as brutal as Dead City should.

## Designer decisions — the source of truth

`docs/art/photoreal-decisions.md` › "Picks for 9.2, 9.3, 9.4 + 9.5 (designer 2026-12-05)" (every recommendation of the
9.4 + 9.5 page, claude.ai/artifact/KjfjZyxhY2uqdHNsXbttQF v2, code `docs/art/9-4-9-5/src/`):

- **GO-W, GO-R, GO-P, GO-C, GO-B**: per weapon and type as the page shows (axe: the arm on the blade's side; Chainsaw:
  Walkers / Runners / Spitters halved at the waist, the Brute loses an arm, the Crawler its head; Shotgun: the head and a
  lump of shoulder, the Brute an arm; explosion: burst apart into 6 pieces (low 3), the Brute loses both arms and
  falls). Pieces cut from each look's own drawing (the Brute's from its own limb paths: the page's BR5 finding).
- **FD-A** burnt kills: no blood, the body chars to near black over 0.5 s as it crumples, smoke wisps 1.4 s, a soot mark.
- **GL-A**: pieces lie 15 s, then sink and fade 1.5 s; `fx.maxGorePieces` 64 (low 32; 9.4 added the key); landed 4.42,
  flying 6.1.
- **DC-300**: blood decals until the wave ends, capped at 300 if the stress test holds (else 200 with the reason). Built: DC-200, with the reason (B7).
- **GB-A**: "Blood only" (the Settings row the 10.1 field waits for): no pieces, the plain death, blood still shows;
  applies without a reload; Q1 (main session): the Bloater's empty skin still shows.
- Q2 (main session): the Machete keeps the plain death.

## Acceptance Criteria

1. Picks recorded, only the approved looks built.
2. On `zombie.killed` with its weapon: heavy hits (Fire Axe, Chainsaw, Shotgun) spawn the approved pieces (worker-relit,
   frames per look); explosive kills burst the zombie apart (FR83).
3. Gore is client-only and never affects the simulation or the digest.
4. Blood decals stay until the wave ends, pooled and capped at 300 (else 200 + why); memory flat; with the cap full and
   150 zombies in view `?stress=150` stays within 2 FPS / +1 ms p95 of master at 1× and 4×.
5. Gore "Blood only": no pieces; blood still shows; applies without a reload.

## Tasks / Subtasks

- [x] T1 Frames: the cut bodies (`…NoArm`, `…NoHead`), the pieces (`pArmR` (left = mirrored), `pHead`, `pChunk`,
      `pUpper`, `pLower`) and the Runner's / Brute's crumple (for FD-A) per look (`zombieAnimFrames.ts`), on a second
      sheet per look (`chars_<type>_<v>_g`: a 512 px sheet holds only so much).
- [x] T2 Timelines (`zombieAnimPlan.ts`): `killKindOf`, `goreBody`, `goreFlights` / `flightAt` (the page's `flyPiece`),
      `heavyTurn`, `halvesAt`, `burntDark`, `goreDeathAt`.
- [x] T3 Death view (`ZombieDeathView.ts`): kinds settled after the frame's events (explosions match by place), pieces
      thrown into the piece pool (shadow, 6.1 → 4.42, landing smear, slide, GL-A), the halves, a blast's body gone at
      once, FD-A's char / soot / smoke, the Bloater's skin thrown further (heavy) or charred (fire).
- [x] T4 Blood: DC-200 (`GunfireFx`: kill pools, gloss, drops stay until `wave.ended`, then fade 1 s; 300 measured too
      slow, `maxBloodPools` stays 200); gore's extra drops and the axe's stump spurts (`goreBlood`); landing smears; FD-A: no blood.
- [x] T5 GB-A: the Settings › Screen › Gore row (Full / Blood only), read per kill.
- [x] T6 Tests, stills + readability 326–329, perf, browser check.

## Dev Notes

### Notes for the merge

- Contains 9.4 (PR #68): merge #68 first, then this PR shows only 9.5.
- `render/GunfireFx.ts` (overlap with 9.3's light / smoke / sparks depths: different lines): the four `BL.fadeMs` uses
  in `blood()` become `BLOOD_STAY_MS`; new `waveEnded()`, `goreBlood()`, `pieceSmear()`, `goreDrop()` and two
  constants above the class. `render/FxPartsView.ts`: `fadeOutAll()`.
- `render/FxView.ts`: `zombie.killed` asks `zombies.burnt()` first (FD-A: no blood), passes the weapon to
  `zombies.killed`; new cases `explosion.happened`, `bloater.burst`, `wave.ended`; the gore callbacks where `photo` is made.
- No balance change in 9.5 (`maxBloodPools` stays 200: DC-200); `carCorner.test.ts` keeps 9.4's digest.
- `render/FxPartsView.ts`: still parts skipped (B10).
- `ui/settingsRows.ts`: merged with 9.8's Music volume row (#67): both rows kept.
- `ui/settingsRows.ts`: the Gore row; `settingsRows.test.ts` updated (B2 list).
- `render/darkness/fakeScene.testkit.ts`: `setFlipY` (tests).
- FX atlases fire / matter / molotov: `sourcesHash` re-made (images identical).
- `gunfireViews.test.ts`: the 9.16 "faded by 10 s" check now checks DC-200 (stays, then 1 s after `wave.ended`).
- Readability sheet / key 326–329. No netEvents kind, no protocol bump.

### Hooks for audio (Story 9.10; client side, no sim / net event)

- **Strike lands** (9.4): `ZombieView.strike(id)`: called on `player.damaged` (zombie bites), `spitter.spat` and the
  Brute's swing tick; the strike picture is reached and held 0.05–0.06 s later (`zombieAnimPlan.STRIKE`).
- **Body hits the ground** (9.4): `zombieAnimPlan.DEATH_S[type]` after the kill (Walker 0.7, Runner 0.6, Crawler 0.45,
  Spitter 0.7, Brute 0.8; the Brute's chest at `BRUTE_DUST_S` 0.62 s, where `ZombieDeathView` starts its dust).
- **A gore piece lands** (9.5): `ZombieDeathView.smear(x, y, rot)`, called once per landing (today wired to
  `GunfireFx.pieceSmear`); a listener can wrap it.
- **Burnt kill** (9.5): `ZombieView.burnt(id, weapon)` / the death's kind `"fire"` (`ZombieDeathView.kindOf`).

### References

Page `docs/art/9-4-9-5/src/plan.ts › planAt` (axe / saw / shotgun / blast / fire branches, `flyPiece`, `bloodBLG`),
`bodies.ts` (cut faces, `only` pieces). 9.4's story for the pipeline.

## Dev Agent Record

### Agent Model Used

Claude (builder session for 9.4 + 9.5).

### Debug Log References

- Frame names must be lowercase snake case (`atlasLayout.isFrameName`): `animFrame` lowercases the key
  (`zx_walker_a_heapnoarm`, `zx_walker_a_parmr`).
- One look's sheet passed 512 px with the gore pictures: they moved to a second sheet per look (`…_g`).
- The raster test caught pieces reaching their frame's edge (Walker / Runner / Spitter lower halves, the Spitter's
  upper half: their legs and trail lie flat): those pieces use bigger frames (3.3–4.4 r).
- Stills: zombies spawned for a still face away until they walk; the script lets them walk 0.3 s first so each faces
  the survivor as in play (otherwise the halves and falls look reversed).

### Builder decisions (for the reviewer)

- **B1 Kill kind** (`killKindOf`): fire_axe → axe, chainsaw → saw, shotgun → shotgun; flamethrower / gas_torch /
  molotovs → fire; grenade_launcher / grenades / mine / gas_leak / bloater_blast → blast; Machete, guns, turret →
  plain. Online, consumables and hazards arrive with no weapon name (`weaponIds` only knows the weapons): a nameless
  kill inside this frame's `explosion.happened` / `bloater.burst` (reach + body radius + 0.7 m) bursts (settled on the
  death's first update, after the frame's events: an explosion is announced after its kills); a nameless kill of a
  zombie that was burning (`igniteTicks`, recorded per slot each frame) is burnt. A gun or blade that finishes a
  burning zombie keeps its own kind.
- **B2 The blow's side**: the page's blow comes from the zombie's right and the body falls away from it; in the game
  the side is the sign of heading × kill direction, and every page offset / angle is mapped into the kill's frame
  (+x = kill direction, +y = that side's normal), pieces mirrored (`flipY`) when the side flips.
- **B3 Pieces** rotate about the zombie's centre like the page's (each piece picture is the body's frame with only that
  part drawn): their start offsets are the page's. They fly over every body (6.1) with a black copy as the shadow,
  offset (z × 0.45, z × 0.6) m, alpha 0.32 × max(0.3, 1 − z); land (4.42), slide 0.08 m over 0.25 s, leave a smear
  (one 9.16 drop, 0.14 m); GL-A after landing. They start at the kill time (not the first update).
- **B4 The halves** are drawn by the view (`halvesAt`): the hips at 0.05 m downrange, the top 0.5 m to the sweep's
  side turned 0.3 rad, both fading in over 0.12 s while the standing picture fades out; they fade with ZC-A.
- **B5 Blood**: gore kills keep 9.16's BL-G pool; `goreBlood` adds the page's extra (× 1.5 Chainsaw, × 1.3 Shotgun,
  × 1.4 blast: more drops, further) and the axe's 3 stump spurts to the side; with Blood only too (the page:
  "blood as the action's own"); none for a Bloater (its bile is BX-G's).
- **B6 FD-A**: no BL-G (FxView skips `photo.killed` / the old splat when `zombies.burnt()`), the body folds (every type
  crumples like a Walker, the Crawler flattens) and darkens 0.25 → 0.85 by 0.5 s; soot (BD-R's soft disc tinted near
  black, 1.1 m × radius / 0.35, ground 1.3, GL-A) and 3 smoke wisps (the same disc in dark grey, 8.5); a burnt
  Bloater's skin is darkened 0.6. No Brute dust for a burnt Brute (it folds).
- **B7 DC-200 (the pick's fallback, measured)**: pools, gloss and kill drops live until `wave.ended` (then fade 1 s),
  capped at 200 (`maxBloodPools`, master's value: no `balance.version` change). 300 was tried and measured: the
  dying-horde scene lost 1.8 FPS at 1× and its p95 rose two frame steps at 4×; 200 stays within 2 FPS in every row
  (`docs/perf/epic-9-fx.md` › Story 9.5). Kill drops stay in their 300 ring (6 a kill). Lasting parts are drawn once
  when still (`FxPartsView` skips them until they fade: B10), resting pieces only follow the fog.
- **B10 `FxPartsView` still parts**: a part with nothing left to move, grow, fade in or dry (and no flip-book) is drawn
  once in that phase and skipped until it starts to fade (9.16's other parts are short-lived: unaffected in practice);
  the lasting blood has no slow fade over its 1 h life (it holds until `waveEnded`).
- **B8 GB-A**: the row is under Screen after Light glow; `ZombieView.killed` reads `getSettings().gore` per kill (no
  reload); Blood only: no cut pictures, no pieces, the plain death (a heavy pitch still turns away), extra blood kept,
  the Bloater's skin kept (Q1).
- **B9 Memory**: 9.5 adds 104 pictures (161 attack / death / gore pictures in all) on 15 more sheets: 7.3 MB of GPU
  sheets for 9.4 + 9.5 together (+3.8 MB for 9.5; the character sheets 31 MB in all), the same as kept CPU pixels.

### Completion Notes List

- Story file written by hand from the page code and the real code (the content `gds-create-story` asks for); accepted by
  the main session (2026-12-05) without a re-run. Contains 9.4 with its review fixes (merged from `story-9-4`; L1, L2,
  N1 ported into this story's rewritten death view).
- AC 2–5 built as picked; DC-200 with the measured reason (B7). Stills `docs/art/9-5/readability/326–329` checked in the
  browser (real kills with the weapon named, zombies walking toward the survivor first).
- AC 4 perf: `docs/perf/epic-9-fx.md` › Story 9.5 (within 2 FPS of master in every row with DC-200; p95 within one
  16.7 ms frame step; the +1 ms bar can't be resolved on software GL).
- Bake (the 9.13 way, `docs/perf/epic-9-fx.md` › "Stories 9.4 / 9.5"): pump 5.4 ms (3.1–5.8) at 1×, 17.0 ms at 4×
  (master 3.9 / 15.0); one landing 3.1 ms; GPU sheets 31.0 MB (+7.3 MB on master's 23.7 for 9.4 + 9.5, measured in the
  browser); kept CPU pixels 12.1 MB; first load 5.24 MB (unchanged); whole bake 12.9 s at 1× under `?stress=150`.
- Tests: `zombieGore.test.ts` (11), `fxPartsStill.test.ts` (2), `zombieDeath.test.ts`, `zombieAnimPlan.test.ts`,
  `city/zombieAnimArt.raster.test.ts` (all 161 pictures inside their frames), `gunfireViews.test.ts`, `settingsRows.test.ts`.
- Not verified: a real phone / GPU; online in a browser (nameless consumable / hazard kills read from code: B1); the
  wave's end clearing the blood in the browser (unit test only).

### File List

- apps/client/src/render/city/zombieAnimFrames.ts, zombieAnimPlan.ts, ZombieDeathView.ts, ZombieView.ts, FxView.ts,
  GunfireFx.ts, FxPartsView.ts, city/charactersFrames.ts
- apps/client/src/ui/settingsRows.ts (+ test)
- packages/shared/src/config/balance/controls.json, balanceSchema.ts, zombies/carCorner.test.ts
- apps/client/src/render/zombieGore.test.ts (new), zombieDeath.test.ts, city/zombieAnimArt.raster.test.ts,
  gunfireViews.test.ts, darkness/fakeScene.testkit.ts
- apps/client/src/render/fx/atlas/{fire,matter,molotov}.json (sources hash)
- docs/art/9-5/ (shots.cjs, README.md, readability stills), docs/playtests/milestone-1/readability-{sheet,key}.md,
  docs/perf/epic-9-fx.md
