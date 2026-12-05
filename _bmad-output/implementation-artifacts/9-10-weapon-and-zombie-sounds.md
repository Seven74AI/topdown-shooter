# Story 9.10: Weapon and zombie sounds (real recordings)

Status: done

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

## Senior Developer Review (AI)

Reviewer: fresh cloud session (one checker: Acceptance Auditor + Edge Case Hunter), 2026-12-05. Scope: what 9.10 adds
(`git diff origin/master...origin/story-9-10`; #67 merged at 11:59, so the base is master). Tree reviewed: PR #70 head
`2e2d9f9` (= cb543f5 + master merged), local, nothing pushed but this file.

**Verdict: CHANGES REQUESTED** (3 medium, 5 low, 3 nits). The recordings, mapping, voice limiter, fallback, loops and
budget are sound; the mediums are about what the player hears online, while spectating, and at the end of a reload.

### Findings

**M1. The Machete / Fire Axe hit clip never plays online** (`render/meleeSound.ts:9-40`, `FxView.ts:165,248,467`).
`MeleeSoundGate` needs my `zombie.hit` in the same frame as my `melee.swung`. Online my swing is the local immediate event
(`sim/NetSimHost.ts:946-956`: no hits on it) and my server `zombie.hit` is drained when the render tick reaches it (RTT +
interpolation later; `NetSimHost.ts:174-177`); `flush()` runs every frame, so the swing always sounds and the late hit finds
`pending === ""`. Offline it works (Chromium, `?loadout=machete`: 12 × `w_machete_hit`, 0 swings; Fire Axe 7 swing + 7 hit
clips = 7 `weapon_axe_hit`). AC 1 ("played alone on a hit") fails in online play. Minimal fix: predict the hit locally in
`NetSimHost.localAttack` (any mirror zombie inside `arcDeg` / `rangeM` from the predicted position, the same test the
sim uses) and pass it to the gate, or hold the pending swing until my server hit arrives, capped (~250 ms); add a NetSimHost
test.

**M2. While out (spectating), the listener is my body, not the camera** (`scenes/GameScene.ts:2491-2494` vs `2531-2535`).
`setListener` takes `host.world.players.get(localId)`; when out, the camera follows `spectateTarget` (and during the
extraction cinematic the director's shot). The zombie cues are still gated to the camera's view (`ShriekCues`, the
gurgle, the swell, the bursts), but their volume and pan come from my corpse: spectating a teammate more than 24 m away,
every zombie cue on screen is silent, and the pan is from the wrong point. Minimal fix: after the camera is placed, call
`setListener(camX, camY)` (the spectated survivor / shot centre); keep my survivor when alive or downed.

**M3. Reloads don't last the weapon's `reloadS`** (AC 1; `audio/recordedSfx.ts:258-261, 282-291`; `FxView.ts:173-183`).
`reloadOne` ignores `a.durS` (it only sets the voice hold); the clips are Pistol 1.40 s (reload 1.0), SMG 2.00 (1.6),
Hunting Rifle 1.13 (2.5), AR 1.39 (2.0), Flamethrower 1.22 (3.0) (`clips/clips.json`). The pistol / SMG sound runs into
the next shots; the rifle / AR / flame sound stops 0.6-1.8 s before the gun is ready, and `reloadRecorded` drops the
"reloaded" click, so nothing tells the ear when the weapon is ready. The completion note "recorded reload over the
event's `reloadS`" holds only for the Shotgun / Grenade Launcher (`perRound`). The art session's timing
(`audio-decisions.md`: reloads last exactly `reloadS`) is the target. Minimal fix: place each one-clip reload so it ends at
`durS` (start at `t + max(0, durS - len)`, or cut it with `dur = min(len, durS)`), or keep the `weapon_reloaded` click at
the end when the clip is shorter; add a test per weapon.

**L1. A cancelled reload keeps sounding** (`combat/firing.ts:141` swap cancels it, `player/hold.ts:41` out / hold resets
it). Nothing stops the reload voice: after a swap, going down or out, the Pistol / SMG reload keeps playing for up to
1.4-2.0 s. Chromium: Hunting Rifle reload, swap at ~0.5 s, the clip ran to its end. Fix: on my `weapon.swap_started` (and
when my status leaves "alive"), fade the `reload` pool (a `stopVoices("reload")` in recordedSfx).

**L2. Blasts share the `throw` pool with my throws** (`recordedSfx.ts:75, 233-238`). `fx_explosion` is type "throw" (limit
2) at its positional volume, but my throws / smash are priority 1. With my molotov throw + smash (or two throws) holding
both slots, a blast 6 m away (priority ~0.75) is skipped, and `playRecorded` returns true, so no fallback plays either
(`placeholderSfx.ts:544-547`). A grenade going off silently is a gameplay cue lost. Fix: give blasts their own type
(limit 2) or priority 1.

**L3. Crate landing and the survivor's thank-you aren't positional** (`GameScene.ts:2408-2410`). `event.phase_changed` has
no x / y, so these go through `playSfx` at full volume with no pan (AC 5: world-event cues positional). Fix: take the
position from `world.special` (the active event / crate), or record it as intended (the thank-you is "my" reward).

**L4. The car alarm loop has no positional volume** (`EventView.ts:276-281`, `placeholderSfx.ts:1019-1025`): constant gain,
pan from the camera view (unchanged from 6.8). AC 5 lists world events. Fix: drive its gain from `positionalGain` and its
pan from `positionalPan` each frame (`setCarAlarmPan` already runs per frame).

**L5. Walkers / crawlers groan only when fog-visible** (`ZombieView.ts:393`, `vis > 0`). The story's goal is "fight by
ear in the dark", yet a walker beyond the fog edge is silent (the Brute wind-up and the Spitter gurgle do play in the fog).
Designer call: keep (less noise) or let groans play in the fog (the voice limit already caps them).

**N1. Small per-sound allocations** (`recordedSfx.ts`): option object literals in every `clip()` call (≈12 per second
with the SMG), an array literal inside `boss_rumble`'s step loop (`[0, 0.9, …][i]`, 6 per warning), template strings for
the survivor ids. Bounded and tiny next to the nodes, but AC 6 says "nodes only per played sound". Hoist the constants.

**N2. `zombie_walker_groan` gain is `0.3062 * 1.6`** (`recordedSfx.ts:298`): every other cue is exactly the page's
normalization × 3.6; this extra ×1.6 (+4 dB) is undocumented. Say why (positional attenuation?) or drop it. The three
survivor voices share the man's gain (0.6037; woman −0.2 dB, child −0.6 dB on the page): negligible.

**N3. Online, the throw sounds wait for the server's `consumable.used`** (`FxView.ts:183-189`; drained at the render tick,
~RTT + interpolation after pressing E). Acceptable (the clips have a 0.3-0.55 s swoosh offset), noted.

### Judgement calls in the story

- **Flame reloads RA:** no conflict (round 1 "find better" was about the flame loops; round 2 picked RC loops only).
- **50 % floor for the Behemoth and events** (`TEAM_CUE_MIN_VOLUME`, `GameScene.ts:2759`): not a designer pick, and it
  contradicts AC 5's literal "silent at 24 m". Before 9.10 these cues played at full volume everywhere, so the floor is a
  softening, not a loss. **Ask the designer** (recommend keeping it: team warnings).
- **Teammate guns 2 each:** teammates' guns make no sound at all (only mine, `FxView.ts:151,236`, unchanged). The AC's
  limit assumes they sound; that is new scope. **Designer decision / deferred-work**, not a 9.10 blocker.
- **Brute hit whenever WINDUP ends:** matches the picks ("hammer blow when it leaves WINDUP"). Verified: the sim always
  resolves the swing when the windup ends (`zombies/zombieAi.ts › resolveSwing`, hit or miss), so the blow sounds even on
  a miss (a ground thud): fine. A Brute killed mid-windup plays no hit (slot not drawn), fine.
- **Chainsaw start on swap:** matches AC 1. Chromium: swap to the Chainsaw → `w_chainsaw_start` ×1.

### E8-A3 (claims checked)

| Claim | Evidence |
|---|---|
| Every pick maps to its clip (RA idx 0, RB idx 1; RC/RD = slot2 0/1; RE = slot3 0) | `tools/audio/clips.py` rows vs `audio-decisions.md` rounds 1-2 and `r1sounds.ts:10`; row by row: Pistol fire RB / reload RA, SMG fire RA / reload RA, Rifle RB/RB, Machete swing A+B / hit RA, Shotgun RB/RB, AR RB/RA, Axe RB/RB, Chainsaw RB/RB, flames RC, GL RB/RA, grenade throw RB, blast RA, molotov throw RA, smash A+B, walker A+B, runner A+B, crawler RC, spitter RA, swell RA, bloater blast RB (+RA alt 25 %), Brute roar RC (+RB alt 25 %), wind-up RC, Behemoth arrival / charge / throw / enrage RC, slam RD (`b_roar_d`, `b_slam_d`, `b_crack_d`), car alarm A+B, stampede RC (+RA alt), gas / flare / power RA, crate RC, voices man RC / woman RD / child RE ✓ |
| Levels = page normalization × 0.9 / 0.25 | `levels-r1.json`: RB:pistol_fire 0.2523 × 3.6 = 0.9084 ✓; RC:brute_windup 0.2942 × 3.6 = 1.0591 ✓; RA:machete_hit 1.0476 ✓; walker: see N2 |
| Machete hit alone on a hit | offline ✓ (Chromium); online ✗ (M1) |
| Molotov swoosh after the flick | `weapon_molotov_throw` plays `w_machete_swing_b` at +0.55 s ✓ (`recordedSfx.ts:234`) |
| Shotgun once per shell (6), GL per round (4) | Chromium: `w_shotgun_reload` ×6, `w_gl_reload` ×4 per reload ✓ |
| Reloads last `reloadS` | ✗ for one-clip reloads (M3) |
| Car alarm A / B per car | `EventView.ts:279` `a.startTick` → `variant % 2`; Chromium: variant 4 → `e_car_alarm_a`, 5 → `e_car_alarm_b` ✓ |
| One voice per survivor (call = thanks) | injected `event.triggered` survivor `startTick 7` → `v_help_woman`, then SAVED → `v_thanks_woman` ✓ |
| Brute wind-up from balance, hit on leaving WINDUP | `ZombieView.ts:404` `zombies.types.brute.windupS` (0.5), `:413` hit on the falling edge ✓ |
| Behemoth telegraphs from the event / balance | `GameScene.ts:2036` `(hitTick − startTick) / TICK_RATE_HZ`, warning `boss.warningS`; injected warning + telegraph kinds 1/2/3 → rumble + 6 steps + roar; `b_roar_d`; steps + roar; growl + crack + whoosh ✓ |
| Positional rule (2 m / 24 m / ^1.6 / 12 m / ±0.85) | in-page: gain at 1 m = 1, 13 m = 0.330 (= 0.5^1.6), 24 m = 0; pan +6 m = 0.5, −30 m = −0.85 ✓ |
| Voice limits, nearer steals, farther skipped, 80 ms | `recordedSfx.ts:93-135` + unit test; Chromium `?stress=150&stressfire=1&loadout=smg` 15 s: 180 played / 215 skipped / 43 stolen, live sources max 36, back to 29 ✓ (bounded) |
| Loops start / stop | Chromium: Flamethrower held → `w_flame` 1 live, released → 0; swap to Chainsaw → start; saw → `w_chainsaw` 1 live, released → 0; scene shutdown stops rev / flame (`GameScene.ts:1053,1086`), alarm (`EventView.ts:423`) — unchanged paths ✓ |
| Fallback while clips are missing; walker / crawler silent | `recordedSfx.test.ts` "fallback", `placeholderSfx.ts` `RECORDED_ONLY` + `case` break ✓ (acceptable: they were silent before) |
| TODO hooks inert, clearly named | `animationSoundHooks.ts`: bodies only record into `lastHookCall`; called from `GameScene.ts:2329-2330`; `gorePieceLandedSound` not called ✓ |
| Clips load after the game starts | `loadRecordedSfx` in `context()`; only GameScene / HudScene / FxView / DustView call audio ✓; Chromium: 65 / 65 ready |
| Budget 1,645 KB ≤ 3 MB | `clips.json` sum 1,684,429 B ✓ (`audioClips.test.ts`) |
| d6dc20d keeps voteHidesHud meaningful | Chromium: the ready signal fires after 454 ms with 542 HUD objects / keep 8; 2.5 s later still 542 / 8 → no object is built after it; asserts unchanged ✓ |

### Runs

- `npm run gate:fast` (VITEST_MAX_WORKERS=3): typecheck ✓, lint ✓, unit 5868 passed / 58 skipped, release:check ✓ (exit 0).
- `vitest run` voteHidesHud, audioClips, noEagerAudio, `apps/client/src/audio`, meleeSound, bossCue: 14 files, 54 tests ✓.
- Chromium (own Vite on 5791): all 11 weapons via `?stress=40&stressfire=1&loadout=…`; 150 walkers + SMG; specials via the
  shared spawn cheat; events and Behemoth cues by injected sim events (forced events only trigger next wave). Sources and
  live counts read by patching `AudioBufferSourceNode.start`.

### Not verified

- **I can't hear**: levels, mix over the music, clipping, the feel of 15 ms steals in a big horde, and whether the reload
  peaks reach the v1 targets are unverified by ear.
- Online play (M1, N3 by code), spectating (M2 by code), hidden-tab suspend (`loop.sleep()` doesn't fire
  `visibilitychange`, so 9.8a's suspend wasn't exercised), real phones / iOS.
- The real event flow (car alarm armed → ALARM → loop) end to end; only the loop variants and the cue routing were probed.

### Review fixes (builder, 2026-12-05)

One commit each on `story-9-10`; each new test fails with its fix reverted (checked for M1, M3, L1, L2, N1; L3 / L4 / M2
are pure helpers or graph checks that the old code cannot satisfy).

- **M1 fixed** (a9fc270): FxView passes a predicted hit to the gate: `countInArc` on the drawn world (the mirror online)
  with the swing's own sector, for the weapons whose hit clip plays alone. Offline the same-frame `zombie.hit` still
  counts. Chosen over holding the swing ~250 ms: no added delay on a miss. Tests: the gate with a predicted hit (a late
  server hit adds nothing) and FxView with a local swing (no hits, no `zombie.hit`): zombie in the arc → `weapon_machete_hit`
  alone; empty arc → `weapon_axe_swing`; a teammate's swing → nothing.
- **M2 fixed** (ea1a5ed): `setListener` moved after the camera is placed: my survivor while alive or downed, else the
  camera centre (`earOnMySurvivor(status, aboard, shot.active)`, `render/listenerEar.ts`, tested); no survivor → cleared.
- **M3 fixed** (9f0ef1d): `reloadOne` places the clip so it ends at `durS` (cut with its fade when longer; starts
  `durS − len` late when shorter, its street echo with it); the flamethrower uses it too. Test per weapon with the shipped
  lengths and the balance `reloadS` (Pistol, SMG, Hunting Rifle, AR, Flamethrower): end = `reloadS` to 1e-6. Effect: the
  Hunting Rifle (1.13 s in 2.5 s) and the flamethrower (1.22 s in 3.0 s) are silent for their first 1.4–1.8 s.
- **L1 fixed** (e85a000): `stopVoices(type, now)` (15 ms fade, slot freed); `stopWeaponReload()` on my
  `weapon.swap_started` (FxView) and when my status leaves "alive" (GameScene). Tests: stopVoices, FxView swap (mine only).
- **L2 fixed** (1042db0): `fx_explosion` has its own `blast` pool (limit 2, positional priority). Test: a blast plays while
  my molotov throw + smash hold the throw pool. A skipped blast stays silent (only when 2 nearer blasts play).
- **L3 fixed** (07b490e): phase-change sounds (crate landing / taken, survivor thank-you) go through `playSfxAt` at
  `eventSoundAt(kind, world.special)` (the survivor's place, else the event's), with the same 50 % floor; no protocol change.
- **L4 fixed** (0693309): the car alarm loop goes through a distance gain: `startCarAlarmLoop(x, y, variant)`,
  `setCarAlarmAt(x, y)` each frame (gain `positionalGain`, pan `positionalPan`, smoothed 50 ms). No floor on the loop
  (silent beyond 24 m); the designer's floor answer would apply here too. Test in busRouting: silent from 30 m, full and
  panned at 1 m.
- **N1 fixed** (57f9174): one shared, reset options builder (`opts().rate_(…)…`, read at once by `clip()`), survivor ids and
  the rumble steps hoisted. Test: a cut reload's length never leaks into the next shot.
- **N2** (10b186c): documented: × 1.6 is the R1 page's own walker level (`r1.ts › walkerGain`), what the designer picked.
- **N3:** unchanged (noted in the spec's online behaviour: the throw sound waits for the server).
- **Held for the designer** (main session): the 50 % floor, L5 groans in the fog, teammate gun sounds.

### Re-review 1 (narrow: fix commits a9fc270 … 10b186c, head 12f2430), 2026-12-05

Fresh reviewer session, read-only on `12f2430`. **Verdict: APPROVED WITH LOWS.** All 3 mediums are fixed, with no high or
medium regression. Two fixes bring in new lows (RR1-1, RR1-2), both small; RR1-3 and RR1-4 are minor.

**Fixes checked**
- **M1 ✓** (`FxView.ts:136-139`, `meleeSound.ts:17-23`): the predicted hit reuses `countInArc` (the Chainsaw's existing
  prediction: body-overlap sector + `meleeLineClear`) on the drawn world. Exploit tries: (a) no double sound: the gate
  plays once per swing, and a late server `zombie.hit` finds `pending === ""`; (b) mis-feedback: the server rewinds melee
  to the shooter's view (`combat/melee.ts` uses `rewind`), so the mirror ≈ what the server tests; at 150 ms RTT while kiting,
  wrong calls only at the arc edge or when a teammate kills the zombie in between: acceptable (it's only the sound);
  (c) a late server hit for swing N landing in the same frame as swing N+1 marks N+1 as a hit (a ~16 ms window): negligible.
- **M2 ✓** (`GameScene.ts:2542-2545`, `listenerEar.ts`): the ear is my survivor while alive / downed, the camera centre
  when out, aboard or in a shot; set once per frame after the camera, `clearListener` only when the block didn't run.
  Downed → out → spectate → revive → shot: one source of truth, jumps happen with the camera (one-shots aren't moved; the
  alarm loop is smoothed). Every frame with my player and its view gets a listener; with no view yet (first join frame)
  cues play unattenuated for that frame: fine.
- **M3 ✓ with RR1-1** (`recordedSfx.ts reloadOne`): Chromium: rifle reload scheduled +1.368 s after the event (2.5 − 1.13
  ✓). Unit test checks every weapon ends at `reloadS`.
- **L1 ✓ with RR1-2**: `stopVoices` fades the cue's own gain node, so a reload only *scheduled* (a late start) is
  silenced too (its source later plays into a gain held at 0) and its slot is freed. Online my `weapon.swap_started`
  comes on arrival (`NetSimHost.isOwnWeaponState`).
- **L2 ✓** (own `blast` pool, test). **L3 ✓** (`eventSoundAt`: survivor / event place, reused object). **L4 ✓**
  (`setCarAlarmAt`: two `setTargetAtTime` per frame, no JS allocation; stop paths unchanged; the distance gain is dropped
  with the loop). **N1 ✓** builder is re-entrancy safe: `clip()` reads every field before any call that could call `opts()`,
  and argument order puts `street()` before `opts()`; the reset is tested. **N2 ✓** documented.

**New findings**

**RR1-1 (low). A longer clip cut at `reloadS` loses its last ("ready") sound** (`recordedSfx.ts` `reloadOne`:
`dur = min(len, durS)` from the clip start). Measured in 50 ms peaks: `w_smg_reload` (2.0 s) has its loudest transient,
the charging-handle slap, at ~1.85 s (peak 0.80). Cut at 1.6 s it's gone, so the SMG reload ends on silence, the
opposite of the fix's own comment ("its last sound is the moment the weapon is ready"). The Pistol (1.4 s, clicks at
0.05-0.1 and 0.7-0.8 s) survives at 1.0 s, but a Training-shortened reload (`trainedReloadS`) would cut its second click
too. Minimal fix: for a longer clip, skip its head instead of its tail (`offset = len − durS`, play to the end), so the
last sound still lands at `reloadS`.

**RR1-2 (low; my L1 was too broad). Going down or out does not cancel a reload in the sim.** `tryFire` counts
`reloadTicks` down before the status check (`combat/firing.ts:155-163`) and runs for every player
(`firing.ts:413-416`), so a downed / out survivor's reload still completes with `weapon.reloaded`. `holdPlayer`
(`player/hold.ts:41`) is the disconnect hold, not death. The new `reloadEarAlive` stop (`GameScene.ts:2547-2549`) silences
a reload that still finishes, and `reloadRecorded` (still true) drops the `weapon_reloaded` click too: the reload
completes in silence. Minimal fix: drop the leaving-alive stop and keep only the swap stop.

**RR1-3 (low / designer). A late-start reload is silent at first:** rifle 1.37 s, AR ~0.6 s, flame ~1.8 s of silence after
the mag runs dry, because `reloadRecorded` also skips the `weapon_reload_start` click. Optional: play the start click when
the clip starts ≥ 0.3 s late. (AR art keys: the mag drops at 0.1 s.)

**RR1-4 (nit).** Two per-play literals remain (the `boss_charge_scrape` step array + `forEach` closure,
`recordedSfx.ts:413`; the chime's `[[0.15, 784], [0.33, 1046]]`, `:450`), despite N1's "no step arrays". Also the car
alarm loop now has no 50 % floor while the other event cues do: decide it together with the designer's floor answer.

**E8-A3:** M1 `countInArc` = `zombiesInArc` with `meleeLineClear` (`meleeFx.ts:28-41`) ✓; M2 `earOnMySurvivor` call site
after `centerOn` ✓; M3 Chromium +1.368 s ✓; "cut at the ready sound" ✗ for the SMG (RR1-1); L1 "going down or out
cancels my reload" ✗ vs the sim (RR1-2); swap ✓; L2/L3/L4/N1 diffs and tests ✓; N1 "no step arrays" partly ✗ (RR1-4).

**Runs:** touched tests: audio/*, meleeSound, gunfireViews, eventMarkers, listenerEar, ambientViews, bossCue, audioClips,
noEagerAudio: 17 files, 98 tests ✓. Chromium (own Vite on 5791): rifle late start probed. **Not verified:** by ear (I
can't hear); online / spectating behaviour, which I checked by reading the code; that the gain of a cancelled *scheduled* reload stays at 0 in a real
browser (code + unit test only).

### Re-review 1 fixes (builder, 2026-12-05)

- **RR1-1** (fc3a1d5): a one-clip reload longer than `reloadS` skips its head (start offset = (len − reloadS) × rate),
  not its tail, so its last sound (the SMG's charging-handle slap) lands at `reloadS`. The M3 test also asserts the played
  part reaches the clip's end at `reloadS` for every weapon (fails with the tail cut).
- **RR1-2** (see the commit after cdb6331): the "leaving alive" reload stop is removed from GameScene; the swap stop stays.
  FxView test: my `player.downed` / `player.out` stop nothing. Spec updated.
- **RR1-4** (cdb6331): the charge scrape's step array and the chime pairs are module constants (no per-play literal).
- RR1-3, the 50 % floor (car alarm included), fog groans, teammate guns: held for the designer.

### Designer answers (2026-12-05, `docs/audio/audio-decisions.md`) built

- **S1 a** (177b253): the 50 % floor stays on the Behemoth and event cues and now also holds the car alarm loop
  (`TEAM_CUE_MIN_VOLUME` moved to `recordedSfx.ts`, shared by GameScene and the loop). busRouting test: 50 % from 30 m.
- **S2 a** (b082217): walkers and crawlers hidden by fog or a blackout (vis 0) groan within `UNSEEN_HEARING_M` = 12 m of
  the listener (`groanHeard(vis, x, y)`, same positional curve, voice limits unchanged). Test: drawn → always; hidden →
  11.9 m yes, 12.1 m no; no listener → no.
- **S3 a:** teammates' gun sounds → follow-up story 9.10a (backlog); nothing built here.
- **S4 b** (e41948c): a one-clip reload whose clip is shorter than the reload (Hunting Rifle, AR, flamethrower) plays from
  the reload's start, and the existing `weapon_reloaded` click plays on my `weapon.reloaded` (= `reloadS`;
  `reloadNeedsReadyClick`); longer clips keep skipping their head (RR1-1). A swap cancels both: the recording fades and no
  `weapon.reloaded` comes (flag cleared). Tests: per weapon (start at the reload, plays to the clip's end, longer ones end at
  `reloadS`, the click list = the designer's three); FxView (click for the rifle only, none after a swap). The Gas Torch
  keeps its own sequence (its last click lands at the reload's end), Shotgun / GL fill the reload per round.

### Re-review 2 (narrow, last round: fc3a1d5, 486a9a6, cdb6331, 177b253, b082217, e41948c, 90b1aa0; head 90b1aa0), 2026-12-05

Fresh reviewer session, read-only on `90b1aa0` (master with 9.4 + #74 merged in). **Verdict: APPROVED.** No new high,
medium or low finding; two nits and one report for the designer.

**Checked**
- **RR1-1 ✓** `reloadOne`: `offset = max(0, len − durS) × rate` (buffer seconds, added to `loopStart` in `clip()`) with
  `dur = min(len, durS)`: a longer clip ends on its own last sound at `reloadS` (the SMG slap at ~1.85 s now lands at 1.6 s).
  A Training-shortened `reloadS` takes the same path (no click: the clip fills it).
- **RR1-2 ✓** the leaving-alive stop is gone (`GameScene.ts`, no `stopWeaponReload` / `reloadEarAlive` left); only my
  `weapon.swap_started` stops the reload, matching the sim (`firing.ts:155-163`).
- **RR1-4 ✓** step / chime literals hoisted.
- **S4 b ✓** (`FxView.ts:185-205`, `recordedSfx.reloadNeedsReadyClick`): Chromium, Hunting Rifle: the clip starts with the
  reload and the "ready" click (`weapon_reloaded`) plays 2.53 s later (reloadS 2.5 + frame); a swap at 0.8 s: the clip
  fades and **no click** follows. Down / out: the flag isn't touched and the sim still sends `weapon.reloaded`, so the
  click plays (code). Shotgun / GL (`perRound`) and the Gas torch are not in `ONE_CLIP_RELOADS`: no extra click, no double.
  A hold (disconnect) reset sends no `weapon.reloaded`; the next `reload_started` resets both flags.
- **S2 a ✓** `groanHeard(vis, x, y)` = `vis > 0 ||` a squared-distance test (`withinHearing`): no allocation, short-
  circuits for drawn zombies, false without a listener. Chromium, `?stress=150`, 12 s standing: lit 47 played / 163
  skipped / 25 stolen, max 28 live sources; forced 5 % blackout 55 / 175 / 29, max 29 live: still bounded by the walker
  pool (6) and the 80 ms spacing. (The stress crowd stands within 12 m, so this proves the bound, not the 12 m edge,
  which `meleeSound.test.ts` covers.) A hidden walker coming back within 12 m with an elapsed timer groans at once: a
  horde closing in the dark gives a few starts, capped by the 80 ms rule; fine.
- **S1 a ✓** one shared `TEAM_CUE_MIN_VOLUME` (recordedSfx), car alarm loop `max(0.5, positionalGain)` at start and
  per frame.
- **TODO hooks** (`animationSoundHooks.ts`) unchanged since 9.10 and still inert after 9.4: bodies only fill
  `lastHookCall`; 9.4's views call no audio (grep: no `playSfx` in `zombieDeath*.ts`); hooks are called from
  `GameScene.ts:2389-2390` on `player.damaged` / `zombie.killed` only.

**Nits**
- **RR2-1:** `reloadNeedsReadyClick` compares the raw clip length with `reloadS`, `reloadOne` the jittered length
  (`/ rate`, ±3 %). Within 3 % of equality (e.g. a Training-shortened AR near 1.39 s) the clip can end at `reloadS` and
  the click play too (or the reverse). Only with that coincidence; harmless.
- **RR2-2:** while a stolen walker voice fades (15 ms), its source runs to its end: 8 live walker sources were seen for
  6 voices. Bounded, by design.

**Report for the designer (S1 floor, no change asked):** at the floor, a far car alarm loops at 0.752 × 0.5 ≈ 0.38 for
the whole `alarmS` (15 s) anywhere on the map, and a stampede at 1.21 × 0.5 ≈ 0.61 for 3 s. A walker groan at 10 m is about
0.49 × 0.42 ≈ 0.21 and a runner at 10 m about 0.45, so a far event can sit over nearby zombie cues for its length.
This was the designer's pick (a); worth one listen in a playtest.

**Runs:** touched tests: audio/*, meleeSound, gunfireViews, eventMarkers, listenerEar, zombieDeath, zombieCaps,
fog/*, bossCue, audioClips: 20 files, 112 tests ✓. Chromium (own Vite on 5791): 150 walkers lit / blackout, rifle
reload click and the swap cancel. **Not verified:** by ear; online timing of the click (it comes with my server
`weapon.reloaded`, ~RTT/2 late); the click after a real down / out (code only).

### Main session close-out (2026-12-05)

- Built from the designer's R1 picks (rounds 1–2) and the art session's animation timings (`docs/audio/audio-decisions.md`).
- Review: CHANGES (M1 online melee hit, M2 spectating listener, M3 reload length, L1–L4, N1–N3) → fixed; re-review 1: approved with lows (RR1-1 skip the head, RR1-2 no stop on down/out, RR1-4 arrays) → checked by the main session (diffs read: fc3a1d5, 486a9a6); designer answers S1 a / S2 a / S3 a (→ 9.10a backlog) / S4 b built; re-review 2: APPROVED (nits RR2-1 jitter edge, RR2-2 stolen walker source runs silent: accepted).
- Designer report to hear in a playtest (S1): at the 50 % floor a far car alarm (≈0.38 for 15 s) or stampede (≈0.61) can sit over nearby zombie cues (walker at 10 m ≈0.21).
- Notes for the merge (builder's 305c8c3, not pushed; recorded here): the three TODO hooks in `apps/client/src/audio/animationSoundHooks.ts` stay silent until the designer picks zombie attack / death / gore sounds (deferred-work), then move onto `ZombieView.strike` / `zombieAnimPlan.DEATH_S` (`BRUTE_DUST_S`) / `ZombieDeathView.smear`.
- Merged PR #70 with a merge commit.
