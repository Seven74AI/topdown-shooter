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
