<!-- Story file written by the 9.4 + 9.5 builder (session_01CgLgPVss3vPLwxC29QFdB2) from the real code and the approved page. -->

# Story 9.5: Gore and dismemberment

Status: done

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

## Senior Developer Review (AI)

Reviewer: fresh independent session (gds-code-review, three layers: Blind Hunter, Edge Case Hunter, Acceptance Auditor),
2026-12-05. Tree: `story-9-5` @ e247e3a merged with `origin/master` (review branch `review-9-5`, e958b12). The later head
c0a4188 adds only master's `survivorPoseAlloc.test.ts` (#74), so this review still applies.

**Verdict: CHANGES** (one medium: a one-line fix, then a narrow re-review).

### Findings

- **M1 Pieces stay in the air for good after a frame gap** (`ZombieDeathView.ts:749`, `PiecePool.update`). A thrown piece
  is placed only while `t < (fly + PIECE_SLIDE_S) * 1000 + 20` (≈ 0.6–0.8 s), and it lands (`air = 0`: depth 4.42,
  shadow hidden, smear, the audio hook) only inside `place()`. If no frame falls between `fly` and the end of that
  window (a hidden-tab wake, an app switch, a hitch longer than ≈ 0.27 s, such as a bake long task on a slow phone),
  the piece never lands. It hangs frozen mid-air at FLYING_PIECE_DEPTH 6.1, over every living zombie, with its shadow
  showing, no landing smear and no "piece lands" hook, for the full 15 s + 1.5 s. **Repro (real loop, Chromium):** solo,
  a Fire Axe, Shotgun and Grenade Launcher kill (9 pieces flying at 120 ms), `loop.sleep()` for 3 s, `wake()`, then
  1.5 s later `flyingCount` is still 9. They are still flying after a further context loss / restore and a second batch
  of kills (16 = 9 stale + 7 new). Fix: also place a piece while it is still airborne, e.g.
  `if (this.thrown[k] === 1 && (this.air[k] === 1 || t < …)) this.place(k, nowMs);`. Add a unit test that jumps
  `nowMs` from mid-flight to past the window.
- **L1 Online molotov and street-fire kills are not FD-A** (`zombieAnimPlan.ts:180–181`, `killKindOf`). The comment says
  "Molotov zones and street fires reach the client with no weapon name: a burning zombie", but only the flame weapons set
  `igniteTicks` (`packages/shared/src/combat/flame.ts:211`), and the horde record's burning bit is `igniteTicks > 0`
  (`apps/server/src/net/hordeEncoder.ts:447`, mirrored in `net/mirrorZombies.ts:40`). Online, a molotov kill or a
  street-fire kill (nameless, not burning) therefore gets the plain death and its blood. Offline it works (the names
  `molotovs` / `fire` are there). Online Flamethrower and Gas Torch kills are named weapons, so they work. Either match
  the kill position against the mirrored molotov zones / fires, or fix the comment and log it in `deferred-work.md`
  (B1 already says online is unverified).
- **L2 The texture-failure check became a tautology when the log is full** (`tools/checks/textureFailureDomLayout.test.ts:213`).
  Measured: thrown 220, notes 199, otherLines 1. Once the 200-line client log is full, `notes + otherLines = 200`, so
  `notes === min(thrown, 200 − otherLines)` always holds. It now catches only extra notes, never a missing one. The
  quality counter (`textureFailures === thrown`) still counts every failure, but "every failure writes a note" is no
  longer tested. Better: assert that the kept notes are the newest failures (the last kept note names the last failing
  key, and the notes run in order), or read a total note count from the log module.
- **L3 Online, a nameless turret or trap kill of a burning zombie is burnt (no blood), offline it is plain**
  (`killKindOf`: `turret` is in `HAND_WEAPONS`, but online a building kill's weapon is `NET_NONE` → `""`). It only shows
  on a burning zombie, so it is cosmetic.
- **N1** `ZombieDeathView.ts:355`: `|| isBlastWeapon(weapon)` can never apply (a named blast weapon is already `"blast"`
  from `killKindOf`), so a named blast kill takes its direction from 9.16's `killDir`, not from the blast centre. That
  looked right in the browser. Drop the clause or the comment.
- **N2** `GunfireFx.goreBlood`: the extra drops are `n.killDrops × (more − 1) × 2`, about twice the page's extra (page
  `bloodBLG`: `round(6 × more)` in all: saw 9, shotgun 8, blast 8; built: 12, 10, 11). With Blood only, the page uses
  shotgun × 1 and blast × 1.3; the build keeps the gore multipliers. A small art drift: tune it or note it.
- **N3** `packages/shared/src/config/playerSettings.ts:7` still lists `gore` (and 9.8's `musicVolume`) as "not shown".

Observation, not a defect: a Brute's blast kill shows the one-arm body (`NoArm`) while both arms fly. The page does the
same (`docs/art/9-4-9-5/src/plan.ts:602`), so it is as approved. Worth a look from the designer only if it reads as a
duplicated arm.

### What held (E8-A3: a diff citation or a probe per claim)

- **Picks** (`photoreal-decisions.md` › Picks for 9.2–9.5):
  - GO-W/R/P/C/B: `goreBody` / `goreFlights` match `plan.ts` 548–627 line for line (axe arm; saw halves the Walker, Runner
    and Spitter, takes the Crawler's head and the Brute's arm; shotgun head + chunk, Brute arm; blast 6 pieces, low 3,
    Crawler without `pLower`; Brute both arms).
  - Pieces are cut from each look's own drawing (`pieceFrames`, `only:` poses; the Brute's from its own limbs).
  - FD-A: `burntDark` 0.25 → 0.85 by 0.5 s; SOOT and SMOKE 3 × 1.4 s; no blood (`FxView.ts:143, 231`).
  - GL-A: 15 s + 1.5 s sink and fade; depths 4.42 / 6.1.
  - CAP-A: 16/8 deaths and 64/32 pieces, measured in the browser (`caps`).
  - Q1: the Bloater's skin shows with Blood only (browser: +1 piece, no flight).
  - Q2: Machete → plain (`killKindOf`, test and browser).
- **GB-A row** (`settingsRows.ts:43`): under Screen after Light glow (B8). Music volume stays in Sound (both rows kept in
  the merge). The test moves `gore` to shown (`settingsRows.test.ts:10, 14`).
  - NR-1: it goes through the settings store (`getSettings().gore`, read per kill: `ZombieView.ts:895`), with no direct
    storage call.
  - Browser: Blood only gives 0 pieces, no cuts and the plain death, with blood shown. Switching back to Full without a
    reload gives the axe's arm again.
- **DC-200** (B7): pools, gloss and drops have `outFrom = BLOOD_STAY_MS`; `waveEnded` fades them over 1 s (`wave.ended` is
  a net event, so this works online too); the cap is master's 200. No balance, sim, net or digest change: the
  `balanceSchema.ts` diff is a doc comment only; no netEvents kind; no protocol bump (NR-3 n/a).
- **PiecePool**: oldest-first reuse plus the early fade (L1 port, `ZombieDeathView.ts:622–638`); 9.4's L2 (`:252`) and
  RR1-L1 (`:253`) ports are in place.
  - Code textures: no new path (the `_g` sheets go through the character pipeline; `noUnregisteredTextures` passes).
  - Determinism: no `Math.random` in the diff (hash01 / seeded `rnd`).
  - Allocation: none per frame. Per kill: `put` closure, the blast list, `LOOK_SHEETS` iteration. Per wave end: one
    3-element array.
- **FxPartsView still parts** (B10): the settle covers delay + in, move, grow and dry. `extend` (wave end, saw) moves
  `outFrom` to now, so the part is drawn again. `spawn` resets the flag.
- **Browser** (Playwright + Chromium, solo dev build on port 5395, stopped by PID):
  - Gun / SMG / Machete kills → plain, 0 pieces.
  - Heavy kills → 6 pieces (axe 1 + Runner shotgun 2 + saw halves 0 + Spitter shotgun 2 + Brute axe 1).
  - Named blasts (launcher / grenades / mine / gas_leak) → 19 (6 + 6 + 5 + 2).
  - Nameless kills with an `explosion.happened` in the same drain → blast (12 pieces); one 6 m away stays plain.
  - Flamethrower / molotov / nameless-burning kills → fire, 0 pieces. A pistol on a burning zombie → plain.
  - `?fx=low` → caps 8 / 32, 32 pieces at most.
  - WebGL context lost and restored → bodies, pieces and blood redraw (screenshot checked).
  - Hidden-tab wake → M1.
  - No page errors (one 502 from the absent API).
- **Tests**: `vitest --changed origin/master`: 542 files, 5946 tests passed, 52 skipped (538 s, load ≈ 1–3 on 4 cores).
  `textureFailureDomLayout.test.ts` passes (3/3).
- **Budgets** (`tools/perf/fxCompare.cjs`, release builds of master de89e3f… `origin/master` and this merged tree,
  844 × 390, DPR 2, 2 rounds, order reversed, 4 cores, load 1.2–2.2):

  | scene | CPU | master | branch |
  | --- | --- | --- | --- |
  | stress | 1× | 16.3 fps, p95 75.0 | 16.1, 66.8 |
  | stress | 4× | 11.2, 100.1 | 10.9, 108.3 |
  | gunkill | 1× | 10.6, 108.4 | 9.6, 116.7 |
  | gunkill | 4× | 7.3, 158.3 | 6.6, 183.3 |

  Within 2 FPS in every row (−0.2 … −1.0). The p95 at 4× gunkill is +25 ms (1.5 frame steps). As the builder says, the
  +1 ms bar can't be resolved on software GL. The release `dist` is +15 KB (main.js +11.7 KB), with images unchanged.

### Not verified

- The bake's max long task, the GPU sheet total (31.0 MB) and the atlas sizes: taken from the builder; not re-measured.
- A real phone or GPU.
- Online play in a browser (L1 / L3 are from reading the code).
- Blood clearing at a real wave end in the browser (only the unit test).

### Review fixes (builder, 2026-12-05)

One minimal commit per finding on `story-9-5`:

- **M1** (9206bc5): `PiecePool.update` also places a thrown piece while it is still in the air (`air === 1`), so after a
  frame gap it lands on the next frame: depth 4.42, shadow hidden, smear, landing hook. New unit test
  (`zombieGore.test.ts`): 6 blast pieces mid-flight, then `nowMs` jumps 3 s; 0 flying, 6 landed, 6 smears, no
  shadow. It fails before the fix (6 still flying). Browser (Chromium, solo dev build on port 5397, stopped by PID):
  axe, shotgun, launcher and Brute kills; 12 flying at 120 ms; `loop.sleep()` 3 s, `wake()`, 1.5 s later
  `flyingCount` 0. Before the fix it stayed at 12.
- **L1** (73f9857): online, a nameless kill inside a live fire dies burnt. `ZombieView.fireKill` sets the slot's
  burning flag before `burnt` / `killed`, using `FxView.fireAt`: `circleInFire` on the mirrored street fires or
  `ClientStatusSources.inMolotov` on the client's molotov zones. The test runs on the zombie's own radius. `GameScene`
  makes the closure once at scene start; it is null offline, where the names are there. Tests: `zombieDeath.test.ts`
  (named / away / offline → not burnt; inside → `"fire"`) and `gunfireViews.test.ts` (FxView asks first, with both
  looks). Not tried online in a browser.
- **L2** (13c2409): the texture-failure injection records each failure's canvas size. The kept notes' `w×h` must equal
  the last thrown sizes in order, with a liveness check of more than 5 distinct sizes. Dropping the 210th note now
  fails the test; the count check alone passed it.
- **L3**: accepted as is, per the main session. Online, a burning zombie killed by a turret or a trap shows burnt;
  it is cosmetic.
- **N1** (6f0ae77): the dead `|| isBlastWeapon(...)` clause and the unused export are gone.
- **N2** (e1a1b04): `goreBlood` throws `round(killDrops × more) − killDrops` extra drops: 9 / 8 / 8 in all for
  saw / shotgun / blast, as the page does. With Blood only: shotgun × 1 and blast × 1.3, and no axe stump spurts.
  `gore` is passed through `GoreBlood`. Test in `gunfireViews.test.ts`: [9, 8, 8, 9] with gore, [9, 6, 8, 6] without.
- **N3** (a50e0b9): the `playerSettings.ts` comment lists only `filmGrain` as not shown.

### Re-review 1 (narrow, fresh session, 2026-12-05)

Scope: only the fix commits 9206bc5, 73f9857, 13c2409, 6f0ae77, e1a1b04, 6e01733, a50e0b9 and 21b86ee, with "try to exploit
this". Tree: `story-9-5` @ 6e01733 merged with `origin/master` (branch `rereview-9-5`). No full gate was run.

**Verdict: CHANGES** (one low that the L1 fix created. Fixing it or accepting it and logging it is the main
session's call. M1, L2 and N1–N3 hold.)

#### Findings

- **RR1-L1 Online, a nameless explosion kill inside a fire now dies burnt instead of bursting**
  (`FxView.ts:166, 284` → `ZombieView.fireKill`; `ZombieDeathView.ts:354`; `zombieAnimPlan.ts:197`). Online, hand
  grenades, mines, gas leaks and Bloater bursts are not weapons, so their kills arrive nameless (`weaponIndex` → NET_NONE
  → `""`). `fireKill` runs at event time. `explosion.happened` is emitted after the blast's kills
  (`combat/explosion.ts:232`), so the zone test can't know that an explosion did the kill. It sets `burning`, and
  `killKindOf("", true)` returns `"fire"`. `begin` then skips the "nameless kill inside this frame's explosion" check
  (it runs only for `"plain"`). Result: a grenade thrown into a molotov zone, or a gas leak or Bloater burst next to a
  burning car, chars the zombies (no blood, no pieces). Offline the same kill is named `grenades` / `mine` / … and
  bursts. Before the fix, online also burst (plain, then blast by place). **Probe** (unit, `ZombieDeathView`): a nameless kill with
  `burning: true` plus `explosion()` at 1.5 m in the same frame → `kindOf` `"fire"`, 0 pieces (without `burning`:
  `"blast"`, 6). The same path widens L3: online, any turret or trap kill of a zombie standing in a molotov zone or a
  street fire now chars, not only a burning one (offline `turret` is a hand weapon: plain). Options: let a same-frame
  explosion win for a nameless kill whose burning bit came only from `fireKill` (the blood is decided at event time,
  so the burnt / no-blood choice would have to wait for the frame's explosions); or accept it and log it in
  `deferred-work.md` next to L3.

#### What held (E8-A3: a probe or a diff citation per claim)

- **M1** (9206bc5, `ZombieDeathView.ts` `PiecePool.update`): `place` lands a piece only on `f.landed && air === 1`, and
  `air` drops to 0 there, so a piece can land and smear only once. `flightAt` clamps (`clamp01` / `easeOut`), so a
  very late `place` puts the piece at its slide end, not past it. Unit sweep (from mid-flight, gaps of 0, 50, 200,
  600, 900, 3000, 14 500, 15 400 and 17 000 ms, then 16 ms frames): there are never more than 6 smears, and each gap
  gives 6 landings with 6 smears and 0 flying. A wake during the fade (15.4 s) lands them with their smears. A wake after the fade ended
  (17 s) frees them with no smear and no hook (they were never seen landing). Pool cap 8 with 24 pieces (reuse while
  in flight plus the early fade), then a 4 s gap: 0 flying, 1 smear (the early-faded pieces expired unseen). The new
  test fails with the fix reverted (`expected 6 to be +0`).
  - **Browser** (Chromium, Vite dev client on port 5411, solo `?stress=30`, stopped by PID). Kills injected through
    `fxView.handle`: axe, shotgun, launcher and shotgun, 11 pieces.
    - Mid-flight (120 ms) → `loop.sleep()` 3 s → `wake()` → 1.5 s later 0 flying, 11 live. With the fix reverted
      (HMR) it stays 11 flying.
    - Kill then sleep in the same task (no frame between) → after wake 0 flying, 11 landed.
    - After landing → unchanged.
    - A 16 s sleep from mid-flight → all expired.
    - Context lost and then restored (300 ms) with pieces in the air → they keep flying and landing.
    - No page errors.
  - Allocation: none added. A landing calls the existing `pieceSmear` → `goreDrop` (pooled spec).
- **L1** (73f9857): `fireKill` returns early for a named weapon (a named gun kill inside a fire keeps its death), for
  offline (`fireAt` null) and for a slot that is already burning. It reads the type's radius from the balance (Brute and
  Bloater use their own `radiusM`). It allocates nothing per frame and runs per kill only. `circleInFire` and
  `inMolotov` loop without allocating. The closure is made once in `create` (`GameScene.ts:993`) on that scene's
  `fxView`, which `create` replaces on restart, so a dead scene's world is only reachable from the discarded FxView
  (the same pattern as the existing `fxView.world`). The edge of a zone uses circle overlap (`r + radius`, the
  `sdMolotovZone` distance under `r`) plus the line of sight, as the status icons do. A zone that just expired is gone
  from the client's `fires.live`. **Not tried online in a browser** (needs a server; see RR1-L1).
- **L2** (13c2409): mutations of `canvasTexture.ts`'s `texture_failed` note (dropping the 210th, doubling the 210th,
  holding the 207th until after the 210th) each make `textureFailureDomLayout.test.ts` fail on the new `noteSizes`
  check. Unmutated, it passes 3/3 (≈ 20 s). Two attempts of one key share a size, so swapping those two would pass. That
  is harmless.
- **N1** (6f0ae77): no `isBlastWeapon` is left anywhere; typecheck passes.
- **N2** (e1a1b04, 6e01733): `round(6 × more) − 6` extra gives saw 9, shotgun 8 (7.8), blast 8 (8.4) with gore. With
  Blood only, shotgun 6 and blast 8 (7.8). The axe stump spurts are gated on `gore`. `gore` is passed from
  `this.gore[e]` (`getSettings().gore !== "bloodOnly"` at the kill). The test covers both rows.
- **N3** (a50e0b9) and the docs (21b86ee): comment and story text match the diff.
- Tests: `zombieGore`, `zombieDeath`, `gunfireViews` 48/48. `textureFailureDomLayout` 3/3. `npm run typecheck` passes.
  eslint on the touched files is clean.

#### Not verified

- Online play in a browser (L1's zone test against a live server, and RR1-L1 seen in a real online run).
- A real phone or GPU.
- Seen but not a finding: about 4 s into a run, the first gore kills threw no pieces, and after 15 s they did. This
  looks like the gore sheets not being baked yet (the `_g` sheets are made after the run starts). It existed before
  these fixes and is outside this re-review.

### Re-review 1 fixes (builder)

- **RR1-L1** (1b8a4e7, re-review 1): an explosion wins over the fire. `fireKill` now marks the slot `inFire` instead of
  setting the burning bit. The death gets `DeathStart.inFire` and stays plain until its first update, where this
  frame's explosion check runs first; it becomes "fire" only if no blast reaches it. Tests (`zombieGore.test.ts`):
  a nameless kill in a molotov zone with this frame's explosion → blast with 6 pieces; the zone alone → fire. The
  L1 test now reads the kind after that first update. One gap: `burnt()` is decided at the kill event, before the
  explosion arrives, so a blast kill inside a fire still skips the base pool splat. Its gore blood (the blast's
  extra drops) still comes from the death.
- **Reviewer's side note (first gore kills ~4 s into a solo run throw 0 pieces):** this is the intended fallback from
  9.4, not a bug. `ZombieDeathView.start` plays a death only once every picture of that look has been relit and
  uploaded (`ready()`: its attack/death sheet and, since 9.5, its `_g` gore sheet). Until then the kill is
  skipped as before 9.4: the body vanishes, and FxView's kill blood (pool and drops) still shows. The sheets bake in
  the background at boot (9.13 order: the anim and gore pictures come after the walk loops), so it lasts only for the
  first seconds of a run. It is not the "Blood only" setting: no plain death plays either.

### Re-review 2 (narrow, last round under the cap, 2026-12-05)

Scope: only 1b8a4e7 (RR1-L1) and the notes in d44c12f. Tree: `story-9-5` @ d44c12f merged into `rereview-9-5`
(master is already in it). No full gate was run.

**Verdict: APPROVE.** RR1-L1 is fixed. Three leftovers remain, all nits, small enough for the main session's own check
(§3 cap).

#### What held (E8-A3: a probe or a diff citation per claim)

- **"fireKill no longer sets burning; it marks inFire → DeathStart.inFire"** (`ZombieView.ts:930`, `:910`,
  `ZombieDeathView.ts:287`).
  - ZombieView clears its `inFire` every frame for each alive zombie, next to `burning` (`ZombieView.ts:379`, before
    any culling), so a reused zombie slot can't inherit a stale flag. `start` writes `inFire[e]` on every entry,
    including one taken from the cap.
- **"stays plain until the first update, where the explosion check runs first; fire only if no blast reaches it"**
  (`ZombieDeathView.ts:359–373`). The frame's explosion list resets only after the death update (`:479`).
  `explosion.happened` comes after its kills in the same drain, so it is in the list when `begin` runs. Probes on
  `ZombieDeathView`, all with `inFire`:
  - a blast reaching only the edge (2.5 m radius plus 0.35 m body, and +0.5 m past that, inside the 0.7 m slack)
    → blast, 6 pieces;
  - a Brute at the edge (0.6 m) → blast;
  - a 3 s sleep between the kill and the first update → the blast wins (the entry ends at once, 6 pieces landed,
    6 smears);
  - the explosion arriving one frame after the kill → fire. This is the same same-frame rule that the plain → blast
    match already has (9.5's design), so it is not new. Online, a tick's events arrive in one drain;
  - cap 1, the entry taken by a later kill that is not in a fire → plain.
- Offline: `fireAt` is null, so `inFire` is never set; nothing changes there. A named weapon is unaffected
  (`fireKill` returns early).
- Allocation: two `Uint8Array`s made at construction; nothing per frame or per kill.
- The new test covers grenade-in-zone → blast (6 pieces) and the zone alone → fire. The L1 test reads the kind after
  the first update. Tests: `zombieGore`, `zombieDeath`, `gunfireViews` 49/49; client `tsc` is clean.
- **Side note** (d44c12f) checked against the code: `start` returns `skip()` until `ready(ti, v)` finds every picture
  of the look `charReady` (`ZombieDeathView.ts:221–226`). The kill then gets no death (the body vanishes), and
  FxView's blood still shows, as in 9.4. That matches what I saw in the browser in round 1.

#### Leftovers (nits, for the main session's own check)

- **RR2-N1 The noted gap** (`FxView.ts:167–169, 285–287`): `burnt()` decides at the kill event, so online a blast kill
  inside a fire skips the base pool and the kill's own 6 drops. It keeps the blast's 2 extra drops
  (`round(6 × 1.4) − 6`) and the 6 piece smears. The same kill outside a fire shows a pool and 8 drops; offline, a
  named grenade kill of a burning zombie also gets them (`killKindOf` matches `grenades` before the burning check).
  It is visible only inside a molotov zone or by a burning car, under flames, and the pieces still smear. **Not worth
  more code:** log it in `deferred-work.md` next to L3.
- **RR2-N2 L3 is wider than accepted:** online, a turret or trap kill of any zombie standing in a molotov zone or a
  street fire now chars (`inFire`), not only one that was already burning. Offline the turret's kill stays plain. It
  is cosmetic, but update L3's accepted text and deferred-work to say "in a fire".
- **RR2-N3 Doc comments** (`ZombieView.ts:921`): the `/** Story 9.5 (FD-A): slot id's kill … burnt it */` comment for
  `burnt()` now sits above `fireKill`'s doc block, so it documents the wrong method. `killed()`'s doc (`:872`) says it
  "returns the kill's kind": for an `inFire` kill that is `"plain"` until the first update (no caller reads it). This
  is a one-line move plus a few words.

#### Not verified

- Online in a browser (no server here): the zone test against a live server, and how the event drain splits across
  frames under lag.
- A real phone or GPU.

### Main-session check after re-review 2 (re-review cap), 2026-12-05

- Re-review 2 APPROVED RR1-L1 (1b8a4e7). The three nits left go to deferred-work, not code, to land without another CI cycle: RR2-N1 (online, a blast kill inside a fire loses FxView's pool and its 6 base drops), RR2-N2 (L3 is wider: online, a turret or trap kill of any zombie standing in a fire chars, not only a burning one; accepted as cosmetic), RR2-N3 (doc comments in ZombieView.ts:872/921).
- PR #72 CI `gate` green on d44c12f (master incl. 9.10 merged). Merged with a merge commit as 8ba8616.
