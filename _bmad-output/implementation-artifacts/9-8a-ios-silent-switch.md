# Story 9.8a: Game sound plays with the iPhone silent switch on

Status: review

Small fix ahead of Story 9.8 (designer 2026-11-29: "Fix the silent switch now, before game night").

## Story

As a player on an iPhone with the ring/silent switch on,
I want to hear the game,
so that game night has sound on every phone.

## The bug

WebKit counts Web Audio as "ambient" sound, which the ring/silent switch mutes. `unlockAudio()`
(`apps/client/src/audio/placeholderSfx.ts`, called from the HUD's pointer down / up) only created and resumed the
AudioContext, so on an iPhone with the switch on every game sound (effects, ambience, boss loop) was silent.
The sound proposal page (`docs/audio/proposals/src/page.ts`) already has the working pattern.

## Acceptance Criteria

1. Inside the user's tap, `unlockAudio()` first calls ONE helper, `audio/iosAudioSession.ts` › `primeIosAudioSession()`:
   - sets `navigator.audioSession.type = "playback"` when the API exists (Safari 17+); skipped quietly when absent;
   - on iOS / iPadOS only, starts a looping silent `<audio playsinline>` made in code (data: WAV, blob: fallback once).
     Not on desktop or Android (no switch there; a playing element would show a tab "playing" icon / media notification).
2. Then the context is created / resumed ("suspended" or iOS "interrupted") and, only while not running, a 1-sample
   silent buffer is played (the classic WebKit unlock). A tap on a running context allocates nothing.
3. The silent element is created once (one visibility listener), never per tap; it has no media-session metadata;
   it pauses while the tab is hidden and plays again when the tab is visible or on the next tap. Coming back to the
   tab also resumes an interrupted context.
4. Every API is guarded; a missing one is a no-op (NR-2: desktop Chrome/Firefox, Android, the Capacitor app later).
5. No change to volumes, buses or sounds (9.8). The element is silent, so the Effects volume at 0 still silences
   everything; Battery saver has no audio rule today and is unchanged.
6. Unit tests with fakes: session set when present / skipped when absent; element started once in the gesture and
   paused when hidden; interrupted → playing again on the next gesture; idempotent; blob fallback; iOS detection;
   the 1-sample buffer only while not running.

## Tasks / Subtasks

- [x] `apps/client/src/audio/iosAudioSession.ts` (new) + `iosAudioSession.test.ts`
- [x] `unlockAudio()` calls it, plays the 1-sample buffer, and a visibility listener resumes an interrupted context
- [x] `placeholderSfx.test.ts`: the 1-sample buffer only while not running
- [x] gate:fast, Chromium check (first tap still unlocks; no helper element on desktop)

## Dev Notes

- Files: `apps/client/src/audio/iosAudioSession.ts` (new), `apps/client/src/audio/placeholderSfx.ts` (`unlockAudio`,
  `context()`), tests next to them. HudScene unchanged (it already calls `unlockAudio()` on down and up).
- Not verified on a real iPhone (no WebKit / device here): the designer should check on an iPhone with the switch on.

## Dev Agent Record

### File List

- apps/client/src/audio/iosAudioSession.ts (new)
- apps/client/src/audio/iosAudioSession.test.ts (new)
- apps/client/src/audio/placeholderSfx.ts
- apps/client/src/audio/placeholderSfx.test.ts
- _bmad-output/implementation-artifacts/sprint-status.yaml

### Completion Notes

- gate:fast green (typecheck, lint, 600 unit files / 5844 tests, release:check); test:changed 8 files / 304 tests green.
- Chromium (Playwright, a page bundling the real `placeholderSfx` + `iosAudioSession`, autoplay needs a gesture):
  desktop UA: context running after the first click, no helper element; iPhone UA: context running and the silent
  data: WAV really plays, pauses on `visibilitychange` hidden, plays again on visible.
- NOT verified: the iPhone itself (silent switch, `audioSession`, lock screen "Now Playing"). Needs a device check.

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
