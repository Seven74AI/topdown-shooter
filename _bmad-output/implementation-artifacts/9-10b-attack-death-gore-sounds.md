# Story 9.10b: Zombie attack, death and gore sounds

Status: review

<!-- Created 2026-12-05 by gds-create-story (builder session) from the designer's call ("you can use the sound you
recommend", docs/audio/audio-decisions.md), the R1 page's Round 3 section (docs/audio/proposals/src/r1sounds.ts › R3,
levels-r1.json), 9.4's animation plan (apps/client/src/render/zombieAnimPlan.ts, ZombieView, ZombieDeathView) and the
real client code on story-9-10b. Written alongside the build (non-interactive), so it matches the code. -->

## Story

As a player,
I want to hear a zombie's bite, swipe or grab land, and the bodies hit the ground,
so that the fight sounds as heavy as it looks.

## Context

Story 9.10 left three silent hook points (`apps/client/src/audio/animationSoundHooks.ts`) for the art stories' moments:
attacks (9.4), deaths (9.4) and gore landings (9.5). 9.4 has merged (PR #68); 9.5 has not (sprint-status in-progress).
The designer skipped a pick page: "you can use the sound you recommend" (2026-12-05). The builder's recommendations are
the R1 page's Round 3 rows (section D, https://claude.ai/artifact/6Vmc5GwRvfUbNuPYdMr8kt), loudness-matched there.

## Acceptance Criteria

1. **Attacks** (on `player.damaged` with tag "zombie" and a source zombie, on any survivor), positional at the zombie as
   drawn: Walker bite at +0.06 s (its strike picture, 9.4 AN-A) over a soft flesh thump, two bite recordings (RA 60 %,
   RB 40 %); Runner swipe with the slap at +0.08 s, two slaps; Crawler ankle grab, two grabs (low-passed 3 kHz) + a small
   thump. The Brute's blow (leaving WINDUP), the Spitter's release (`spitter.spat`) and the Bloater keep their 9.10 sounds.
2. **Spitter glob hits a survivor** (`acid.splashed` with `hitPlayerId`): an acid splash that fizzes 0.9 s, positional;
   a woken tab's backlog stays silent (`ACID_SOUND_MAX_AGE_S`).
3. **Bodies hitting the ground** (on `zombie.killed`), positional at the kill: the landing at `zombieAnimPlan.DEATH_S` per
   type (Walker 0.7 s with two recordings 65 / 35 %, Runner 0.6 s after a 0.35 s skid, Crawler 0.45 s soft and
   low-passed, Spitter 0.7 s after a last gurgle); the Brute's knees at 0.3 s and its chest at `BRUTE_DUST_S` (0.62 s, where
   `ZombieDeathView` starts the dust) + a sub. Bloater: none (its burst already sounds). Timings come from the art plan,
   never inline in the hook.
4. **Gore** (9.5 merged 2026-12-05, master 8ba8616): each piece landing on `ZombieDeathView.smear` (once per landing;
   two recordings 70 / 30 % + jitter), and with the gore setting on, the Fire Axe's arm (tear + 3 stump spurts) and the
   Chainsaw's cut at the kill (`goreBlood` with the kill kind). Pool of 3. Set in FxView next to 9.5's own callbacks.
5. **Mixing:** SFX bus; voice limits attacks 3, falls 3 (the nearest; a farther one is skipped); levels = the R1 page's
   normalization × 3.6 (as every 9.10 cue). Recordings only: while a clip is missing these moments stay silent (they made
   no sound before) — `RECORDED_ONLY`.
6. **Clips:** 12 new files through 9.8's loader (fetched after the game starts), credited in `docs/audio/audio-spec.md`;
   all clips within the 3 MB budget (`tools/checks/audioClips.test.ts`).
7. **Overlap:** separate cues and voice pools from 9.10a (teammates' guns) in `recordedSfx.ts`; the smallest change in the
   art files (one getter on ZombieView, nothing in ZombieDeathView / zombieAnimPlan).

## Tasks / Subtasks

- [x] T1 Clips: `tools/audio/clips.py` gains the 12 ids (R1 round-3 slots) and an optional "only these ids" argument, so the
      existing 73 files stay byte-identical; `clips.json` updated (AC 6).
- [x] T2 Cues: `recordedSfx.ts` › voice types `attack` / `fall` (3 each) and 9 cues (`zombie_attack_*`, `zombie_spit_hit`,
      `zombie_fall_*`), the fall placed at `durS` (the clip starts 30 ms before it), the Brute's knees at 0.3 s (AC 1–3, 5).
- [x] T3 Names: `placeholderSfx.ts` › `SFX_NAMES` + `RECORDED_ONLY` (silent fallback) (AC 5).
- [x] T4 Hooks: `animationSoundHooks.ts` › `attackCueFor`, `fallCueFor` (DEATH_S / BRUTE_DUST_S), `zombieAttackSound`,
      `zombieDeathSound`, `spitHitSound`; gore stays TODO(9.5) (AC 1–4).
- [x] T5 Call sites: GameScene's event loop (attacks on any survivor at the drawn zombie, deaths, acid hits);
      `ZombieView.drawnTypeIx(id)` getter (the type the slot was drawn as, kept after the kill) (AC 1–3, 7).
- [x] T6 Tests: `animationSoundHooks.test.ts` (mapping, timings, positions), `recordedSfx.test.ts` (fall / knee placement,
      voice limits, the cue list), `busRouting.test.ts` (covers the new names automatically: SFX bus, recording played).
- [x] T7 Docs: `audio-spec.md` (section + 12 credit rows + sizes), `audio-decisions.md` (picks + the designer's words).
- [x] T7b Gore after 9.5: 4 clips (`z_gore_a/b`, `z_limb_off`, `z_saw_half`), cues `zombie_gore_land/axe/saw`, pool `gore` 3,
      `gorePieceLandedSound` / `goreKillSound`, FxView's two callback lines; ZombieView doc comments fixed (deferred RR2-N3).
- [ ] T8 gate:fast; PR "Story 9.10b: zombie attack, death and gore sounds"; CI green.

## Dev Notes

- **Why GameScene, not the art files:** `player.damaged` (with `sourceZombieId`) and `zombie.killed` already reach the
  event loop where 9.10's hook calls were; the ground time is a constant exported by `zombieAnimPlan`, so the death cue is
  scheduled in the audio graph (`t + durS`) without a per-frame check in `ZombieDeathView`. The strike picture's +0.05–0.06 s
  is inside the attack cue.
- **The type of a dead or biting zombie:** the World's slot can be freed (or reused) by the time the event drains (online:
  the mirror), so the hook reads `ZombieView.drawnTypeIx(id)` — the view's own per-slot bookkeeping, kept after the kill
  (9.4 reads the same array in `killed()`). A slot never drawn reads its last type (default walker): far away anyway.
- **What must be preserved:** 9.10's cues, pools and fallbacks; `fx_acid_hiss` on every splash (the hit adds on top);
  9.8a suspend / resume; no per-frame allocation (the hooks fire per event; `FALLS` / `ATTACKS` tables built once).
- **Woken tab:** attacks / falls have no `ageS`; the voice limits (3 each) cap a backlog burst.

### Project Context Rules

- AGENTS.md §5: no per-frame allocation, no gameplay numbers inline (the timings are the art plan's constants), exact pins
  (no new dependency). §7 NR-1/NR-2: no new saved data, no new browser-only API.

### References

- docs/audio/audio-decisions.md › "Animation timings for 9.10's cues", "9.10b built from the builder's recommendations"
- docs/audio/proposals/src/r1sounds.ts › R3; docs/audio/proposals/levels-r1.json (gains)
- apps/client/src/render/zombieAnimPlan.ts › DEATH_S, BRUTE_DUST_S

## Notes for the merge

- **Shared with 9.10a** (teammates' guns, session story-9-10a): `recordedSfx.ts` — both append to `VOICE_TYPES` /
  `VOICE_LIMITS` and to `CUES` (9.10b's block is the last one in `CUES`, under its own comment); a conflict there is
  keep-both. `placeholderSfx.ts` › `SFX_NAMES` / `RECORDED_ONLY` likewise.
- **Art files:** `ZombieView.ts` gains `drawnTypeIx` (one getter, next to `drawnXs`); nothing in `ZombieDeathView.ts` or
  `zombieAnimPlan.ts`.
- **9.5 (gore):** wired after it merged: FxView's `goreBlood` / `smear` callbacks call the gore sounds (two lines, nothing in
  ZombieDeathView). ZombieView: also the RR2-N3 doc-comment fix (killed() returns "plain" for an in-fire kill until its
  first update; burnt()'s doc moved back above burnt()).
- The branch carries `docs/audio/proposals/**` from `proposal-9-9-music` (the R1 round-3 manifest the clip tool reads, and
  the music proposal page): docs only.

## Dev Agent Record

### Completion Notes List

- 16 clips, 108 KB; all clips 89 files, 1,753 KB of 3 MB.
- Ultimate context engine analysis completed - comprehensive developer guide created (written alongside the build).

### File List

- apps/client/src/audio/animationSoundHooks.ts, animationSoundHooks.test.ts (new)
- apps/client/src/audio/recordedSfx.ts, recordedSfx.test.ts, placeholderSfx.ts
- apps/client/src/audio/clips/z_*.mp3 (12 new), clips/clips.json
- apps/client/src/render/ZombieView.ts (getter), apps/client/src/scenes/GameScene.ts
- tools/audio/clips.py; docs/audio/audio-spec.md, docs/audio/audio-decisions.md
