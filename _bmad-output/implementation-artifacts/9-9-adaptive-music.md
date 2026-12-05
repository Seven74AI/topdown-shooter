# Story 9.9: Adaptive music

Status: review

<!-- Created 2026-12-05 by gds-create-story (builder session) from epics.md › Story 9.9, the designer's call ("just build
your recommendation", docs/audio/audio-decisions.md), the music proposal page (docs/audio/proposals/music.html, take MU1),
Story 9.8's buses / clip loader and the real client code on story-9-9 (stacked on story-9-10b). Written alongside the
build (non-interactive), so it matches the code. -->

## Story

As a player,
I want the music to rise with the horde and calm down between waves,
so that I feel the tension build.

## Acceptance Criteria (epics.md › 9.9, + the main session's brief)

1. **Wave intensity (FR85):** the wave track's 4 layers follow the zombies alive, calm at 0, full at 150: L1 always; L2
   10 → 40; L3 50 → 100; L4 100 → 150; each layer eases to its level (time constant 0.6 s), a 1-zombie wiggle schedules
   nothing (no pumping).
2. **Build:** a calmer build track in the build phase. All music from free libraries (CC0) + code; no hired composer.
3. **Boss:** the boss track takes over while the Behemoth walks (WALK…ROAR) during a wave, until it dies; 9.8's boss loop
   on the music bus is integrated (it stays the fallback whenever this music is off), not duplicated.
4. **Transitions:** build ↔ wave ↔ boss ↔ extraction on the next bar line (into the wave 2 bars, into the boss half a bar
   with an entrance hit, otherwise 1 bar); the vote and the extraction play the extraction track; the lobby and the
   Results fade it out (1.5 bars); the scene's end stops it.
5. **Streaming:** the samples load through 9.8's clip loader after the game starts (outside the first-load budget); while
   one is missing or failed there is no music (silent fallback; the boss keeps 9.8's loop). Total clips ≤ 3 MB (tested;
   the music adds 312 KB, the brief allowed 3–5 MB).
6. **Mix:** on the music bus (9.8's Music volume slider); no per-frame allocation (nodes per note only; a hidden tab's missed
   bars are skipped, never played in a burst).
7. **Docs:** the choice, the designer's words and a "listen" note in audio-decisions.md; credits in audio-spec.md; a private
   listening artifact of the built music (with the simulated run), after building, as a reference.

## Tasks / Subtasks

- [x] T1 Clips: `tools/audio/clips.py` › `MUSIC` copies MU1's 8 samples as the proposal page cut them (`m_*`), credits from
      `docs/audio/proposals/music/manifest.json` (AC 5).
- [x] T2 `apps/client/src/audio/music.ts`: `MusicEngine` (bar clock 90 BPM, tracks, layers, crossfades, patterns: CC0
      samples + code bass / pads / hats, street reverb made once per context), `trackFor`, `layerLevel`, `updateMusic`
      (loads once, plays only when every sample loaded, music bus), `stopMusic` (AC 1–6).
- [x] T3 GameScene › `updateBoss`: `updateMusic(phase, zombies alive, Behemoth walking)` each frame; the procedural boss loop
      only while the music is off; `stopMusic()` at the scene's end (AC 3, 4).
- [x] T4 Tests: `music.test.ts` (tracks by phase, layer levels, bar-line changes and crossfades, the boss hit, easing
      without pumping, no nodes between bars, hidden-tab skip, silent while loading / after a failure, music bus);
      `clipLoader.test.ts` knows the music clips; `audioClips.test.ts` credits and budget.
- [x] T5 Docs + listening page `docs/audio/proposals/music-final.html` (runs the game's `MusicEngine`).
- [x] T6 gate:fast; PR "Story 9.9: adaptive music"; CI green.

## Dev Notes

- **Why MU1:** fits Dead City (rust, rain, metal: the city as the band) and its recordings play mostly at their own pitch.
- **Level:** the page set MU1's full wave to −20 dB RMS without a bus; in game `MUSIC_LEVEL` 1.15 into the 0.25 music bus
  puts it ≈ 6 dB lower (under the effects).
- **What must be preserved:** 9.8's buses, settings and boss loop (now the fallback), 9.8a suspend / resume (the engine
  re-aligns its clock after a resume), the clip loader's once-per-page fetch.
- **Zombies alive:** `world.zombies.aliveCount` (the mirror online).

## Notes for the merge

- **Stacked on story-9-10b** (PR #76): both touch `clips.py`, `clips.json`, `audio-spec.md`, `audio-decisions.md`. The PR
  goes against story-9-10b as a draft; once #76 merges, merge master in and retarget to master.
- GameScene: the `updateBoss` music block and one line in the scene's shutdown.

## Dev Agent Record

### Completion Notes List

- 8 music clips, 312 KB; all clips 97 files, 2,065 KB ≤ 3 MB.
- Real Chromium (`?solo`): the build track from the start (drone, far metal, swells), the wave from ~33 s (metal pulse,
  oil drums); listening page: the 60 s run through build → wave → boss → extraction → fade, no errors.
- Ultimate context engine analysis completed - comprehensive developer guide created (written alongside the build).

### File List

- apps/client/src/audio/music.ts, music.test.ts (new); clipLoader.test.ts
- apps/client/src/audio/clips/m_*.mp3 (8 new), clips/clips.json
- apps/client/src/scenes/GameScene.ts; tools/audio/clips.py
- docs/audio/audio-spec.md, docs/audio/audio-decisions.md; docs/audio/proposals/{music-final.html, src/musicFinal.ts, src/page-music-final.html}

## Senior Developer Review (AI)

Reviewer: fresh agent, 2026-12-05, one checker (Acceptance Auditor + Edge Case Hunter). Scope: `origin/story-9-10b...origin/story-9-9`
(head 4481dbe), on a local merge with origin/master (master 7138c2c is already in the branch, so the merge was a no-op).

**Verdict: APPROVED with 3 lows and nits** (no high, no medium). L2 and L3 change behaviour: a narrow re-review of their fix.

### Findings

- **L1 (low): "a 1-zombie wiggle schedules nothing" is false mid-range** (`music.ts:117`). The dead band is 0.02 of a layer's level,
  but one zombie is 1/30 = 0.033 of L2 (10 → 40) and exactly 0.02 of L3/L4. Probe (temporary test, fake context): 10 × (25 ↔ 26)
  alive → 10 `setTargetAtTime` on L2; (75 ↔ 76) → 1 on L3 (float rounding). The test (`music.test.ts`, "a 1-zombie wiggle") only
  wiggles 149.9 ↔ 150, where the level is clamped. Effect in game: each ramp eases ≈ 0.3 dB of one layer (tc 0.6 s), so no audible
  pumping; the claim and test are wrong, not the sound. Fix (minimal): a hysteresis in zombies (e.g. apply only when |alive −
  last applied| ≥ 2 or at 0/1), or reword AC 1 + the spec and test with integers mid-range.
- **L2 (low): re-asking the current track while another is pending restarts it** (`music.ts:103-106`). `go("boss"); go("wave")` inside
  one bar, while the wave plays: pending becomes "wave" (≠ pending "boss"), and at the bar line the wave crossfades over 2 bars into a
  new copy of itself (probe: liveTracks `["wave","wave"]`, a second drone bed started). Any one-bar flicker of phase / walking does it.
  Fix: in `go`, `if (track === this.current) { this.pending = null; return; }` before the pending check.
- **L3 (low): crossfading out a track that is still fading in jumps it to full** (`music.ts:158`: `L.out.gain.setValueAtTime(1, t)`).
  Build → wave starts a 2-bar fade-in; a change on the next bar line (seen in Chromium with `?bosswave=1`: wave at t 44 s, boss + hit
  at t 46 s) sets the half-faded wave to 1 (+6 dB step), then fades it over half a bar (mostly under the entrance hit). In normal play the
  Behemoth arrives at 50 % of its wave spawned (`boss.json` arriveAtFraction), so it is rare (a quick wipe after a wave start does it too).
  Fix: `cancelAndHoldAtTime(t)` (or `cancelScheduledValues(t)` + the computed current value) instead of `setValueAtTime(1, t)`.
- **N1 (nit): stale numbers / words.** Completion notes say "93 files, 2,036 KB" (actual 97 files, 2,065 KB, as audio-spec.md says);
  the module header says the layers ease "~1 s" (the code: time constant 0.6 s); `audioClips.test.ts` is still titled "Story 9.8 + 9.10
  stay within 3 MB" (it sums every clip, so the budget test does cover the music); T6 is unchecked.
- **Observation (not a finding):** solo pause keeps the current track playing (the phase does not change); the first build's music
  starts only after the first gesture unlocks the context (9.8's rule, same as the ambience). Designer's call if either should change.

### Checked and fine

- Phase → track (`trackFor`, `music.ts:48`): lobby / results → none (1.5-bar fade); build; wave; boss while WALK…ROAR (STUN, RUSH,
  TELEGRAPH, RECOVER inside; DEAD → back to the wave, 2-bar crossfade); vote and extract → extraction; stay → endless goes through
  build/wave again. `updateBoss` runs every frame of `update` (no early return before line 2546), so the phase reaches the engine in
  every phase. Scene end (restart, Back to lobby, reconnect = a new scene) → `stopMusic()` (1 s fade), the next scene builds a new engine.
- 9.8's boss loop vs the boss track (`GameScene.ts:2157-2158`): the loop needs `!musicOn`; `musicOn` = `engine.current !== "none"`,
  so while the wave plays and the boss change waits for the bar line, neither doubles nor leaves a gap of boss music beyond 1 bar of
  wave; the loop plays whenever the samples are missing / failed or the context is replaced. No doubling path found.
- Layers: 0 → 150 levels as claimed (`layerLevel`), eased with tc 0.6 s, a stampede spike just eases faster; a layer's notes start on
  the next bar line (gains ease at once, by design: AC 1).
- Scheduling: nodes per note only, none per frame (pump makes nothing between bars: unit test + Chromium); 2-min solo run: live voices
  (all game audio) flat 17–66, no build-up; old engines are released (no JS refs, sources stopped). Missed bars skipped: after a 12 s
  `loop.sleep()` mid-wave (context kept running, i.e. the frame-hitch case) the wake made 58 nodes in 0.3 s (one bar, no burst); a real
  hidden tab suspends the context (9.8a), so `currentTime` freezes and nothing is missed.
- Loader: `loadClips` once per page after the context runs (`asked`), `musicReady` allocation-free per frame (`clipsSettled` + a loop),
  no music while any sample is missing / failed (test). 97 files, 2,114,876 B ≤ 3 MB (`audioClips.test.ts` sums `clips.json`); the 8
  `m_*` files are 319,618 B = 312 KB; credits CC0 1.0 match `docs/audio/proposals/music/manifest.json` (ids, authors).
- Mix: the engine's dry output goes to `getBuses().music` (test), so the Music volume slider and 9.8a suspend apply.
- GameScene: one import, three lines in `updateBoss`, one line at shutdown: minimal (the art session's GameScene work is untouched).
- §5 / §7: no inline gameplay numbers (audio constants only), no new saved data, no new browser API, no package change.

### E8-A3 (claims → evidence)

| Claim | Evidence |
| --- | --- |
| tracks by phase, none in lobby / Results | `music.ts:48-53`; test "the track follows the run"; Chromium: results at t 62 s → music nodes stop by t 67 s |
| wave layers 10→40 / 50→100 / 100→150 | `music.ts:36, 42-46`; test |
| ease tc 0.6 s, a 1-zombie wiggle schedules nothing | 0.6 s ✓ (`music.ts:38,119`); "schedules nothing" ✗ (L1 probe) |
| changes on the next bar line; wave 2 bars, boss ½ bar + hit, otherwise 1 bar, none 1.5 bars | `music.ts:149-166` (x per target); test; Chromium: one `m_hit_dark` (4.60 s buffer) at the boss entrance |
| boss loop only the fallback | `GameScene.ts:2157-2158` |
| loads once after start; silent while missing / failed | `music.ts:395, 411-415`; test |
| ≤ 3 MB, music 312 KB, 97 files 2,065 KB | `du`: 97 files, 2,114,876 B; m_* 319,618 B; "93 files, 2,036 KB" in the notes ✗ (N1) |
| music bus | `music.ts:416-419`; test (`dry.to == [bus]`) |
| no per-frame allocation, nodes per note | `pump` (`music.ts:124-128`), `setAlive` only on a change (`music.ts:422`); test; Chromium node counts |
| hidden tab skips missed bars | `music.ts:126`; test; Chromium sleep / wake (58 nodes) |
| reverb made once per context | `irs` WeakMap (`music.ts:370-389`) |
| CC0 credits | `clips.json` m_* license "CC0 1.0"; manifest ids / authors match `audio-spec.md` rows |
| clipLoader test knows the music clips | `clipLoader.test.ts` diff |
| GameScene changes minimal | diff: 7 lines |

### Gate

`npm run gate:fast` (VITEST_MAX_WORKERS=3) on the merged tree: typecheck ✓, lint ✓, test:fast 628 files passed (8 skipped),
release:check ✓, exit 0 (box shared with two Chromium probes: load ≈ 8 on 4 cores).

### Not verified

- **Listening: I can't hear.** Mix, level under the effects, groove, the crossfades' feel, and whether L3's pops / pumping are audible.
- Online paths in a browser (no server here): reconnect mid-wave, late joiner, spectating, the mirror's alive count. Code reading only.
- Boss enrage / death → wave crossfade, vote / extract / endless, the Music slider and a real hidden tab (only `loop.sleep()`) in the
  browser. A 25-minute run (2 min observed + code reasoning). The private listening artifact (AC 7) was not opened.

### Review fixes (builder, 2026-12-05)

- **L1** (213d11a): each wave layer keeps the zombie count it last eased to; mid-range it eases only on a change of 2 or
  more, and always reaches its exact 0 / 1. Test: 25 ↔ 26 schedules nothing, 27 does; 11 → 10 reaches 0.
- **L2** (1394f03): `go(track)` with the playing track clears a pending change. Test: go(boss) + go(wave) within one bar:
  the wave goes on, one drone bed.
- **L3** (25c7332): `holdFadeIn` uses `cancelAndHoldAtTime(t)`; without it (older Safari) it re-schedules the same
  fade-in line from now to t. Test: both paths, and the engine's crossfade holds instead of setting 1.
- **N1** (ee79fac): sizes (97 files, 2,065 KB), the header's ease (0.6 s), the budget test title (+ 9.9), T6 ticked; the
  spec notes the 2-zombie rule and that a solo pause keeps the music (main session's call).
