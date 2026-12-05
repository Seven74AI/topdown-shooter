# Story 9.3: Survivor animations

Status: done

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
  - [x] Per-player pose clock fed from drained events in GameScene (`weapon.fired`, `melee.swung`, `weapon.reload_started`, `weapon.reloaded`, `weapon.swap_started`); downed and revive come from the player's status change (no event routed); flame state from `host.flames`. (Corrected after review L9.)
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

- NEW `apps/client/src/render/city/survivorPose.ts`, `survivorPoseArt.ts`, `survivorPoseBake.ts`, `apps/client/src/render/survivorPosePlan.ts` (the pose clock lives here), `survivorPoseAnim.ts`, `SurvivorPoseTextures.ts`, `SurvivorPoseView.ts` (+ tests) (corrected after review L9)
- `apps/client/src/render/PlayerView.ts` (pose sprites, fallback), `SurvivorLookTextures.ts` (sync hook only, if needed)
- `apps/client/src/render/city/charactersAtlas.ts`, `charactersBakeWorker.ts` (a "pose" task kind beside "body"; `charactersFrames.ts` untouched)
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
- Deviations from the page (corrected after review L9):
  - Reload timing: the page already scales the SMG / AR plan to `T / 2`. Real changes: the pistol (`T / 1`) and the gas
    torch (`T / 3`) plans are scaled to the event's reload time (the page timed them in absolute seconds for the
    untrained times), and the flamethrower's valve cranking stops at `T − 0.38` (the page: a fixed 2.62 s); at the
    untrained times all three equal the page.
  - Q6's mirrored reach: the left arm reaches, the right hand crosses to the wound (the wound is baked on the left).
  - Sheen added where the page had none: the torso (pack / no pack) and the flamethrower tanks carry 9.13's drifting
    sheen strip, and the kit weapons keep 9.13's gun sheen.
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

## Senior Developer Review (AI)

**Reviewer:** fresh independent review session (gds-code-review, three layers: Blind Hunter, Edge Case Hunter, Acceptance
Auditor; plus the reviewer's own code read, tests, budgets and browser checks), 2026-12-05.
**Reviewed:** PR #69, `story-9-3` head `a8444892`, merged with `origin/master` (`b51459b`) on branch `review-9-3`. The
merge was clean (no conflicts).
**Verdict: CHANGES.** One high (H1) and two mediums (M1, M2) to fix. The port itself is faithful: the auditor compared
`model.ts` and `survivorPose.ts` value by value with a tsx script and found KEYS, DOWN_KEYS, ZT, MUZZLE_R, HEAD_C,
DOWN_HEAD and DOWN_TWIST identical. The drawing code matches the page under `diff -w`. Every `plan.ts` timeline number
matches except the SMG kick (L8).

### Findings

**HIGH**

- **H1. Every survivor's pose layers use the same depth slots. With 2 or more survivors holding a hip weapon, the
  torso renders with flickering rectangular holes.** `SurvivorPoseView.ts:36-38` (`DZ`, `D0`), `:330` (`setDepth(depth
  + D0 + i * DZ)`), with `PlayerView` passing every survivor the same `BODY_DEPTH`.
  - *Repro* (headless Chromium, dev build, `?stress=1&devlooks=4`, zoomed in, weapon set to `chainsaw` or `gas_torch`):
    rectangular, screen-aligned pieces of the torso are missing, and they change from frame to frame, even when the
    survivor is standing still. Stills: `docs/art/9-3/review/r1-torso-holes-4-survivors-chainsaw.png` and
    `r1-gas-torch-4-survivors-holes.png`.
  - The same scene with **one** survivor is clean (`r1-gas-torch-1-survivor-clean.png`). Pistol and fire axe (shoulder
    weapons) are clean with 4 survivors.
  - Giving each survivor its own depth band (+0.001 × survivor index, patched in from the page) removes the holes
    (`r1-gas-torch-4-survivors-depth-bias-clean.png`).
  - The holes persist with the fallback body, the torso sheen and the weapon sheen/glow each hidden, so the cause is
    cross-survivor interleaving at equal depths, not one layer.
  - Even if the holes turn out to be a SwiftShader batching quirk, the interleaving is wrong on any GPU when two
    survivors overlap. There is no player–player separation in the sim, and a reviver stands close. A's head then goes
    over B's torso but under B's arms: two models mixed layer by layer (dead-city-model "one coherent model").
  - *Fix:* add a per-view depth bias larger than the 16-layer span, e.g. slot or view index × 0.001, kept under the FX
    at 10.15. Re-check in a real browser with 4 survivors holding chainsaws or gas torches.

**MEDIUM**

- **M1. The shoes point backwards when the aim and the movement fall on either side of ±π.** `PlayerView.ts:421`
  (`walkDir = atan2(dy,dx) − atan2(facing)`, not wrapped) feeds `SurvivorPoseView.ts:203` (shoe rotation `d * 0.5`).
  - *Scenario:* face 170° and walk at −170° (almost straight ahead). d = −5.93 rad, so the shoes turn −170° instead of
    +10°. This is common for anyone facing west.
  - The reviver angle is already wrapped (`PlayerView.ts:463`); do the same here. No test covers it. Add a sweep test
    across the seam.
- **M2. Allocations every frame on the view path (AGENTS §5).** These break the module headers' "no string per frame"
  and "no allocation per frame once warm" claims:
  - `armsName` builds its memo key `` `${fam}/${keyId}/${z}` `` on every call (`survivorPose.ts:217`): up to 6 calls per
    survivor per frame.
  - `kitWeapon` (`:233`) builds a new string every frame, which then keys `sheenNames` and `glowName`.
  - `downArmsName` (`:213`, `toLowerCase` + template) runs twice per frame for a downed survivor.
  - `keyOf` uses `list.find((x) => …)` (`:201`): a new closure 1–2 times per frame from `setKeys`.
  - `cachedSwing`'s key (`survivorPosePlan.ts:269`) is built every frame for every melee holder, even idle: `poseAt`
    calls it before the `tShot` check (`:332`).
  - `cachedReload`'s key (`:260`) is built on every reload frame.
  - `handAt` returns new arrays 2–4 times per frame while an item shows (`SurvivorPoseView.ts:236-237`).
  - The plan test "allocates nothing per frame" only checks that the output object is the same one.
  - *Fix:* memoise by the inputs (nested maps or precomputed names per family/key/z and per weapon), cache `Key`s per
    family, look up the swing only when `tShot` is in range, and write `handAt` into a scratch array.

**LOW**

- **L1. MF-A moves the flash even while the fallback body + gun is drawn.** `FxView.ts:270` (`muzzleAheadM`) always
  moves the flash, light and smoke to the new held art's muzzle. Before a player's family lands (e.g. a bought weapon,
  until its group bakes) the flash floats up to 1.1 r ahead of the old gun. Gate it on `PlayerView.posing`, or accept it
  and note it.
- **L2. A downed posed survivor's propeller stays dark-tinted.** `PlayerView.ts:354` still tints the 7.8 layer with
  `DOWNED_TINT`, while the pose head is untinted (DN-A "no dark tint"). Reset the layer tint on the posed path.
- **L3. The pose clock runs on scene time while solo is paused.** The pose uses `this.time.now`, and the in-run menu
  pauses the sim but not the views. A reload, swap or swing started before the pause has finished animating when play
  resumes, while the sim is still reloading.
- **L4. Revive mid-reload shows the hold while the sim is still reloading.** `PlayerView.ts:450` (`clockReset`). The sim
  keeps counting `reloadTicks` while downed (`firing.ts:155-161`). Q5 says "straight to the hold", so this is a designer
  note. Alternatively, resume the reload pose if `reloadAt + reloadS > now`.
- **L5. The reviver side has no hysteresis and mixes positions.** `PlayerView.ts:462-464` uses the reviver's drawn
  position minus the downed player's *sim* position (`p.x`, not `this.x`), and switches on `a < 0`. A reviver straight
  in front or behind can flip `reach` ↔ `reachL` with no crossfade.
- **L6. A pose request made with no bake is lost for good.** `SurvivorPoseTextures.ts:80, :116`: `requestPoseGroup`
  returning false is ignored after `kitAsked` / `asked` were already set, and nothing retries. This is the same pattern
  as 7.9's body relight, and it only matters if `syncLook` can run before the bake exists. Make it retry, or assert the
  order.
- **L7. Cancelled pose groups are still baked in the worker.** `cancelPoseGroup` (`charactersAtlas.ts:724`) clears only
  main-thread state, so after `remove()` or a stage change the worker bakes and posts groups that are then thrown away.
  Each one takes that frame's single pose-landing slot.
- **L8. The SMG kick differs from the page.** `survivorPoseAnim.ts:52` uses `fall 0.1`; the page uses
  `min(0.1, 0.9 / rateHz)` = 0.075. The game also samples only the last shot's kick, while the page takes the max over
  the kicks still running (a sawtooth at 12 Hz).
- **L9. E8-A3: record claims that don't match the diff.**
  - "Notes for the merge" lists NEW `survivorPoseClock.ts`, which doesn't exist (the clock is in `survivorPosePlan.ts`),
    and `charactersFrames.ts`, which is untouched. It leaves out the new `survivorPoseBake.ts` and `SurvivorPoseView.ts`.
    The File List is right.
  - T3's event list names `player.downed`, `player.revived` and `weapon.swapped`. `GameScene.poseEvent`
    (`GameScene.ts:389`) does not route the first two; downed and revive come from the status change. `weapon.swapped`
    passes the filter but does nothing.
  - Deviation (a) overstates the change: the page already scales the SMG / AR reload (`T/2`). Only the pistol (`T/1`)
    and gas torch (`T/3`) are real deviations. The flamethrower's fixed 2.62 s cut-off becoming `T − 0.38` is not
    declared.
  - The torso and tanks sheen strips are additions to the approved page (which had no sheen) and are not declared.
    Only the weapon sheen is.

**NIT**

- An unknown weapon falls back to the rifle family, but `kit_w_<unknown>` doesn't exist (Phaser shows `__BASE`, and
  `setTexture` runs again every frame). MUZZLE_R `plain` was dropped.
- The reload cache key ignores `magazine`. It is fixed per weapon, so this only bites when `stats` is undefined
  (defaults to 4).
- The propeller anchor ignores the breathing scale (`PlayerView.ts:396`).
- On a blackout's first frame the pose uses the old depth, because `setAboveDark` runs after `update`
  (`GameScene.ts:317`).
- On a posed → fallback switch there is one frame of body without the gun.
- The downed crossfade uses the standing dissolve, not the page's "a full + b × mix". The relight seed is `BODY_SEED`
  instead of the page's per-picture seed. Breathing scales the sprite uniformly (the page scales y by
  `1 + (br−1)·0.6`).
- The arms are placed without the torso's per-frame twist (kick jolt, walk roll). Check this against `bake.ts`.
- `fire/matter/molotov.json` carry a Chromium version bump (the notes say the other atlases' bump was reverted;
  `imageSha` is unchanged).

### Deviations (builder's three)

- **(a) Reloads scaled to the event's reload time: acceptable.** At the untrained time they equal the page exactly.
  Training cuts reload by at most 5 %. Correct the record per L9.
- **(b) Q6, the left arm reaches and the right hand crosses to the wound: acceptable.** The wound is baked on the left
  side of the downed body, so a strict mirror would press on a spot with no wound. Show the designer still 314.
- **(c) Weapon sheen kept on the kit weapons: acceptable** as continuity with 9.13. Tell the designer, together with
  the undeclared torso and tanks sheen.

### E8-A3 claim checks

- "No net, sim, balance, digest change": the diff touches nothing under `packages/` or `apps/server` (✓). No netEvents
  kinds (✓).
- "GunfireFx: the D depths line only": a one-line diff at `GunfireFx.ts:35` (✓). FxView: MF-A only (✓).
- Every pose texture goes through `addGeneratedTexture` (`SurvivorPoseTextures.ts:154`). `noUnregisteredTextures` is
  green (✓).
- No `Math.random` in the pose files (✓).
- Gallery: `collect.ts` makes `SurvivorPoseTextures` and pumps the base and every family. `galleryCoversAllArt` is
  green. Not opened in a browser.
- Worker fallback: `workerFailed` re-queues pose tasks, and `setPoseBakeSteps` is installed on import (code read).
- Lost context: kept `ImageData` repaints, and `rebakeCharsAfterCacheLoss` re-queues pose tasks (code read).
- Wall silhouette: the body stays visible at alpha 0. `wallSilhouetteWiring` is green.
- AC3, reload = the event's `reloadS`: in the browser, the reload poses (SMG, AR, shotgun, flamethrower, gas torch)
  ended on the frame the sim's `reloadTicks` reached 0–1, and a shot or swap ends it early (unit tests).

### Tests run (no full gate)

- `npm run test:changed`: 26 files / 548 tests passed.
- Also passed:
  - `noUnregisteredTextures`, `survivorParts.raster`, `survivorPoseBake.raster`, `SurvivorPoseView`,
    `survivorPosePlan`: 421 tests.
  - `galleryCoversAllArt`, `wallSilhouetteWiring`, `charactersBakeWiring`, `textureFailureDomLayout`,
    `SurvivorLookTextures`, `survivorLayers`, `stressScenario`, `lookWiring`: 60 tests.

### Budgets (re-measured, this 4-core container, headless Chromium / SwiftShader)

- `?stress=150&stressfx=gun`, 844 × 390, DPR 2, `tools/perf/fps.cjs`, 2 rounds, base = `origin/master` release build,
  load 1.0–3.8:

  | CPU | base FPS | branch FPS | base p95 | branch p95 |
  | --- | --- | --- | --- | --- |
  | 1× | 14.3 / 14.8 | 14.6 / 15.5 | 83.4 / 83.3 | 83.4 / 83.3 |
  | 4× | 9.5 / 9.5 | 10.6 / 10.4 | 133.3 / 133.3 | 116.7 / 116.7 |

  Within budget (the branch is not slower).
- Pose landing long task (`__charBake.maxPoseMs`, release build, load 0.5–1.8):
  - 1×: 2.3 ms (`?stress=1`), 3.5 ms (stress 150). Budget ≤ 6 ms ✓.
  - 4×: 8.4 / 10.1 ms (9.13's body landing: 11.3 / 7.6 ms).

### Browser checks (dev server on its own port 4811, stopped by PID)

- Every family's hold pose, with the layer order read from the sprites, matches page v2:
  - Shoulder weapons: torso → arms under → weapon → arms over → head.
  - Chainsaw and gas torch: weapon or arms → torso → head.
  - Flamethrower: arms under → weapon → tanks → torso (no pack) → head → glow.
- Fire poses: kick, machete strike, axe strike, saw cut, flame head turn.
- Reload sequences: SMG, AR, shotgun (shells, then pump), flamethrower valves, gas torch twist / canister.
- Downed: body with knees up, waving arm, pistol on the ground at the right hand, pulsing ring, no dark tint; the last-5-s
  slump; revive straight back to the hold.
- Four dev looks render in their own colours.
- No page errors.

### Not verified

- A real phone or GPU, and iOS Safari. H1 was seen on SwiftShader.
- A teammate's pose timing online (NetSimHost drained events): code read only.
- The Q6 left reach in the browser (unit test and builder still only).
- A look or stage change re-bake in the browser.
- The lost-context repaint and the worker-failure fallback in the browser (code read only).
- The gallery page in a browser.
- The propeller look while downed (L2 is from the code).
- The hunting rifle and launcher reloads in the browser: the test didn't trigger them (cooldown / lob), so these rely
  on the unit tests.

### Review fixes (builder, 2026-12-05)

Each fix is minimal; every behaviour change has a test. Gates after the fixes are listed in the hand-back.

| Finding | Commit(s) | What changed | Test / check |
| --- | --- | --- | --- |
| H1 shared pose depths | `6503b85`, `cd6f0d9` | Each survivor view gets its own depth band (`POSE_BAND` 0.0002 × band 0–7). GameScene hands each new view the lowest free band; it is not the lobby slot, because every solo bot reports slot 0. Layers are `DZ` 0.00001 apart, and all 8 bands fit within ±0.001 of the body. | `SurvivorPoseView.test.ts` checks 8 bands never overlap. Browser: `?stress=1&stressfx=gun`, 5 survivors all on chainsaw, then all on gas torch, zoom 3, two frames each: no holes, overlapping survivors stack whole. |
| M1 shoe angle wrap | `d3de221` | `wrapAngle` to (−π, π] on the travel angle. | 170° / −170° and a 0.01° sweep across the seam (`survivorPosePlan.test.ts`). |
| M2 per-frame allocations | `0167146`, `9c12eb2` (CI fix) | All names are built at load (arms, downed arms, kit weapons, items). Keys are looked up through maps (no `find` closure). Plan caches use numeric nested maps, and the swing plan is looked up only while a swing can still play. Hands go into scratch arrays (`handAtInto`). The depth order is written without building a list or closures. | `survivorPoseAlloc.test.ts`: V8 sampling heap profiler, 4000 warm frames across every state, attributed to the pose modules. Measured 605 B/frame before the fix, 213–229 B/frame after (15 runs, 3 in parallel). The remainder is V8 boxing doubles (`lerp` shows up). Budget 400. Every tier compiles on the main thread (`--no-concurrent-recompilation --no-maglev`) so the result doesn't depend on load (E8-A1 repro: a late background compile measured 300 B/frame in 1 local run of 12 under load and 348 on a CI shard of `83fa2cd`; synchronous: 213–220 B/frame in 12 runs under heavy load). |
| L1 MF-A on the fallback | `8180bb2` | The flash moves to the drawn muzzle only while the shooter is posed (`FxView.posing`). | Code; `gunfire*` tests green. |
| L2 propeller tint | `61ada0b` | On the posed path the propeller takes the pose's tint (none, or the slowed green). | Code read. |
| L3 pause | `61ada0b` | Pose clock (`GameScene.poseMs`) stops while solo is paused; events and poses use it. The downed wave keeps the ring's scene clock. | Code read. |
| L4 revive mid-reload | `4ceab37` | Revive keeps a running reload, which resumes for the sim's remaining time (`firing.ts` keeps counting `reloadTicks` while downed). | `survivorPosePlan.test.ts`. |
| L5 reviver side | `4ceab37` | Uses drawn positions only, with ±0.15 rad hysteresis round straight ahead and straight behind. | `reviverSideOf` test. |
| L6 request before the bake | `b6dcbdf` | A refused request is retried on the next frame (the kit and player groups). | `SurvivorPoseTextures.test.ts`. |
| L7 cancelled groups | `b6dcbdf` | The worker drops cancelled keys before baking. At landing, groups with no callback are discarded without using the frame's landing. | `SurvivorPoseTextures.test.ts`: the kit lands on the same frame as a dropped group. |
| L8 SMG kick | `f4bd18a` | Fall 0.075 s. The kick is the max of this shot's and the previous shot's (the page's max over running kicks). | `survivorPosePlan.test.ts`. |
| L9 record | this commit | Merge notes, T3 event list and the deviations text corrected above. | — |
| Nit: unknown weapon | `5764a6a` | No kit picture → today's body + gun (no `__BASE`, no `setTexture` every frame). | `SurvivorPoseView.test.ts`. |
| FX atlas hash | the re-stamp commit | `charactersAtlas.ts` changed again for L7; `fire` / `matter` / `molotov` `.json` re-stamped (images unchanged). | `fxAtlases.test.ts`. |

Nits left as they are:
- Arms placed without the torso's per-frame twist: matches the page (`bake.ts` translates the arms by the kick only).
- The downed crossfade uses the standing dissolve: an equal-or-better read, and it changes no picture.
- The relight seed is `BODY_SEED` (9.13's survivor seed), not the page's per-picture seed.
- Breathing scales the sprites uniformly (0.8 %: invisible).
- The first blackout frame uses the old depth, for one frame.
- The posed → fallback switch shows one frame of body without the gun.
- The reload cache key now includes `magazine` (nit fixed with M2).

## Re-review 1 (narrow, fix commits only)

**Reviewer:** fresh re-review session, 2026-12-05. **Scope:** PR #69 fix commits `6503b85`, `cd6f0d9` (H1), `d3de221` (M1),
`0167146`, `9c12eb2` (M2), `8180bb2` (L1), `61ada0b` (L2 + L3), `4ceab37` (L4 + L5), `b6dcbdf` (L6 + L7), `f4bd18a` (L8),
`83fa2cd` (L9), `5764a6a` (nit), `7426aa6` (atlas re-stamp). Each was diffed against its parent, on branch `rereview-9-3`
= `story-9-3` (`f682e99`) merged with `origin/master` (`f595178`, audio 9.8; clean merge).
**Verdict: APPROVE.** No high or medium. Two lows and four nits below. Under the re-review cap the main session can check
them.

### Findings

**LOW**

- **R1-L1. The 400 B/frame allocation budget doesn't catch any single M2 regression.** `survivorPoseAlloc.test.ts:140`.
  The fix log says "a regression to the old object churn crosses it", but that only holds for all of the old churn
  together. I re-introduced one M2 item at a time on this branch and measured (reverted afterwards):
  - `armsName`'s old `${fam}/${keyId}/${z}` memo key: **382 B/frame, passes**.
  - `kitWeapon` as a template every call: **299, passes**.
  - `keyOf` via `list.find(closure)`: **266, passes**.
  - The fixed code is very stable: 215.0–219.1 B/frame over 12 serial runs under load 5–6 (6 busy loops), plus 12 runs 3
    at a time. Each run takes ~1.5 s.
  - *Fix:* lower the budget to ~260, which catches each of the three above with ~40 B of headroom over the measured
    noise. Or keep 400 and also fail on any hit whose function isn't on a short allow-list of arithmetic helpers
    (`lerp` and similar).
- **R1-L2. M1 moved the shoes' ±π seam to straight backwards, where backpedalling is common.** `PlayerView.ts:435` →
  `SurvivorPoseView.ts:216` (shoe rotation `d * 0.5`).
  - Walking directly away from the aim puts `walkDir` at ±π after the wrap. Each time the aim crosses straight behind
    the travel direction (mouse jitter while backpedalling and shooting), the shoes jump between +90° and −90°: the toes
    flip left ↔ right in one frame.
  - This existed before the fix: the unwrapped difference flipped at the same place when facing east. The page only shows
    0 (walk) and −π/2 (strafe), so backpedalling has no reference.
  - *Fix (designer note):* fold the backwards half before rotating, e.g. `rot = 0.5 * (|d| > π/2 ? wrapAngle(d − π) : d)`,
    so a backwards step keeps the toes near the facing. Or accept it.

**NIT**

- **R1-N1. The test can leave V8 flags set.** `survivorPoseAlloc.test.ts:81-82, 138-139`.
  - The flags are restored without `try/finally`, so a throw in between leaves them set, along with a connected,
    sampling inspector session.
  - `--maglev` is not the default everywhere. On this container's Node 22.23 the default is `--no-maglev`, so the restore
    switches Maglev *on*. CI uses `.nvmrc` 26.
  - It's harmless today: Vitest 5 `forks` + isolate runs each test file in its own process, and the file has one test.
    Still worth a `finally`.
- **R1-N2. `?devlooks=N` survivors get no band and no pose context.** `GameScene.ts:967` / `devLooks.ts:68`.
  - These views are created outside `syncPlayerView`, so all of them stay on band 0 (the same as the first real view) and
    use `NO_POSE_CONTEXT` (`poseMs` 0, a frozen pose clock).
  - In the browser, 4 dev looks on the gas torch overlap: the spacing is shorter than the weapon. They interleave by
    creation order. No holes were seen.
  - Dev-only, but it is the original H1 repro tool.
- **R1-N3. The L3 pose clock lags real time after a hitch.** `GameScene.ts:2525` sums Phaser's *smoothed* delta:
  - A frame over 200 ms counts as the last sane delta.
  - Deltas are capped at 1/60 s during the 120-frame cool-down after focus / visibility changes, and while unfocused.
  - Online, the pose clock therefore falls behind real time after a hitch. All pose times are relative, so only an
    animation in flight stretches, and a reload is still cut by `weapon.reloaded`. Accept.
- **R1-N4. L6 retries allocate while there is no bake.** `SurvivorPoseTextures.ts:185` (`splice(0)`) allocates every
  frame while a retry is pending, and it retries forever if the bake never exists. In the game the bake exists after
  `ensureCharacterSheets`, so this only happens in tests.

### Exploit attempts per fix (what held)

- **H1:**
  - Bands 0–7 × 0.0002, 16 layers × 0.00001. The top of band 7 is +0.00075 and the propeller sits 0.000005 above the head
    (between head and glow). That stays clear of the ring (−0.001 in the dark, 8.5 otherwise), the heal "+" (11 /
    teammate + 0.001), the gunfire / burn FX (10.15+) and `STAND_DEPTH` 10.45. A blackout moves everything to 11.74 +
    band (between telegraph 11.73 and pickup 11.75).
  - Browser (Vite on its own port 4813, stopped by PID): `?stress=20&stressfx=gun`, 5 survivors stacked 0.35 m apart, all
    on chainsaw, then all on gas torch, zoom ×3. The live depth ranges were disjoint (bands 0–4) and both frames were
    clean, with no holes.
  - Churn: two bots removed from the world, then re-added in the other order → they took the lowest free bands (1, then
    3). Ten views → bands 0–7, then repeating as designed (`MAX_PLAYERS` = 4).
  - No page errors.
- **M1:** `wrapAngle(±π)` gives π, and the 0.01° sweep test is correct. The backwards seam is R1-L2.
- **M2:**
  - The new order writer matches the old list order in all three layouts, including down: no item, the top arms.
  - The swing guard `cyc + SWING.axe.back` bounds both families' last `t1`: machete `max(0.03, cyc + 0.03)`, axe 0.45.
  - The reload key now includes `magazine`.
  - `handAtInto` is algebraically identical to `wpt`.
  - The allocation test is deterministic (215–219) under load and takes ~1.5 s. Its budget is R1-L1.
- **L1:** the posing check reads `PlayerView.posed` when the event happens. A fallback shooter keeps offset 0.
- **L2:** the tint is reset to −1 on every status/posed change, so it isn't stale after leaving the posed path.
- **L3:** events and poses both use `poseMs`, and nothing compares it with `time.now`. The heli/crew clocks are untouched.
- **L4:**
  - The sim keeps counting `reloadTicks` while downed (`weaponTick` → `tryFire` runs the reload before the status check).
  - A reload that ends while downed sends `weapon.reloaded` → `clockReloadEnd`.
  - A swap during the resumed reload clears it in both the sim (`firing.ts:141`) and the pose (`clockSwap`).
  - A held/away player is removed from the world, so the view and its clock go with them.
- **L5:** sweeps across ±0.15 and π ± 0.15 with oscillation: the side stays put inside the 0.3 rad band, and the first
  frame uses the sign. Both positions are drawn positions.
- **L6 / L7:**
  - A retry for a player who left is skipped.
  - `requestPoseGroup` itself cancels and then re-requests the same key. The worker gets the cancel before the new job
    (one ordered port) and drops only the old task. The worker already dropped older same-key tasks.
  - A cancelled result is dropped from the head of `posesArrived` without using the landing slot.
  - No retry storm in the game (the bake always exists).
- **L8:** with the balance rates, at most 2 kicks overlap (SMG 12 Hz: 0.095 s per kick, 0.083 s between shots; the rest
  overlap at most 1). "This shot and the one before" therefore equals the page's max. The AR fall
  `min(0.1, 0.9 / 6) = 0.1` is unchanged.
- **Nit (unknown weapon):** the check runs every frame through a memoised name and a map read (no allocation).
- **Sim:** nothing under `packages/` or `apps/server` changed in the fix range. The atlas re-stamp changes only
  `sourcesHash`.
- **E8-A3 (L9 record):**
  - Merge notes, T3 events and deviations now match the diff.
  - The fix-log claim about the allocation budget is overstated (R1-L1).
  - The browser claim for H1 was reproduced.

### Tests run (touched only)

- `SurvivorPoseView`, `survivorPosePlan`, `SurvivorPoseTextures`, `survivorPoseAlloc`, `survivorPoseBake.raster`,
  `survivorParts.raster`, `noUnregisteredTextures`, `fxAtlases`, `charactersBakeWiring`, `wallSilhouetteWiring`,
  `galleryCoversAllArt`: **10 files / 473 tests passed**.
- `survivorPoseAlloc` 24 more times, measured per frame (12 under load 5–6): all passed.

### Not verified

- A real GPU: browser checks were headless Chromium / SwiftShader only.
- Online play with real remote teammates (L4 "a teammate seen online", L3 drift) and the worker cancel path in a real
  browser worker. I only read the code and ran the unit test for these.
- Node 26 (CI) flag defaults for R1-N1.
- Screen-aligned cut-outs on some *zombies* in the stress scene look like wall/ruin occlusion. I didn't investigate them;
  they aren't on survivors.

### Re-review 1 fixes (builder, 2026-12-05)

| Finding | Commit | What changed | Test / check |
| --- | --- | --- | --- |
| R1-L1 | `7a9fb10`, `ee3080f` (CI: Node 26) | Lookups made allocation-free first. The weapon's sheen and glow names are cached per view and refreshed only when the weapon picture changes; `sheenNames` alone was ~62 B/frame. Every built name (arms, downed arms, kit weapons, items, sheen and glow, texture keys) is now one flat, internalised string, because a concatenated string is flattened again on each lookup. The fixed code drops from ~217 to 151–156 B/frame. The test then has two checks: (1) no sample at all in the lookup functions; (2) at most 180 B/frame in total. | Each old M2 item put back alone, 3 runs each: `keyOf` with a `find` closure 200–202 (fails), `kitWeapon` building its template every call 231–237 (fails), `armsName`'s memo-key string 315–318 (fails). Inlined lookups are counted in their caller, so check (2) is the one that catches them. Fixed code under heavy load (6 busy loops, 9 runs 3 at a time): 150.7–154.8. The value is logged (`[pose alloc]`) so CI's Node 26 floor shows in its log. |
| R1-N1 | `7a9fb10` | Flags are set and restored in `try/finally`, and the inspector is disconnected in `finally`. The prior state is read rather than assumed: Maglev via `%IsMaglevEnabled()` (natives syntax switched on for that call; turned off again on Node 22, but on Node 26 `--no-allow-natives-syntax` no longer turns it off, so it stays on for the rest of that test file's process — harmless, as Vitest forks give each test file its own process; corrected after re-review R2-N1), concurrent recompilation from `execArgv` / `NODE_OPTIONS` (on by default). Only flags that were on before are turned back on. | Code read; on this Node 22, Maglev stays off after the test. |
| R1-L2 | `e1468fe` | Shoe turn = `0.5 · asin(sin d)`. This equals `d / 2` up to a sideways step, and past that the backwards half folds back, giving 0 straight back. I didn't use the suggested `|d| > π/2 → wrapAngle(d − π)`: it jumps ±45° → ∓45° at exactly sideways (a strafe), which is as common as a backpedal. | A stateful sweep, 6000 frames per seam, with ±3° oscillation and a 0.01° drift across ±π, ±π/2 and 0: the shoes never turn more than half the step between consecutive frames. The old `d · 0.5` fails it at ±π, and the suggested fold fails it at +90°. |

R1-L1 follow-up (`ee3080f`): CI runs Node 26 (`.nvmrc`), where V8 boxes more. On Node 26.14 here the fixed code measured 314–320 B/frame (CI's shard: 316), the `keyOf` item only 333–337, and `armsName` 478–481. So:
- A lookup loop now calls `armsName`, `keyOf`, `kitWeapon`, `kitItem` and `downArmsName` directly inside the measured window, and must show no samples. Each old item put back fails there on both Node 22 and Node 26 (2 runs each).
- The frame-loop budget is per Node major: 22 → 180, 26+ → 360. The fixed code passes on both: Node 22 153, Node 26 314–317 under load.

Nits R1-N2 (devlooks views get no band or pose context), R1-N3 (the pose clock lags after a hitch) and R1-N4 (L6 retries allocate while there is no bake) are left as they are. R1-N2 is dev-only, and those views use today's body + gun. R1-N3 is at most one smoothed frame. R1-N4 only happens before the bake exists.

## Re-review 2 (narrow, last round under the cap)

**Reviewer:** the same re-review session, 2026-12-05.
**Scope:** `7a9fb10` + `ee3080f` (R1-L1 + N1), `e1468fe` (R1-L2), and the docs commits `deb534a` + `a8be1d1` (E8-A3).
**Base:** `rereview-9-3` merged with `story-9-3` head `a8be1d1`. The story file conflicted; I took story-9-3's copy, which
already holds Re-review 1.
**Node:** each check ran on Node 22.23 (this container) and Node 26.14 (`.nvmrc`, CI; installed into the scratchpad).
**Verdict: APPROVE.** One low (test coverage only, no code defect) and one nit. Both are for the main session to check;
neither needs another re-review.

### Findings

**LOW**

- **R2-L1. The allocation test still misses two of the original M2 items.** `survivorPoseAlloc.test.ts:97` (`LOOKUPS`
  lacks `cachedSwing`), `survivorPosePlan.ts:313`. Each was put back alone and reverted afterwards:
  - **The old swing lookup** (a string key built every frame for a machete holder, before the `tShot` guard) passes on
    both Nodes: 170.9 B/frame on Node 22 (budget 180) and 307.6 on Node 26 (budget 360). Two reasons:
    - `cachedSwing` is neither in `LOOKUPS` nor in the lookup loop.
    - The frame loop holds a machete for only 50 of every 450 frames, which dilutes the cost about 9×. For one machete
      holder the real cost is ~170 B/frame.
  - **`handAtInto` given fresh `[0, 0]` arrays** passes at 158 / 316.5. This one may be benign: V8 can drop
    non-escaping arrays (escape analysis).
  - **The old reload memo key** fails (`cachedReload` is in `LOOKUPS`, ✓).
  - *Fix:* export `cachedSwing` (a test-only export is fine) and call it in `lookupLoop`, or add it to `LOOKUPS`.

**NIT**

- **R2-N1. On Node 26 (CI) natives syntax stays on after the test.** `survivorPoseAlloc.test.ts:119`.
  - `--no-allow-natives-syntax` no longer turns it off in Node 26's V8. A plain node script shows it: on → off → still
    on. Node 22 does turn it off.
  - The fix log's "natives syntax switched on only for that call" is therefore true on Node 22 only.
  - It's harmless: Vitest forks give each test file its own process. I checked with 3 files and `--maxWorkers 1`: 3
    different PIDs.
  - Maglev is restored to its real prior state on both Nodes, including when the test throws (checked).
  - *Fix:* reword the claim, or read Maglev another way. For example, Maglev defaults are fixed per Node major, so it
    could be set from the major rather than read.

### Exploit attempts (what held)

- **R1-L1, each lookup item put back alone** (lookup-loop check). All fail, on both Nodes:

  | Item put back | Node 22 | Node 26 |
  | --- | --- | --- |
  | `armsName` memo-key string | fails, 619 KB in the loop | fails |
  | `kitWeapon` template | fails, 127 KB | fails; `kitWeapon` also flagged |
  | `keyOf` `find` closure | fails, 771 KB | fails |
  | `downArmsName` template | fails, 227 KB | fails; also flagged by name |

- **Fixed code, 6 runs each under load (6 busy loops):**
  - Node 22: 150.2–154.9 B/frame (budget 180).
  - Node 26: 314.1–320.8 B/frame (budget 360; CI's shard measured 316).
  - Each run takes ~1.5 s, well under 30 s.
- **`intern()`** allocates only at load (names, and once per landed texture key).
- **Per-view weapon names** refresh only when the picture changes (saw running, torch with no can, a swap). No change in
  behaviour: the same names as before.
- **R1-N1, flags:**
  - Restored in `finally`. An injected throw before the warm-up leaves Maglev at its prior state on both Nodes (off on
    22, on on 26). The original error is reported, not masked by the `disconnect`.
  - Concurrent recompilation is restored unless `--no-concurrent-recompilation` is in `execArgv` or `NODE_OPTIONS`.
- **R1-L2, `shoeTurn = 0.5·asin(sin d)`** (`survivorPosePlan.ts:186`):
  - I reran the builder's stateful sweep independently: 6000 frames per seam, ±3° oscillation plus a 0.01° drift, at
    seams 180, −180, 90, −90 and 0. The new turn never jumps more than half the step.
  - The old `d·0.5` jumps 180° at ±180 (26 times per seam). My suggested `|d| > π/2` fold jumps 90° at ±90. The
    builder's choice is better than my suggestion: a strafe is as common as a backpedal.
  - The look:
    - 0 → 0 and the page's strafe −90° → −45° are both unchanged from the picked page (`bake.ts` uses `d·0.5`, and the
      page shows only 0 and −π/2).
    - Diagonal forward 45° → 22.5°. Diagonal back 135° → 22.5°. Straight back → 0: toes on the facing.
    - The step offsets still follow the travel direction (`st·cos d`, `st·sin d`), so the feet move backwards with the
      toes forward. That is how a survivor backpedalling while aiming should read: people step back without turning
      their feet round.
    - Designer note only: the diagonal-back angles reduce the turn (22.5° at 135°), never flip it.
  - The shoes are cosmetic: the sim is unchanged.
- **E8-A3, docs `deb534a` / `a8be1d1`:**
  - Checked against the diff and confirmed by probe:
    - flat names and texture keys (`SurvivorPoseTextures` `intern` on the landed key);
    - the per-view sheen / glow cache;
    - fixed 151–156 on Node 22 and 314–320 on Node 26;
    - each old item failing on both Nodes;
    - the per-major budgets 180 / 360;
    - the sweep failing for the old turn and for my fold.
  - Overstated: "natives syntax switched on only for that call" (R2-N1), and "the test fails on each old M2 item alone"
    (true for the lookups, not for the swing key: R2-L1).
  - The nits left as they are (R1-N2, N3, N4) are recorded with reasons.

### Tests run (touched only)

- `survivorPosePlan`, `SurvivorPoseView`, `SurvivorPoseTextures`, `survivorPoseAlloc`, `noUnregisteredTextures`,
  `fxAtlases`: **6 files / 72 tests passed** (Node 22).
- `survivorPoseAlloc`: 12 runs under load, on Node 22 and Node 26, all passed. Plus the put-back runs above.

### Not verified

- The browser. No visual check of the new shoe turn: the change is one function with a pure unit sweep, and the strafe
  and forward angles are unchanged.
- The CI log of this head. I relied on the main session's "CI green".

### Re-review 2 fixes (builder, 2026-12-05)

| Finding | Commit | What changed | Check |
| --- | --- | --- | --- |
| R2-L1 | `bcdfb4b` | `cachedSwing` and `cachedReload` are exported. The allocation test's lookup loop also calls them, and `handAtInto` with its scratch array; the hand sum goes into a `Float64Array`, because a module-level number would box on each write. `cachedSwing` is added to the lookup list. | Fixed code passes: Node 22 145–147 B/frame, Node 26 306–309. Each put back alone fails on both Node 22 and Node 26 (2 runs each): the old swing string key (~515 KB attributed to the loop in the window), and `handAtInto` returning fresh arrays (~80 KB). V8 does not drop those arrays. |
| R2-N1 | this commit | The R1-N1 row above now says natives syntax stays on after the call on Node 26 (harmless: one process per test file). The "fails on each old M2 item alone" claim now holds for the swing key and the hand arrays too (R2-L1). | — |

### Main-session check after re-review 2 (re-review cap), 2026-12-05

- R2-L1 `bcdfb4b`: diff read. It's test-only plus two `export` keywords in `survivorPosePlan.ts` (`cachedReload`, `cachedSwing`); no behaviour change. `npx vitest run apps/client/src/render/survivorPose` on 8304c61, Node 22.23: 4 files / 56 tests passed.
- R2-N1 `8304c61`: docs only, wording matches re-review 2.
- PR #69 CI `gate` green on 8304c61 (shard 1 re-run once for `voteHidesHud.test.ts` setup at 32.4 s, pre-existing; see deferred-work). Merged with a merge commit as 80dda33.
