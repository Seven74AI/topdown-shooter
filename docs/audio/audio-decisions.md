# Audio decisions (Epic 9: 9.8 ambience, 9.9 music, 9.10 weapon and zombie sounds)

Designer picks for sound, newest last. Proposal pages live under `docs/audio/proposals/`.

- **Sound page v1, procedural takes** (2026-11-29; claude.ai/artifact/Ljb63Lrn4L2fKkZhTfZw8f, `docs/audio/proposals/sounds.html`):
  AM1–AM3 + RN1/RN2 ambience, WS1/WS2 weapons, ZS1/ZS2 zombies, all synthesized in code. **Kept as the sound-test
  reference page** (designer: "keep the sounds you made for sound tests"). No pick made from it.
- **R1: real recordings, shaped in code** (designer 2026-11-29, "R1", after "can't you find ways to generate more realistic
  sounds?"). Sound may use free real recordings that allow any use (CC0 / public domain, or royalty-free bundles such as
  Sonniss GDC), each credited in the audio spec with its source, author and licence; the game code varies them (pitch,
  layering, distance, stage filters and echo) so repeats never sound identical. Visuals stay drawn in code. Budget: about
  1–3 MB of sound files (Opus/OGG with an MP3 fallback for Safari if needed), loaded after the game starts, outside the
  first-load budget. Source of record: Freesound's CC0 search (API key saved on the cloud environment for freesound.org,
  2026-11-29), OpenGameArt CC0.
- **iPhone silent switch: respected, not bypassed** (designer 2026-11-29). First "Fix the silent switch now, before game
  night", then, after hearing that the fix makes the game a "media app" that stops the player's own music: "we shouldn't say
  we are a media app lol. No sound when in silent mode is normal on iPhone." So the game stays silent in silent mode (no
  `audioSession = "playback"`, no helper media element). Story 9.8a keeps only two general fixes: the sound comes back
  after a call / Siri (interrupted context resumed), and locking the phone or hiding the tab suspends game audio. The
  sound-test pages keep their iOS unlock (they are listening pages, not the game).
- **R1 page picks, round 1** (designer 2026-11-30, on claude.ai/artifact/6Vmc5GwRvfUbNuPYdMr8kt v2; RA / RB = the two real
  recordings per row; "both" = keep both and alternate at random):
  - **Ambience:** Evening RA, Panic RA, Breakdown RA, Ruins RA; **Collapse: find better** (the Collapse-ash variant was not
    commented: follows Collapse). **Rain:** drizzle RA, heavy RA.
  - **Weapons:** Pistol fire RB / reload RA. SMG fire RA / reload RA; *idea:* keep SMG fire RB for a new SMG variant with a
    "PSSH" sound (designer: "we should keep RB and add a smg variant PSSH since we have the good sound"; to define with the
    designer later, logged in deferred-work). Hunting Rifle fire RB / reload RB. Machete swing RA or RB (both), hit RA, and
    the hit clip already contains a swing, so play the hit alone on a hit. Shotgun fire RB / reload RB, played once per
    shell loaded. Assault Rifle fire RB / reload RA. Fire Axe swing RB / hit RB. Chainsaw cut RB / start RB.
    **Flamethrower and Gas torch: find better.** Grenade Launcher fire RB / reload RA, played once per round loaded.
    Grenade throw RB / blast RA. Molotov throw RA, plus a swoosh after the lighter flick; smash RA or RB (both).
  - **Zombies:** Walker groan both. Runner shriek both. **Crawler: find better.** Spitter gurgle RA. Bloater swelling RA.
    Bloater blast RB, RA kept as an alternate. **Brute roar: RB for now, find a better one and an alternative. Brute
    wind-up: not good (a human voice); needs a monster / zombie sound.**
  - **Behemoth: arrival, slam: find better. Charge, throw: hard to understand (make the warning read clearly). Enrage
    roar: must be a zombie or monster sound.**
  - **Events:** Car alarm both (different car models have different alarms: pick one per car). Stampede RA, plus find 2
    others. Gas leak RA (a real leak hisses: a pressurised line is loud). Supply flare RA. Crate land RA, find better.
    Power failure RA. **Survivor call for help: not good (voices sound weird); survivor saved RB is OK; both need male,
    female and child versions.**
- **R1 page picks, round 2** (designer 2026-12-05, "Ok" to every round-2 recommendation on v3 of the page): Collapse and
  Collapse ash **RD** (desert wind; ash keeps the embers on top). Flamethrower **RC** (propane burner roar). Gas torch **RC**
  (high-passed blowtorch hiss). Crawler **RC** (drag on gritty concrete + rasping creature breath). Brute roar **RC**, RB
  kept as the alternative. Brute wind-up **RC** (creature growl, hit at 0.5 s). Behemoth arrival **RC**, slam **RD**, charge
  **RC**, throw **RC**, enrage **RC**. Stampede **RC**, RA kept as an alternate. Crate land **RC**. Survivor call for help
  and survivor saved: **all three voices** (man RC, woman RD, child RE), one voice per survivor, clean recordings (no pitch
  shift). Also built into the page and to keep in the game: the molotov swoosh after the lighter flick, shotgun / grenade
  launcher reloads played once per round loaded, the machete hit played alone. **The full sound set is now picked**: build
  9.8 (buses, ambience, rain) and 9.10 (weapons, zombies, Behemoth, events) from these clips (`docs/audio/proposals/r1/`,
  credits in `docs/audio/proposals/credits.md`).
- **Animation timings for 9.10's cues** (from the art main session, 2026-12-05, designer picks in `docs/art/photoreal-decisions.md`
  › "Picks for 9.2, 9.3, 9.4 + 9.5"; exact keyframes in the art pages' code, e.g. `docs/art/9-3/src/plan.ts`):
  - Zombie attacks (9.4) play on `player.damaged.sourceZombieId` (a reaction, no lead-in): Walker clamp + head dart 0.06 s,
    held to 0.16, out by 0.42; Runner swipe out by 0.35; Crawler ankle grab out by 0.45; Spitter release on `spitter.spat`
    (0.6 s windup kept); Brute hammer blow when it leaves WINDUP (0.5 s windup kept), out by 0.45. No event for barricade bites.
  - Deaths (9.4, on `zombie.killed`): Walker crumple 0.7 s; Runner pitch + skid 0.6 s; Crawler flatten 0.45 s; Spitter glow
    out 0.15 s, folds by 0.7 s; Brute knees 0–0.3 s, ground hit 0.62–0.65 s (dust), done 0.8 s; Bloater burst after 0.06 s.
    Burnt kills char over 0.5 s, smoke 1.4 s.
  - Gore (9.5): pieces fly 0.35–0.55 s then land (one landing moment per piece); Fire Axe 1 arm + 3 stump spurts, Chainsaw 2
    halves (top topples sideways), Shotgun head + lump, explosions 6 pieces (low quality 3); Machete keeps the plain death.
  - Survivor reloads (9.3) last exactly `reloadS` (Pistol 1.0, SMG 1.6, AR 2.0, Shotgun 2.5 / 6 shells, Hunting Rifle 2.5 /
    5 rounds, GL 3.0 / 4 rounds, flame 3.0 s), back on target in the last 0.12 s. AR keys: mag drops 0.1, hand at pouch 0.6,
    mag in 1.08, charging handle 1.55, on target 1.95. Swap 0.3 s; revive cuts straight to the holding pose.
  - Helicopter (9.2): on the pad the searchlight holds on the boarding area; at lift-off a 160° hover turn in 1.4 s, then nose
    first (12.2's path and timing unchanged).
- **9.10 review calls** (designer 2026-12-05, "ok" to the recommendations): **S1 a** Behemoth and special-event sounds keep a
  50 % floor with distance (always heard, even across the map; the car alarm loop included). **S2 a** walkers and crawlers
  you cannot see (fog, blackout) are heard within 12 m, quieter with distance (fight by ear in the dark). **S3 a**
  teammates' gun sounds (≤ 2 voices per teammate, from where they stand) come as a small follow-up story (9.10a). **S4 b**
  one-clip reloads that are longer than their clip (Hunting Rifle, flame weapons, AR) play the clip from the reload's start
  and a short "ready" click when the reload ends; clips longer than the reload skip their head so the last sound lands at
  the end (re-review RR1-1).
- **Zombie attack / body-fall / gore sounds** (designer 2026-12-05, "you can use the sound you recommend"): no pick page;
  the sound builder chooses its recommended CC0 recordings and builds them as Story 9.10b on the 9.4 / 9.5 moments. Music
  (9.9) still gets a listening page.
- **Adaptive music (9.9)** (designer 2026-12-05, "just build your recommendation"): no proposal page; the sound builder
  chooses one Dead City style from CC0 / public-domain sources and builds it (build track, wave layers following zombies
  alive 0 → 150, boss takeover, crossfades), then publishes a listening page of the result as a reference.
- **9.10b built from the builder's recommendations** (2026-12-05, R1 page section D "Round 3", designer: "you can use the
  sound you recommend"): Walker bite **RA** (+ RB as a 40 % variant) over a flesh thump; Runner swipe **RA** (both slaps as
  variants); Crawler ankle grab **RA** (+ RB variant); Spitter acid hit **RA**; body falls **RB** for the Walker (+ RA as a
  35 % variant), Crawler and Spitter, **RA** skid for the Runner, **RB** heavy fall for the Brute (knees + chest at 0.62 s).
  Kept as in 9.10: the Brute's blow (round-2 thud), the Spitter's release, the Bloater's burst. After 9.5 merged: gore
  landings RA (+ RB as a 30 % variant) on each piece's smear, the Fire Axe arm RB and the Chainsaw cut RA at their kill.
- **Teammates' chainsaw, flame weapons and throws** (designer 2026-12-05, "a", after the 9.10a review noted they were
  silent): add them as Story 9.10c (positional, within the per-teammate voice rules of 9.10a).
- **9.9 built: MU1 "Rust & Rain"** (2026-12-05, designer: "just build your recommendation"): dark ambient drones and
  sparse industrial percussion, the city as the band (rust, oil drums, metal, a drone under the rain). Chosen over MU2
  (synth score) and MU3 (orchestral) because it fits Dead City best and its recordings play mostly at their own pitch (the
  least artificial). Listen in game: **build phase** = the drone + a low pad + far metal; **wave** = add the bass pulse
  (always), the metal pulse and oil drums from 10 zombies (full at 40), big drums + driven bass from 50 (full at 100), anvil
  offbeats + hats + swells from 100 (full at 150); **Behemoth** = a dark hit, then pounding drums and a D – E-flat bass;
  **vote / extraction** = the drone under a D-major pad. Reference listening page (not a pick):
  `docs/audio/proposals/music-final.html`.
- **Sounds of the seven new zombies (Epic 15)** (2026-12-24): proposal page with two takes for 21 moments, `docs/audio/new-zombies/`.
  **Picked the same day:** SL2-B, LO1-B, LO2-B, LO3-A + LO3-B (alternate), ST1-A, ST2-A, ST3-A, FF1-B, FF2-B, LM1-A, LM2-B, LM3-B, GR1-B, GR2-A,
  GR3-B, CH3-B, CH4-A, CH5-A. Round 2 for the three where A and B failed: **SL1-E** (throat rattle), **CH1-F**
  (rising creak), **CH2-D** (chain slam, for the rope and the dog version). All 21 settled. The Screamer and the Riot zombie are not in it (Epic 14 session).
- FF1-B (mask breath) and ST3-A (Stalker breath) stay, asked again after "All zombies do not need breathing sounds" in the Epic 14 session (designer 2026-12-24: "Keep").


## Epic 14 sounds (2026-12-24)

Page: `proposals/epic-14/sounds.html`. Designer: "All zombies do not need breathing sounds. Remove the one for screamer at least. SSA RBB RSA OGA/OGB (use the three coils with spin up hmm) OTA ORA ODB (but find better done sound) BKB TWA STA".

- **Screamer breath in: removed** (no SB). Its warning is visual only, so a Screamer outside the clear circle in fog gives no warning before the scream. The Crawler's breath (`z_rasp`) goes too (designer, same day: "Remove it too"); its drag on the ground stays.
- Scream **SS-A**; shield hit **RB-B** (clack and ricochet); shove **RS-A**; truck **OT-A**; radio **OR-A**; bounty **BK-B** (bag of coins); twist **TW-A** (church bell); smart turret target **ST-A** (motor tick).
- Generator: **OG-A's three coils combined with OG-B's spin-up hum**, one new sound.
- Done: **OD-B's idea** (the thing's own sound, then a done signal), but the signal is to be replaced: new options wanted.
- Pages with choices always get tap buttons and a "Copy answer" button (designer: "why you don't put button/copy answer like we usually do ? It's easier for me").
- **Round 2** (`proposals/epic-14/sounds-2.html`, 2026-12-24), designer: "OG-E / OD-D". Generator: **OG-E** (three coils in front, the hum behind). Done signal after each object's own ending: **OD-D** (truck horn, one short, one long).
