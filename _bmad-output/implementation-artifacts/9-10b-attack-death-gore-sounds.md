# Story 9.10b: Zombie attack, death and gore sounds

Status: done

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

## Senior Developer Review (AI)

**Reviewer:** fresh review session, 2026-12-05. One checker (Acceptance Auditor + Edge Case Hunter) on PR #76 head
`a7f6f22`, merged locally with `origin/master` (`713255d`; not pushed). **Verdict: CHANGES REQUESTED** (2 medium, 1 medium
online-only, 3 low, 2 nits). The wiring, voice pools, clip budget, credits and the 9.10a overlap are sound; the problems
are in when and how loud the recordings play.

### Gate and checks run

- `VITEST_MAX_WORKERS=3 npm run gate:fast` on the merged tree: **pass** (typecheck, lint, unit 616 files / 5974 tests
  passed, 58 skipped; release:check build + cheat scan pass).
- Touched tests: `apps/client/src/audio/**` + `tools/checks/audioClips.test.ts`: 11 files / 50 tests pass.
- 9.10a overlap (PR #75 head `5b24950`) test-merged onto the merged tree: conflicts in `recordedSfx.ts`
  (`VOICE_TYPES` / `VOICE_LIMITS`) and `docs/audio/audio-spec.md` (voice-limit line, the new sections) are **keep-both**
  only (`VOICE_TYPES` = …, "voice", "mate", "attack", "fall"; limits `mate: 2` + `attack: 3, fall: 3`). `placeholderSfx.ts` and
  `recordedSfx.test.ts` auto-merged. With that resolution the audio tests (50) and `tsc -p apps/client` pass.
- Real Chromium (own Vite config on port 5391, `?solo&wavemix=…`; every `AudioBufferSourceNode.start` logged with its clip
  and lead): Runner hits → `z_swipe` at +0 and a slap at +0.08 (13 hits); Walker hits → `z_bite_a`/`z_bite_b` at +0.06
  (8 / 2) + `z_flesh_hit_a` at +0.05 (10 hits); killing 12 zombies through the shared `killZombie` → `z_fall_a`/`z_fall_b` at
  +0.67 (Walker, Spitter), +0.42 (Crawler), `z_skid` at +0.25 (Runner), Brute knee `z_fall_a` at +0.30 and `z_fall_heavy`
  at +0.59; no page errors. Crawler grabs were not reached (Walkers downed the survivor first).
- Clip onsets and peaks measured by decoding the shipped MP3s (ffmpeg → numpy; first sample within 12 dB of the clip's peak).
- Licences: all 12 Freesound ids queried on the Freesound API: CC0 1.0 (`publicdomain/zero/1.0`).

### Findings

**M1 (medium) — the landings and the main Walker bite play 0.2–0.65 s late; the Crawler's fall and the Brute's knees are
cut before their impact.** `recordedSfx.ts:386` assumes "its transient is a few ms in" (`FALL_LEAD_S` 0.03), but the clips
keep the R1 page's cut (onset at −36 dB, so a quiet pre-roll stays in). Measured impact (first −12 dB sample / peak):
`z_fall_a` 0.557 / 0.681 s, `z_fall_b` 0.208 / 0.395 s, `z_fall_heavy` 0.332 / 0.378 s, `z_bite_a` 0.225 / 0.313 s
(`z_bite_b`, `z_flesh_hit_*`, `z_grab_*`, `z_swipe` start within 0.06 s: fine). Effects (`recordedSfx.ts:515–524`):
- Walker (65 %, `z_fall_a`) and Spitter: the thud lands at ≈ 1.23–1.35 s instead of 0.7 s (the body is already fading,
  `ZC` 0.8–1.2 s), and it sits inside the `dur 0.7 / fade 0.2` tail, so it is 30–90 % faded (in-window peak −13 dB vs
  −1.5 dB for the clip). Walker `z_fall_b`: ≈ 0.88–1.06 s.
- Crawler: `z_fall_a` at rate 0.85 for 0.5 s plays only 0.425 s of buffer → the impact (0.557 s) never plays; what is
  left is pre-roll at −35…−40 dBFS × 1.17 ≈ inaudible. (The page's RB crawler also layered `gore_land`, which carried
  its peak; it is not shipped.)
- Brute knees: `z_fall_a` at rate 0.8 for 0.3 s = 0.24 s of pre-roll × 0.45 → inaudible. Brute chest: `z_fall_heavy`
  impact at 0.59 + 0.33 / 0.85 ≈ 0.98 s, after the dust (0.62 s) and after the fall ends (`DEATH_S.brute` 0.8). Only the
  sub at 0.62 s is on time.
- Walker bite (60 %, `z_bite_a`): the crunch at ≈ 0.29–0.37 s, not at the strike picture (0.06–0.16 s; out by 0.42 s).
AC 1 / AC 3 ("at its strike picture", "the landing at `DEATH_S`") are not met for these. **Minimal fix:** skip each
clip's pre-roll with `offset_()` so its impact is at ≈ +0.03 s (z_fall_a ≈ 0.52, z_fall_b ≈ 0.18, z_fall_heavy ≈ 0.30,
z_bite_a ≈ 0.20), or schedule `t + landS − impactS / rate`; keep `dur` long enough to include the impact. Pin it with a
test: a per-clip `IMPACT_S` table (or `onsetS` written into `clips.json` by `clips.py`) checked against the decoded clip,
so a re-cut can't drift. Then re-level (M2).

**M2 (medium) — the Walker's 35 % fall variant plays ≈ 12 dB louder than the main one.** `zombie_fall_walker`
(`recordedSfx.ts:519`) uses one cue gain, 2.4566 = the page's **RB** normalization (`RB:r3_fall_walker` 0.6824 × 3.6) for
both `z_fall_a` (the RB recording) and `z_fall_b` (the **RA** recording, whose page gain was 0.1673 × 3.6 = 0.6023).
In the cue's 0.7 s window `z_fall_b` peaks at −1.4 dBFS and `z_fall_a` at −13 dBFS → one Walker death in three (the most
common zombie) is ≈ 11.6 dB (≈ 4×) louder; pre-bus ≈ +6 dBFS. **Minimal fix:** a per-variant gain inside `play`
(`opts().gain_(0.6023 / 2.4566)` for `z_fall_b`, or the cue gain at RA's and a boost for `z_fall_a`); after M1 changes the
window, re-measure both (the other cues' variants were checked: bites 0.859 / 0.888, grabs 0.665 / 0.667: within 0.3 dB).

**M3 (medium, online only) — a teammate's bite off my horde view plays at a stale position and type, possibly next to
me.** `GameScene.ts:2390–2393` reads `zombieView.drawnTypeIx(zid)` / `drawnXs[zid]` for every `player.damaged` (global
on the wire, `eventInterest.ts:31`) and every `zombie.killed` (global). Online, the mirror only holds zombies in my horde
view (`viewRect`: 24 × 13.5 m + 4 m margin) while the positional curve reaches `POS_SILENT_M` 24 m, and the ZombieView
slot (`netId & 0xff`) keeps the last zombie drawn there. Scenario: I killed a Walker at my feet in slot 17; the server
reuses slot 17 for a Runner that bites my teammate 15 m north (off my view vertically, inside 24 m) → a full-volume Walker
bite plays where the old Walker died, at my feet. For kills off-view the position is right (e.x/e.y) but the type is
stale (a stale Bloater type mutes it; a stale Walker on a Bloater adds a fall). Solo is not affected (every alive zombie is
drawn each frame, fog-hidden ones included). **Minimal fix:** a ZombieView predicate `shownRecently(id)` (the same rule
`killed()` uses: `shownFrame[id] === frame`, or gone within 3 frames) and skip the attack / fall sound when it is false
(or, for attacks, fall back to the bitten player's position and skip when the type is unknown). Not reproduced in a
browser (needs a server + two clients); code reading only.

**L1 (low) — pending falls play after Back to lobby / restart.** A fall is scheduled up to 0.67 s ahead (Brute sub at
0.62 s, tail to ~1.8 s); `GameScene`'s SHUTDOWN handler (`GameScene.ts:1044`) stops no SFX voices, so a body lands in
the lobby. Same pre-existing class as 9.10's Brute windup. Fix: on shutdown `stopVoices("fall", now)` and
`stopVoices("attack", now)` through a small `placeholderSfx` export (the gain ramps to 0, so not-yet-started sources stay
silent).

**L2 (low) — a woken tab or a hidden-tab suspend.** Attacks / falls have no `ageS` gate: a backlog drains as up to 3 bites
+ 3 falls at once on wake (the story accepts this, Dev Notes). Under 9.8a's suspend, a fall scheduled just before hiding
starts on resume (context time is frozen), so ≤ 3 thuds play a moment after the tab returns. Optional fix: gate both on
`ageS` like acid (NetSimHost sets it for the kinds it lists) and stop the two pools on hide.

**L3 (low) — the kill sound plays when no death animation does.** `ZombieView.killed()` (`ZombieView.ts:865`) skips the
animation for a slot not drawn this frame / just gone and when the death cap is full; the fall sound still plays. Fine
inside the voice limit; M3's predicate would also align the two.

**N1 (nit)** — AC 3 "timings come from the art plan": `SKID_S` 0.35 and `BRUTE_KNEE_S` 0.3 (`recordedSfx.ts:389, 391`)
are inline copies of art values (zombieAnimPlan has only `RUNNER_SKID_M`, a distance, and a comment for the knees). Export
them from `zombieAnimPlan` when 9.5 next touches it, or note them as audio constants.

**N2 (nit)** — stampede contact damage (`stampede.ts:349`, tag "zombie", the Runner's id) now plays a Runner swipe per
player contact; inside the 3-voice pool and arguably right. Rescued NPC survivors (6.10 `damageSurvivor`) emit no
`player.damaged`, so their bites stay silent: "any survivor" means players. Worth one line in the spec.

### What is correct (E8-A3: each claim with its evidence)

| Claim (task / notes) | Evidence | Result |
|---|---|---|
| Attacks on any survivor, at the drawn zombie | `GameScene.ts:2390–2392` (no `localId` filter, `tag === "zombie"`, `drawnXs/Ys`); Chromium: 13 Runner + 10 Walker hits → cues | ✓ (solo); online stale case = M3 |
| Never for barricade bites | only `damagePlayerBy` emits `player.damaged` (`damage.ts:48`); barricades take building damage | ✓ |
| Brute blow / Spitter release / Bloater not doubled | `attackCueFor` → null for brute/spitter/bloater (test); acid is tag "acid" src −3 (`spit.ts:220`); Bloater is "explosion" | ✓ |
| Fall at `DEATH_S` / `BRUTE_DUST_S`, clip 30 ms before | code `recordedSfx.ts:386–387`; probe leads 0.67 / 0.42 / 0.59 / skid 0.25 / knee 0.30 | ✓ scheduling; ✗ "transient a few ms in" (M1) |
| Levels = page normalization × 3.6 | each cue's gain = `levels-r1.json` RA/RB × 3.6 (checked all 9) | ✓, except the Walker fall variant (M2) |
| Voice pools attack 3 / fall 3, bounded | `VOICE_LIMITS`, `recordedSfx.test.ts` (4th bite skipped); `takeVoice` returns null before any node is made; 12 kills at once → 7 fall cues started, older ones faded by stealing | ✓ |
| No per-frame / per-tick allocation | hooks run per event; `FALLS` / `ATTACKS` built once at module load; `drawnTypeIx` is one arrow per ZombieView | ✓ (Web Audio nodes per played cue, as every 9.10 cue; not disconnected explicitly, same as 9.10) |
| Recordings only, silent fallback | `RECORDED_ONLY` + the `break` cases in `placeholderSfx.ts`; `busRouting.test.ts:117` skips them | ✓ |
| Art files: one getter only | diff: `ZombieView.ts:119–120` only; `ZombieDeathView.ts`, `zombieAnimPlan.ts` untouched | ✓ minimal and safe (reads `typeIx`, which `killed()` also reads; never written) |
| Gore hook inert until 9.5 | `gorePieceLandedSound` has no caller (grep); body writes two numbers only | ✓ |
| `lastHookCall` removed safely | no reference left in `apps/client`, `tools` (grep) | ✓ |
| 12 clips 79 KB; 85 files 1,724 KB ≤ 3 MB, tested | `clips.json` sums: 12 / 78.7 KB, 85 / 1,723.6 KB; `audioClips.test.ts` passes | ✓ |
| Credits for the 12 (CC0 only) | `audio-spec.md` rows; Freesound API licence for all 12 ids = CC0 1.0 | ✓ |
| clips.py keeps existing files byte-identical | PR diff: 12 new MP3s only, `clips.json` appends only; the `only` path copies old credits | ✓ (the tool was not re-run) |
| 9.10a overlap is keep-both | test merge above | ✓ |

### Not verified

- **Hearing:** I can't hear; loudness and timing come from decoded-sample measurements and the logged schedule, not
  listening. The designer (or a session that can listen) should check the fixed M1/M2 cues.
- Online: M3 and teammates' bites from a second client; kills during the extraction cinematic / Results; Back to lobby
  with a fall pending (L1 from code reading); a real hidden tab with 9.8a's suspend (L2 from code reading).
- Crawler grab, Spitter acid hit and burnt / explosion kills were not exercised in the browser (code reading: burnt and
  blast kills go through `killZombie` → `zombie.killed`, so they get a fall like any kill).
- Phones (Android Chrome, iOS Safari).

### Review fixes (builder, 2026-12-05)

One commit each (L1 + L2 share one function: one commit), each with a test:

- **M1** (15a7f90): `tools/audio/clips.py --impacts` writes `apps/client/src/audio/clipImpacts.ts` (the loudest 10 ms of
  each timed clip, decoded from the shipped file: z_fall_a 0.674, z_fall_b 0.386, z_fall_heavy 0.368, z_bite_a 0.31,
  z_bite_b 0.227, z_grab_b 0.684, z_skid 0.15 s…). Cues skip the pre-roll (`offset = impact − 30 ms`) and start 30 ms
  before their moment (`landAt`), so the impact lands on it; durations now reach the impact (the Crawler's included). The
  R1 page's round-3 recipes use the same table and timing; re-measured there: Walker fall 2.46 → 0.60, Crawler fall
  1.17 → 0.42, Spitter fall 1.69 → 0.60, Brute fall 1.04 → 0.70, Walker bite 0.86 → 0.66, Runner 0.76 → 0.50 (× 3.6 as all
  cues). The acid hit keeps its start (the splash comes first; its loudest part is the fizz). Test: every impact lands on
  its moment (fall at DEATH_S, Brute knees 0.3 / chest 0.62, bite at +0.06; the Crawler's reaches its impact).
- **M2** (see the commit after 15a7f90): `VARIANT_GAIN` (RB / RA from the page): z_bite_b × 1.595, z_grab_b × 1.004,
  z_fall_b × 1.009. Test: the two bites' clip gains differ by exactly that ratio.
- **M3**: `ZombieView.shownRecently(id)` (killed()'s rule, beside it; killed() untouched); GameScene plays the attack /
  fall only when it holds. Test (zombieDeath.test.ts): never drawn → no; drawn → yes; gone 1 frame → yes; 5 → no.
- **L1 + L2**: `stopZombieMomentSounds()` (attack, fall, gore pools: 15 ms fade, slots freed) at the scene's shutdown and in
  9.8a's hide / pagehide handlers before the suspend. Test (busRouting): after each stop the pool is free (mutation-checked).
- **N1** (0dc370d): `RUNNER_SKID_FROM_S`, `RUNNER_SKID_S`, `BRUTE_KNEES_S` exported by `zombieAnimPlan` (used there too);
  the audio reads them (the skid is now 0.3 s, the plan's, not 0.35).
- **N2**: spec notes (a stampede plays a Runner swipe; bites on rescued NPCs stay silent).

### Re-review 1 (narrow, 2026-12-05)

Scope: `12d34e6` (gore sounds after 9.5), `15a7f90` (M1), `bff9f27` (M2), `e89bee1` (M3), `bbaa2bf` (L1 + L2),
`0dc370d` (N1), `ece42e0` (N2 docs), at head `be0aa57`. No fresh full gate. Touched tests (`apps/client/src/audio/**`,
`zombieDeath.test.ts`, `zombieAnimPlan.test.ts`, `audioClips.test.ts`): 13 files / 79 tests pass. Real Chromium (own Vite
config on port 5391, `?solo&wavemix=…`, every buffer start logged, `ZombieView.shownRecently` / `killed` wrapped to log
their results). **Verdict: CHANGES REQUESTED, 1 high (a regression from the M3 fix).**

**RR1-H1 (high): the M3 gate mutes most on-screen body falls (and every fog-hidden attack and fall).** In GameScene's drain
loop `this.fxView?.handle(e)` runs first; for `zombie.killed`, FxView calls `ZombieView.killed()`, which on a started
death does `img.setVisible(false)` (`ZombieView.ts` › `killed`, "the dying body takes over at once"). Then the hook asks
`shownRecently(id)` (`GameScene.ts`, the 9.10b block): `drawn` needs `img.visible` (now false), and `justGone` needs
`goneFrame === shownFrame + 1`, which only the next update writes (stale, e.g. −9) → **false → no fall**. The result is
the reverse of what's wanted: the fall plays only when the death animation did not start (`killed()` returned null:
pictures not ready, or the cap is full), or when the kill drained a frame after the World dropped the zombie.
Chromium probe (kills one at a time, logged per kill):
- kill outside the frame loop: Walker `killed→"plain"`, `shownRecently→false`, **no fall**; Spitter the same; Crawler /
  Brute `killed→null`, `shownRecently→true`, fall plays; Runner / Crawler drained a frame late (`gone = frame`) → plays.
- kill inside the frame (`preupdate`, like a sim kill): Walker, Runner, Spitter `"plain"` → `false` → **silent**;
  Crawler, Brute `null` → fall plays.
Also, a fog-hidden zombie (vis ≤ 0 → `img.setVisible(false)` in `update`, `shownFrame` still set) fails `drawn`, so in fog
and blackouts (6.3) a zombie biting you, or dying, is silent; before M3 they sounded, and hidden walkers' groans are heard
by design (S2 a). The unit test (`zombieDeath.test.ts`, "shownRecently") never calls `killed()` before asking, so it
misses this.
**Minimal fix:** drop the visibility term: `drawn = shownFrame[id] === frame`, `justGone = goneFrame[id] === shownFrame[id] + 1
&& frame − goneFrame[id] ≤ 3` (the slot's type and place are the zombie's whether or not its image is visible). Or
read `shownRecently` before `fxView.handle(e)`, but that still misses fog-hidden zombies. Test: `update` → `killed(id)` →
`shownRecently(id)` is true; a fog-hidden drawn zombie is true; the stale off-view case stays false.

**RR1-L1 (low): a blast that leaves no body still plays a body fall.** With gore on, a non-Brute `blast` kill is
`goreBody.gone` (`zombieAnimPlan.ts` › `goreBody`): 6 pieces (3 on `?fx=low`) fly and land (each a `zombie_gore_land`),
and no body is drawn, but `zombieDeathSound` still schedules the type's fall at `DEATH_S`. Fix: skip the fall when the
kill's kind is "blast" with gore on and the type is not a Brute (FxView knows the kind: `killed()` returns it), or
accept it as the torso landing.

**RR1-N1 (nit): "the halves' landings are piece landings" is not true.** `animationSoundHooks.ts` (header) and the
`recordedSfx.ts` comment above the gore cues say so, but a Chainsaw kill of a Walker / Runner / Spitter draws the halves in
`drawHalves` with no flights (`goreFlights` puts no piece for those), so no `smear` fires: the saw kill is the tear +
the normal body fall (fine by ear; fix the comments). Crawler (head) and Brute (arm) saw kills do fly a piece.

**RR1-N2 (nit): two variant levels not matched.** `zombie_attack_runner` plays `z_flesh_hit_b` at the RA gain (0.4994),
while the page's RB recipe (the B slap) normalises to 0.7723 (≈ −3.8 dB); `zombie_gore_land` plays `z_gore_b` (30 %) at the
RA gain 0.4342 vs RB 0.599 (≈ −2.8 dB, inside its 0.7–1.0 level jitter). Add them to `VARIANT_GAIN` if wanted.

**RR1-N3 (nit): "loudest 10 ms" is not always the onset.** `IMPACT_S` matches the shipped files exactly (recomputed for
all 16 from the decoded MP3s), and the falls / bite A / Brute now land at ≈ +0.03 s (z_fall_a 0.674, z_fall_b 0.386,
z_fall_heavy 0.368, z_bite_a 0.310: their −12 dB onsets are 0.06–0.18 s earlier, inside the swell, fine). But for
`z_bite_b` (onset 0.009 s, flat −16…−21 dB to 0.35 s) the skip of 0.197 s drops the bite's start, and for `z_grab_b`
(the grab at 0.05–0.35 s, a louder rustle at 0.6–0.7 s) the skip of 0.654 s plays only the last ≈ 0.25 s. Consider an
onset rule (first 10 ms within 6 dB of the loudest) for those two, or leave them (still on time).

**Checked and fine (E8-A3):**

| Claim | Evidence | Result |
|---|---|---|
| IMPACT_S generated from the shipped files | `clips.py` › `impact_s` (loudest 10 ms RMS); recomputed for all 16 clips: identical to `clipImpacts.ts` | ✓ |
| Impact lands ≈ +0.03 s after the moment, `dur` includes it | `landAt(t, atS)` + `offset_(IMPACT − 0.03)`; at rate r the impact comes 0.03 / r later (≤ 0.035 s); dur 0.5–0.7 s after the offset covers it (Crawler: 0.425 s of buffer from 0.644 contains 0.674); Brute knee now plays the impact at 0.45 × lp 1.5 kHz | ✓ |
| Re-levelled on the R1 page; per-variant gains (M2) | `levels-r1.json` r3 gains × 3.6 = each cue gain (walker attack 0.6566, falls 0.5963 / 0.4224 / 0.7027, gore 0.4342 / 0.8558 / 0.8119); `VARIANT_GAIN` = RB/RA (bite 1.595, grab 1.004, fall 1.009); in-window peaks of z_fall_a / z_fall_b now −1.5 / −1.4 dB | ✓ (two nits: N2) |
| Gore piece sound once per landing, bounded | `GorePieces.place`: `landCb` once when `air` goes 1 → 0; pieces capped by `maxGorePieces` (`?fx=low` halves it; low blast = 3 pieces); `gore` pool 3 (nearest), hold 0.5 s | ✓ |
| Gore gated like M3, positional | smear / goreBlood fire only from a started death (drawn zombie); world coordinates of the landing / kill | ✓ |
| Axe / Chainsaw moment only with gore on, not doubled | FxView: `goreKillSound` only `if (gore)`; `goreBlood` once per death start; axe/saw cues are different moments from the fall | ✓ (blast case: RR1-L1) |
| L1 / L2: stop on scene end and page hide | `stopZombieMomentSounds()` in SHUTDOWN and in `onPageVisibility` (hidden) / `onPageHide`: fades only the attack / fall / gore pools (loops, ambience, boss untouched); a fall scheduled later starts into a gain ramping to 0 (the ramp runs on resume, ≈ 50 ms) | ✓ (no new node kinds; same per-play nodes as before) |
| N1 art plan's times | `RUNNER_SKID_FROM_S`, `RUNNER_SKID_S`, `BRUTE_KNEES_S` exported and used by both `deathAt` and the cues | ✓ |
| Budget ≤ 3 MB with the 4 gore clips | `clips.json`: 89 files, 1,753 KB; `audioClips.test.ts` passes | ✓ |
| Credits CC0 (4 new) | Freesound API: 495118, 522159, 641046, 414296 are CC0 1.0; ids = R1 manifest gore_land A/B, limb_off B, saw_half A; rows in `audio-spec.md` | ✓ |
| Attacks after M3 | probe: 11 Runner hits → swipe + slap at +0.05 (lead) | ✓ (fog case: RR1-H1) |

**Not verified:** listening (I can't hear); gore piece landings and the Axe / Chainsaw cues in a browser (not triggered:
code reading + unit tests); online (M3's stale-slot case needs a server + two clients); a real hidden tab.

### Re-review 1 fixes (builder, 2026-12-05)

- **RR1-H1** (146a584): `shownRecently` drops the visibility term (`killed()` hides the image first; the fog hides it):
  drawn = `shownFrame === frame`, justGone = `goneFrame === shownFrame + 1 && frame − goneFrame ≤ 3`. Tests: update →
  killed() → true; a fog-hidden drawn zombie → true; never drawn / gone 5 frames → false (fails with the old rule).
  Chromium probe (dev build, `?solo`, spawned next to my survivor, drawn, then killed in frame): Runner → `z_skid` ×1,
  Spitter → `z_spitter` + `z_fall_a`, Walker → `z_fall_b`; no errors.
- **RR1-L1** (d84656f): `zombieDeathSound(…, weapon)` skips the fall when 9.5's `goreBody(type, killKindOf(weapon), gore)`
  says the body is gone (a non-Brute gore blast); Blood only and the Brute keep it. Test. (A nameless online blast kill
  reads "plain" at kill time, as in `killed()`: it keeps its fall.)
- **RR1-N1** (a551853): comments (and the spec): a Walker / Runner / Spitter cut in two falls in place, no landing.
- **RR1-N2** (1ff7aa3): `VARIANT_GAIN` + z_flesh_hit_b × 1.547, z_gore_b × 1.38 (page RB / RA). Test (the two slaps).
- **RR1-N3** (8da7396): `clips.py --impacts` uses the onset (first 10 ms within −12 dB of the loudest) for z_bite_b (0.0)
  and z_grab_b (0.049): their starts are kept; the others keep the loudest 10 ms. Levels unchanged (no duration cut).

### Re-review 2 (narrow, 2026-12-05)

Scope: `146a584` (RR1-H1), `d84656f` (RR1-L1), `a551853` (N1 docs), `1ff7aa3` (N2), `8da7396` (N3), at head `57bd0c4`. No
fresh full gate. Touched tests (`apps/client/src/audio/**`, `zombieDeath.test.ts`, `zombieAnimPlan.test.ts`,
`audioClips.test.ts`): 13 files / 81 tests pass. Real Chromium (port 5391, buffer starts logged, `shownRecently` /
`killed` wrapped). **Verdict: APPROVED for the high (RR1-H1 fixed); 2 lows + 1 note left for the main session.**

**RR1-H1: fixed.** Probe, 10 kills per run (two of each type), every kill logged:
- in-frame kills (`preupdate`, like a sim kill): 10 / 10 exactly one fall each (Walker / Spitter `z_fall_*`@0.67,
  Runner `z_skid`@0.3, Crawler `z_fall_a`@0.42, Brute knee @0.27 + chest @0.59), `shownRecently` true after `killed()`
  hid the image (`vis false`);
- kills between frames: 10 / 10 one fall each;
- `?blackout=5`: 10 / 10 one fall each;
- forced fog (the screen fog's `visibility` → 0, 9 zombies fog-hidden): 11 Runner hits played swipe + slap (fog-hidden
  attacks are heard again); fog-hidden kills drained in the same frame play their fall (2 / 2).
- Stale off-view slot (online): still blocked. `drawn` = the slot was drawn this frame; `justGone` = it left within 3
  frames. A different net id in the same slot needs the slot freed and reused, which waits `ZOMBIE_SLOT_HOLD_TICKS`
  (20 ticks) server-side, and the kill / spawn events drain at the same render tick as the mirror (`killAt`), so a
  stranger can't hit the 3-frame window. Residual: a woken tab's backlog (one frame drains many ticks while
  `this.frame` is the last pre-sleep frame) could let a reused slot's backlog bite through with the old occupant's
  type / place, inside the attack pool of 3 (note RR2-N1).

**RR1-L1: fixed for named blasts.** Probe with `grenade_launcher` kills, gore full: Runner / Spitter (`blast`) → piece
landings (`z_gore_*`, 3–4) and no fall; Brute → knee + chest fall (it keeps its body); Walker / Crawler whose death didn't
play → nothing. Unit test covers Blood-only (body kept → fall).

**N1 / N2 / N3: fine.** Comments now say the halves fall in place. `VARIANT_GAIN` z_flesh_hit_b 1.547 (= 0.7723 / 0.4994)
and z_gore_b 1.38 (= 0.599 / 0.4342) match the page. `IMPACT_S` z_bite_b 0.0 / z_grab_b 0.049 recomputed from the
shipped files with the new onset rule (identical); the bite B starts at +0.03 (onset 0.009 → lands +0.039), the grab B
keeps its tug.

**RR2-L1 (low): a fog-hidden zombie whose kill drains one frame late gets no fall.** Forced-fog probe: Runner, Spitter,
Brute kills drained at `frame = shown + 1` → `shownRecently` false (`goneFrame` stayed −9), no fall. The image-hide loop
at the end of `ZombieView.update` writes `goneFrame` only for a *visible* image (`if (img?.visible && shownFrame !== f)`),
so a fog-hidden slot never gets `justGone`. (Visible zombies drained late work: `goneFrame` is written.) In normal play
sim kills drain in the frame of their tick, so this is the edge `killed()` describes ("a kill made between two ticks");
`killed()` skips the death animation there too, as before. Minimal fix: in that loop, write `goneFrame[id] = f` for any
image whose `shownFrame[id] === f − 1`, visible or not (hide it only when visible), plus a test (fog-hidden, kill, update,
then `shownRecently` true).

**RR2-L2 (low): online, a consumable blast still plays a fall for a body that is gone.** The fix reads the kind from
the weapon name (`killKindOf(weapon, false)`), but online kills by hand grenades, mines, gas leaks and Bloater blasts come
with `weapon` "" (`weaponOf` maps only weapon ids), and `ZombieDeathView.begin` makes such a nameless kill a `blast` by
the blast's reach on its first update, after the sound was scheduled. Fix options: schedule the fall from
`ZombieDeathView.begin` (the kind is settled there), cancel it when `begin` finds `gone`, or accept it.

**RR2-N1 (note): woken-tab backlog** (see above): a reused slot's backlog bite can use the previous occupant's type and
place. Bounded by the attack pool of 3; an `ageS` gate on attacks (as acid) would close it with L2 of the first review.

| Claim | Evidence | Result |
|---|---|---|
| shownRecently without the visibility term | `ZombieView.shownRecently` diff; unit test (`killed()` then `shownRecently`, fog-hidden); probes above | ✓ (late-drain fog edge: RR2-L1) |
| Stale off-view slot still blocked | 3-frame window vs 20-tick slot hold; same-render-tick events and mirror | ✓ (backlog note) |
| No fall when a gore blast left no body | `zombieDeathSound` + `goreBody(...).gone`; probe | ✓ for named blasts (RR2-L2 online) |
| Variant gains = page RB / RA | levels-r1.json r3 gains | ✓ |
| Onset rule for z_bite_b / z_grab_b | `clips.py` `ONSET_IDS`; recomputed 0.0 / 0.049 | ✓ |

**Not verified:** listening; online (two clients); a real hidden tab and its backlog.

### Re-review 2 fix (builder, 2026-12-05)

- **RR2-L1** (95f9bee): `ZombieView.update`'s image-hide loop writes `goneFrame[id] = f` for any slot drawn last frame
  (`shownFrame === f − 1`), visible or not; it hides only visible images. Test: fog-hidden Runner, kill, update →
  `shownRecently` true; 4 frames later → false (fails without the fix).
- RR2-L2 and RR2-N1: accepted by the main session, logged in deferred-work.

### Main session close-out (2026-12-05)

- Designer delegated the picks ("you can use the sound you recommend"); built from the builder's round-3 recommendations; gore wired after art 9.5 merged.
- Review: CHANGES (M1 pre-roll, M2 variant gain, M3 stale slot online, L1/L2, N1/N2) → fixed; re-review 1: HIGH RR1-H1 (M3's gate muted on-screen and fog falls) + lows → fixed; re-review 2 (cap exception for the high): APPROVED. RR2-L1 (fog-hidden late drain) fixed in 95f9bee and checked by the main session (diff read, test added, PR CI green on 0737531). RR2-L2 / RR2-N1 accepted, in deferred-work.
- Merged PR #76 with a merge commit.
