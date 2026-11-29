# Story 9.8a: Game sound pauses on lock and comes back after a call

Status: done

Small fix ahead of Story 9.8. It started as "game sound plays with the iPhone silent switch on" (designer 2026-11-29: "Fix
the silent switch now, before game night"). The scope changed after the first review (designer 2026-11-29: "we shouldn't
say we are a media app. No sound when in silent mode is normal on iPhone.").

**Dropped scope:** no `navigator.audioSession`, and no silent helper `<audio>` element. `audio/iosAudioSession.ts` and its
tests were deleted. With the switch on, an iPhone stays silent, as it does for other games. So the review's M1, M2 and N2
are moot, and N1 went with the deps object.

## Story

As a player on a phone,
I want game sound to stop when I lock the phone or switch apps, and to come back after a call or Siri,
so that the game never plays in my pocket and never stays silent after an interruption.

## Acceptance Criteria

1. Tab hidden (lock screen, app switch) or `pagehide` → the shared AudioContext is suspended, and with it the effects, the
   ambience and the boss loop (review L1). This happens only when it is running.
2. Tab visible again → the context resumes from "suspended" or iOS's "interrupted" (a call, Siri). Never when closed, and
   never while hidden.
3. Every user gesture (`unlockAudio()`, HudScene pointer down/up) resumes a context that isn't running. Only then does
   it also play a 1-sample silent buffer (the classic WebKit unlock). A tap on a running context allocates nothing.
4. The listeners are added once, when the context is created. Every API is guarded (NR-2: a missing
   `window.addEventListener` is a no-op).
5. Volumes, buses, sounds and the silent-switch behaviour are unchanged.
6. Unit tests with a fake context and document cover:
   - resume from suspended or interrupted; nothing from running or closed;
   - the 1-sample buffer only while not running;
   - hidden → suspend once; visible → resume;
   - pagehide → suspend; closed → nothing.

## Tasks / Subtasks

- [x] `unlockAudio()`: resume plus a 1-sample buffer while not running (`apps/client/src/audio/placeholderSfx.ts`)
- [x] `context()`: one `visibilitychange` listener and one `pagehide` listener (suspend while hidden, resume on return)
- [x] `placeholderSfx.test.ts`: the cases in AC 6
- [x] Removed the silent-switch helper (scope change)
- [x] gate:fast; Chromium check

## Dev Notes

- Files: `apps/client/src/audio/placeholderSfx.ts` and `placeholderSfx.test.ts`. HudScene is unchanged (it already
  calls `unlockAudio()` on down and up). The ambience ducks its own bus on hidden (`ambience.ts`), which stays as is.
- Not verified on a real iPhone (no WebKit here): lock mid-game → silence; take a call or invoke Siri, come back →
  sound returns.

## Dev Agent Record

### File List

- apps/client/src/audio/placeholderSfx.ts
- apps/client/src/audio/placeholderSfx.test.ts
- _bmad-output/implementation-artifacts/sprint-status.yaml
- _bmad-output/implementation-artifacts/9-8a-ios-silent-switch.md

### Completion Notes

- First build (1263984): the silent-switch helper. Review fixes 4422363 (M1), ccf9599 (L1) and 726ffa3 (N1/N2) were
  then superseded by the scope change. The kept code is L1 plus the unlock buffer and the resume on return.
- See "Scope change" below for the gate and browser results.

## Senior Developer Review (AI)

Reviewer: fresh agent, light `gds-code-review` (Acceptance Auditor + Edge Case Hunter), 2026-11-29, on `story-9-8a`
(head 1263984) merged with `origin/master` (already contained: no merge commit needed).

**Verdict: changes requested** (1 medium bug, 1 medium designer decision; the rest low/nits).

### Findings

- **M1 (medium, bug): the blob fallback fires on any `play()` rejection and can start the element while the tab is
  hidden.** `apps/client/src/audio/iosAudioSession.ts:70-77`. The catch swaps to the blob URL and plays for *every*
  rejection, not only "data: not supported". Per the HTML spec, `pause()` rejects a pending `play()` with
  `AbortError`. So a tap (or a return to the tab) followed by a lock or app switch before the play resolves runs
  `onVisibility` → `pause()` → `AbortError` → the catch sets `src = blob` and plays **while hidden**. The element then keeps the
  media session (and interrupts other apps' audio) in the background until the next visible→hidden cycle. A
  `NotAllowedError` from the non-gesture `play()` in `onVisibility` also swaps the source for good.
  Probe (temporary vitest, removed): fake element whose `pause()` rejects the pending play with AbortError; after
  `setHidden(true)` → `{ hidden: true, src: "blob:y", paused: false, plays: 2 }`.
  Minimal fix: `p.catch((e) => { if (e?.name !== "NotSupportedError" || deps?.doc?.hidden) return; … })`, plus a test
  for "AbortError while hidden: stays paused, src unchanged".
- **M2 (medium, designer decision): on iPhone the first tap now stops the player's own music/podcast.** The "playback"
  session and a playing `<audio>` take iOS's non-mixable playback category, so Spotify and other audio apps pause on the
  first tap. This happens even with Effects volume at 0 (AC5 is met: the game is silent, but the other app stops too).
  This is the cost of the silent-switch fix, but the designer should know. Safest minimal option: skip
  `primeIosAudioSession()` while `sfxVolume === 0`. When the volume is set to 0 later, pause the element and set
  `audioSession.type = "ambient"`, so "Effects 0" means "keep my music".
- **L1 (low, not verifiable here): a hidden tab pauses the helper but not the AudioContext.** `placeholderSfx.ts:161-165`
  only resumes. With the "playback" session, iOS may keep Web Audio (ambience, boss loop) playing on the lock screen
  or in the background, where before the switch-muted ambient session made that unlikely. Safest: on `hidden`,
  `ctx.suspend()`. The existing `onVisibleResume` already resumes it. Also listen to `pagehide` next to
  `visibilitychange` (iOS can skip the visibility event when a page goes to the back/forward cache).
- **L2 (low): lock-screen "Now Playing".** No `navigator.mediaSession` metadata is set (grep: none in `apps/client/src`). The clip
  lasts 0.5 s, which is probably too short for WebKit to show Now Playing controls, but that is unverified. Pausing on hidden (once M1 is
  fixed), plus L1, is the safest available option. Device check: lock the phone mid-game and look at the lock screen.
- **N1 (nit): one small allocation per tap.** `primeIosAudioSession(d = defaultDeps())` (`iosAudioSession.ts:99,122`)
  builds a new object on every call: two per tap (HudScene down + up). This is per tap, not per frame (§5 is about frames),
  but it contradicts "a tap allocates nothing". Fix: cache the default deps in a module constant.
- **N2 (nit):** the blob URL is made eagerly (about 4 KB, never revoked) even when data: plays. This is harmless.

### Checked, no issue

- Gesture: the element is created and first played only from `unlockAudio()` (HudScene pointer down/up, inside the
  gesture). A rejected play leaves `paused = true`, so the next tap retries (`play()` guards on `paused`).
- One element and one listener: module singletons (`el`, `listening`). Scene restarts, a HudScene re-create, Back to lobby and a
  reconnect all reuse them (the unit test makes 20 calls; one element, one listener). The context listener is added once:
  `context()` returns early once `ctx` exists (`placeholderSfx.ts:109,113`).
- iOS detection: iPhone, iPad and iPod UAs; iPadOS desktop UA = `Macintosh` + `maxTouchPoints > 1`. In-app web views (Claude app,
  Messenger) and Capacitor's WKWebView carry "iPhone"/"iPad" in the UA, and CriOS too. A touch Windows or Linux device is not matched.
- Desktop and Android: no element is created (Chromium, desktop UA: context running after the first click, no helper, no `<audio>`). On
  desktop Safari, `audioSession.type = "playback"` is set, which is harmless there.
- Effects 0 / mute: the master gain is unchanged, and the helper is 8-bit silence (128). The 1-sample buffer goes to `destination`, bypassing
  master, but it is one zero sample.
- NR-2: every API is guarded (optional `audioSession`, try/catch around the element and `createObjectURL`, `nav`/`doc` undefined).

### E8-A3 (claims vs diff)

| Claim | Evidence |
|---|---|
| `unlockAudio()` first calls `primeIosAudioSession()` | `placeholderSfx.ts:146` |
| session type "playback" when present, skipped when absent | `iosAudioSession.ts:102-106`; unit test 1 |
| iOS-only looping playsinline element, data: then blob once | `:107-117`, `:70-77`; tests 2, 5; but the trigger is too broad (M1) |
| 1-sample buffer only while not running | `placeholderSfx.ts:148-157`; `placeholderSfx.test.ts` asserts starts == resumes per state |
| "A tap on a running context allocates nothing" | partly: `defaultDeps()` per call (N1) |
| created once, one visibility listener | `:107`, `:118-121`; test 2 |
| no media-session metadata | grep `mediaSession` in apps/client/src: none |
| pauses hidden, plays on visible / next tap | `:86-91`, `:122`; tests 3, 4; exception: M1 |
| return to tab resumes an interrupted context | `placeholderSfx.ts:113,161-165`; no unit test (low gap) |
| no volume / bus change; HudScene unchanged | diff stat: only the 4 audio files + docs |
| gate:fast green | not re-run in full; audio unit files 6/20 green, eslint (touched files) and `npm run typecheck` green here |
| Chromium check | reproduced: desktop UA = running, no helper; iPhone UA = running + helper playing, still one after 6 clicks |

### Not verified

A real iPhone/iPad (WebKit isn't installed): the silent switch itself, `navigator.audioSession`, Now Playing on the lock screen,
whether other apps' audio is interrupted (M2), background audio (L1), and the real AbortError timing in WebKit (M1 was
proven with a spec-faithful fake). The PR's CI run was not checked by the reviewer.

### Scope change (builder, 2026-11-29)

After the designer's "we shouldn't say we are a media app", the silent-switch part (`iosAudioSession.ts`, its tests and the
`primeIosAudioSession()` call) was removed. Kept: L1 (suspend on hidden and on pagehide, resume on visible), the resume of
an interrupted context on the next gesture and on return, and the 1-sample unlock buffer while not running.

### Re-review 1 (fresh reviewer, 2026-11-29, head edce696 merged with master)

**Verdict: one low fix, then land** (no medium/high). Scope: `placeholderSfx.ts` + its test only. Nothing is left from
`iosAudioSession` (grep: no import or file; sprint-status and the ACs match the new scope).

- **R1 (low, race, confirmed in Chromium): a show→hide flick leaves the context running while hidden.**
  `placeholderSfx.ts:168-178`. The state guards read `ctx.state`, which lags behind a pending `resume()` (in Chromium
  `suspend()` sets "suspended" at once, but `resume()` keeps "suspended" until it resolves). So: visible → `resume()`, then
  hidden at once → state still reads "suspended" → no `suspend()` → the resume completes → sound plays while hidden/locked
  until the next visibility change. WebKit's timing is unknown, so the mirror flick (hide→show) may stick silent there
  until the next tap.
  Probe: the real module bundled, with `document.hidden` overridden. `fire(false); fire(true)` → running while hidden. Raw AudioContext:
  unguarded `resume(); suspend()` → "suspended", `resume(); suspend(); resume()` → "running", so the last call wins.
  Minimal fix: drop the running/not-running guards (keep only `closed`). Hidden or pagehide → `suspend()`; visible →
  `resume()`. The context queues the calls in order. Update the test's "already suspended: no second suspend" line.
- **R2 (low/nit): a back/forward-cache restore with no `visibilitychange` stays suspended until the next tap.** A synthetic
  `pagehide` then `pageshow{persisted}` left the context suspended; the next click resumed it. Browsers normally also fire
  `visibilitychange` on restore, and an open WebSocket makes the page ineligible for that cache anyway. Optional: a
  `pageshow` listener that resumes when `!document.hidden`.
- **Checked, OK:**
  - A visible-resume without a gesture that fails (iOS "interrupted") is retried: the next tap's `unlockAudio()` sees
    "not running" and resumes again.
  - Listeners are added once: `context()` returns early once `ctx` exists. Scene restarts, Back to lobby and reconnects
    don't re-add them.
  - Ambience: it caches the context and ducks its own bus on hidden. The suspend freezes that ramp, and on visible it
    ramps back up, so nothing is doubled. A new Ambience while suspended waits (`audioContextIfRunning()` is null) until
    the resume.
  - The boss loop, `playSfx` and the alarm/flame loops already return early unless "running", and GameScene retries the
    boss loop each frame.
  - Volumes and Battery saver are untouched. NR-2: `window.addEventListener` is guarded.
- **Run:** audio unit tests 4 files / 13 tests green; eslint on the touched files green; Chromium probes as above.
  **Not verified:** WebKit/iPhone (lock, call, Siri, real bfcache).

### Re-review 2 (fresh reviewer, 2026-11-29, head 53bab5f merged with master; last round)

**Verdict: clean, land.** No new findings. R1 and R2 are fixed.

- **R1 (last call wins):** `onPageVisibility` keeps only the `closed` guard (`placeholderSfx.ts:172-177`). Chromium probe
  with the real module bundled and `document.hidden` overridden:
  - show→hide and hide→show→hide end suspended;
  - show→hide→show ends running;
  - a 50-step hide/show oscillation ending visible ends running.
- **R2 (bfcache restore):** `onPageShow` only resumes, and only when `!document.hidden` and not closed.
  - Probe: `pageshow` while hidden stays suspended; `pagehide` then `pageshow{persisted}` while visible resumes.
  - It is added at context creation, after load, so the initial `pageshow` never reaches it.
- **Closed:** all three handlers return on `closed` (unit test: no suspend after close).
- **Listeners added once:** the three `addEventListener` calls are inside `context()`, after the `if (ctx) return ctx`
  early exit. Ambience is unchanged: its own hidden duck ramps a suspended clock, and the ramp back up on visible runs
  once the context resumes. They don't fight.
- **Run:** audio unit tests 4 files / 13 tests green; eslint on the touched files green. I didn't look at the CI shard 1 red
  (voteHidesHud hook time, unrelated) or its re-run.
- **Not verified:** WebKit/iPhone (lock, call, Siri, real bfcache).

### Main session close-out (2026-11-29)

- Scope cut by the designer mid-review ("we shouldn't say we are a media app lol. No sound when in silent mode is normal on iPhone"): the silent-switch bypass was removed; the story ships only resume-after-call/Siri and suspend-on-hide/lock (+ pageshow resume). Recorded in `docs/audio/audio-decisions.md`.
- Review: CHANGES (M1/M2/L1/L2/N1/N2 on the bypass) → scope change; re-review 1: R1 (state-guard race) + R2 (bfcache) → fixed; re-review 2: clean. Two narrow rounds.
- PR CI shard 1 once failed on an unrelated E8-A8 hook-time limit (voteHidesHud.test.ts 30.1 s, all tests passed); one re-run green. Margin item logged in deferred-work (owner: main session).
- Merged PR #66 with a merge commit (38b3128).
