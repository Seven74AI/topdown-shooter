# Story 9.8: Ambience and audio buses (real recordings)

Status: done

<!-- Created 2026-12-05 by gds-create-story (builder session) from epics.md › Story 9.8, docs/audio/audio-decisions.md
(R1 rounds 1 + 2, all picked 2026-12-05) and the real code on master 198f570. -->

## Story

As a player,
I want the city's sound to change as it decays and each kind of sound on its own volume,
so that I can hear the run getting worse and set the mix I like.

## Re-base on the designer's R1 decision (2026-11-29 / 2026-12-05)

Epics.md wrote this story for procedural loops. The designer then picked **R1: real CC0 recordings shaped in code**
(`docs/audio/audio-decisions.md`): the stage ambience and rain come from the recordings picked on the R1 page
(claude.ai/artifact/6Vmc5GwRvfUbNuPYdMr8kt), layered and filtered in code; the existing procedural loops stay as the
**fallback** (a clip that is missing, late or fails to decode never gives silence or a crash). Budget: about 1–3 MB of
sound for 9.8 + 9.10 together, loaded after the game starts, outside the first-load budget. Everything else in the epics
ACs stands.

Picked ambience (R1 page ids → game loop):

| Stage / bed | Pick | Recording (Freesound id, author, CC0) | Layering + filter (from the page) |
| --- | --- | --- | --- |
| 1 Evening | RA | 332783 "city ambience, pedestrian subway, outside, night, distant traffic…" (be_a_hero_not_a_patriot) | alone, low-pass 9 kHz |
| 2 Panic | RA | 658724 "Sirens.wav" (tlabrant1) | + Evening at 0.3, low-pass 7 kHz |
| 3 Breakdown (new) | RA | 563765 "Fire Auto - car on fire" (florianreichelt) | + Panic at 0.25, low-pass 6 kHz |
| 4 Ruins | RA | 113174 "wind_howling_02.wav" (Fasolt) | alone, low-pass 4.5 kHz |
| 5 Collapse | RD (round 2) | 112296 "desertwind1FINAL.wav" (slugzilla) | alone, low-pass 3 kHz |
| 5 Collapse ash | RD + embers | 112296 + embers 484338 "Fireplace crackling wood little flame" (BonnyOrbit) | embers 0.8 + wind 0.6, low-pass 3.5 kHz |
| Rain drizzle (stages 1–2) | RA | 380651 "Light rain on street.wav" (BonnyOrbit) | gain 0.3 |
| Rain heavy (stages 3–5) | RA | 200272 "Rain heavy 2 (rural)" (jmbphilmes) | gain 0.55; none for ash |

All values from `docs/audio/proposals/src/r1sounds.ts` (`STAGE_PARTS`, `stageAmbience`) and `r1/manifest.json`.

## Acceptance Criteria

1. **Three buses.** The shared AudioContext has three buses (music, SFX, ambience) under one master. Every sound goes
   through exactly one bus: the ambience player's output feeds the ambience bus, the boss loop moves from the SFX master to
   the music bus, every other cue (playSfx, chainsaw rev, flame loop, car-alarm loop) feeds the SFX bus. A unit test walks
   the graph of a fake AudioContext from every source to the destination and checks each passes through exactly one bus.
2. **Volumes.** Each bus applies Story 10.1's saved volume (`sfxVolume`, `ambienceVolume`, `musicVolume`, 0–100 %) at start
   and within 100 ms of a slider change, with no reload. The Sound group of Settings gets its **Music volume** row (10.1-B2:
   the field already exists, stored and synced; 9.8 shows it). Today's absolute levels are kept at 100 % (SFX 0.25, ambience
   0.16, the boss loop as loud as today).
3. **Breakdown loop.** Stage 3 crossfades to its own `breakdown` loop over 3 s (appended to `AMBIENCE_LOOPS`) instead of
   Panic (FR85); the other stages keep their loops; the procedural fallback gets a breakdown loop too (heavy rain + crackling
   fire), so the fallback also changes at stage 3.
4. **Recordings.** Each stage loop plays the picked recordings, layered and filtered as in the table above; the 3 s
   crossfade on a stage change is kept; loops are seamless (MP3 encoder padding skipped with `loopStart`/`loopEnd`).
5. **Rain beds.** Drizzle is audible from stage 1, heavy rain from stage 3, none for the ash style; a rain change crossfades
   over 3 s like the loop.
6. **Clip loader (shared with 9.10).** Game-quality files (re-encoded from the Freesound HQ previews, MP3 mono, one format
   that Safari decodes) served as hashed static assets, fetched **after the game starts** (never in 10.4's first-load list),
   decoded once per page. A clip that is missing, fails to fetch or fails to decode falls back to today's procedural loop
   (never silence, never an exception); when the clips arrive after the fallback started, the player moves to them once
   with the 3 s crossfade.
7. **No per-frame allocation.** The per-frame ambience step allocates nothing (existing tests green; a test counts node
   creations across 1,000 frames after the start).
8. **Audio spec + credits.** `docs/audio/audio-spec.md` lists every loop and bed with its bus and source (Freesound id,
   name, author, CC0 1.0, URL) and the clip budget; this is the audio half of Story 9.1 (the art session owns
   `docs/art/asset-spec.md`; 9.1's sprint-status line is not touched here).
9. **Size.** Total 9.8 clip bytes reported; 9.8 + 9.10 together ≤ 3 MB.

## Tasks / Subtasks

- [x] T1 Buses (AC 1, 2): `audio/buses.ts` builds master + music / SFX / ambience gains on the shared context (created
  where `placeholderSfx.context()` creates it), one settings subscription, `setTargetAtTime(…, 0.01)` on a change; SFX bus
  replaces `placeholderSfx`'s `master`; boss loop → music bus; ambience player → ambience bus (its own `vol` node goes).
  Keep 9.8a's suspend/resume handlers untouched.
- [x] T2 Routing test (AC 1): fake context with recorded `connect` edges; every playSfx name, the loops (rev, flame, alarm,
  boss) and the ambience reach the destination through exactly one bus.
- [x] T3 Volume tests (AC 2): start value from saved settings; a change applies at once (ramp target set, time constant
  ≤ 0.03 s); Music volume row in `SETTINGS_GROUPS` (update `settingsRows` tests).
- [x] T4 Clip files (AC 6, 9): offline tool `tools/audio/clips.py` (re-fetch HQ previews, trim / seamless loop, MP3 mono
  80 kbps for loops) → `apps/client/src/audio/clips/*.mp3` + `clips.json` (id → credits); total bytes printed.
- [x] T5 Loader (AC 6): `audio/clipLoader.ts`: `import.meta.glob("./clips/*.mp3", { query: "?url" })`, `loadClips()` after the
  first gesture / game start (idle), fetch + `decodeAudioData` once, `clipBuffer(id)` → buffer | null, failures recorded
  (null) without throwing; tests with fake fetch/decode (ok, 404, decode error, late).
- [x] T6 Ambience (AC 3–5, 7): `breakdown` appended; stage 3 → breakdown; procedural breakdown synth; clip stage voices
  (parts + filter) and rain voices; fallback to synth per loop; one-time upgrade crossfade when clips land; tests for
  stage → loop/rain, crossfade ramps, fallback, upgrade, no allocation per frame.
- [x] T7 Spec (AC 8): `docs/audio/audio-spec.md`.
- [ ] T8 gate:fast + test:changed; PR "Story 9.8: ambience and audio buses (real recordings)"; CI green.

## Dev Notes

### Current code (master 198f570) and what changes

- `apps/client/src/audio/placeholderSfx.ts` (986 lines): one shared `AudioContext` made in `context()` on the first
  gesture (`unlockAudio`, called from `HudScene` touch/pointer handlers); `master` gain = `sfxMasterGain(sfxVolume)` (0.25 ×
  volume) → destination, with a `subscribeSettings` listener. Every cue (`playSfx`), `startChainsawRev`, `startFlameLoop`,
  `startCarAlarmLoop` and **`startBossLoop`** connect to `master`. 9.8a added `onPageVisibility` / `onPageHide` /
  `onPageShow` (suspend on hide, resume on show) and the 1-sample unlock: **keep them**. Change: `master` becomes the SFX
  bus from `buses.ts`; the boss loop's `out` connects to the music bus.
- `apps/client/src/audio/ambience.ts` (448 lines): pure `ambienceLoopForStage` / `ambienceStep`, procedural
  `synthAmbienceSteps` (8 s mono loops at 22.05 kHz, prewarmed in idle time from `BootScene`), `AmbiencePlayer` (one looping
  source + gain per loop on its own bus `AMBIENCE_GAIN` 0.16 → `vol` (ambience volume) → destination; crossfade 3 s with
  linear ramps; hide → duck 0.25 s). Change: bus → the shared ambience bus; loops: clip voices when loaded, synth fallback;
  `breakdown` appended (append-only list); rain voices.
- `apps/client/src/scenes/GameScene.ts`: creates `AmbiencePlayer` in create (l. 831), `update(stage, collapseStyleAt)`
  every frame (l. 2475), `startBossLoop` / `stopBossLoop` around the boss walk (l. 2068). No change needed beyond starting
  the clip load after the game starts.
- Settings: `packages/shared/src/config/playerSettings.ts` already has `musicVolume` (stored, hidden, B2);
  `apps/client/src/ui/settingsRows.ts` says 9.8 adds its row.

### Levels (keep today's mix)

- SFX bus base 0.25 (today's `MASTER_GAIN`), ambience bus base 0.16 (`AMBIENCE_GAIN`), music bus base 0.25 (the boss loop
  sat on the 0.25 SFX master with its own 0.35). × the saved volume / 100.
- Clip loops are normalized to −20 dB RMS in the file. On the R1 page they played at 0.56 × an ambience bus of 0.6
  (≈ 0.34); in game the ambience bus is 0.16, so a clip voice gain of ≈ 2.1 gives the page's measured level (−22 to −27 dB
  loudest 0.4 s, beside today's −26 dB).

### Loading (first-load budget)

- 10.4's first-load list is the built page's `modulepreload` scripts + CSS (`firstLoadPaths`, `tools/checks/bootLoader.test.ts`).
  Clips imported with `?url` are hashed files under `/assets/` that nothing preloads: they load only when `loadClips()` fetches
  them (after the game starts). `streetPropsAtlas.ts` and `fxAtlases.ts` use the same pattern.

### Code rules (AGENTS §5, §7)

- No per-frame / per-tick allocation; the ambience update does integer compares only after the start.
- No gameplay numbers inline (audio levels are cosmetic and stay in the audio modules, as today).
- NR-2: no new same-site assumption: clip URLs come from Vite's `?url` (relative to the page), no `location.origin`.
- Exact pins: no new dependency.

### Testing

- Fake WebAudio contexts as in `ambience.test.ts`; vitest `unit` project. Existing ambience / placeholderSfx tests stay green.
- A real-browser check (Playwright): the game plays, the ambience switches with `?startwave`, the three sliders move only
  their family; say plainly what was not verified (phones, how it sounds).

### References

- `_bmad-output/planning-artifacts/epics.md` › Story 9.8 (scope shrunk 2026-11-26).
- `docs/audio/audio-decisions.md` (R1, round 1, round 2, iPhone silent switch respected).
- `docs/audio/proposals/src/r1sounds.ts`, `docs/audio/proposals/r1/manifest.json`, `docs/audio/proposals/credits.md`.
- `_bmad-output/planning-artifacts/game-architecture.md` › Audio (three buses; positional cues).
- `_bmad-output/implementation-artifacts/9-8a-ios-silent-switch.md` (suspend/resume, keep).
- `_bmad-output/implementation-artifacts/10-1-settings-screen.md` (B2, B8 volumes).

## Dev Agent Record

### Agent Model Used

Builder cloud session (Claude Code), 2026-12-05.

### Completion Notes List

- Ultimate context engine analysis completed - comprehensive developer guide created.
- Buses: `audio/buses.ts` (master + music / SFX / ambience on the shared context, built in `placeholderSfx.context()`),
  one settings listener, `setTargetAtTime(v, now, 0.015)` on a change (99 % in ≈ 70 ms). `placeholderSfx`'s `master` is
  now the SFX bus; its own volume listener is gone; `sfxMasterGain` = `busGain("sfx", …)` (same values). The boss loop
  connects to the music bus; the 9.8a 1-sample unlock buffer goes through the SFX bus too. 9.8a's suspend/resume
  handlers are untouched.
- `SfxName` is now `(typeof SFX_NAMES)[number]` (same names, same order) so the routing test covers every cue.
- Ambience: `breakdown` appended to `AMBIENCE_LOOPS`; stage 3 → breakdown; a procedural breakdown loop (heavy-rain hiss,
  burning-car roar and crackle, a far siren) for the fallback. The player builds the procedural voices first (as before)
  and, once the clips settle, the clip voices once (parts → gains → low-pass → voice gain) + the two rain voices, then
  crossfades onto them (3 s). Its old `vol` gain (10.1 B8) is gone: the shared ambience bus applies the level and the
  volume; without a bus (tests), the duck keeps the old 0.16 level.
- Clip loader `audio/clipLoader.ts` (shared with 9.10): `import.meta.glob("./clips/*.mp3", { query: "?url" })`; loads only
  when the first ambience update with a running context asks (after the game starts, after the first gesture); fetch +
  `decodeAudioData` (callback form, older Safari) once; any failure → "failed", null, never throws.
- Clips: `tools/audio/clips.py` re-encodes the Freesound HQ previews (128 kbps) with the R1 page's exact cut, MP3 mono
  44.1 kHz 80 kbps, 12 s loops: 8 files, 943 KB (`clips/clips.json` has credits + bytes).
- Settings: Music volume row added to the Sound group (10.1-B2: the field existed, stored and synced).
- Docs: `docs/audio/audio-spec.md` (buses, ambience table, fallback, loading, credits).

### Tests

- `audio/buses.test.ts` (levels, start values, change ramp ≤ 100 ms, once per context), `audio/busRouting.test.ts`
  (every `SFX_NAMES` cue, the rev / flame / alarm loops → SFX; boss loop → music; ambience procedural + recordings + rain →
  ambience; exactly one bus on every path; mutation-checked: routing the boss loop to SFX fails it),
  `audio/clipLoader.test.ts` (once, 404 / network / decode / unknown → failed, never rejects, loop bounds),
  `audio/ambienceClips.test.ts` (table, start on recordings + drizzle into the bus, stage 3 heavy rain, ash no rain, late
  clips → one crossfade, 1,000 frames no nodes, failed clips → procedural / no bed), `tools/checks/audioClips.test.ts`
  (credits, file sizes, ≤ 3 MB, every clip in the audio spec); `ambience.test.ts` and `settingsRows.test.ts` updated.

### File List

- apps/client/src/audio/buses.ts (new), buses.test.ts (new), busRouting.test.ts (new)
- apps/client/src/audio/clipLoader.ts (new), clipUrls.ts (new: the URL table, loaded with `import()`: 10.4 B7), clipLoader.test.ts (new)
- apps/client/src/audio/clips/*.mp3 (8 new), clips/clips.json (new)
- apps/client/src/audio/ambience.ts, ambience.test.ts, ambienceClips.test.ts (new)
- apps/client/src/audio/placeholderSfx.ts
- apps/client/src/ui/settingsRows.ts, settingsRows.test.ts
- tools/audio/clips.py (new), tools/checks/audioClips.test.ts (new)
- docs/audio/audio-spec.md (new)
- _bmad-output/implementation-artifacts/9-8-ambience-and-audio-buses.md, sprint-status.yaml (9.8 line only)

### Notes for the merge

- 9.10 builds on `clipLoader.ts` (add its clips under `audio/clips/`, run `tools/audio/clips.py` with its ids) and on the
  SFX bus (`getBuses().sfx` / `placeholderSfx`'s `master`). Budget left for 9.10: ≈ 2.1 MB.
- Touches `apps/client/src/ui/settingsRows.ts` (overlap with the art session's 9.5 Gore row): ONE added row in the Sound
  group (`musicVolume`, "Music volume", after Ambience volume), the `volume` row key type gains `"musicVolume"`, and the
  header comment; `settingsRows.test.ts`: the shown-keys list gains `musicVolume`, the B2 test drops it (keeps gore,
  filmGrain). A conflict with 9.5 is keep-both (Gore goes in its own group/row; Music stays in Sound).
- Touches `placeholderSfx.ts` (the 9.8a file): only `context()`'s master lines, the unlock buffer's target, the boss loop's
  target and the `SfxName` declaration.

## Senior Developer Review (AI)

Reviewer: fresh independent cloud session, 2026-12-05. `gds-code-review` with one checker (Acceptance Auditor + Edge Case
Hunter), on `story-9-8` a68c423 merged with origin/master (that merge brings in a docs-only change; nothing overlaps).

**Verdict: CHANGES REQUESTED (1 medium, 2 low, 1 nit).** All small. M1 changes behaviour, so it needs a narrow re-review.

### Findings

- **M1 (medium) — a clip that fails to decode raises an unhandled promise error.** `apps/client/src/audio/clipLoader.ts:67`
  (`defaultDeps().decode`): `void ctx.decodeAudioData(data, res, rej)` throws away the promise that current browsers
  return. On a decode failure the callback rejects our promise, which `loadOne` catches, but the browser's own promise
  also rejects and nothing handles it. Reproduced in Chromium: serving a 200 response whose body is not an MP3 (a captive
  portal, or an HTML fallback page served for a missing asset) gives **8 `pageerror` "Unable to decode audio data"**,
  one per clip. Each one lands in the client log as `unhandledrejection` (`debug/clientLog.ts:119`). The game still falls
  back to the procedural loops, but AC 6 says "never an exception", and the task line says "never throws".
  Minimal fix: `const p = ctx.decodeAudioData(data, res, rej); if (p && typeof (p as Promise<unknown>).catch === "function") (p as Promise<unknown>).catch(() => {});`,
  plus a unit test for `defaultDeps` with a fake context whose `decodeAudioData` both calls the error callback and returns a
  rejected promise (assert no unhandled rejection, state "failed").
- **L1 (low) — a partly failed load can give two rain beds, or recorded rain over the fallback.** `ambience.ts`, `fadeTo`
  (`const rain = want !== null && this.clipsBuilt ? rainForLoop(want) : null`). When a loop's recordings failed but its
  rain bed loaded, the procedural loop plays together with the recorded rain. The procedural `breakdown` and `collapse`
  loops already contain rain, so stages 3 and 5 get double rain. If `amb_panic` alone fails, Breakdown drops back to
  procedural too, because Breakdown uses Panic as a layer. Verified in Chromium with `amb_panic` returning 404: stage 2 played
  the procedural panic loop plus the recorded drizzle. This only affects how a partial failure sounds. Fix: bring the
  recorded rain up only when the wanted loop plays its recordings: `const rain = clip !== undefined ? rainForLoop(want) : null`.
- **L2 (low, test gap) — the 9.8a unlock buffer is not covered by the routing test.** `busRouting.test.ts`: the fake
  context starts in state `"running"`, so `unlockAudio()` returns before it creates the 1-sample buffer. That
  `src.connect(master ?? c.destination)` path (`placeholderSfx.ts:154`) is never walked. Fix: create the fake context
  `"suspended"`, call `unlockAudio()`, then set it to `"running"`.
- **N1 (nit) — the audio spec names the wrong test file.** `docs/audio/audio-spec.md` › Loading and size says the 3 MB
  budget is checked in `clipLoader.test.ts`; the check is in `tools/checks/audioClips.test.ts`.
- **I1 (info, no fix asked) — a failed clip is never retried while the page stays open.** A short offline moment at the
  first game start leaves the procedural loops for the whole session, until a reload. This matches "no fetch storms" and
  the AC. A single retry of network failures at the next Game scene `create` is a possible later improvement; that call
  belongs to the designer or PM.
- **I2 (info) — memory.** The decoded clips hold about 17–18 MB of PCM (8 × 12 s × 44.1 or 48 kHz × 4 B), on top of the
  ≈ 8.5 MB of procedural loops kept as the fallback. Fine for v1. Watch iOS memory when 9.10 adds its clips.

### Checked and OK

- **Routing.** Only `placeholderSfx.ts` and `ambience.ts` make sound: there is no `new Audio`, `<audio>` or other
  `AudioContext` in `apps/client/src`. Every `connect(c.destination)` path is gone except `buses.ts`' master. The routing
  test plays every `SFX_NAMES` cue (the list is the same as master's `SfxName` union: diffed), the rev, flame and
  car-alarm loops, the boss loop and every ambience voice (procedural, recordings, rain). Mutation probe: changing
  `placeholderSfx.ts:884` to `out.connect(master)` makes the test fail.
- **Volumes (Chromium, real `GainNode` values).** The buses start at 0.25, 0.25 and 0.16, and master at 1. Saving
  music 50 / SFX 0 / ambience 30 % gives 0.1252 / 0.0003 / 0.0482 after 100 ms (targets 0.125 / 0 / 0.048), using
  `cancelScheduledValues` + `setTargetAtTime`, so the gain glides with no jump. At 0 % the bus heads to 0.
  The Music volume row is rendered by the generic `volume` row in `SettingsPanel.tsx`. There is no master mute or audio
  Battery-saver setting in `playerSettings.ts`, so nothing to check there. **9.8a still works:** a hidden page suspends
  the context and showing it resumes it (`audioContextIfRunning` returns null, then running).
- **Loader (Chromium).** No MP3 request happens before the first gesture. The 8 clips load after the player's first
  update with a running context (≈ 210 ms locally). Disposing the player and creating a new one (restart) makes
  0 new requests and starts directly on the recordings. 404, network abort and decode error all end "failed", with the
  procedural loop playing and no crash (apart from M1's log noise). Release build: `dist/index.html` names no MP3; the
  four modulepreloads are `src`, `consumableIcons`, `vendor-phaser` and `urlOptions`; the URLs are only in the lazy
  `clipUrls-*.js` chunk. `noEagerAudio` and `bootLoader` checks are green.
- **Ambience (Chromium).** Late clips cause one 3 s crossfade: at 1.5 s the procedural loop is at 0.04 and the recording
  plus drizzle at 0.50; at 3.2 s they are at 0 / 1 / 1. Stage 3 goes to breakdown + heavy rain (both 0.5 at mid-fade,
  1.0 at the end). Ash goes to collapse_ash with no rain. The 1,000-frames test sees no node creations, and the
  per-frame path (`clipsSettled`) loops with no allocation.
- **Clips.** `tools/audio/clips.py` rebuilt all 8 MP3s and `clips.json` **byte-identically** from Freesound. The Freesound
  API reports CC0 (`publicdomain/zero/1.0`) for all 8 ids, and the authors and names match `clips.json` and audio-spec.md.
  Files are MP3 mono 44.1 kHz 80 kbps; Chromium decodes exactly 529,200 samples (12.000 s), because the decoder already
  strips the LAME padding, so `loopBounds` trims nothing (0 to 12 s). Total 965,848 B (943 KB), within 3 MB.

### E8-A3 (each claim checked against the diff or by a probe)

1. Buses use `setTargetAtTime(v, now, 0.015)`, about 70 ms to 99 %: `buses.ts:21,45`; Chromium probe shows 0.1252 of 0.125 at 100 ms. ✓
2. The `master` in placeholderSfx is now the SFX bus and its own volume listener is gone: `placeholderSfx.ts:122`; diff removes `unsubVolume` and `subscribeSettings`. ✓
3. `sfxMasterGain` equals `busGain("sfx", …)` with the same values: diff at `placeholderSfx.ts:87`; `buses.test` checks the levels. ✓
4. The boss loop is on the music bus: `placeholderSfx.ts:884`; routing test plus the mutation probe. ✓
5. The unlock buffer goes through the SFX bus: `placeholderSfx.ts:154` ✓ in the code, but no test walks it (L2).
6. 9.8a's suspend/resume code is untouched: the diff only touches the master lines in `context()`; Chromium hide/show probe passes. ✓
7. `SfxName` comes from `SFX_NAMES`, with the same names in the same order: diffed against master's union. ✓
8. `breakdown` is appended and stage 3 maps to it: `ambience.ts:29,55`; tests and Chromium. ✓
9. The player's old `vol` node is gone and the bus applies the level: `ambience.ts` `build()`; `duckOn` is 1 with the bus and 0.16 without it. ✓
10. Clips load only after the first update with a running context: `ambience.ts` `update()` sets `loadAsked`; Chromium shows 0 requests before the gesture. ✓
11. "decodeAudioData (callback form) once; any failure → failed, never throws": ✗ partly. The state does become "failed", but the error escapes as an unhandled rejection (M1).
12. "8 files, 943 KB": 965,848 B. ✓ "Budget left for 9.10 ≈ 2.1 MB": 3 MiB − 943 KB = 2,129 KB. ✓
13. Notes for the merge on `settingsRows.ts` (one row, the key type gains `musicVolume`, the header comment) and on `settingsRows.test.ts`: all match the diff. ✓
14. Notes for the merge on `placeholderSfx.ts` (only `context()`, the unlock target, the boss target, `SfxName`): ✓. The diff also removes the settings import and `MASTER_GAIN` and changes `sfxMasterGain`'s body; all of that follows from the same change.
15. The routing test "is mutation-checked": re-run with the boss loop on SFX; it fails. ✓
16. The spec says the budget is checked in `clipLoader.test.ts`: ✗ wrong file (N1).

### Gate

`VITEST_MAX_WORKERS=3 npm run gate:fast` on the merged tree: **green** (604 files / 5,853 tests passed; typecheck, lint
and release:check passed). The touched slow and DOM tests (`audio/*`, `audioClips`, `noEagerAudio`, `settingsDomLayout`,
`bootLoader`): 12 files / 66 tests green.

### Not verified

- **How it sounds.** I can't hear: not the mix, the loudness against the old mix, the loop seams by ear, or clicks.
  Seams were checked numerically: the sample jump at the loop point is 0.002–0.08, and the largest jumps are on the
  noise-like rain beds.
- **Safari / WebKit** (no WebKit in this container). Whether Safari strips the MP3 padding when it decodes is unverified;
  if it doesn't, `loopBounds` only trims samples below −80 dBFS, so the loop could be a few ms off.
- **Real phones**, including memory (I2).
- **The full lobby → game flow.** The browser check used a harness page that loads the real `placeholderSfx`, `buses`,
  `ambience` and `clipLoader` modules in Chromium, not the whole game. The GameScene wiring itself is unchanged.
- The docker and postgres CI jobs.

### Re-review 1 (narrow, 2026-12-05)

Scope: only the fix commits on `story-9-8` head fd97a4d: 6e307e6 (M1), 41ca737 (L1), 36016d7 (L2), f06d799 (N1).
**Verdict: APPROVED.** All four fixes hold, and I found no new issue. One optional note is below, with no fix asked.

- **M1 (`decodeClip`):** fixed. Our promise is settled only by the callbacks, so it cannot settle twice. The browser's
  own promise only gets a no-op `catch`, so a success is never hidden: the success callback still resolves ours.
  - A context that returns `undefined` (older Safari's callback-only form) still decodes (unit test).
  - A synchronous throw inside the executor rejects ours.
  - Chromium probe of `decodeClip`: real MP3 → 529,200 samples; HTML bytes → rejects `EncodingError`; closed context →
    rejects `TypeError`. **0 page errors** in all three.
  - Full load with every clip served as an HTML "portal" page: all loops play procedural and there are **0 page errors**
    (before the fix: 8).
  - "Never settles" would need a browser that calls neither callback. The spec requires one, and none is known.
- **L1 (recorded rain only under a recorded loop):** fixed. Chromium sweep, failing each of the 8 clips alone (404) and
  checking stages 1–5 and ash after each 3 s crossfade:
  - **Doubled rain: none in any combination.** Each procedural fallback plays with no recorded bed. The `amb_panic` failure
    takes stages 2 and 3 to procedural, with no recorded bed under either.
  - A failed rain clip leaves only its own bed out (`rain_drizzle`: stages 1–2 dry; `rain_heavy`: stages 3–5 dry).
  - Ash never has rain. All clips OK: drizzle at stages 1–2, heavy at 3–5, none for ash.
  - Clips arriving mid-crossfade: `buildClips` runs and then `fadeTo` restarts every ramp from its current value. I saw no
    jump. One probe run showed Evening still on its procedural loop; that came from my harness calling `update()` before
    the late clips had settled, not from the code. A re-run with a proper wait was correct.
- **L2:** fixed. The routing test now starts the fake context suspended and checks that the 1-sample unlock buffer reaches
  the output through exactly the SFX bus.
- **N1:** fixed. The spec now names `tools/checks/audioClips.test.ts`.
- **Optional note, no fix asked:** when `amb_evening` or `amb_ruins` fails, stages 1–2 or stage 4 play with no rain at
  all, because the procedural Evening, Panic and Ruins loops never had rain. That is exactly the fallback the game had
  before 9.8 (AC 6). Giving those three fallbacks the recorded bed would be a later polish, if the designer wants it.

Tests: `apps/client/src/audio/*` + `tools/checks/audioClips.test.ts`, 9 files / 31 tests green (VITEST_MAX_WORKERS=3).
As asked, I ran no fresh full gate; CI is green on fd97a4d according to the main session.
Not verified: how it sounds (I can't hear), Safari/WebKit, real phones.

### Main session close-out (2026-12-05)

- Re-based on the designer's R1 decision (real CC0 recordings shaped in code; `docs/audio/audio-decisions.md`). Music volume row added in Settings (overlap with the art session's 9.5 Gore row: keep-both).
- Review: CHANGES (M1 decode rejection, L1 doubled rain, L2 routing test, N1 doc) → fixed; narrow re-review 1: APPROVED. Optional polish noted (a recorded rain bed under the procedural Evening / Panic / Ruins fallbacks): not taken.
- Merged PR #67 with a merge commit (f02bff6). The audio half of Story 9.1 is `docs/audio/audio-spec.md`; 9.1's line stays for the art session (whoever finishes last).
