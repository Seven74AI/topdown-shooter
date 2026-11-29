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
