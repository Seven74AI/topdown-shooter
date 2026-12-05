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
- [ ] T6 gate:fast; PR "Story 9.9: adaptive music"; CI green.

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

- 8 music clips, 312 KB; all clips 93 files, 2,036 KB ≤ 3 MB.
- Real Chromium (`?solo`): the build track from the start (drone, far metal, swells), the wave from ~33 s (metal pulse,
  oil drums); listening page: the 60 s run through build → wave → boss → extraction → fade, no errors.
- Ultimate context engine analysis completed - comprehensive developer guide created (written alongside the build).

### File List

- apps/client/src/audio/music.ts, music.test.ts (new); clipLoader.test.ts
- apps/client/src/audio/clips/m_*.mp3 (8 new), clips/clips.json
- apps/client/src/scenes/GameScene.ts; tools/audio/clips.py
- docs/audio/audio-spec.md, docs/audio/audio-decisions.md; docs/audio/proposals/{music-final.html, src/musicFinal.ts, src/page-music-final.html}
