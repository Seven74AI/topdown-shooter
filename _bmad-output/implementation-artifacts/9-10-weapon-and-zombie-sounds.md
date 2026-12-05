# Story 9.10: Weapon and zombie sounds (real recordings)

Status: review

<!-- Created 2026-12-05 by gds-create-story (builder session, stacked on story-9-8) from epics.md › Story 9.10,
docs/audio/audio-decisions.md (R1 rounds 1 + 2: the full set is picked; "Animation timings for 9.10's cues"), the R1 page
code (docs/audio/proposals/src/r1sounds.ts) and the real client code. -->

## Story

As a player,
I want every weapon and zombie to sound different, with warnings I can hear,
so that I can fight by ear in the dark.

## Re-base on R1

Real CC0 recordings picked by the designer on the R1 page, shaped in code as on the page (pitch / gain / start-offset
jitter, layering, distance and pan, the code street slap and sub thump), through Story 9.8's clip loader and the SFX bus.
Today's procedural cues (`placeholderSfx.ts`) stay as the fallback for every recorded cue: a clip that is missing, late or
fails to decode plays the procedural sound (never silence, never an exception). Budget: 9.8 + 9.10 ≤ 3 MB (9.8 used 943 KB).

## Acceptance Criteria

1. **Weapons (FR86).** Each of the 11 weapons has a distinct fire and reload sound from its pick: Pistol fire RB / reload RA;
   SMG fire RA (RB kept unused for the future "PSSH" SMG variant) / reload RA; Hunting Rifle fire RB / reload RB; Machete
   swing RA or RB (alternating at random) / hit RA, **played alone on a hit** (the clip contains the swing); Shotgun fire
   RB / reload RB **once per shell** (6); Assault Rifle fire RB / reload RA; Fire Axe swing RB / hit RB; Chainsaw cut RB
   (the rev loop) / start RB (on swapping to it); Flamethrower RC (propane roar) and Gas torch RC (high-passed blowtorch
   hiss), distinct loops; Grenade Launcher fire RB / reload RA **once per round** (4); grenade throw RB; blast RA; molotov
   throw RA **+ a swoosh after the lighter flick**; molotov smash RA or RB (alternating). Reloads last the weapon's
   `reloadS` (from the event / balance) and are clearly audible over the music (reload peaks at the v1 targets).
2. **Zombies (FR84).** Walker groan RA/RB, Runner shriek RA/RB, Crawler RC (drag + rasping breath), Spitter gurgle RA on
   its windup + spit on `spitter.spat`, Bloater swelling RA, Bloater blast RB (RA alternate), Brute roar RC (RB
   alternate) on spawn, Brute wind-up RC (a creature growl) when it enters WINDUP with the hit landing as it leaves WINDUP
   (0.5 s from balance).
3. **Behemoth.** Arrival warning RC (rumble + giant steps + roar over the warning time), slam RD (strained roar over the
   slam telegraph, impact on `boss.slammed`), charge RC (accelerating stomps + roar over the charge telegraph, crash on
   `boss.crashed`), throw RC (strain + stone rip over the lift, impact on `boss.thrown_impact`), enrage RC (monster roar).
   Telegraph lengths come from the event (`startTick` → `hitTick`) and the balance JSON, never inline.
4. **Events.** Car alarm RA/RB **one per car** (stable per event), stampede RC (RA alternate), gas leak RA, supply flare
   RA, crate land RC, power failure RA, survivor call for help and thank-you: **one voice per survivor** (man / woman /
   child, the same voice for the call and the thanks), clean recordings (no pitch shift).
5. **Positional.** Zombie, Behemoth and world-event cues use positional volume and stereo pan relative to the listening
   player: full volume within 2 m, silent at 24 m (curve ^1.6), pan = side offset / 12 m, at most ±0.85 (the R1 page's
   rules).
6. **Voice limits.** Per sound type, at most: walker 6, crawler 2, runner 3, spitter 3, bloater 2, brute 2, Behemoth 1
   per cue, each event 1, my gun 6 shots, teammate guns 2 each; a nearer sound replaces the farthest of its type, a farther
   one is skipped; walkers never start within 80 ms of each other. CPU stays flat with 150 zombies (no per-frame
   allocation in the cue checks; nodes only per played sound).
7. **Bus + loader.** Every recorded cue plays on the SFX bus (the 9.8 routing test covers the new names); clips load
   through 9.8's `clipLoader` after the game starts; each recorded cue falls back to its procedural sound while its clips
   are missing / failed.
8. **Hooks from the art stories (no fake events).** Attacks on `player.damaged.sourceZombieId`, deaths on
   `zombie.killed`: wire what exists; gore piece landings (9.5) and death animation moments (9.4) get clearly named TODO
   hooks listed in Notes for the merge.
9. **Budget + credits.** Total 9.8 + 9.10 clip bytes ≤ 3 MB (tested); every new clip credited in
   `docs/audio/audio-spec.md` and `clips/clips.json`.

## Tasks / Subtasks

- [x] T1 Clips: extend `tools/audio/clips.py` with the picked one-shots (MP3 mono 44.1 kHz, 64 kbps, R1 page trims).
- [x] T2 `audio/recordedSfx.ts`: recipes ported from `r1sounds.ts` for the picks, a deterministic jitter LCG (no
  `Math.random`), per-type voice limiter, positional helper, `playRecorded(name, pan, volume)` → boolean.
- [x] T3 `placeholderSfx.ts`: `playSfx` tries the recorded cue first (after its rate limit) and falls back; new names in
  `SFX_NAMES` with procedural fallbacks; recorded loops for the Chainsaw rev, the two flame weapons and the car alarm.
- [x] T4 Call sites: weapon fire / reload / swing / hit per weapon (`weaponLook.ts`, `FxView.ts`), throws, Brute wind-up
  and hit, walker / crawler groans (ZombieView, voice-limited), Behemoth telegraphs (`bossCue.ts`), events
  (`eventMarkers.ts`, `EventView.ts`), positional volume from the listener.
- [x] T5 Tests: recipes cover every pick, fallback per name, voice limits, positional rule, reload per round, machete hit
  alone, molotov swoosh, per-car alarm / per-survivor voice, telegraph timing from the event, budget.
- [ ] T6 Spec + gate:fast + PR (stacked on story-9-8; against master once #67 merges).

## Dev Notes

- Picks and recipes: `docs/audio/audio-decisions.md` (rounds 1 + 2) and `docs/audio/proposals/src/r1sounds.ts` (`R1`,
  `R2`): the shaping numbers (pitch, gains, filters, offsets) are copied from there, so the game plays what was picked.
  The flame reloads were not commented in the rounds: they keep RA (the default) — flagged for review.
- Hook points today: `FxView.handle` (`weapon.fired`, `melee.swung`, `weapon.reload_started` with `reloadS`,
  `weapon.reloaded`, `zombie.hit`), `GameScene` (`zombie.brute_spawned`, `explosion.happened`, `bloater.burst`,
  `spitter.spat` / `acid.splashed`, boss events via `bossCue`, events via `eventCue`, flame loop edges), `ZombieView`
  (Runner / Bloater cues via `ShriekCues`, Spitter gurgle, Bloater swell), `EventView` (car alarm loop),
  `GameScene.ts:868` (`SawClock` rev start/stop).
- Code rules (AGENTS §5): no per-frame allocation (the groan scheduler works on typed arrays), no gameplay numbers inline
  (telegraph lengths from the event ticks / balance), exact pins, Phaser untouched.

## Dev Agent Record

### Agent Model Used

Builder cloud session (Claude Code), 2026-12-05, stacked on story-9-8.

### Completion Notes List

- Ultimate context engine analysis completed - comprehensive developer guide created.
- Clips: `tools/audio/clips.py` gained the 65 picked one-shots (R1 page cut, MP3 mono 44.1 kHz 64 kbps): 702 KB. With 9.8's
  loops: 73 files, 1,645 KB (≤ 3 MB, tested in `tools/checks/audioClips.test.ts`).
- `audio/recordedSfx.ts`: one cue per pick (recipes and shaping copied from the R1 page's `r1sounds.ts` for the picked
  candidate), levels = the page's measured normalization × 0.9 / 0.25, an LCG for the jitter (no `Math.random`), the voice
  limiter (pools per type; the Behemoth and events per cue name; my gun / melee / reload / throws: a new one cuts the
  oldest), the positional helper (`setListener` from GameScene each frame), recorded loops (Chainsaw, Flamethrower, Gas
  torch, car alarm A / B).
- `placeholderSfx.playSfx` tries the recording first (blast rate limit kept) and falls back to the procedural case; 13 new
  `SFX_NAMES` with procedural fallbacks, except `zombie_walker_groan` / `zombie_crawler` (`RECORDED_ONLY`: silent before
  9.10, silent without their clips). `playSfxAt` (positional), `playWeaponReload`, `startFlameLoop(weapon)`,
  `startCarAlarmLoop(pan, variant)`. The clips load from `context()` (the first gesture, in the game).
- Call sites: `weaponLook` (SMG / Hunting Rifle shots, melee hit names), `FxView` (per-weapon recorded reload over the event's
  `reloadS` with the magazine as rounds, the "reloaded" click skipped when the recording played; Chainsaw start on
  `weapon.swapped`; throws on `consumable.used`; molotov smash on `molotov.ignited`), `meleeSound.ts` (a swing that hits
  plays the hit alone), `ZombieView` (positional Runner / Bloater / Spitter cues, Brute wind-up for `windupS` and the hit
  as it leaves WINDUP, walker / crawler groans via `groanCue.ts`), `GameScene` (listener, positional Brute roar, blasts,
  Bloater burst, spit / acid, Behemoth cues with the telegraph length from the event's ticks and the warning from
  `boss.warningS`, events positional with one survivor voice per event), `bossCue` (the slam telegraph cue),
  `EventView` (car alarm per car).
- Separate commit d6dc20d: `voteHidesHud.test.ts` waits for a HUD-ready signal instead of 2.5 s (16.5 → 11.5 s locally).

### Tests

- `audio/recordedSfx.test.ts` (every pick has a cue and its clips ship; fallback while missing / failed; walker 6 / nearer
  steals / farther skipped / 80 ms; gun 6 / oldest cut; Shotgun 6 shells and GL 4 rounds within the reload; survivor voice
  and car alarm variants; Brute windup / slam telegraph lengths), `render/meleeSound.test.ts` (hit alone, miss → swing,
  another player's hit, two swings; groan timing), `busRouting.test.ts` (+ every recorded cue, reload and loop on the SFX
  bus with fake clips, and every one really played its recording), `audioClips.test.ts` (credits, sizes, budget, spec).
  Updated: `bossCue.test.ts`, `weaponLook.test.ts`, `clipLoader.test.ts`, three view tests' `placeholderSfx` mocks.

### File List

- apps/client/src/audio/recordedSfx.ts (new), recordedSfx.test.ts (new), animationSoundHooks.ts (new)
- apps/client/src/audio/placeholderSfx.ts, busRouting.test.ts, clipLoader.test.ts
- apps/client/src/audio/clips/*.mp3 (65 new), clips/clips.json
- apps/client/src/render/meleeSound.ts (new), meleeSound.test.ts (new), groanCue.ts (new)
- apps/client/src/render/FxView.ts, ZombieView.ts, EventView.ts, bossCue.ts, weaponLook.ts (+ their tests: bossCue,
  weaponLook; mocks in zombieCaps, gunfireViews, fog/fogViews)
- apps/client/src/scenes/GameScene.ts
- tools/audio/clips.py, tools/checks/voteHidesHud.test.ts (own commit)
- docs/audio/audio-spec.md

### Notes for the merge

- Stacked on story-9-8 (PR #67): merge master into story-9-10 once #67 merges, then the PR goes against master.
- TODO hooks for the art stories (`apps/client/src/audio/animationSoundHooks.ts`, called from GameScene's event loop):
  `zombieAttackSound` (on `player.damaged` from a zombie, TODO 9.4), `zombieDeathSound` (on `zombie.killed`, TODO 9.4: e.g.
  the Brute's ground hit at 0.62 s), `gorePieceLandedSound` (not called yet: 9.5's gore pieces call it when they land).
  Bodies are empty: no recording was picked for these moments.
- Judgement calls for the reviewer: the flame reloads keep RA (not commented in the rounds); the Behemoth's and the events'
  positional volume has a 50 % floor (team warnings audible anywhere); "teammate guns 2 each" has nothing to limit today
  (only my own weapons sound, unchanged); the Brute's hit sounds whenever it leaves WINDUP (its wind-up always ends in the
  hammer blow in the sim); the Chainsaw start plays when I swap to it.
- Shared files with the art session: `ZombieView.ts` (cue lines and the windup branch only), `FxView.ts` (sound lines only),
  `GameScene.ts` (sound lines + the hook calls).
