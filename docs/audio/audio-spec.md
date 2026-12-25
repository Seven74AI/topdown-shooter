# Audio spec

The game's sound: buses, what plays where, and every recording with its source. This is the audio half of Story 9.1
(the art half is `docs/art/asset-spec.md`). Decisions: `docs/audio/audio-decisions.md`.

## Buses (Story 9.8)

One shared `AudioContext` (created on the first gesture), one master, three buses (`apps/client/src/audio/buses.ts`).
Every sound connects to exactly one bus (`busRouting.test.ts`). Each bus follows its Settings volume (0–100 %) at start
and within 100 ms of a change.

| Bus | Level at 100 % | Setting | What plays on it |
| --- | --- | --- | --- |
| Music | 0.25 | Music volume | the Behemoth's boss loop (Story 6.5); Story 9.9's adaptive music later |
| SFX | 0.25 | Effects volume | every cue in `placeholderSfx.ts` (weapons, zombies, events, buildings, UI pings), the Chainsaw rev, the flame loop, the car-alarm loop |
| Ambience | 0.16 | Ambience volume | the stage ambience and the rain beds (`ambience.ts`) |

## Ambience (Story 9.8)

One loop per decay stage, crossfading over 3 s when the stage changes, made of the picked CC0 recordings (R1), layered and
low-passed darker as the city decays. The rain bed is a second voice that crossfades with it.

| Loop | Stage | Recordings (gain) | Low-pass | Rain bed |
| --- | --- | --- | --- | --- |
| evening | 1 | `amb_evening` (1) | 9 kHz | drizzle |
| panic | 2 | `amb_panic` (1) + `amb_evening` (0.3) | 7 kHz | drizzle |
| breakdown | 3 | `amb_breakdown` (1) + `amb_panic` (0.25) | 6 kHz | heavy |
| ruins | 4 | `amb_ruins` (1) | 4.5 kHz | heavy |
| collapse | 5 | `amb_collapse` (1) | 3 kHz | heavy |
| collapse_ash | 5, ash style | `amb_embers` (0.8) + `amb_collapse` (0.6) | 3.5 kHz | none |

Clip voices play at ×2.1 (the recordings are normalized to −20 dB RMS; this matches the level heard on the R1 page).

**Fallback.** The procedural loops of Stories 4.6–6.4 (+ 9.8's procedural Breakdown: heavy rain, a burning car, a far
siren) start first and stay the fallback: a recording that is missing, late or fails to decode never gives silence. When
the recordings arrive, the player moves onto them once with the 3 s crossfade. A failed rain bed is simply absent.

## Weapon, zombie, Behemoth and event cues (Story 9.10)

The picked recordings (R1 rounds 1 + 2), shaped in code as on the R1 page: pitch / gain / start-offset jitter on every
play (so repeats never sound identical), a code street slap and sub thump under the guns, layering and filters
(`apps/client/src/audio/recordedSfx.ts`). Each cue's level is the R1 page's measured normalization. Every recorded cue plays
on the SFX bus and falls back to its procedural sound (`placeholderSfx.ts`) while a clip is missing, loading or failed;
walkers and crawlers (silent before 9.10) stay silent without their recordings.

- **Weapons:** one fire sound per gun, one reload per weapon lasting its reload time (Shotgun and Grenade Launcher: the clip
  once per round), Machete / Fire Axe swing or hit (a hit plays the hit alone), Chainsaw rev loop + start on taking it out,
  Flamethrower and Gas torch loops (distinct), grenade / molotov throws (the molotov's swoosh after the lighter flick), the
  molotov smash where it lands, the grenade blast.
- **Zombies:** walker groans and the crawler's drag (each now and then), Runner shriek, Spitter gurgle (windup) + spit, Bloater swelling
  and blast, Brute roar on spawn, Brute wind-up growl (balance `windupS`) and its hit as it leaves the windup.
- **Behemoth:** arrival (balance `warningS`), slam / charge / throw telegraphs filling the telegraph (the event's ticks), their
  impacts on their events, the enrage roar.
- **Events:** car alarm A / B (one per car), stampede, gas leak, supply flare, crate landing, power failure, the survivor's
  call and thanks in one voice per survivor (man / woman / child, clean recordings).

**Positional:** zombie, Behemoth and event cues (the car alarm loop too, following the car every frame) take their volume
and pan from the listener: full within 2 m, silent at 24 m (curve ^1.6), pan = side offset / 12 m (at most ±0.85). The
listener is my survivor while alive or downed, else the camera (spectating a teammate, aboard, the extraction shot). The
Behemoth's and the events' cues, the car alarm loop included, never drop below 50 % (team warnings; designer S1 a).

**Reloads** start with the reload. A clip longer than the weapon's `reloadS` skips its head, so its last sound lands at
`reloadS`; a shorter one (Hunting Rifle, AR, flamethrower) plays from the start and the "reloaded" click marks `reloadS`
(designer S4 b); Shotgun / Grenade Launcher play once per round over it. A swap cuts the reload
sound (going down or out doesn't: the sim keeps the reload going). The Machete / Fire Axe hit clip plays alone on a hit (online: predicted from the drawn zombies in the
swing's arc). Walkers and crawlers hidden by the fog or a blackout are still heard within 12 m (`UNSEEN_HEARING_M`, designer S2 a), on
the same positional curve. Walker groans play at the R1 page's horde level (normalization × 1.6, as `r1.ts › walkerGain`).

**Voice limits** (at once, per type): my gun 6 (a new shot cuts the oldest), melee 2, reload 1, throws 2, blasts 2, walker 6 (starts
≥ 80 ms apart), crawler 2, runner 3, spitter 3, bloater 2, brute 2, the Behemoth 1 per cue, each event 1, survivor voice 1,
each teammate 2 (all teammates ≤ 6), zombie attacks 3, bodies landing 3, gore 3 (9.10b).
A nearer sound replaces the farthest of its type; a farther one is skipped.

**Teammates' weapons** (Story 9.10a, designer S3 a): a living teammate's shots, reloads (their swap cuts it) and Machete /
Fire Axe swing or hit play the same recordings as mine, from where they stand (the shot's muzzle, their drawn place) on the
positional curve above. Each teammate has 2 voices of their own (a new sound cuts their oldest), in a pool apart from mine,
so they never cut my weapon's sounds. Recordings only (no procedural fallback, no "ready" click); nothing for held (8.1)
teammates (off the drawn world; only alive players can fire, so no status check: review L1). No protocol change: these events already
reach every client.

**Teammates' loops and throws** (Story 9.10c, designer 2026-12-05 "a"): a teammate's Chainsaw rev (while their saw cuts,
the same 150 ms hold as mine), Flamethrower roar or Gas torch hiss (while they flame) plays the same looped recording as
mine from where they stand, following them each frame (volume and pan smoothed over 50 ms, re-aimed only past a 0.01
change), silent from 24 m. One loop per teammate in a slot of its own (at most 3 at once), so a long loop is never cut by
their next shot and never takes one of their 2 voices; it stops when their weapon stops, on a swap, downed / out, held
(8.1) or leaving, on a hidden tab (at once) and with the scene (Back to lobby). Their grenade / molotov throw (the flick,
then the swoosh) plays at their drawn place in their 2 voices. Recordings only. My own loops and throws are unchanged.

## Attack, death and gore moments (Story 9.10b)

Designer 2026-12-05: "you can use the sound you recommend": the builder's round-3 recommendations (R1 page, section D). The
hooks are in `audio/animationSoundHooks.ts`, called from GameScene's event loop; the timings are 9.4's (`zombieAnimPlan`).

- **Timing** (review M1): each timed clip skips its pre-roll (`clipImpacts.ts`, generated by `tools/audio/clips.py` from
  the shipped files), so its impact lands on the moment (a bite on its strike picture, a body on its ground time); the two
  recordings of a cue play equally loud (review M2). Only for a zombie drawn just now (review M3: an off-view slot holds
  the last zombie drawn there). They stop at the scene's end and when the page hides (review L1 / L2).
- **Notes** (review N2): a stampede's contact is a `player.damaged` from its Runners, so it plays a Runner swipe; a
  zombie biting a rescued survivor NPC stays silent (no event for it).
- **Attacks** (on `player.damaged` from a zombie, any survivor, at the zombie as drawn): Walker bite at +0.06 s (its strike
  picture) over a soft flesh thump (two bite recordings, 60 / 40 %); Runner swipe with the slap at +0.08 s (two slaps);
  Crawler ankle grab (two grabs, low-passed 3 kHz, + a small thump). The Spitter's glob hitting a survivor (`acid.splashed`
  with a hit player) splashes and fizzes for 0.9 s. The Brute's blow and the Spitter's release keep their 9.10 sounds.
- **Bodies hitting the ground** (on `zombie.killed`): the landing at `DEATH_S` per type (Walker 0.7 s, Runner 0.6 s with a
  0.35 s skid before it, Crawler 0.45 s soft and low-passed, Spitter 0.7 s after a last gurgle) and the Brute's knees at
  0.3 s and its chest at `BRUTE_DUST_S` (0.62 s, with the dust) + a sub. The Bloater's burst is unchanged.
- **Gore** (after 9.5): each piece landing (`ZombieDeathView.smear`, once per landing; two recordings 70 / 30 %, pitch
  0.8–1.25, level and start jitter, so a blast's 6 landings never sound alike); with the gore setting on, the Fire Axe's
  arm coming off (a wet tear + three stump spurts at 0.15 / 0.35 / 0.6 s) and the Chainsaw's cut (a Walker / Runner / Spitter
  cut in two falls in place: its halves don't fly, so there is no landing). Set in FxView with 9.5's other gore callbacks (the photoreal effects; without them, no gore pieces fly).
- Voice limits: attacks 3, falls 3, gore 3 (the nearest). Recordings only: these moments stay silent while a clip is missing (they
  made no sound before).

## Epic 14: new zombies, side objectives, bounty, twist, Smart turret

Designer 2026-12-24, from `proposals/epic-14/sounds.html`: SS-A, RB-B, RS-A, OT-A, OR-A, BK-B, TW-A, ST-A, and from round 2 (`sounds-2.html`) OG-E and OD-D; "All zombies do not need
breathing sounds. Remove the one for screamer at least". The clips are the page's own files (`tools/audio/clips.py --epic14`) at the
page's levels. Hooks: `audio/epic14Sounds.ts` (one call per event, the same events solo and online), the shove from
`ZombieView`, the working sounds in `audio/objectiveWork.ts`. All on the SFX bus.

| Moment | Cue | What plays | Heard | At once |
| --- | --- | --- | --- | --- |
| Screamer screams (`screamer.screamed`) | `zombie_screamer_scream` | the mourner raw, the steward through the megaphone (the zombie's own look) | by distance | 3 |
| Bullet on a shield (`zombie.shot_blocked`) | `zombie_shield_hit` | clack and ricochet, police shield or car door: one of four takes, never the same twice running, pitch ±6 %, level ±15 %; steady fire eases to 60 % | by distance | 4, starts ≥ 80 ms apart (a Shotgun blast is one) unless clearly nearer than the last |
| Riot zombie winds up his shove | `zombie_riot_shove` | the grunt | by distance | 8 with the slam (4 Riots) |
| The shove is let go, hit or miss | `zombie_riot_shove_hit` | the slam, when the shield is fully out | by distance | 8 with the grunt |
| Bounty paid to me (`money.earned`, reason `bounty`) | `event_bounty_paid` | a bag of coins | everywhere | 1 |
| Wave twist announced (with its banner) | `event_twist_announced` | a church bell | everywhere | 1 |
| Smart turret chose a new target | `turret_smart_target` | a motor tick | by distance | 2, starts ≥ 0.5 s apart |
| Side objective finished | `objective_done_generator` / `_truck` / `_radio` | the prop's own ending | by distance | 1 each |
| 0.3 s after that ending | `objective_done_horn` | a truck horn, one short, one long | everywhere, as the reward's line is read by every player | 1 |

- **No zombie breathes:** the Crawler lost its rasping breath too ("Remove it too"); its drag on the ground stays, at the same level.
- **No sound before the scream:** no breath in at the warning, and the Screamer no longer groans like a Walker as it walks. Its claw and
  its fall still borrow the Walker's sounds, the Riot zombie's fall the Brute's (no pick asked).
- A sound more than 1 s late (a tab that slept) is skipped. The scream, shield and shove stop at the scene's end and when the page hides.
- Without its recording the shove falls back to the Brute's windup and hit and the others stay silent.
- **Smart turret:** the cue plays on a `turret.fired` marked `newTarget` (Story 14.6: the first shot at a new target). Six turrets in a crowd of about 50 chose
  1.9 to 2.6 targets a second, up to 10 in the worst second (measured in game), so all turrets together tick at most twice a second: about 1 on average.
- **Screams:** three can overlap; the rules allow two Screamers alive, so none is dropped.

**Working at a side objective** (`ObjectiveSound`, one voice, by distance, following the job's own record: a late join or a
reconnect hears the job where it is):

| Prop | While somebody holds | Paused |
| --- | --- | --- |
| Generator (OG-E) | three coils in front of a hum, all turning at one speed that rises with the job; a switch clunks as each coil lights (0, 1/3, 2/3) and it runs up to that speed | it slows to a low idle and comes back where it was |
| Ammo truck (OT-A) | tarp and crates, every 1.75 s at first, every 0.8 s at the end, over a rustle | silent |
| Radio (OR-A) | static that clears while a Morse signal (D R O P) comes up | a faint hiss, no Morse |

It starts with the first work, and stops when the prop is finished or leaves, when the run ends, in a solo pause, on a hidden tab, while my link
is down and with the scene. A hold carried on into the break after the wave is heard until it ends. The ending and the horn play once, only for who saw the job
unfinished. The horn is a new recording cut from the car alarm's (an octave down); it has its own clip and voice, so the car alarm neither cuts it nor is cut by it.
Levels and mixes: `audio/objectiveWorkSpec.ts`.

## Adaptive music (Story 9.9)

Take MU1 "Rust & Rain" (designer 2026-12-05: "just build your recommendation"): dark ambient drones and industrial
percussion, the city itself is the band. `audio/music.ts` on the music bus (9.8's Music volume), 90 BPM, D minor; every
layer is scheduled bar by bar (the CC0 samples below + code bass, pads and hats), so the layers stay on the beat.

| Track | When | What plays |
| --- | --- | --- |
| Build | the build phase | the drone, a low pad on the chords, far metal hits, a bowed-metal swell every 4 bars |
| Wave L1 | always in a wave | the drone + a quarter-note bass pulse on the chord root |
| Wave L2 | zombies alive 10 → 40 | the metal pulse (8ths, accented) + the oil-drum backbeat |
| Wave L3 | 50 → 100 | big drums + an 8th-note driven bass |
| Wave L4 | 100 → 150 | bar accents, anvil offbeats, 16th hats, a rising swell every 2 bars |
| Boss | the Behemoth walks (until it dies) | an entrance hit, then drums, a D – E-flat distorted bass, anvil fills, swells |
| Extraction | the vote and the extraction | the drone under a D-major pad, an anvil ring every 4 bars |

Each wave layer eases to its level (time constant 0.6 s) when the zombies alive change; a 1-zombie change schedules
nothing (a layer moves mid-range only on a change of 2 zombies or more; it always reaches its 0 and 1). A track change waits for the next bar line: into the wave a 2-bar crossfade, into the boss half a bar, otherwise
one bar; the lobby and the Results fade it out. While any music sample is missing or failed there is no music, and the
boss keeps 9.8's procedural loop (it also plays whenever the music is off). Nodes per note only, none per frame.
A solo pause keeps the music playing (the phase does not change; main session's call, 9.9 review).

## Loading and size

The clips are MP3 mono 44.1 kHz (one format Safari decodes), hashed static assets imported with `?url`
(`apps/client/src/audio/clips/`). Nothing preloads them: they are fetched and decoded once, after the game starts
(`clipLoader.ts`), so they are outside the first-load budget (Story 10.4). Budget: Stories 9.8 + 9.10 (+ 9.10b) + the 9.9 music + Epic 14 together ≤ 3 MB
(`tools/checks/audioClips.test.ts`). Built offline by `tools/audio/clips.py` from the Freesound HQ previews, cut exactly as on the R1
proposal page (`docs/audio/proposals/`).

Clips: 121 files, 2657 KB of 3072 (Story 9.8: 8 files, 943 KB; Story 9.10: 64 files, 691 KB; Story 9.10b: 16 files, 108 KB; Story 9.9 music: 8 files, 312 KB; Epic 14: 25 files, 603 KB).

## Recordings (credits)

All recordings are Creative Commons 0 (public domain dedication: any use, no attribution required); we credit them anyway.
Source: Freesound (freesound.org).

| Clip | Used for | Bus | Freesound recording | Author | Licence | File |
| --- | --- | --- | --- | --- | --- | --- |
| `amb_evening` | Stage 1 Evening loop; also under Panic at 0.3 | ambience | [332783](https://freesound.org/people/be_a_hero_not_a_patriot/sounds/332783/) city ambience, pedestrian subway, outside, night, distant traffic, trains and railway station announcements - Stereo preview.wav | be_a_hero_not_a_patriot | CC0 1.0 | 12.0 s, 80 kbps, 118 KB |
| `amb_panic` | Stage 2 Panic loop; also under Breakdown at 0.25 | ambience | [658724](https://freesound.org/people/tlabrant1/sounds/658724/) Sirens.wav | tlabrant1 | CC0 1.0 | 12.0 s, 80 kbps, 118 KB |
| `amb_breakdown` | Stage 3 Breakdown loop | ambience | [563765](https://freesound.org/people/florianreichelt/sounds/563765/) Fire Auto - car on fire | florianreichelt | CC0 1.0 | 12.0 s, 80 kbps, 118 KB |
| `amb_ruins` | Stage 4 Ruins loop | ambience | [113174](https://freesound.org/people/Fasolt/sounds/113174/) wind_howling_02.wav | Fasolt | CC0 1.0 | 12.0 s, 80 kbps, 118 KB |
| `amb_collapse` | Stage 5 Collapse loop; under the embers in the ash style | ambience | [112296](https://freesound.org/people/slugzilla/sounds/112296/) desertwind1FINAL.wav | slugzilla | CC0 1.0 | 12.0 s, 80 kbps, 118 KB |
| `amb_embers` | Stage 5 Collapse ash style (embers) | ambience | [484338](https://freesound.org/people/BonnyOrbit/sounds/484338/) Fireplace crackling wood little flame.wav | BonnyOrbit | CC0 1.0 | 12.0 s, 80 kbps, 118 KB |
| `rain_drizzle` | Rain bed, stages 1–2 | ambience | [380651](https://freesound.org/people/BonnyOrbit/sounds/380651/) Light rain on street.wav | BonnyOrbit | CC0 1.0 | 12.0 s, 80 kbps, 118 KB |
| `rain_heavy` | Rain bed, stages 3–5 (none for ash) | ambience | [200272](https://freesound.org/people/jmbphilmes/sounds/200272/) Rain heavy 2 (rural) | jmbphilmes | CC0 1.0 | 12.0 s, 80 kbps, 118 KB |
| `w_pistol_fire` | Pistol fire (RB) | SFX | [427592](https://freesound.org/people/michorvath/sounds/427592/) 9mm pistol shot | michorvath | CC0 1.0 | 1.0 s, 64 kbps, 8 KB |
| `w_pistol_reload` | Pistol reload (RA) | SFX | [276959](https://freesound.org/people/GFL7/sounds/276959/) pistol reload sound.mp3 | GFL7 | CC0 1.0 | 1.4 s, 64 kbps, 11 KB |
| `w_smg_fire` | SMG fire (RA) | SFX | [258198](https://freesound.org/people/wadaltmon/sounds/258198/) Thompson SMG Shot | wadaltmon | CC0 1.0 | 0.2 s, 64 kbps, 2 KB |
| `w_smg_reload` | SMG reload (RA) | SFX | [677160](https://freesound.org/people/ser%C3%B8ut%C5%8Dnin--depriv%C9%99d/sounds/677160/) Uzi submachine gun being reloaded while empty. Full sequence | serøutōnin--deprivəd | CC0 1.0 | 2.0 s, 64 kbps, 16 KB |
| `w_rifle_fire` | Hunting Rifle fire (RB) | SFX | [524738](https://freesound.org/people/LilMati/sounds/524738/) Sniper Rifle Instant Kill Shots 02 | LilMati | CC0 1.0 | 1.6 s, 64 kbps, 13 KB |
| `w_rifle_reload` | Hunting Rifle reload (RB) | SFX | [204204](https://freesound.org/people/Danwardvs/sounds/204204/) 22 Bolt.wav | Danwardvs | CC0 1.0 | 1.13 s, 64 kbps, 9 KB |
| `w_machete_swing_a` | Machete swing (RA, alternating) | SFX | [507466](https://freesound.org/people/Danjocross/sounds/507466/) Clean fast Swoosh.aiff | Danjocross | CC0 1.0 | 0.45 s, 64 kbps, 4 KB |
| `w_machete_swing_b` | Machete swing (RB, alternating); the throws' whoosh | SFX | [427823](https://freesound.org/people/Kinoton/sounds/427823/) Whoosh #1 | Kinoton | CC0 1.0 | 0.34 s, 64 kbps, 3 KB |
| `w_machete_hit` | Machete hit, played alone (RA) | SFX | [385966](https://freesound.org/people/minituffy/sounds/385966/) Large Swede Stab with Whoosh.wav | minituffy | CC0 1.0 | 0.3 s, 64 kbps, 3 KB |
| `w_shotgun_fire` | Shotgun fire (RB) | SFX | [163455](https://freesound.org/people/LeMudCrab/sounds/163455/) Shotgun Shot | LeMudCrab | CC0 1.0 | 0.47 s, 64 kbps, 4 KB |
| `w_shotgun_reload` | Shotgun reload, once per shell (RB) | SFX | [200966](https://freesound.org/people/Paul368/sounds/200966/) Shotgun Cock Reload Layered (Powerful) | Paul368 | CC0 1.0 | 0.69 s, 64 kbps, 6 KB |
| `w_ar_fire` | Assault Rifle fire (RB) | SFX | [427598](https://freesound.org/people/michorvath/sounds/427598/) AR15 pistol shot | michorvath | CC0 1.0 | 0.6 s, 64 kbps, 5 KB |
| `w_ar_reload` | Assault Rifle reload (RA) | SFX | [674742](https://freesound.org/people/ser%C3%B8ut%C5%8Dnin--depriv%C9%99d/sounds/674742/) AK-47 Assault Rifle being unloaded and reloaded | serøutōnin--deprivəd | CC0 1.0 | 1.39 s, 64 kbps, 11 KB |
| `w_axe_swing` | Fire Axe swing (RB) | SFX | [514162](https://freesound.org/people/ZHR%C3%98/sounds/514162/) Swinging axe.mp3 | ZHRØ | CC0 1.0 | 0.18 s, 64 kbps, 2 KB |
| `w_axe_hit` | Fire Axe hit (RB) | SFX | [431019](https://freesound.org/people/CamoMano/sounds/431019/) Stone hit | CamoMano | CC0 1.0 | 0.15 s, 64 kbps, 2 KB |
| `w_chainsaw` | Chainsaw rev loop (RB) | SFX | [396464](https://freesound.org/people/Jedo/sounds/396464/) Chainsaw_cutting trees.wav | Jedo | CC0 1.0 | 2.2 s, 64 kbps, 18 KB |
| `w_chainsaw_start` | Chainsaw start, on taking it out (RB) | SFX | [431740](https://freesound.org/people/Stefan021/sounds/431740/) 8 Chainsaw Pulls.wav | Stefan021 | CC0 1.0 | 1.8 s, 64 kbps, 15 KB |
| `w_flame` | Flamethrower loop (RC); the molotov's fire | SFX | [243763](https://freesound.org/people/NickPeeters/sounds/243763/) gas vuur dakwerken gasbrander luchtballon.wav | NickPeeters | CC0 1.0 | 2.4 s, 64 kbps, 19 KB |
| `w_torch` | Gas torch loop, high-passed (RC) | SFX | [453408](https://freesound.org/people/kyles/sounds/453408/) blowtorch light and run flame good detail on off2.flac | kyles | CC0 1.0 | 2.4 s, 64 kbps, 19 KB |
| `w_flame_reload` | Flamethrower reload; Gas torch reload pitched up | SFX | [494918](https://freesound.org/people/stib/sounds/494918/) grotelue_valve-edit.wav | stib | CC0 1.0 | 1.22 s, 64 kbps, 10 KB |
| `w_gl_fire` | Grenade Launcher fire (RB) | SFX | [187542](https://freesound.org/people/qubodup/sounds/187542/) M-327 Mortar Shots.flac | qubodup | CC0 1.0 | 1.0 s, 64 kbps, 8 KB |
| `w_gl_reload` | Grenade Launcher reload, once per round (RA) | SFX | [108793](https://freesound.org/people/CeebFrack/sounds/108793/) shell load.ogg | CeebFrack | CC0 1.0 | 0.31 s, 64 kbps, 3 KB |
| `w_grenade_throw` | Grenade throw (RB): the pin click; Gas torch reload clicks | SFX | [457454](https://freesound.org/people/Rudmer_Rotteveel/sounds/457454/) Karabiner_Click_04.wav | Rudmer_Rotteveel | CC0 1.0 | 0.3 s, 64 kbps, 3 KB |
| `w_explosion` | Grenade / launcher blast (RA) | SFX | [609587](https://freesound.org/people/unfa/sounds/609587/) Grenade Explosion SFX (medium-sized, meaty, realistic) | unfa | CC0 1.0 | 1.48 s, 64 kbps, 12 KB |
| `w_molotov_throw` | Molotov throw (RA) + the swoosh | SFX | [398977](https://freesound.org/people/SamsterBirdies/sounds/398977/) lighter flick | SamsterBirdies | CC0 1.0 | 0.53 s, 64 kbps, 5 KB |
| `w_molotov_land_a` | Molotov smash (RA, alternating) | SFX | [212698](https://freesound.org/people/dasebr/sounds/212698/) Breaking a glass bottle | dasebr | CC0 1.0 | 0.63 s, 64 kbps, 5 KB |
| `w_molotov_land_b` | Molotov smash (RB, alternating) | SFX | [450780](https://freesound.org/people/kyles/sounds/450780/) bottle beer glass drop fall smash on floor or concrete.wav | kyles | CC0 1.0 | 0.72 s, 64 kbps, 6 KB |
| `z_walker_a` | Walker groan (RA) | SFX | [445983](https://freesound.org/people/Breviceps/sounds/445983/) Zombie gargles | Breviceps | CC0 1.0 | 0.87 s, 64 kbps, 7 KB |
| `z_walker_b` | Walker groan (RB) | SFX | [133974](https://freesound.org/people/MrPokephile/sounds/133974/) Horrific Zombie Growl | MrPokephile | CC0 1.0 | 1.6 s, 64 kbps, 13 KB |
| `z_runner_a` | Runner shriek (RA) | SFX | [435651](https://freesound.org/people/Wakerone/sounds/435651/) Zombie Demon Scream | Wakerone | CC0 1.0 | 0.8 s, 64 kbps, 7 KB |
| `z_runner_b` | Runner shriek (RB) | SFX | [179345](https://freesound.org/people/lolamadeus/sounds/179345/) Monster Zombie Scream.wav | lolamadeus | CC0 1.0 | 0.8 s, 64 kbps, 7 KB |
| `z_crawler` | Crawler drag (RC) | SFX | [535762](https://freesound.org/people/PostProdDog/sounds/535762/) Repositioning a Body on Gritty Concrete | PostProdDog | CC0 1.0 | 1.3 s, 64 kbps, 11 KB |
| `z_spitter` | Spitter windup gurgle (RA) | SFX | [476437](https://freesound.org/people/shelbyshark/sounds/476437/) ThroatCutGurgle.mp3 | shelbyshark | CC0 1.0 | 0.9 s, 64 kbps, 8 KB |
| `z_spit` | Spitter spit | SFX | [452171](https://freesound.org/people/bananplyte/sounds/452171/) Spit 3 - The Ridge - Spanker | bananplyte | CC0 1.0 | 0.39 s, 64 kbps, 4 KB |
| `z_bloater_swell` | Bloater swelling (RA) | SFX | [720820](https://freesound.org/people/R1nkata/sounds/720820/) Stomach Gurgle 9 | R1nkata | CC0 1.0 | 1.1 s, 64 kbps, 9 KB |
| `z_bloater_blast` | Bloater blast (RB) | SFX | [641046](https://freesound.org/people/magnuswaker/sounds/641046/) Gore Impact - "LOT OF HEART" | magnuswaker | CC0 1.0 | 1.0 s, 64 kbps, 8 KB |
| `z_bloater_blast_alt` | Bloater blast alternate (RA) | SFX | [414296](https://freesound.org/people/ThefitzyG/sounds/414296/) goreSplat.wav | ThefitzyG | CC0 1.0 | 1.0 s, 64 kbps, 8 KB |
| `z_brute_roar` | Brute roar (RC) | SFX | [315772](https://freesound.org/people/bevibeldesign/sounds/315772/) dragon roar big angry.aiff | bevibeldesign | CC0 1.0 | 1.6 s, 64 kbps, 13 KB |
| `z_brute_roar_alt` | Brute roar alternate (RB) | SFX | [489901](https://freesound.org/people/NicknameLarry/sounds/489901/) Scary Monster Roar #2 | NicknameLarry | CC0 1.0 | 1.4 s, 64 kbps, 11 KB |
| `z_brute_windup` | Brute wind-up growl (RC); the Behemoth's throw strain | SFX | [442817](https://freesound.org/people/qubodup/sounds/442817/) Goblin Growl | qubodup | CC0 1.0 | 0.7 s, 64 kbps, 6 KB |
| `z_heavy_step` | Brute hit; the Behemoth's steps | SFX | [458051](https://freesound.org/people/facklere/sounds/458051/) Giant Walking Fast.wav | facklere | CC0 1.0 | 0.9 s, 64 kbps, 8 KB |
| `b_rumble` | Behemoth arrival rumble (RC) | SFX | [258341](https://freesound.org/people/unfa/sounds/258341/) Rumble · fade in 10s | unfa | CC0 1.0 | 4.0 s, 64 kbps, 32 KB |
| `b_roar` | Behemoth arrival / charge / enrage roar (RC) | SFX | [85568](https://freesound.org/people/JoelAudio/sounds/85568/) DRAGON_ROAR.wav | JoelAudio | CC0 1.0 | 1.67 s, 64 kbps, 14 KB |
| `b_roar_d` | Behemoth slam telegraph roar (RD) | SFX | [429083](https://freesound.org/people/AnusProductions/sounds/429083/) Big Roar.wav | AnusProductions | CC0 1.0 | 2.0 s, 64 kbps, 16 KB |
| `b_slam_d` | Behemoth slam impact (RD) | SFX | [825790](https://freesound.org/people/ROHHSADOTCOM/sounds/825790/) DEEP UNDERGROUND BOOM | ROHHSADOTCOM | CC0 1.0 | 1.6 s, 64 kbps, 13 KB |
| `b_crack_d` | Behemoth slam cracking ground (RD) | SFX | [391919](https://freesound.org/people/Trancox/sounds/391919/) PiedraDesmoronandose.wav | Trancox | CC0 1.0 | 1.6 s, 64 kbps, 13 KB |
| `b_slam` | Behemoth throw impact (RC) | SFX | [513694](https://freesound.org/people/kasparsj/sounds/513694/) impact-stone-heavy.wav | kasparsj | CC0 1.0 | 0.67 s, 64 kbps, 6 KB |
| `b_crack` | Behemoth throw stone rip (RC) | SFX | [222521](https://freesound.org/people/uagadugu/sounds/222521/) Cracking Earthquake (cracking soil, cracking stone) | uagadugu | CC0 1.0 | 1.6 s, 64 kbps, 13 KB |
| `b_crash` | Behemoth charge crash (RC) | SFX | [237375](https://freesound.org/people/squareal/sounds/237375/) Car Crash | squareal | CC0 1.0 | 1.2 s, 64 kbps, 10 KB |
| `e_car_alarm_a` | Car alarm A (one per car) | SFX | [150981](https://freesound.org/people/soundingoffagain/sounds/150981/) caralarm.wav | soundingoffagain | CC0 1.0 | 2.6 s, 64 kbps, 21 KB |
| `e_car_alarm_b` | Car alarm B (one per car) | SFX | [51747](https://freesound.org/people/erkanozan/sounds/51747/) Car Alarm in Parking Structure.wav | erkanozan | CC0 1.0 | 2.6 s, 64 kbps, 21 KB |
| `e_stampede` | Stampede warning (RC) | SFX | [210826](https://freesound.org/people/thegreatperson/sounds/210826/) Zombie Horde.mp3 | thegreatperson | CC0 1.0 | 3.0 s, 64 kbps, 24 KB |
| `e_stampede_alt` | Stampede alternate (RA) | SFX | [350425](https://freesound.org/people/bevibeldesign/sounds/350425/) Stampede | bevibeldesign | CC0 1.0 | 3.0 s, 64 kbps, 24 KB |
| `e_feet` | Stampede running feet (RC) | SFX | [612143](https://freesound.org/people/kasjura/sounds/612143/) Running.wav | kasjura | CC0 1.0 | 3.0 s, 64 kbps, 24 KB |
| `e_gas_leak` | Gas leak (RA) | SFX | [457294](https://freesound.org/people/brunoboselli/sounds/457294/) Air (or steam) pressure release | brunoboselli | CC0 1.0 | 2.8 s, 64 kbps, 22 KB |
| `e_flare` | Supply flare (RA) | SFX | [348767](https://freesound.org/people/frankelmedico/sounds/348767/) road flare ignite burns.wav | frankelmedico | CC0 1.0 | 1.8 s, 64 kbps, 15 KB |
| `e_crate` | Crate lands (RC) | SFX | [500283](https://freesound.org/people/danlucaz/sounds/500283/) Box Falling Down | danlucaz | CC0 1.0 | 0.4 s, 64 kbps, 4 KB |
| `e_power_down` | Power failure (RA) | SFX | [636578](https://freesound.org/people/swag1773/sounds/636578/) Cutting Power | swag1773 | CC0 1.0 | 2.0 s, 64 kbps, 16 KB |
| `v_help_man` | Survivor call for help, man | SFX | [529115](https://freesound.org/people/Feed_/sounds/529115/) help me | Feed_ | CC0 1.0 | 1.07 s, 64 kbps, 9 KB |
| `v_help_woman` | Survivor call for help, woman | SFX | [539276](https://freesound.org/people/Legnalegna55/sounds/539276/) HELP HELP ME. | Legnalegna55 | CC0 1.0 | 1.62 s, 64 kbps, 13 KB |
| `v_help_child` | Survivor call for help, child | SFX | [316648](https://freesound.org/people/bevibeldesign/sounds/316648/) yell kid male help help.aiff | bevibeldesign | CC0 1.0 | 1.36 s, 64 kbps, 11 KB |
| `v_thanks_man` | Survivor saved, man | SFX | [429036](https://freesound.org/people/theuncertainman/sounds/429036/) Thank you (NPC, British Male) | theuncertainman | CC0 1.0 | 0.6 s, 64 kbps, 5 KB |
| `v_thanks_woman` | Survivor saved, woman | SFX | [624079](https://freesound.org/people/DjHamSammich/sounds/624079/) THANK YOU (ANNE).mp3 | DjHamSammich | CC0 1.0 | 0.64 s, 64 kbps, 6 KB |
| `v_thanks_child` | Survivor saved, child | SFX | [564943](https://freesound.org/people/Anzbot/sounds/564943/) Why, thank you!.wav | Anzbot | CC0 1.0 | 1.84 s, 64 kbps, 15 KB |
| `z_bite_a` | Walker bite (most bites) | SFX | [445987](https://freesound.org/people/Breviceps/sounds/445987/) Horror / Zombie - Biting on bones | Breviceps | CC0 1.0 | 0.51 s, 64 kbps, 5 KB |
| `z_bite_b` | Walker bite (variant) | SFX | [563491](https://freesound.org/people/magnuswaker/sounds/563491/) Gore Rend | magnuswaker | CC0 1.0 | 0.8 s, 64 kbps, 7 KB |
| `z_swipe` | Runner swipe | SFX | [515625](https://freesound.org/people/mrickey13/sounds/515625/) Throw/Swipe | mrickey13 | CC0 1.0 | 0.22 s, 64 kbps, 2 KB |
| `z_flesh_hit_a` | Flesh hit under the Walker bite / Runner swipe | SFX | [276600](https://freesound.org/people/insanity54/sounds/276600/) body_hit.wav | insanity54 | CC0 1.0 | 0.5 s, 64 kbps, 5 KB |
| `z_flesh_hit_b` | Runner swipe hit (variant) | SFX | [539163](https://freesound.org/people/khenshom/sounds/539163/) Slap hit on the face or shoulder | khenshom | CC0 1.0 | 0.28 s, 64 kbps, 3 KB |
| `z_grab_a` | Crawler ankle grab | SFX | [652661](https://freesound.org/people/sound_and_fury/sounds/652661/) Grab1.wav | sound_and_fury | CC0 1.0 | 0.42 s, 64 kbps, 4 KB |
| `z_grab_b` | Crawler ankle grab (variant) | SFX | [667271](https://freesound.org/people/alegemaate/sounds/667271/) Cloth Grab | alegemaate | CC0 1.0 | 0.9 s, 64 kbps, 8 KB |
| `z_spit_hit` | Spitter glob hitting a survivor | SFX | [758633](https://freesound.org/people/Andrastos87/sounds/758633/) Acid_Splash | Andrastos87 | CC0 1.0 | 1.2 s, 64 kbps, 10 KB |
| `z_fall_a` | Body landing: Walker (most), Crawler, Spitter; the Brute's knees | SFX | [673424](https://freesound.org/people/courtneyeck/sounds/673424/) Falling body hits the floor | courtneyeck | CC0 1.0 | 1.2 s, 64 kbps, 10 KB |
| `z_fall_b` | Body landing: Walker (variant) | SFX | [325270](https://freesound.org/people/deleted_user_2104797/sounds/325270/) Body fall 1.wav | deleted_user_2104797 | CC0 1.0 | 0.65 s, 64 kbps, 6 KB |
| `z_skid` | Runner skid | SFX | [735421](https://freesound.org/people/maatre/sounds/735421/) BF_slide the wall | maatre | CC0 1.0 | 1.2 s, 64 kbps, 10 KB |
| `z_fall_heavy` | Brute chest hitting the ground | SFX | [734629](https://freesound.org/people/Vrymaa/sounds/734629/) Body - Fall, heavy dangerous | Vrymaa | CC0 1.0 | 1.4 s, 64 kbps, 11 KB |
| `z_gore_a` | Gore piece landing (most landings) | SFX | [495118](https://freesound.org/people/nebulasnails/sounds/495118/) Wet Splat 1.mp3 | nebulasnails | CC0 1.0 | 0.4 s, 64 kbps, 4 KB |
| `z_gore_b` | Gore piece landing (variant) | SFX | [522159](https://freesound.org/people/magnuswaker/sounds/522159/) Gutsy Spillage 1 | magnuswaker | CC0 1.0 | 0.6 s, 64 kbps, 5 KB |
| `z_limb_off` | Fire Axe: the arm comes off | SFX | [641046](https://freesound.org/people/magnuswaker/sounds/641046/) Gore Impact - "LOT OF HEART" | magnuswaker | CC0 1.0 | 1.1 s, 64 kbps, 9 KB |
| `z_saw_half` | Chainsaw: the cut in two | SFX | [414296](https://freesound.org/people/ThefitzyG/sounds/414296/) goreSplat.wav | ThefitzyG | CC0 1.0 | 1.4 s, 64 kbps, 11 KB |
| `m_drone_rust` | Music: the drone bed under every track (pitched to D) | music | [799333](https://freesound.org/people/CVLTIV8R/sounds/799333/) Ambient Drone - dgjk--j-l-u-k--d by CVLTIV8R.wav | CVLTIV8R | CC0 1.0 | 16.0 s, 80 kbps, 157 KB |
| `m_cymbal_drone` | Music: bowed-metal swells (build, wave L4, boss) | music | [372202](https://freesound.org/people/decembered/sounds/372202/) drone6_bowed_cymbal1.wav | decembered | CC0 1.0 | 8.0 s, 64 kbps, 63 KB |
| `m_metal_small` | Music: the metal pulse (build, wave L2) | music | [337875](https://freesound.org/people/newagesoup/sounds/337875/) small-metal-hit-12.wav | newagesoup | CC0 1.0 | 1.5 s, 64 kbps, 12 KB |
| `m_metal_med` | Music: bar accents (wave L4, boss, boss entrance) | music | [337838](https://freesound.org/people/newagesoup/sounds/337838/) med-metal-hit-02.wav | newagesoup | CC0 1.0 | 2.0 s, 64 kbps, 16 KB |
| `m_anvil` | Music: anvil offbeats (wave L4), boss fills, the extraction's ring | music | [270588](https://freesound.org/people/michorvath/sounds/270588/) Anvil Hit 2 | michorvath | CC0 1.0 | 0.95 s, 64 kbps, 8 KB |
| `m_oil_drum` | Music: oil-drum backbeat (wave L2) | music | [506274](https://freesound.org/people/f-r-a-g-i-l-e/sounds/506274/) Percussion on an Old Empty Oil Drum | f-r-a-g-i-l-e | CC0 1.0 | 0.8 s, 64 kbps, 7 KB |
| `m_drum_big` | Music: big drum (wave L3, boss) | music | [139507](https://freesound.org/people/robertmcdonald/sounds/139507/) Drum Hit 3.wav | robertmcdonald | CC0 1.0 | 1.5 s, 64 kbps, 12 KB |
| `m_hit_dark` | Music: the boss entrance hit | music | [701308](https://freesound.org/people/xkeril/sounds/701308/) Hit reverb (dark) | xkeril | CC0 1.0 | 4.6 s, 64 kbps, 37 KB |
| `z_scream_mourner` | Screamer's scream, the mourner (SS-A) | SFX | [844112](https://freesound.org/people/perspektywa_tn/sounds/844112/) scream_female_dry | perspektywa_tn | CC0 1.0 | 1.7 s, 96 kbps, 21 KB |
| `z_scream_steward` | Screamer's scream, the steward through the megaphone (SS-A) | SFX | [221546](https://freesound.org/people/joseppujol/sounds/221546/) Yell EEEH + [411441](https://freesound.org/people/CreationsByJacobFilms/sounds/411441/) Microphone Feedback | joseppujol, CreationsByJacobFilms | CC0 1.0 | 1.7 s, 96 kbps, 21 KB |
| `z_shield_police` | Bullet on the police shield, four takes (RB-B) | SFX | [525105](https://freesound.org/people/jomse/sounds/525105/) PlasticImpactB5.wav + [525101](https://freesound.org/people/jomse/sounds/525101/) PlasticImpactB3.wav + [525104](https://freesound.org/people/jomse/sounds/525104/) PlasticImpactB6.wav + [792354](https://freesound.org/people/Diasyl/sounds/792354/) riot shields testudo + [340539](https://freesound.org/people/mickyman5000/sounds/340539/) Car_Door_Hit.wav + [30932](https://freesound.org/people/aust_paul/sounds/30932/) bullet ricochet.wav | jomse, Diasyl, mickyman5000, aust_paul | CC0 1.0 | 1.6 s, 96 kbps, 20 KB |
| `z_shield_door` | Bullet on the car door, four takes (RB-B) | SFX | [340539](https://freesound.org/people/mickyman5000/sounds/340539/) Car_Door_Hit.wav + [340492](https://freesound.org/people/mickyman5000/sounds/340492/) Steel_Sheet_Bang.wav + [320353](https://freesound.org/people/wchrapcynski/sounds/320353/) Metal Ammo Box + [30932](https://freesound.org/people/aust_paul/sounds/30932/) bullet ricochet.wav | mickyman5000, wchrapcynski, aust_paul | CC0 1.0 | 1.6 s, 96 kbps, 20 KB |
| `z_shove_police` | Riot shove, grunt and slam, police shield (RS-A) | SFX | [795467](https://freesound.org/people/aulix24/sounds/795467/) Grunt 2 + [339363](https://freesound.org/people/newagesoup/sounds/339363/) drop07.wav + [792354](https://freesound.org/people/Diasyl/sounds/792354/) riot shields testudo | aulix24, newagesoup, Diasyl | CC0 1.0 | 1.75 s, 80 kbps, 18 KB |
| `z_shove_door` | Riot shove, grunt and slam, car door (RS-A) | SFX | [795467](https://freesound.org/people/aulix24/sounds/795467/) Grunt 2 + [778421](https://freesound.org/people/BlondPanda/sounds/778421/) Car_Door_Closing_Dull_04 + [340492](https://freesound.org/people/mickyman5000/sounds/340492/) Steel_Sheet_Bang.wav | aulix24, BlondPanda, mickyman5000 | CC0 1.0 | 1.75 s, 80 kbps, 18 KB |
| `o_gen_hum` | Generator: the coils' hum (OG-E) | SFX | [125168](https://freesound.org/people/alienistcog/sounds/125168/) transformer-hum.aif | alienistcog | CC0 1.0 | 6.0 s, 80 kbps, 59 KB |
| `o_gen_coil` | Generator: a coil switches on (OG-E) | SFX | [384701](https://freesound.org/people/bassmosphere/sounds/384701/) Relay and loud click | bassmosphere | CC0 1.0 | 0.7 s, 80 kbps, 7 KB |
| `o_truck_rustle` | Truck: the tarp's rustle under the work (OT-A) | SFX | [637760](https://freesound.org/people/kyles/sounds/637760/) plastic tarp sheet hits crinkle.flac | kyles | CC0 1.0 | 5.5 s, 80 kbps, 54 KB |
| `o_truck_tarp1` | Truck: the tarp pulled back, take 1 (OT-A) | SFX | [637762](https://freesound.org/people/kyles/sounds/637762/) plastic tarp sheet pull to the side quickly crinkle.flac | kyles | CC0 1.0 | 1.35 s, 80 kbps, 14 KB |
| `o_truck_tarp2` | Truck: the tarp pulled back, take 2 (OT-A) | SFX | [637762](https://freesound.org/people/kyles/sounds/637762/) plastic tarp sheet pull to the side quickly crinkle.flac | kyles | CC0 1.0 | 1.3 s, 80 kbps, 13 KB |
| `o_truck_tarp3` | Truck: the tarp pulled back, take 3 (OT-A) | SFX | [637762](https://freesound.org/people/kyles/sounds/637762/) plastic tarp sheet pull to the side quickly crinkle.flac | kyles | CC0 1.0 | 1.1 s, 80 kbps, 12 KB |
| `o_truck_tarp4` | Truck: the tarp pulled back, take 4 (OT-A) | SFX | [637762](https://freesound.org/people/kyles/sounds/637762/) plastic tarp sheet pull to the side quickly crinkle.flac | kyles | CC0 1.0 | 1.4 s, 80 kbps, 14 KB |
| `o_truck_crate1` | Truck: a crate set down, take 1 (OT-A) | SFX | [339363](https://freesound.org/people/newagesoup/sounds/339363/) drop07.wav + [240329](https://freesound.org/people/hotdogtornados/sounds/240329/) Ammo Box.wav | newagesoup, hotdogtornados | CC0 1.0 | 0.75 s, 80 kbps, 8 KB |
| `o_truck_crate2` | Truck: a crate set down, take 2 (OT-A) | SFX | [339363](https://freesound.org/people/newagesoup/sounds/339363/) drop07.wav + [240329](https://freesound.org/people/hotdogtornados/sounds/240329/) Ammo Box.wav | newagesoup, hotdogtornados | CC0 1.0 | 0.75 s, 80 kbps, 8 KB |
| `o_truck_crate3` | Truck: a crate set down, take 3 (OT-A) | SFX | [339363](https://freesound.org/people/newagesoup/sounds/339363/) drop07.wav + [240329](https://freesound.org/people/hotdogtornados/sounds/240329/) Ammo Box.wav | newagesoup, hotdogtornados | CC0 1.0 | 0.75 s, 80 kbps, 8 KB |
| `o_radio_static` | Radio: the static (OR-A) | SFX | [836185](https://freesound.org/people/_MokeyMokey/sounds/836185/) Radio Static | _MokeyMokey | CC0 1.0 | 8.0 s, 80 kbps, 79 KB |
| `o_done_generator` | Generator finished: its own ending (OD-D) | SFX | [262510](https://freesound.org/people/OBXJohn/sounds/262510/) Gym Lights Powering Up + [384701](https://freesound.org/people/bassmosphere/sounds/384701/) Relay and loud click + [125168](https://freesound.org/people/alienistcog/sounds/125168/) transformer-hum.aif | OBXJohn, bassmosphere, alienistcog | CC0 1.0 | 2.35 s, 80 kbps, 24 KB |
| `o_done_truck` | Truck finished: its own ending (OD-D) | SFX | [811949](https://freesound.org/people/DigPro120/sounds/811949/) Truck tailgate shutting + [240329](https://freesound.org/people/hotdogtornados/sounds/240329/) Ammo Box.wav | DigPro120, hotdogtornados | CC0 1.0 | 2.15 s, 80 kbps, 22 KB |
| `o_done_radio` | Radio finished: its own ending (OD-D) | SFX | [701326](https://freesound.org/people/SEF7/sounds/701326/) Walkie Talkie famous beep + [47646](https://freesound.org/people/ReadeOnly/sounds/47646/) End radio transmission | SEF7, ReadeOnly | CC0 1.0 | 1.84 s, 80 kbps, 19 KB |
| `e_bounty` | Bounty paid, the bag of coins (BK-B) | SFX | [485776](https://freesound.org/people/SpaceJoe/sounds/485776/) Heavy Money Bag - 5.wav + [558991](https://freesound.org/people/Gerent/sounds/558991/) coins-falling-022.wav | SpaceJoe, Gerent | CC0 1.0 | 1.4 s, 80 kbps, 14 KB |
| `e_twist_bell` | Wave twist announced, the bell (TW-A) | SFX | [219047](https://freesound.org/people/JarredGibb/sounds/219047/) Church Clock Strikes 1.wav + [271945](https://freesound.org/people/OverlookHotelRecords/sounds/271945/) Stingers and Stabs 001.wav | JarredGibb, OverlookHotelRecords | CC0 1.0 | 3.0 s, 96 kbps, 36 KB |
| `t_smart_target` | Smart turret chose a target (ST-A) | SFX | [740238](https://freesound.org/people/JoontheFloof/sounds/740238/) Servo 1 + [740253](https://freesound.org/people/JoontheFloof/sounds/740253/) Relay 3 | JoontheFloof | CC0 1.0 | 0.12 s, 96 kbps, 2 KB |
| `o_gen_spin` | Generator: the hum behind the coils, spinning up (OG-E) | SFX | [641208](https://freesound.org/people/ideaph/sounds/641208/) transformer at night.wav | ideaph | CC0 1.0 | 8.0 s, 80 kbps, 79 KB |
| `o_done_horn` | Side objective finished: the truck horn for everybody (OD-D) | SFX | [150981](https://freesound.org/people/soundingoffagain/sounds/150981/) caralarm.wav | soundingoffagain | CC0 1.0 | 1.4 s, 80 kbps, 14 KB |
| `z_sleeper_twitch` | A Sleeper's hand jerks: the rattle in its throat (SL1-E) | SFX | [476437](https://freesound.org/people/shelbyshark/sounds/476437/) ThroatCutGurgle.mp3 | shelbyshark | CC0 1.0 | 0.8 s, 64 kbps, 7 KB |
| `z_sleeper_rise` | A Sleeper gets up (SL2-B) | SFX | [578874](https://freesound.org/people/samueleunimancer/sounds/578874/) BoneSnaping.mp3 + [537883](https://freesound.org/people/colorsCrimsonTears/sounds/537883/) Monster roar + [398032](https://freesound.org/people/swordofkings128/sounds/398032/) Splash | samueleunimancer, colorsCrimsonTears, swordofkings128 | CC0 1.0 | 1.35 s, 96 kbps, 16 KB; its peaks held down 7 dB (`clips.py › E15_TAME`) |
| `z_looter_steal` | A Looter takes the money of a kill (LO1-B) | SFX | [767614](https://freesound.org/people/danluxradium/sounds/767614/) Unfolding Dollar Bill + [395824](https://freesound.org/people/Norman_Hittle/sounds/395824/) spilled coins | danluxradium, Norman_Hittle | CC0 1.0 | 0.82 s, 64 kbps, 7 KB |
| `z_looter_run` | A Looter runs, a loop from where it is (LO2-B) | SFX | [202096](https://freesound.org/people/spookymodem/sounds/202096/) Goblin Cackle.wav + [184372](https://freesound.org/people/clairinski/sounds/184372/) Coin Spill | spookymodem, clairinski | CC0 1.0 | 2.6 s, 64 kbps, 21 KB |
| `z_looter_paid_a` | A Looter dies with money (LO3-A, in turn with B) | SFX | [209578](https://freesound.org/people/Zott820/sounds/209578/) Cash Register Purchase + [395824](https://freesound.org/people/Norman_Hittle/sounds/395824/) spilled coins | Zott820, Norman_Hittle | CC0 1.0 | 1.45 s, 64 kbps, 12 KB |
| `z_looter_paid_b` | The same (LO3-B) | SFX | [211447](https://freesound.org/people/FlatHill/sounds/211447/) Drop Coins 1 + [395824](https://freesound.org/people/Norman_Hittle/sounds/395824/) spilled coins | FlatHill, Norman_Hittle | CC0 1.0 | 1.4 s, 64 kbps, 12 KB |
| `z_stalker_freeze` | A Stalker stops because someone looks (ST1-A) | SFX | [134025](https://freesound.org/people/danielrutterfilms/sounds/134025/) Necksnap_build.wav + [621977](https://freesound.org/people/rydra_wong/sounds/621977/) Multiple Bones Cracking | danielrutterfilms, rydra_wong | CC0 1.0 | 0.8 s, 64 kbps, 7 KB |
| `z_stalker_run` | A Stalker runs, a loop from where it is, within 12 m (ST2-A) | SFX | [51148](https://freesound.org/people/RutgerMuller/sounds/51148/) Fast Wet Footsteps in Small Shower Cabin.wav | RutgerMuller | CC0 1.0 | 2.6 s, 64 kbps, 21 KB |
| `z_stalker_stands` | A Stalker stands frozen within 5 m, now and then (ST3-A) | SFX | [368615](https://freesound.org/people/Nightflame/sounds/368615/) breath_01.wav | Nightflame | CC0 1.0 | 1.6 s, 64 kbps, 13 KB |
| `z_firefighter_breath` | A Firefighter breathes in his mask, every 3 to 5 s when near (FF1-B) | SFX | [571004](https://freesound.org/people/xTokioBeatlex/sounds/571004/) gas_mask_raw.wav + [178566](https://freesound.org/people/Bitbeast/sounds/178566/) respirator.wav | xTokioBeatlex, Bitbeast | CC0 1.0 | 3.4 s, 64 kbps, 27 KB |
| `z_fire_doused` | A fire, a molotov or a burning zombie goes out in his cold air (FF2-B) | SFX | [155660](https://freesound.org/people/the_semen_incident/sounds/155660/) cig_extinguish.wav + [676003](https://freesound.org/people/craigsmith/sounds/676003/) S23-09 Carbon dioxide fire extinguisher.wav | the_semen_incident, craigsmith | CC0 1.0 | 1.45 s, 64 kbps, 12 KB |
| `z_lineman_hum` | A Lineman hums, a loop from where he is (LM1-A) | SFX | [677736](https://freesound.org/people/logant547/sounds/677736/) Transformer buzz + [449013](https://freesound.org/people/parabolix/sounds/449013/) jacobs ladder from side.wav | logant547, parabolix | CC0 1.0 | 4.0 s, 64 kbps, 32 KB |
| `z_machine_off` | Turrets and floodlights go off, once per group (LM2-B) | SFX | [512471](https://freesound.org/people/michael_grinnell/sounds/512471/) Electric zap.wav + [853286](https://freesound.org/people/el_boss/sounds/853286/) Tesla Tower Zap - Electric Zap Short - Game SFX + [443465](https://freesound.org/people/squidge316/sounds/443465/) sci fi device powers down | michael_grinnell, el_boss, squidge316 | CC0 1.0 | 1.65 s, 64 kbps, 14 KB |
| `z_lineman_strike` | A Lineman's hit (LM3-B) | SFX | [136542](https://freesound.org/people/JoelAudio/sounds/136542/) ELECTRIC_ZAP_001.wav + [399183](https://freesound.org/people/janbezouska/sounds/399183/) Major punch | JoelAudio, janbezouska | CC0 1.0 | 0.55 s, 64 kbps, 5 KB |
| `z_grabber_warn` | A Grabber opens its arms, 0.8 s before the snatch (GR1-B) | SFX | [676988](https://freesound.org/people/NearTheAtmoshphere/sounds/676988/) Stretch - Short + [676479](https://freesound.org/people/NearTheAtmoshphere/sounds/676479/) Beast 6 | NearTheAtmoshphere | CC0 1.0 | 0.82 s, 64 kbps, 7 KB |
| `z_grabber_snatch` | It has somebody (GR2-A) | SFX | [60004](https://freesound.org/people/qubodup/sounds/60004/) Fast Sword Swing Sound + [495118](https://freesound.org/people/nebulasnails/sounds/495118/) Wet Splat 1.mp3 | qubodup, nebulasnails | CC0 1.0 | 0.7 s, 64 kbps, 6 KB |
| `z_grabber_hold` | While it holds them, a loop from where they are (GR3-B) | SFX | [676986](https://freesound.org/people/NearTheAtmoshphere/sounds/676986/) Stretch - Long + [803939](https://freesound.org/people/CVLTIV8R/sounds/803939/) Creature Monster Alien Vocal FX (part 2)-056.wav | NearTheAtmoshphere, CVLTIV8R | CC0 1.0 | 3.0 s, 64 kbps, 24 KB |
| `z_chained_tight` | The Chained's line goes tight near you (CH1-F) | SFX | [676988](https://freesound.org/people/NearTheAtmoshphere/sounds/676988/) Stretch - Short | NearTheAtmoshphere | CC0 1.0 | 1.35 s, 64 kbps, 11 KB |
| `z_chained_hit` | The line hits a survivor (CH2-D) | SFX | [340534](https://freesound.org/people/mickyman5000/sounds/340534/) Metallic_Chain_Dropping_Onto_Wood.wav + [629977](https://freesound.org/people/Flem0527/sounds/629977/) Clothed Body Hit 1 .wav + [841404](https://freesound.org/people/hanasmusic/sounds/841404/) Chains_Rattle_3_Texture | mickyman5000, Flem0527, hanasmusic | CC0 1.0 | 0.6 s, 64 kbps, 5 KB |
| `z_chained_berserk` | One of two people died: the other rears up (CH3-B) | SFX | [416049](https://freesound.org/people/giddster/sounds/416049/) Monster scream 1 | giddster | CC0 1.0 | 1.7 s, 64 kbps, 14 KB |
| `z_dog_berserk` | An owner died: their dog howls, then runs (CH4-A) | SFX | [398430](https://freesound.org/people/NaturesTemper/sounds/398430/) Wolf howl + [190595](https://freesound.org/people/deleted_user_3424813/sounds/190595/) Dog snarl (Self-made) | NaturesTemper, deleted_user_3424813 | CC0 1.0 | 2.1 s, 64 kbps, 17 KB |
| `z_dog_growl` | The dog growls now and then as the pair walks (CH5-A) | SFX | [372531](https://freesound.org/people/Glitchedtones/sounds/372531/) Dog Shih Tzu Growling 01.wav | Glitchedtones | CC0 1.0 | 1.6 s, 64 kbps, 13 KB |
