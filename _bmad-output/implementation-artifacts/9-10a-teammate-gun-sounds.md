# Story 9.10a: Teammates' gun sounds

Status: review

<!-- Created 2026-12-05 by the builder session (gds-create-story format) from docs/audio/audio-decisions.md › "9.10 review
calls" (designer S3 a), Story 9.10's file (as built) and the real client code (FxView, NetSimHost, recordedSfx,
eventInterest). -->

## Story

As a player,
I want to hear my teammates' guns from where they stand,
so that I know where the fight is without looking.

## Designer decision

**S3 a** (2026-12-05, "ok" to the 9.10 review recommendations): "teammates' guns audible, at most 2 voices per teammate,
from where they stand", as a small follow-up story after 9.10.

## What already reaches the client (no protocol change)

- `weapon.fired`, `weapon.reload_started` / `weapon.reloaded`, `weapon.swap_started` / `weapon.swapped` and `melee.swung`
  of every player are **global** net events (`apps/server/src/net/eventInterest.ts`: only turret shots, mines, traps,
  spits, bloater FX, boss hits and crawler drops are filtered by view). A teammate's melee `zombie.hit` is global too.
- Online, others' events are drained at the render tick (`NetSimHost.drainEvents`), in step with their drawn body; a
  teammate's swing and its `zombie.hit` come from the same server tick, so they drain in the same frame.
- `FxView` already draws teammates' muzzle flashes, swings and Chainsaw sparks from these events; only the sounds were
  limited to `playerId === localPlayerId` (Story 9.10).
- My own server `weapon.fired` / `melee.swung` are dropped on arrival once predicted (`NetSimHost.receiveEvents`; tested
  in `NetSimHost.test.ts` "drops my own server weapon.fired once predicted"); the unpredicted safety-net shot keeps my
  `playerId`, so it plays as mine. My shots can't come back as a teammate's.
- Held players (Story 8.1: dropped / quiet) are removed from the drawn world (`NetSimHost`: `heldUntilTick > 0 ||
  waiting`), so they have no position and no sound.

So the story is client-only: `NET_PROTOCOL_VERSION` unchanged, no NR-3 log row.

## Acceptance Criteria

1. **Teammates' guns are heard** (S3 a): another player's `weapon.fired` plays that weapon's 9.10 fire cue, at the shot's
   muzzle point (the event's x / y), with 9.10's positional rule from my listener (full within 2 m, silent at 24 m, pan /
   12 m, ±0.85; the listener is my survivor while alive / downed, else the camera: spectating, aboard, the shot).
2. **Reload and melee (cheap, same data):** a teammate's `weapon.reload_started` plays that weapon's recorded reload over
   the event's `reloadS` (Shotgun / Grenade Launcher once per round) at their drawn position; their swap cuts it. A
   teammate's Machete / Fire Axe swing plays the hit alone when their `zombie.hit` comes in the same frame, else the swing
   (9.10's rule). No "ready" click and no procedural fallback for teammates (they were silent before).
3. **At most 2 voices per teammate:** all of a teammate's weapon sounds share 2 voices; a new one cuts that teammate's
   oldest. All teammates together hold at most 2 × (MAX_PLAYERS − 1) = 6 voices.
4. **My own weapon keeps priority:** teammates' sounds use their own pool, so they never take a voice of my gun (6),
   melee (2), reload (1) or throws (2), and my swap's reload cut never stops a teammate's reload (or the reverse). The
   other global limits (zombies, blasts, Behemoth, events) are unchanged.
5. **Nothing for players who are out, downed, disconnected or held:** only a teammate on the drawn world with status
   `alive` is heard (downed and out players can't fire: `combat/firing.ts`).
6. **No double sound for my own shots** online or offline: my events keep 9.10's path, never the teammate one.
7. **Performance:** no allocation per shot beyond the audio nodes (the per-teammate melee slots are fixed arrays, the
   reload cue names are built once); the clip set is unchanged (budget).

## Tasks / Subtasks

- [x] T1 `audio/recordedSfx.ts`: a `mate` voice type (2 per teammate, keyed by player id, pool of 6, a teammate's newest
  cuts their oldest), `playRecordedMate`, `stopMateReload`, `reloadCueFor` (built once), `activeVoices` (tests).
- [x] T2 `audio/placeholderSfx.ts`: `playTeammateSfxAt` (positional, recordings only, nothing beyond 24 m),
  `playTeammateReload`, `stopTeammateReload`.
- [x] T3 `render/meleeSound.ts`: `MateMeleeSounds` (one waiting swing per teammate, fixed slots).
- [x] T4 `render/FxView.ts`: teammates' fire / swing / reload / swap sounds in both looks (today's and the photoreal
  `handlePhoto`), gated by `audibleMate` (alive, on the drawn world, not me).
- [x] T5 Tests: `recordedSfx.test.ts` (per-teammate limit, own-weapon priority + global cap, reload stop isolation,
  positional volume / pan reach the nodes, reload per round); `gunfireViews.test.ts` (both looks: a teammate's shot /
  reload / machete hit / axe swing play as theirs at their place, my shot stays mine; nothing for downed / out / held).
- [x] T6 Spec (`docs/audio/audio-spec.md`), gate:fast, PR.

## Dev Notes

- Positional volume for a teammate comes from `positionalGain` / `positionalPan` (9.10's listener, set once per frame
  after the camera, `GameScene` + `render/listenerEar.ts`), so spectating hears from the camera.
- The mate pool steals by age, not by distance: all the voices of one key are one teammate at one place.
- Flame loops and the Chainsaw rev stay mine only (one loop each, global); a teammate's Chainsaw swing has no swing sound
  (as mine), their flamethrower is silent. Throws (`consumable.used`) are not played for teammates (out of scope).

## Dev Agent Record

### Agent Model Used

Builder cloud session (Claude Code), 2026-12-05.

### Completion Notes List

- No protocol change: every needed event is already global and drained at the render tick (see above).
- A teammate's reload that was playing when they got held plays out (≤ 3 s); the sim restarts it later. Not stopped.

### Tests

- `apps/client/src/audio/recordedSfx.test.ts` › "Story 9.10a" (3 tests).
- `apps/client/src/render/gunfireViews.test.ts` › "Story 9.10a" (3 tests); "review L1" updated: a teammate's swap now
  calls `stopTeammateReload` (theirs), still never my `stopWeaponReload`.

### Runs

- `npm run gate:fast` (VITEST_MAX_WORKERS=3): typecheck ✓, lint ✓, unit 5976 passed / 58 skipped, release:check ✓ (exit 0).
- `vitest run apps/client/src/audio render/gunfireViews render/meleeSound`: 11 files, 69 tests ✓.
- Chromium, online, two tabs (real server on 2794 + Vite on 5794, own ports, stopped by PID; started sources counted by
  patching `AudioBufferSourceNode.start`): both pistols, 3 m apart. Idle 3 s: 0 sources in tab A. Tab B fires 3 s (9
  shots): tab A starts 8 one-second clips (`w_pistol_fire`; the 9th shot was still behind the render tick when counting
  stopped), tab B its own 9. Tab A fires 3 s (9 shots): tab A starts exactly 9 (no double), tab B 9.
- **Not verified:** by ear (levels, pan); a held / out teammate online (unit-tested only); a 3–4 player room under heavy
  fire (the 6-voice cap is unit-tested); phones.

### File List

- apps/client/src/audio/recordedSfx.ts, recordedSfx.test.ts
- apps/client/src/audio/placeholderSfx.ts
- apps/client/src/render/meleeSound.ts
- apps/client/src/render/FxView.ts
- apps/client/src/render/gunfireViews.test.ts
- docs/audio/audio-spec.md
- _bmad-output/implementation-artifacts/9-10a-teammate-gun-sounds.md

### Notes for the merge

- Client-only, no protocol bump. Shared files with the art session: `FxView.ts` (sound lines in `handle` /
  `handlePhoto`, two helpers, one field, `update`'s flush).
- `voiceStats` now also counts teammate voices (played / stolen / skipped).
- sprint-status left to the main session (9-10a stays `backlog` there until it sets it).
