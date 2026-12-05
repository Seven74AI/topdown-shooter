# Story 9.10c: Teammates' loops and throws

Status: review

<!-- Created 2026-12-05 by the builder session (gds-create-story format) from docs/audio/audio-decisions.md › "Teammates'
chainsaw, flame weapons and throws" (designer "a"), Story 9.10a's file (as built) and the real client code (FxView,
GameScene, FlameCues, SawClock, placeholderSfx, recordedSfx). -->

## Story

As a player,
I want to hear my teammates' Chainsaw, flame weapons and throws from where they stand,
so that every weapon a teammate uses tells me where the fight is, not only their guns.

## Designer decision

**"a"** (2026-12-05, after the 9.10a review's N3 noted them silent): teammates' Chainsaw, Flamethrower / Gas torch loops
and grenade / molotov throws audible, positional, within 9.10a's per-teammate voice rules, as Story 9.10c.

## What already reaches the client (no protocol change)

- **Flames:** `weapon.flame_started` / `weapon.flame_stopped` of every player are global net events (burst edges,
  `combat/firing.ts:84-91`; stop is emitted the first tick the player doesn't flame: release, swap, downed, out). The
  client already tracks them per player in `FlameCues` (`render/flameCues.ts`, `host.flames.flaming(id)`), with a
  fuel-staleness guard against lost stop events and the patch's `alive`; `FlameView` draws teammates' cones from it.
- **Chainsaw:** every player's Chainsaw `melee.swung` is global; `FxView.sawCut` stamps `SawClock.swung(playerId)` for
  every player, and `SawClock.running(id, now)` (150 ms hold, `controls.fx.chainsawRevHoldMs`) already drives the running
  saw frame of teammates (`GameScene` › `view.update`).
- **Throws:** `consumable.used` (player slot + item) is global (`apps/server/src/net/eventInterest.ts`: not a local
  kind); it has no position, so the throw plays at the thrower's drawn place (as 9.10a's reloads).
- Online, others' events drain at the render tick (`NetSimHost.drainEvents`), in step with their drawn body.

So the story is client-only: `NET_PROTOCOL_VERSION` unchanged, no NR-3 log row.

## Acceptance Criteria

1. **Teammates' loops are heard:** while a teammate flames, their Flamethrower roar or Gas torch hiss (9.10's `LOOPS`
   recordings) plays from where they stand; while their Chainsaw cuts (`SawClock.running`), its rev. Positional from MY
   listener (9.10's rule: full within 2 m, silent at 24 m, pan ±0.85 at 12 m), following the teammate each frame.
2. **One loop per teammate, own slot:** at most one loop per teammate (a new weapon's loop replaces the old), in fixed
   `MAX_PLAYERS` loop slots apart from the 2-voice "mate" pool. Why its own slot: the mate pool steals by age, so a
   long-running loop would be the oldest voice and the teammate's next one-shot would cut it; and a loop taking one of
   their 2 voices would halve their reload / throw sounds. Teammates' loops never touch my loops (my Chainsaw rev and
   flame loop keep 9.10's single global loops).
3. **Stops:** when their weapon stops (flame_stopped / staleness, saw idle 150 ms), on a swap (the flame stops that tick;
   the saw's 150 ms hold ends), downed / out (status not alive), held or leaving (off the drawn world), on a hidden tab
   (at once, via `visibilitychange`; the frame loop sleeps while hidden) and with the scene (Back to lobby / shutdown).
4. **Teammates' throws:** a teammate's `consumable.used` of grenades / molotovs plays `weapon_grenade_throw` /
   `weapon_molotov_throw` (the flick, then the swoosh, part of the cue) at their drawn place, in their 2 voices of the
   mate pool (9.10a). Nothing for other consumables (medkit), nothing for held / absent teammates.
5. **Mine unchanged, never doubled:** my loops and throws keep 9.10's path; my id is skipped by the teammate loops, and my
   `consumable.used` keeps `playSfx` (never the teammate path).
6. **Recordings only:** no procedural stand-in for a teammate (they were silent before); a loop not ready yet (audio
   locked, clip loading) is retried each frame without creating any node.
7. **Performance:** no allocation per frame (fixed slots, the players walked with one bound callback, the `want` callback
   built once); nodes only at a loop's start; no automation event for tiny moves (re-aimed past a 0.01 change). Clip set
   unchanged (budget).

## Tasks / Subtasks

- [x] T1 `audio/mateLoops.ts` (new): `MateLoops` (fixed slots, `update` / `stopAll` / `dispose`, visibility stop),
  `mateLoopFor(flaming, sawRunning)`.
- [x] T2 `audio/placeholderSfx.ts`: `startTeammateLoop(loop, x, y)` (recording through a distance gain + panner on the
  SFX bus; `move` / `stop`).
- [x] T3 `scenes/GameScene.ts`: one `MateLoops` per scene (created in `create`, disposed on shutdown), updated each frame
  after my flame loop with `host.world.players`, `host.flames.flaming` and `fxView.saw.running`.
- [x] T4 `render/FxView.ts`: `consumable.used` of a teammate → `mateThrew` (sound-only lines).
- [x] T5 Tests: `audio/mateLoops.test.ts` (4), `audio/mateLoopAudio.test.ts` (1), `render/gunfireViews.test.ts` ›
  "Story 9.10c" (2: both looks).
- [x] T6 Spec (`docs/audio/audio-spec.md`), gate:fast, PR.

## Dev Notes

- The per-frame `update` runs in `GameScene.update` right after my own flame loop: the frame's events (flame edges, saw
  swings) are already handled, so the flame / saw state is this frame's.
- Status is read from the latest patch (≥ 100 ms newer than the drained events): for loops this only stops a loop up to
  one render delay early when a teammate goes down, which is right (unlike 9.10a's one-shots, review L1).
- Beyond 24 m a running loop is kept at volume 0 (one buffer source) rather than stopped and restarted at the boundary.
- Solo: bots are drawn players with their own ids, so they are heard like teammates (same as 9.10a's guns).

## Dev Agent Record

### Agent Model Used

Builder cloud session (Claude Code), 2026-12-05.

### Tests

- `apps/client/src/audio/mateLoops.test.ts`: mapping; one loop per teammate, following, weapon switch, never mine; stops
  on downed / out / held / left / hidden / stopAll and every started loop stopped exactly once; caps (MAX_PLAYERS slots,
  one per teammate) and retry without doubling.
- `apps/client/src/audio/mateLoopAudio.test.ts`: no node while locked / unloaded; each of the 3 loops loops its source,
  through distance gain + panner to the SFX bus once, at the positional volume / pan; tiny moves no automation; 24 m+
  silent; stop fades the source.
- `apps/client/src/render/gunfireViews.test.ts` › "Story 9.10c" (both looks): teammate grenade / molotov at their place
  in their voices; mine once via `playSfx`; nothing for a medkit or a held teammate.

### Runs

- `npm run gate:fast` (VITEST_MAX_WORKERS=3) on `fc567c2`: typecheck ✓, lint ✓, unit 619 files, 6003 passed / 58 skipped,
  release:check ✓ (exit 0).
- `vitest run apps/client/src/scenes apps/client/src/render apps/client/src/audio apps/client/src/debug` (the touched
  areas, incl. the slow DOM-free view tests): 184 files, 2063 tests ✓.
- Chromium, online, two tabs (real server on 2797 with `DEV_ADMIN_CHEATS=1` + Vite dev on 5797 through a script's own
  proxy, stopped by handle; looped sources logged by patching `AudioBufferSourceNode.start/stop` with clip length and
  rate), players 3 m apart, build phase. Tab B takes each weapon with the loadout cheat and holds fire 3 s: in tab A the
  Flamethrower (2.40 s clip, rate 1), the Gas torch (2.40 s, rate 1.05) and the Chainsaw (2.20 s) each start exactly one
  loop and stop it ~0.1–0.3 s after B releases; tab B's own log shows exactly one loop per weapon (its own path, no
  teammate loop for itself). Tab A flames 2.5 s: A starts 1 / stops 1 (own), B starts 1 / stops 1 (teammate). The other
  looped sources in both logs are the ambience (8 s / 12 s clips).
- **Not verified:** by ear (levels, pan, how a teammate's loop sits under mine); teammates' throws in the browser (needs
  bought grenades; unit-tested in both looks); downed / held / leave / hidden tab online (unit-tested); a 3–4 player
  room; phones.

### File List

- apps/client/src/audio/mateLoops.ts, mateLoops.test.ts, mateLoopAudio.test.ts (new)
- apps/client/src/audio/placeholderSfx.ts
- apps/client/src/scenes/GameScene.ts
- apps/client/src/render/FxView.ts, gunfireViews.test.ts
- docs/audio/audio-spec.md
- _bmad-output/implementation-artifacts/9-10c-teammate-loops-and-throws.md

### Notes for the merge

- Client-only, no protocol bump, no clip added. Nothing appended to recordedSfx `VOICE_TYPES` / `VOICE_LIMITS` / `CUES`
  or placeholderSfx `SFX_NAMES` (9.10b / 9.9 append there): new imports are separate lines at the top of
  placeholderSfx.ts, `startTeammateLoop` sits after `stopTeammateReload`.
- `FxView.ts` (shared with the art session): only the `consumable.used` case and one private helper `mateThrew`.
- `GameScene.ts`: two import lines, two fields, 2 lines in `create` (after `fxView.world`), 2 in shutdown (after
  `stopChainsawRev`), 1 in `update` (after my flame loop).
- sprint-status left to the main session.

## Senior Developer Review (AI)

**Reviewer:** fresh review cloud session, 2026-12-05. Light review (one checker: Acceptance Auditor + Edge Case Hunter) on
the merged tree (`origin/story-9-10c` 59ef048 merged with `origin/master`, local merge `50782e2`, not pushed).

**Verdict: APPROVED, with two lows** (no high or medium). Every AC holds in code, unit tests and a real two-tab browser
run. The lows are edge cases next to the AC; land them now or log them in deferred-work.

### Runs

- `npm run gate:fast` (VITEST_MAX_WORKERS=3) on `50782e2`: typecheck ✓, lint ✓, unit 628 files / 6035 passed / 58 skipped,
  release:check ✓ (exit 0).
- `vitest run apps/client/src/audio apps/client/src/render apps/client/src/scenes`: 176 files, 1991 tests ✓.
- **Chromium, online, two tabs** (own server on 2731 with `DEV_ADMIN_CHEATS=1`, Vite on 5731 through a temporary
  merged config, both stopped by PID). Tab A logged every looped `AudioBufferSourceNode` start/stop (clip length, rate)
  and every `createStereoPanner` / `createGain`. B was 3 m from A, god cheat on both tabs, loadouts by cheat:
  - P1 Flamethrower held 3 s: A starts 1 loop (2.40 s clip, rate 1) and stops it 0.1–0.3 s after release. P2 Gas
    torch: 1 loop (2.40 s, rate 1.05). P3 Chainsaw held 3 s: 1 loop (2.20 s), no flutter between swings.
  - P4 Chainsaw tapped 120 ms on / 120 ms off ×10: 6 starts / 6 stops in 3 s. Each gap over the 150 ms hold restarts
    the loop. That is the same rule as my own rev (`SawClock`), so not a defect; the designer may want to hear it.
  - P5 saw held, then a swap (Q) while still holding: the saw loop stops at 41.40, the flame loop starts at 41.52.
  - P6 B flames; A goes hidden (document.hidden + `visibilitychange` + `loop.sleep`): stopped at once, `playing=0`
    while hidden; shown again: restarted, then stopped on release.
  - P7 B buys grenades (money cheat, build phase) and throws in the wave (E): A plays the same clips as B's own throw
    (0.30 s + 0.34 s, then 0.2 s ×2) at the same relative times. The molotov purchase didn't replace the grenades, so the
    molotov throw is unit-tested only.
  - P8 B's tab closes while flaming: A's loop stops 0.2 s later. That stop comes from the fuel-staleness guard; B's
    body stays drawn 3 s (B16) and then leaves the world. P9 A goes Back to lobby (`scene.start("Boot")`) while B flames:
    the teammate loop stops with the scene (along with the ambience).
- **Not verified:** anything by ear (I can't hear: no check of levels, pan or how a teammate's loop sits under mine);
  the molotov throw in a browser; 3–4 player rooms; seat takeover (8.1) and host migration (8.3) in a browser (reasoned
  from code: slots are keyed by player id and the wanted loop is recomputed from that id's state every frame);
  the extraction cinematic, Results and Behemoth arrival in a browser (code: no early return before
  `GameScene.ts:2542`; flames covered by the staleness guard, below); a lossy line (`?lag&jitter&loss`): an
  interpolation underrun could drain saw swings in a burst and restart the loop; phones / Safari.

### Findings

- **L1 (low) — a woken tab replays a teammate's old throws (and can blip their saw).** `NetSimHost.drainEvents` drops
  only stale `weapon.fired` from a drained backlog (`apps/client/src/sim/NetSimHost.ts:719-728`). `consumable.used` and
  `melee.swung` pass with no age check, and `FxView`'s `consumable.used` case has none either
  (`apps/client/src/render/FxView.ts:278-285`). Compare the molotov smash, which checks `STALE_SOUND_S` (`FxView.ts:288`).
  Scenario: a teammate throws a grenade while my tab is hidden for 20 s; when I come back, their throw (flick + swoosh)
  plays at their current place, up to 2 per teammate (their voices). A stale Chainsaw `melee.swung` in the same backlog
  restamps `SawClock` and gives a ≤150 ms rev blip. Minimal fix: give `consumable.used` an `ageS` in the drain (as for
  `explosion.happened` / `boss.*`) and skip `mateThrew` when `ageS > STALE_SOUND_S`; for the saw, don't stamp
  `saw.swung` for another player's stale swing (or accept the blip). Code reading; not reproduced in a browser.
- **L2 (low) — a teammate's flame loop keeps playing while MY link is down.** The only fallback for a lost
  `flame_stopped` is `FlameCues`' fuel staleness, which counts state patches (`NetSimHost.ts:188-191, 1216`). With my
  link down (reconnect window) no patches arrive, so `flaming(id)` stays on. `MateLoops.update` keeps that teammate's
  roar running at their last drawn place until the link returns or the scene restarts (`GameScene.ts:2542`). Scenario:
  B flames, then my Wi-Fi drops for 10 s: their roar plays the whole time. The saw is safe (time-based hold). Minimal
  fix: pass `document.hidden === true || (host.online && linkStore.get().status !== "ok")` as `hidden` at
  `GameScene.ts:2542` (one line; the cone in `FlameView` has the same, older, behaviour). Code reading only.
- **N1 (nit, doc) — the "What already reaches the client" claim that stop "is emitted the first tick the player doesn't
  flame" is incomplete.** No `weapon.flame_stopped` comes during the vote and the extraction: those phases don't run
  the combat system (`packages/shared/src/core/world.ts:302-322`). None comes either while a player is
  `weaponsPaused` / spawn-protected (`combat/firing.ts:416`), and `holdPlayer` clears `flaming` silently
  (`player/hold.ts:46`). Online the staleness guard covers all of these within 3 patches (P8 above). Solo has no patch
  fallback, but solo has no teammates except the `?stress` bots. Suggest one line in the story / spec.
- **N2 (nit) — node hygiene.** `startTeammateLoop`'s `dist` gain and `panner` (and `startRecordedLoop`'s own gain) are
  never disconnected after `stop()` (`apps/client/src/audio/placeholderSfx.ts` › `startTeammateLoop`). Chromium
  collects the finished graph, and 9.10's own loops do the same. But saw taps restart a teammate's loop often (P4: 6
  sets in 3 s), and WebKit (the iOS app, Epic 13) is the least forgiving. Optional: disconnect `dist` / `panner` on the
  source's `onended` (needs `startRecordedLoop` to expose its source), or leave it until Epic 13's audio pass.
- **N3 (info, dev only) — slot stickiness with more than `MAX_PLAYERS` drawn players.** A slot stays claimed by its id
  while that player is drawn, even after their loop stops (`audio/mateLoops.ts` › `visit`, the `want === ""` branch keeps
  `s.id`). Under `?stress` with 5+ bots, only the first 4 bots that ever looped are heard. Online this can't happen
  (≤3 teammates + 1 stale slot ≤ 4). No change needed.

### Focus checks (from the review brief)

1. **Loops never leak:** stops on weapon stop (P1–P3), swap (P5), downed / out (`visit` status check; unit test),
   held / leave (slot unseen → silenced, `mateLoops.ts` `update`; P8), hidden tab (P6; `onVisibility` + `hidden`),
   Back to lobby / restart / shutdown (`GameScene.ts:944-945` dispose-before-new, `1131-1132` on SHUTDOWN; P9). Vote,
   extraction and Results: no flame_stopped there (N1), and the staleness guard stops the loop online. Behemoth: no
   path skips `update`. Leak sequences I found: L2 (link down) only.
2. **Slots by player id:** player ids are seat ids (`p0`, `p1`, …), so a late joiner can reuse a leaver's id. The
   wanted loop is recomputed from that id's current state every frame. A leaver who stopped by hold has
   `FlameCues.stale ≥ 3`, which resets only when fuel falls, and their saw stamp is old. So a reused id never inherits
   the leaver's loop. A different id never takes a slot still named for someone else (`slotOf("")` only).
3. **Latency:** stop 0.1–0.3 s after release (render delay + 80 ms fade); the saw holds 150 ms + one frame, no flutter
   at 10 Hz swings (P3).
4. **Follow / no allocation:** `players.forEach(this.visit)` with bound fields, `mateLoopOf` built once; `move` re-aims
   only past 0.01 (`MATE_LOOP_STEP`). Listener: `setListener` follows the camera while spectating or during a shot
   (`GameScene.ts:2625-2626`), set after `mateLoops.update` (one frame late, same as the frame's other cues).
5. **Mine never doubled:** `visit` skips `localId` first; my flame / saw keep `startFlameLoop` / `revUpdate`.
6. **Throws:** `mateThrew` → `playTeammateSfxAt` (the mate pool, 2 voices); mine stays `playSfx` (P7).
7. **Retry without node storm:** `startTeammateLoop` returns before creating any node unless the context is running
   and the clip is loaded; `startRecordedLoop` can then only fail on a missing clip, and the nodes are disconnected on
   that path.
8. **Minimal shared-file changes:** confirmed (E8-A3 below).

### E8-A3 (claims checked against the diff)

| Claim | Evidence |
| --- | --- |
| FxView: only the `consumable.used` case + private `mateThrew` | diff: `FxView.ts` +181-185 (helper), 278-285 (case); nothing else |
| GameScene: 2 imports, 2 fields, 2 lines in create, 2 in shutdown, 1 in update | diff: `GameScene.ts` 93-94, 433-434, 944-945, 1131-1132, 2542 |
| Nothing appended to `VOICE_TYPES` / `VOICE_LIMITS` / `CUES` / `SFX_NAMES` | `recordedSfx.ts` not in the diff; `placeholderSfx.ts` hunks: 3 import lines + `startTeammateLoop` only |
| No protocol bump, no clip added, client only | diff stat: no `packages/`, `apps/server/` or asset files |
| `consumable.used` is global | `apps/server/src/net/eventInterest.ts:18-40` (players' events stay global); P7 heard it in tab A |
| Stop "the first tick the player doesn't flame" | partly: `firing.ts:84-91` yes; not in vote / extract / paused (N1) |
| "Retried each frame without creating any node" | `placeholderSfx.ts` › `startTeammateLoop` guard before `createStereoPanner`; `mateLoopAudio.test.ts` |
| "No automation event for tiny moves" | `move()`: `MATE_LOOP_STEP` checks for gain and pan |
| "Beyond 24 m kept at volume 0" | `positionalGain` → 0 past `POS_SILENT_M` (`recordedSfx.ts:47-52`); `move` keeps the handle |
| "Hidden tab stops at once" | `MateLoops.onVisibility`; P6 |
| "Held / leaving stops" | `update`'s unseen-slot pass; P8 |
| "My id skipped" | `visit` first line; `mateLoops.test.ts` "never mine" |
| Builder's browser numbers (2.40 s r1 / 2.40 s r1.05 / 2.20 s, one loop each) | reproduced exactly in P1–P3 |

### Re-review 1 (narrow, fix commits only)

**Reviewer:** the same review session, 2026-12-05, on head `b6f8ad5` (CI green). Scope: `fdb77f4` (L1), `0a61096` (L2),
`1037069` (N2), `9479476` (N1 docs). No fresh full gate.

**Verdict: CLEAN.** All four fixes hold; I found no new issue. One older behaviour is noted below (info, not a finding).

**Runs:** `vitest run apps/client/src/audio apps/client/src/render/gunfireViews.test.ts apps/client/src/render/meleeFx*
apps/client/src/sim packages/shared/src/net`: 57 files, 371 tests ✓. Client `tsc --noEmit` ✓. Chromium two tabs online
(own ports 2731 / 5731, `DEV_ADMIN_CHEATS=1`, stopped by PID), tab A logging every audio source:
- R1 B Chainsaw held 3 s: one teammate loop (2.20 s clip). Fresh swings still stamp the saw.
- R2 B flames; A goes offline (`context.setOffline`) 1.5 s in: A's teammate loop stops within 0.5 s and stays off
  (`playing=0` every 0.5 s for 4 s). Back online: the loop starts again once, with no restart storm. Then the
  reconnect restarted A's Game scene (all loops, ambience included, stopped and restarted). After that, B's ongoing
  flame wasn't heard until B pressed again (see info below).
- R3 B throws a grenade with A awake: A plays the throw (0.30 s + 0.34 s, then 0.2 s ×2), as before. With A hidden
  (sleep), B throws (B's own log shows the throw), A wakes 4 s later: no throw clip in A's log after wake.

**Exploit attempts (E8-A3: each with a citation or a probe):**
- *`ageS` on the wire or in a server compare:* `encodeNetEvent` writes explicit tuples (`netEvents.ts:192-196`
  melee.swung, `:317-318` consumable.used), so `ageS` is never encoded. The decoder builds fresh objects without it
  (`:442`, `:577`). Only `NetSimHost.drainEvents` sets it (`NetSimHost.ts:778-780`), on the client, after the decode.
  The server and solo / replays (4.4: `LocalSimHost` runs the sim, no drain) never see it. Same pattern as the existing
  `ageS` kinds (`loot.*`, `boss.*`, `explosion.happened`).
- *My own Chainsaw / melee:* my server `melee.swung` echo is dropped on arrival (`NetSimHost.ts:1250`). My local swings
  are the reused `localSwung` objects pushed to `immediate` (`:950-959`), before the aged range (`from`), so they never
  carry `ageS`. Only `sawCut`'s stamp is gated; `this.melee.swung` / `mateSwung` and the wedge / sparks visuals run as
  before. A live teammate swing is aged ≤ one frame (render-tick drain), far under `STALE_SOUND_S` = 1 s
  (`FxView.ts:63`); the probe's saw (R1) and the unit test confirm it.
- *SawClock visuals:* a stale swing no longer marks their saw as running, so a woken tab no longer shows a 150 ms running
  frame for a saw that stopped long ago. That is correct.
- *L2 mute:* `mateLoopsMuted(hidden, online, status)` (`mateLoops.ts`) uses `this.isOnline` (mode "online") and
  `linkStore` (`net/linkMonitor.ts`, the same store as Story 8.1's input gate). Solo: `online=false`, never muted (unit
  test + code). `reconnecting → ok` unmutes the next frame: each slot starts one loop (R2). A status stuck off "ok" would
  also block my input (8.1), so it's no new way to get stuck.
- *N2 disconnect:* each `startRecordedLoop` builds its own `g` (and `panner` only for car alarms). `onended`
  disconnects only that instance, so a stop → start within the fade tail (my rev, my flame, a teammate's saw taps)
  builds a fresh graph and nothing shared (`master`, `dist` of another loop) is cut. Each caller drops its handle right
  after `stop` (`stopChainsawRev`, `stopFlameLoop`, the car alarm, `MateLoops.silence`), so no handle is stopped twice.
  `disconnect()` with no argument never throws on a node with no outputs. The highpass `head` is left connected only
  from the source, which is isolated once `g` is disconnected.
- *Doc (N1):* `9479476` adds the vote / extraction / pause cases; it matches `world.ts:302-322` and `firing.ts:416`.

**Info (older behaviour, not from this story's fixes):** after a scene restart mid-flame (a reconnect into a new Game
scene, or a late join), a teammate who is already flaming isn't heard and their cone isn't drawn until their next
`flame_started`. The new `FlameCues` starts empty, and the patch fallback can only turn flames off. That's at most one
burst; no change needed for 9.10c.

**Not verified:** anything by ear (I can't hear); a WebKit browser for the N2 node release; a lossy line.
