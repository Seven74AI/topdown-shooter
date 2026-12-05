# Story 9.3: Survivor animations

Status: review

<!-- Created 2026-12-05 by the 9.3 builder (gds-create-story, re-based on the designer picks of 2026-12-05 and the
approved proposal page code `docs/art/9-3/src/`). -->

## Story

As a player,
I want my survivor to hold, fire and reload the weapon I carry and to look downed when I'm down,
so that I can read my teammates' roles and state at a glance.

## Picks being built (designer 2026-12-05, `docs/art/photoreal-decisions.md` › "Picks for 9.2, 9.3, 9.4 + 9.5")

Page: claude.ai/artifact/39E4RBxTtDpY7qDzrpcJ73 (version 2), source `docs/art/9-3/src/` (model.ts, plan.ts, bake.ts).
The page code is the approved look and the spec: it is **ported**, not redrawn. Only take A is built.

| Code | What is built |
| --- | --- |
| **SP-A** | Take A poses for every family (`model.ts › KEYS`): arms + hands per pose key, torso twist / lean, head turn, the weapon placed per key. |
| **PS-A** | Pistol: two hands, arms out, hunched (TV stance). |
| **LG-A** | SMG, Assault Rifle, Shotgun, Hunting Rifle: shouldered, bladed torso, cheek on the stock. |
| **DN-A** | Downed: sits slumped, knees up, a hand on the wound, the other arm waving on the ring's beat; weapon on the ground at the right hand; replaces today's dark tint (the ring stays). |
| **WA-A** | New held art for Pistol, SMG, Hunting Rifle, Machete (from icons S1 / H2 / M2, `model.ts › NEW_HELD`). |
| **WK-B** | Shoulder roll + two shoes stepping toward the travel direction, distance-locked (one step per 1.1 m) on the interpolated position (Q2). |
| **SL-A** | No slung second weapon (Q4). |
| **MF-A** | Muzzle flash (and the gunfire light) at the drawn muzzle of the held weapon (`MUZZLE_R`), visual only: the sim's shot origin stays. |
| **BK-A** | Body split into torso (pack / no pack) + head; one arms picture per pose key (split by z group) per player, baked lazily per owned family in the worker; weapons, items, shoe and tanks shared. |
| Layer order | Page v2 rules: torso → arms under → weapon → arms over → arms top → head for shoulder weapons; hip weapons (chainsaw, flame wand / torch at the hip) under the torso; item in its hand's layer; downed arms over the head. |
| **Q1** | A flame weapon's head turn holds 0.3 s after the flame stops. |
| **Q3** | Downed legs in the fixed dark trousers (stage-dimmed). |
| **Q5** | Revive cuts straight to the holding pose. |
| **Q6** | A mirrored reach (left arm) toward a reviver on the left: one more downed arms picture per look. |
| **Q7** | Gunfire light / smoke / sparks above the survivor: `GunfireFx` depths ~10.2 (like the flame stream's 10.25), visual only. |
| F5 | A teammate's reload / swap / shot is timed from its event, which NetSimHost already drains on the render (interpolation) tick; no net change. |

## Acceptance Criteria

1. **(SP-A, PS-A, LG-A, WA-A)** Every weapon is held in its family's take-A pose: pistol (4 keys), SMG (4), long guns (6: hold, cant, belt, charge, pump, lever), machete (3), fire axe (3), chainsaw (2), flamethrower (3), gas torch (4), launcher (3). Pistol, SMG, Hunting Rifle and Machete show their new held art (no more plain 0.7 m bar for them).
2. **(Layer order)** Per key the z table of `model.ts › ZT` is followed: hands that hold from below are under the weapon, hands that wrap are over it, "top" arms over the torso and tanks; shoulder weapons over the torso and under the head; hip weapons under the torso; the item in its hand's layer. A test checks the depth order for every family × key.
3. **(Actions)** Fire kick / pump / lever, melee guard → strike → follow-through (machete forehand/backhand), chainsaw cut (with today's shake), flame head turn (Q1), reload sequence per weapon lasting **exactly the reload time carried by `weapon.reload_started`** (training-adjusted), swap (lowered for `swapS`, new weapon up at its end). The pose changes on the next rendered frame after the state / event. Reload ends early on a swap, a shot or a status change.
4. **(DN-A, Q3, Q5, Q6)** A downed survivor shows the downed body (fixed dark trousers), the head tipped back, the waving arm (one crossfade per 2 ring pulses), the slump in the last 5 s, the reach toward the reviver (right arm, or the mirrored left arm when the reviver is on the left); the weapon lies on the ground; the ring keeps pulsing; no dark tint. On revive: straight to the holding pose.
5. **(WK-B)** While moving, the shoulders roll ±0.05 rad and two shoes step under the torso, one step per 1.1 m of the drawn (interpolated) position, toward the travel direction (strafe steps sideways); standing: no shoes.
6. **(MF-A, Q7)** The muzzle flash / gunfire light starts at the held weapon's drawn muzzle (`MUZZLE_R` × r along the aim) for guns; light, smoke and sparks draw above the survivor (depth ≈ 10.2). Sim and digests unchanged.
7. **(BK-A, customisation)** The body still comes from the player's look (7.8 / 7.9; every catalogue part draws: the pose torso / head / arms are drawn from `survivorParts.ts` with the look); the slot colour shows only on the ring, name and edge arrows; the propeller layer rides on the head picture. Until a player's pose pictures land, today's body + gun frame show (no blank frame, no pop of a missing body).
8. **(Budgets)** Bake in the worker, lazily: at start per player torso ×2 + head + the start family's arms + the downed set (≈ 14 pictures); a bought family adds its keys. Main-thread landing (put + one upload) ≤ 6 ms at 1×; sheets ≤ 2048², ≤ 2 MB each; pose memory ≈ 1 MB for 4 players at start; first load < 15 MB; `?stress=150` at 844 × 390 DPR 2 with 4 survivors within 2 FPS avg and +1 ms p95 of master at 1× and 4× CPU. `survivorParts.raster.test.ts` stays green.
9. **(Rules)** Every code texture through `addGeneratedTexture`; no per-frame allocation in the view; deterministic (no `Math.random` in art); no sim / net / balance / digest change; visual numbers in a client config (`render/survivorPoseAnim.ts`); gallery covers the new builders; readability sheet items 310–319.

## Tasks / Subtasks

- [x] T1 Pure pose modules (AC 1, 2, 4, 7)
  - [x] `render/city/survivorPose.ts`: families, keys (take A + downed + mirrored reach), z table, geometry helpers, muzzle table (port of `model.ts`).
  - [x] `render/city/survivorPoseArt.ts`: held art WA-A, items, shoe, gas torch without canister, tanks, torso, head, arms (z split), downed body + arms (port).
  - [x] `render/survivorPosePlan.ts`: reload / fire / swing / swap / downed timelines and `poseAt` (port of `plan.ts`), driven by game state + event clock.
  - [x] `render/survivorPoseAnim.ts`: client config (step 1.1 m, roll 0.05, bob 1 %, flame hold 0.3 s, crossfade, kicks…).
- [x] T2 Bake (AC 7, 8)
  - [x] Worker task "pose group": one player's group (base = torso ×2 + head + downed set; or one family's arms) relit with the 9.13 relight, each picture cropped to its drawn box (+ offset), torso sheen strips; posted as pixels.
  - [x] Shared "kit" group once (11 weapons, running saw, torch without canister, tanks, 6 items, shoe; weapon glow for the flame weapons).
  - [x] Main thread: `SurvivorPoseTextures`: packs a landed group into its own texture (`addGeneratedTexture`, repaint from kept pixels), one group per frame, frame names + origins; lazy request per owned family; drop on leave / look / stage change.
- [x] T3 View (AC 2–7)
  - [x] `PlayerView`: pooled pose sprites (shoes, tanks, arms ×(z × 2 for crossfade), weapon + glow, item, torso + sheen, head, ground weapon, downed body), depths by z per frame, transforms from `poseAt`; fallback to today's body + gun until the pose group for the current family landed.
  - [x] Per-player pose clock fed from drained events in GameScene (`weapon.fired`, `melee.swung`, `weapon.reload_started`, `weapon.reloaded`, `weapon.swap_started`, `weapon.swapped`, `player.downed`, `player.revived`), flame state from `host.flames`.
  - [x] Walk clock from the drawn position; shoes toward the travel direction.
- [x] T4 FX (AC 6): MF-A muzzle offset in `FxView` / `GunfireFx` (flash + light at the drawn muzzle); Q7 `GunfireFx` depths of light / smoke / sparks to ≈ 10.2.
- [x] T5 Tests: pose keys / z table / plan durations (reload = event reloadS), poseAt continuity, view depth order per family, fallback, no per-frame allocation, bake crop + pack, raster checks of the new art; gallery entries.
- [x] T6 Browser verification (Playwright, own ports): every family × action, downed, revive, 4 looks; stress budgets; screenshots for readability items 310–319 in `docs/art/9-3/game/`.
- [x] T7 gate:fast, test:slow / test:changed, PR "Story 9.3: …", CI green, report to the art main session.

## Dev Notes

### What the game does today (read before changing)

- `PlayerView.ts`: one body image (`survivorlook_<id>`, frames `pack` / `nopack`, Story 7.9, relit in the worker since 9.13) over one shared gun frame (`survivorgun_<weapon>_a` on its own sheet `chars_survivorgun_…`), a body sheen, a gun sheen and the flame weapons' glow; breathing / sway (`charAnim.ts`), chainsaw shake; downed = MULTIPLY tint `0x6a6e74`; slowed = green tint; protection blink; propeller layer from `SurvivorLayerPool`; above-dark depths for blackouts (6.3).
- `SurvivorLookTextures.ts`: one texture per player, `requestBodyRelight` → worker → `landRelit` (put + one upload: the B18 path); one repaint a frame.
- `charactersAtlas.ts` / `charactersBakeWorker.ts` / `charactersFrames.ts`: the worker bake (`charBakeSteps`, `relightCharSteps`), body jobs jump the queue; main-thread fallback in slices; lost-context repaint from kept pixels.
- `NetSimHost.drainEvents`: others' events reach the scene when the render tick reaches their tick (the interpolation delay); mine on arrival / immediate. So timing a teammate's pose from its drained event IS the interpolation delay asked by F5.
- `GunfireFx` depths: smoke 8.5, sparks 8.8, light 9; `FxView.muzzle` flash depth 9 (below the body 10: finding Z1).

### Design

- **Keep today's path as the fallback.** The 7.9 body + gun stay as they are (customisation and 9.13 relit look unchanged) and show until a player's pose group for the weapon in hand has landed; the pose sprites replace them once it has. This also covers a lost bake (no worker, failure) without a blank survivor.
- **Pictures are cropped to their drawn box** (the page's "real bounding box" numbers): a picture keeps its offset from the body centre, so the view sets its origin from it and rotates round the body / weapon point exactly as the page does (`bake.ts › drawSurvivor`).
- **One texture per group** (base, one per family, kit): a group lands in one frame (put its pictures + one upload of a ≤ 512-wide sheet); later families never re-upload the base.
- **Pose timeline**: `survivorPosePlan.ts` ports the page's segments; the game chooses the action from the state and the event clock (downed > revive > swap > reload > fire / swing > walk / hold) and samples `poseAt` at the elapsed time. A reload plan is built for the event's `reloadS`.

### Budgets (numbers)

Landing ≤ 6 ms at 1× (page measured 0.3 ms median); ≈ 14 pictures per look at start; ≈ 0.9–1 MB pose sheets for 4 players at start; atlases ≤ 2048², ≤ 2 MB each; first load < 15 MB; stress within 2 FPS / +1 ms p95 of master at 1× and 4×.

### Testing standards

Vitest `unit` project (`npm run test:fast`); raster tests use the node canvas; `test:slow` for DOM / bots; Playwright + preinstalled Chromium for the browser checks (own Vite config and ports, stop by PID).

### Notes for the merge (files this story touches)

- NEW `apps/client/src/render/city/survivorPose.ts`, `survivorPoseArt.ts`, `apps/client/src/render/survivorPosePlan.ts`, `survivorPoseAnim.ts`, `SurvivorPoseTextures.ts`, `survivorPoseClock.ts` (+ tests)
- `apps/client/src/render/PlayerView.ts` (pose sprites, fallback), `SurvivorLookTextures.ts` (sync hook only, if needed)
- `apps/client/src/render/city/charactersAtlas.ts`, `charactersBakeWorker.ts`, `charactersFrames.ts` (a "pose" task kind beside "body")
- `apps/client/src/scenes/GameScene.ts` (route weapon / revive events to the views; pass the pose textures)
- `apps/client/src/render/GunfireFx.ts` (**only** the depths of light / smoke / sparks + the MF-A muzzle offset; story 9-4 / 9-5 also edits this file for blood lifetime), `apps/client/src/render/FxView.ts` (MF-A muzzle offset)
- `apps/client/src/gallery/collect.ts` (new builders)
- `apps/client/src/render/fx/atlas/fire.json`, `matter.json`, `molotov.json`: source-hash re-stamp (any story that edits
  `charactersAtlas.ts` re-stamps these: on a conflict take either side and rerun `npm run art:fx`)
- `docs/playtests/milestone-1/readability-sheet.md` (310–319), `docs/art/9-3/game/*.png`, `docs/art/asset-spec.md` (spend), `docs/art/photoreal-decisions.md` (in game note)
- No netEvents kinds, no balance / sim / schema change.

### References

- [Source: docs/art/9-3/src/model.ts] keys, z table, drawing; [plan.ts] timelines, `poseAt`; [bake.ts] composition order, relight settings (ss 2, 34 px/r)
- [Source: docs/art/photoreal-decisions.md#Picks for 9.2, 9.3, 9.4 + 9.5]
- [Source: .claude/skills/dead-city-model/SKILL.md §6–§7]
- [Source: _bmad-output/planning-artifacts/epics.md#Story 9.3]
- [Source: _bmad-output/implementation-artifacts/9-13-photoreal-characters-in-game.md] worker bake, B-codes

## Dev Agent Record

### Agent Model Used

Claude (Claude Code builder session for Story 9.3).

### Debug Log References

- Browser checks (Playwright, preinstalled Chromium, dev server on its own port 4732, release build served by
  `tools/perf/serveDist.cjs` on 4731; both stopped by PID): every family's hold key, rifle reload (cant / belt /
  charge), shotgun pump, machete strike / follow-through, flamethrower valve reach, downed wave / last-5-s slump /
  revive reach, four looks (hoodie + school bag, camo + riot + golf bag, puffer + propeller + planks, default).
  Readability stills in `docs/art/9-3/game/` (items 310–319). No page errors.
- `npm run art:fx`: the FX atlas pages list `charactersAtlas.ts` among their sources; its edit moved their source hash.
  Images byte-identical; only `fire.json`, `matter.json`, `molotov.json` re-stamped (the others' only change was the
  Chromium version, reverted).

### Budgets (measured 2026-12-05, this 4-core container)

| What | Budget | Measured |
| --- | --- | --- |
| `?stress=150&stressfx=gun` (5 survivors), 844 × 390 DPR 2, 1× (2 rounds, load 1.1–1.6) | within 2 FPS / +1 ms p95 of master | master 13.2 / 14.0 FPS, branch 14.9 / 15.2; p95 83.4 / 83.4 vs 83.3 / 83.3 ms |
| same at 4× CPU | same | master 9.1 / 9.3, branch 9.9 / 9.4; p95 133.3 / 133.3 vs 116.7 / 133.4 ms (update 17.3–17.4 vs 16.7–19.2 ms) |
| Pose group landing (main-thread long task) | ≤ 6 ms at 1× | 2.9 ms max at 1× (`__charBake.maxPoseMs`); 9.5 ms at 4× (9.13's body landing: 9 ms there) |
| Pictures per look at start | ≈ 12 (page) | 14 (base 9 + pistol 5) |
| Pose sheets, 4 players at start | ≈ 0.9 MB | 0.89 MB (base 187 KB + pistol 41 KB each) + shared kit 559 KB once; a bought family 25–82 KB; CPU copies kept for a lost context (same again, as 9.13's B18) |
| Sheets ≤ 2048², ≤ 2 MB | | largest 504 × 284 (kit) |
| First load < 15 MB | | unchanged assets (no new files; code only) |

Headless Chromium here renders on a software GPU (bottleneck "rendering/GPU"): the FPS numbers compare the two
builds, they are not phone numbers. **Not verified:** a real phone, iOS Safari / the Capacitor shell.

### Completion Notes List

- BK-A as designed: today's 7.9 body + gun stay as the fallback (and the wall silhouette's source, alpha 0) until a
  player's pose groups land; the pose sprites replace them. A family is baked when the player owns it (either slot).
- Pose clock fed from drained events (`weapon.fired`, `melee.swung`, `weapon.reload_started` with its trained
  `reloadS`, `weapon.reloaded`, `weapon.swap_started`); flame from `host.flames`, the saw from the saw cue; reviver
  side from the reviver's drawn position. No net, sim, balance or digest change; no netEvents kinds.
- Deviations from the page: the pistol, gas torch and SMG / AR reload timelines are scaled to the event's reload time
  (the page timed them for the untrained times; a trained reload is shorter). Q6's mirrored reach: the left arm
  reaches, the right hand crosses to the wound. Weapon sheen kept on the kit weapons (as 9.13's gun sheen).
- `charactersAtlas.ts` takes the pose bake by injection (`setPoseBakeSteps`) so the FX atlas pages don't import the
  pose drawing.

### File List

- NEW `apps/client/src/render/city/survivorPose.ts`, `survivorPoseArt.ts`, `survivorPoseBake.ts`,
  `survivorPoseBake.raster.test.ts`
- NEW `apps/client/src/render/survivorPosePlan.ts`, `survivorPosePlan.test.ts`, `survivorPoseAnim.ts`,
  `SurvivorPoseTextures.ts`, `SurvivorPoseView.ts`, `SurvivorPoseView.test.ts`
- `apps/client/src/render/PlayerView.ts`, `apps/client/src/scenes/GameScene.ts`
- `apps/client/src/render/city/charactersAtlas.ts`, `charactersBakeWorker.ts`
- `apps/client/src/render/FxView.ts` (MF-A), `apps/client/src/render/GunfireFx.ts` (Q7: the `D` depths line only)
- `apps/client/src/gallery/collect.ts`
- `apps/client/src/render/fx/atlas/fire.json`, `matter.json`, `molotov.json` (source hash re-stamp)
- `docs/playtests/milestone-1/readability-sheet.md`, `docs/art/9-3/game/*.png`, `docs/art/asset-spec.md`,
  `docs/art/photoreal-decisions.md`
