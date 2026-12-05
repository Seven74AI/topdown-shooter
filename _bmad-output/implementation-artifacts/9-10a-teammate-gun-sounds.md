# Story 9.10a: Teammates' gun sounds

Status: done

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

## Senior Developer Review (AI)

Reviewer: fresh review session, 2026-12-05. Light review (one checker: Acceptance Auditor + Edge Case Hunter) of PR #75
head `5b24950`, on the tree merged with `origin/master` (`713255d`), not pushed.

**Verdict: APPROVE.** No high or medium findings. One low (optional), three notes for the designer.

### Runs

- `npm run gate:fast` (VITEST_MAX_WORKERS=3) on the merged tree: exit 0; unit 615 files, 5976 passed / 58 skipped;
  typecheck, lint, release:check ✓.
- `vitest run apps/client/src/audio render/gunfireViews render/meleeSound`: 11 files, 69 tests ✓.
- Real Chromium, online, two tabs (own server on 2795 + Vite on 5795 via a temporary merged config, stopped by PID,
  config deleted), started sources counted by patching `AudioBufferSourceNode.start`, both pistols, ~3 m apart, build
  phase: idle 3 s → 0 / 0. B fires 3 s (9 shots) → A 9, B 9. A fires 3 s → A 9 (no double), B 9. B fires 5.2 s (3 shots,
  auto-reload, 11 shots) → A 15 = 14 one-second fire clips + one 1.4 s clip (the pistol reload) in the same order as B's
  own 15: a teammate's reload is heard.

### Findings

- **L1 (low, optional):** `FxView.audibleMate` (`apps/client/src/render/FxView.ts:160-164`) reads the mirror's status and
  presence, which follow the **latest patch** (`NetSimHost.applyPlayer` `p.status = s.status`, `NetSimHost.ts:1081`; held
  removal `NetSimHost.ts:312-320`), while a teammate's events drain at the **render tick**, ≥ 100 ms behind
  (`RENDER_DELAY_MIN_MS`, `drainEvents` `NetSimHost.ts:718`). Scenario: a teammate fires, swings or starts a reload in the
  last ~100–200 ms before going downed / out / held: the flash draws, the sound is skipped. The status gate is redundant
  for these events: the sim emits fire / swing only from an alive player (`combat/firing.ts:163`). Minimal fix: drop the
  `status === "alive"` test and keep "not me, on the drawn world" (or accept: the loss is one or two shots at the moment
  a teammate goes down). Not a regression (teammates were silent before).
- **N1 (note, acceptable):** a teammate's reload that is playing when they go downed / out / held plays out (≤ 3 s; the
  longest reloads: flame weapons). Same as my own reload since 9.10 re-review RR1-2 (the sim doesn't cancel a reload on
  downed: `firing.ts:155` counts reload ticks before the status test at `:163`). Acceptable; matches the Completion Note.
- **N2 (note):** a teammate's reload is placed where they stood when it started (`FxView.ts:236-238`) and doesn't follow
  them while they move for its 1–3 s. Fire and swing use the event's muzzle / swing point (server muzzle at `p + dir ×
  (radius + MUZZLE_OFFSET_M)`, `firing.ts:206-212`), which is ≤ ~0.6 m from the drawn body that drains in the same frame:
  consistent for 9.10's 2 m / 24 m curve.
- **N3 (note for the designer):** a teammate's Chainsaw and flame weapons make no sound at all (their loops stay mine
  only; documented in Dev Notes as out of scope), and their throws are silent. Worth a line to the designer, since S3 a
  says "teammates' guns audible".

### Checklist (the brief's points)

1. **No double sound for my shots.** Player ids are slot ids `p0`–`p3` (`netEvents.ts:130-142`), so reconnect / seat
   takeover (8.1) keeps the id; `NetSimHost.localPlayerId = session.playerId` (`:343`) and `FxView` takes it in
   `GameScene.create` (`GameScene.ts:808, 922`), so a new session is a new scene. My server `weapon.fired` /
   `melee.swung` are dropped on arrival once predicted (`NetSimHost.ts:1244-1252`); the unpredicted safety-net shot keeps
   my id → `playSfx` (mine), never `mateFired` (`FxView.ts:205-206`). My reload / swap events go to `arrival` with my id
   (`:1257-1260`). Host migration (8.3) changes no player id. A waiting late joiner (8.2) or a spectator keeps my id (no
   events of mine). Browser: A fires 9 → A 9.
2. **Caps.** `mate` limit 2 per key (player id) via `PER_CUE_TYPES`, pool `2 × (MAX_PLAYERS − 1) = 6`
   (`recordedSfx.ts:84-91`); a teammate's newest steals their oldest by `start` (`:138-140`), never another key; a 5th
   key with a full pool is skipped (test). Own types (`gun` 6, `melee` 2, `reload` 1, `throw` 2) and every other pool are
   untouched (`playCue` uses `q.type` for mine, `"mate"` only for teammates, `:599`). `stopVoices("reload")` (my swap)
   doesn't touch `mate`; `stopMateReload(id)` touches only that key's `reload_*` cue (`:172-177`). Tests cover both.
3. **Downed / out / held / disconnected.** `audibleMate` needs the player on the mirror (held and waiting players are
   removed, `NetSimHost.ts:312-320`) with status `alive`; a disconnected player is held (8.1). Unit-tested for downed,
   out and absent; see L1 and N1.
4. **Positional.** `playTeammateSfxAt` uses `positionalGain` / `positionalPan` (9.10's listener: survivor, else camera)
   and skips at gain 0 (24 m) (`placeholderSfx.ts:837-843`); the volume is the gain × cue gain and the pan reaches a
   StereoPanner (test). Muzzle vs drawn: N2.
5. **Reload per round / swap / melee.** Rounds = the weapon's magazine, the same as my reload (`FxView.ts:229-238`), and
   `reload_shotgun` / `reload_grenade_launcher` play `perRound` (test: 6 shotgun sources). Swap: `stopTeammateReload(id)`
   per player (test "review L1" updated). Melee: the server emits `melee.swung` before the hits (`combat/melee.ts:56`, then
   `damage.ts:102-104`), all player events are global and in emit order (`eventInterest.ts` doc), and they share the
   server tick, so `MateMeleeSounds.hitBy(sourceId, weapon)` marks only that teammate's waiting swing of that weapon
   (`meleeSound.ts:88-90`); my hits never match a teammate slot and the reverse (my gate checks `localId`). A second
   swing in one frame flushes the first.
6. **Allocation.** Per shot: only the cue's audio nodes; `RELOAD_CUES` built once (`recordedSfx.ts:538-542`),
   `MateMeleeSounds` fixed arrays (`meleeSound.ts:58-64`), the `play` closure built once in the field initializer.
   `voiceStats` now also counts teammates' voices; its only other user (`busRouting.test.ts:162`) plays mine only.
7. **FxView minimal.** Sound-only lines: `else this.mateFired(e)` / `else this.mateSwung(e)` after the unchanged
   visuals in `handle` and `handlePhoto`, `mateMelee.hitBy` next to `melee.hitBy`, the reload `else` branch, the swap
   `else`, one field, two private helpers, one `flush` in `update`. No visual call changed.

### E8-A3 (claims checked)

| Claim | Evidence |
| --- | --- |
| Needed events are global | `eventInterest.ts:18-42`: only turret / mine / trap / spit / acid / bloater / boss.hit / crawler-drop are local |
| Others' events drain at the render tick | `NetSimHost.ts:718` (`queue.drain(renderTickNow)`), not mine (`arrival` `:1257`) |
| My server shots / swings dropped once predicted | `NetSimHost.ts:1244-1252`; safety net keeps my slot id |
| Held players removed from the drawn world | `NetSimHost.ts:312-320` |
| Downed / out can't fire | `combat/firing.ts:163` |
| Swing and its hits same tick, swing first | `combat/melee.ts:56` before the damage loop |
| 2 per teammate, pool 6, newest cuts oldest | `recordedSfx.ts:84-91, 138-146`; test "at most 2 voices per teammate" |
| Own pools untouched, swap isolation | `recordedSfx.ts:599, 172-177`; test "my own weapon keeps priority" |
| Reload per round | test: 6 × `w_shotgun_reload` |
| No "ready" click / no fallback for teammates | `FxView.ts:242` (mine only); `playTeammateSfxAt` has no procedural path |
| Both looks covered | `gunfireViews.test.ts` loops `["fx_gunfire"]` and `[]` |
| No protocol change | no file under `packages/shared/src/net` in the diff |
| Two-tab check (builder's numbers) | reproduced: 9 / 9 per 3 s, no double; reload heard |

### Not verified

- By ear: I can't hear (levels, pan, how 2 voices sound for a teammate's AR / SMG where each shot cuts the previous tail).
- A held / downed / out teammate online, spectating, a 3–4 player room under heavy fire (unit-tested only), phones.

### Review fix (builder, 2026-12-05)

- **L1 fixed:** `FxView.audibleMate` no longer checks the teammate's status (the latest patch is ≥ 100 ms newer than the
  event drained at the render tick, so their last shots before going down / out lost their sound); it keeps "not me + on
  the drawn world" (held players are off it). The sim only lets alive players fire (`combat/firing.ts:163`). Test:
  `gunfireViews.test.ts` › "review L1: a shot fired just before the teammate went down still sounds" (fails with the old
  check); the held / absent test is kept. AC 5 now reads: nothing for held / disconnected teammates (downed / out can't fire).

### Main session close-out (2026-12-05)

- Designer S3 a. No protocol change (teammates' weapon events were already global).
- Review: APPROVE (L1 optional, N1–N3 noted). L1 (drop the status gate so a teammate's last shots before going down still sound) taken and checked by the main session (diff ebd901c read, test added, PR CI green on 4464472). N3 (teammates' chainsaw / flame / throws silent) put to the designer.
- Merged PR #75 with a merge commit.
