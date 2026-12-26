# Photoreal rework: designer decisions

The designer asked (2026-11-24) to rework the game's art photo-realistically, in the style of the boss slam's
ground damage, one group at a time with a before/after page each.

| Group | Decision | Where |
| --- | --- | --- |
| Street props and vehicles | **Approved** (2026-11-25): cars on a real-sedan body, burnt cars without rust, sharp dumpster, pump, rubble, sandbags, both barriers. **In the game since Story 9.14**: pre-rendered offline from the approved code into one image atlas (`npm run art:street-props`); the sawhorse police lines stand with the approved police set (drums at the line ends), the concrete barrier stays flat; rubble boxes keep the Ruins art (see the story's B-codes). | `docs/art/photoreal-1/` (page: `compare.html`, source `src/pilot.ts`, renderer `src/relief.ts`) |
| Zombies and survivors | **Approved: take 4 with today's grey see-through outline** (2026-11-25, "the new gray outline version is perfect"). Today's drawings kept with every detail, relit (rounded volumes, cool key light, cloth and skin texture, gloss), the outline left exactly as today, and animated (breathing, weight shift, glow pulses with bloom, Spitter acid drips, chainsaw shake, drifting sheen). Bloaters: glowing veins with travelling pulses on every look (BL4 and BL5 too) and glossy bubbling acid sacs. Walkers, runners and crawlers: new detailed designs (`src/commonz.ts`) with real limb animation. Earlier tries declined: take 1 (rebuilt bodies), take 2 (relit, no animation), take 3 (Meshy-referenced rebuild: lost details, weapons didn't match). **In the game since Story 9.13** (worker bake, capped animation: see the story's B-codes). | `docs/art/photoreal-2/take4-grey.html` (approved), `take4.html`, `outline.html`; source `src/take4.ts` (KEEP_OUTLINE), `src/commonz.ts`; Meshy references in `refs/` |
| Behemoth (group 4) | **Picked: take C, G2 A, G3 E2, G4 A** (designer 2026-11-26, "Take C / G2 A / G3 E2 / G4 A"); the action plan "ok" (2026-11-26). **In the game: Story 9.15** (`_bmad-output/implementation-artifacts/9-15-photoreal-behemoth-in-game.md`: relit in a worker, the look in play only; charge / throw poses by progress (half-way frames at k 0.25 / 0.28); enraged frames with the vein glow pulsing as one layer; eyes as their own layer; breath, sheen, dust as planned). The page's "Now" column keeps the pre-9.15 drawing (`src/behemothNow.ts`). take C (one model); G2 A = show the charge and throw poses during their warnings; G3 E2 = enraged body frames with the glow pulsing on the 1.2 s heartbeat in the game; G4 A = idle breathing and sheen like the zombies. Plus the two game bug fixes (walk frames at phases 0.25 / 0.75; death-frame colours). The designer had not yet looked at the page ("I didn't look anything yet"); the action plan (per-action timing, dust puffs, stun/death dimming) was then "ok"-ed. History: The designer picked take B + V2/V3 mix ("The mix"), then asked to "rethink the whole thing together … do not just superpose things … a coherent model". **Take C, one model**, drawn on the page next to the previous pick: one idea, *a body that grew too fast for its skin*: muscle masses of the hunched back; the skin **splits** where it stretches most (shoulder tops, flanks, biceps), replacing the random cracks and generic wounds; **veins** in the grooves from the neck base to the splits and down the arms; enraged, veins and splits glow from the same blood on **one 1.2 s heartbeat** from the neck, eyes on the same beat; clothes torn where the body burst out (strain creases), covering veins and splits; concrete in the front of the shoulders and grit in the knuckles (it rams walls), blood only at the rebar; BH1 a split stapled shut, BH2 concrete dust, BH3 tumours from the splits (green pustules off the beat), BH4 flesh swelling round the armour, torn at the rims. Silhouette, size, poses, outline frames and warnings unchanged. **Actions and animation decomposed** (designer 2026-11-26, "decorticate actions and animation"): page section "Actions and animation, decomposed". Game bugs found: the two walk frames are the same picture (baked at phases 0 / 0.5, where the swing is zero: the boss never walks; take C bakes 0.25 / 0.75); the death frames have a black head and spine (the dead skin colour was made as rgb(), which the kit's shade() can't read; fixed in take C); the charge and throw poses are baked but never shown (their warnings hold a walk frame); the body is never baked enraged (only the outline frame in the dark gets red eyes); no idle animation in the game. Fixed in take C: arm veins flickered between walk steps (now fixed to the arm), enraged eyes dimmed to 35 % between beats (floor now 75 %). **Action plan proposed** (designer 2026-11-26, "the goal should be determined before we animate each part … decide what each part has to do and how we coordinate them all together"): page section "Action plan": per action (walk, slam, charge + stun, throw, roar, death) its goal, real duration, a dope sheet (pose, torso, eyes, glow, clothes, dust, game FX) and composed key moments; five coordination rules (tells first, one clock, release together, weak = dim, secondary follows). Nothing animated yet. **Waiting for the designer's pick** (take C or the previous pick, with changes) and on the game-side questions (walk fix, charge/throw poses, enraged frames, idle animation). Rules now in the `dead-city-model` skill. Before the rethink: take B's veins checked against the Bloaters' (no colour clash), V2 / V3 / mix options, veins kept off the riot shield and clothes. | `docs/art/photoreal-4/compare.html`; take C source `src/behemoth5.ts` (header brief), page `src/boss4.ts` (`markerPulse`) |
| Other groups (buildables, FX, icons) | Not started. | |
| New zombies (nine, the Chained twice) | **Picked** (designer 2026-12-24): ST-A, ST-B, GR-B, GR-C, SL-B, SL-C, LO-A, LO-B, LO-C, RP-A, RP-B, RP-C, DG-A, DG-B, DG-C, FF-A, FF-B, FF-C, SC-A, SC-B, RZ-A, RZ-B, RZ-C. Lineman: **LM-D, LM-H, LM-I** (A, B, C rejected; E, F, G not taken). **The SC and RZ codes here are not built:** the Screamer and Riot zombie use the Epic 14 picks from `docs/art/14-3/` (designer "Ok"); singer, referee and protester may come later as extra looks. Driving ideas accepted ("Ok"), Chained rope and dog "Both"; list in `docs/ideas/new-zombies/bestiary.md`. Nothing in the game | `docs/art/new-zombies/` |

Related decisions from the same review (in the game): the police barrier looks B1 + B3, the glowing countdown slam
warning with sparks, the R1 + R2 + R3 ground damage, and the P1 boss warning display. See `docs/art/asset-fixes-1/`
and the asset review in `docs/art/asset-review.md`.

## Things you build (photoreal group 3), 2026-11-25

- The 7 non-barricade buildables (bear traps, mine, spike trap, floodlights, med station) and their animations: approved ("All OK"). Page: `docs/art/photoreal-3/compare.html`.
- Barricades: drawn STANDING, from a raised camera (heights × 0.6), not flat from above (flat read as benches). Approved on the wood wall ("Perfect"):
  - four pictures per barricade, one per rotation: front inside (braces, props, junk), front outside (same wall mirrored, clean, rubble at the foot), side with braces east / west (braces always inside);
  - a corner piece fills the empty square where two lines meet (post + stubs over both walls), so corners close;
  - pieces run edge to edge (no holes), each placed piece is a random variant built from scavenged parts, tilted and overlapping (not "too well arranged");
  - frame 2 × 1 m (footprint unchanged), shadows cast from the real silhouette, one light direction.
- Same system for reinforced, metal and police (police corner = traffic drum): approved ("pretty cool"), with the sandbags removed from the metal barricade.
- References: Meshy images in `docs/art/photoreal-3/refs/`.

### In the game (2026-11-25, designer: "go", "use the simplest rules")

- Step 1: traps, floodlights and med station relit at atlas build (`render/city/relight.ts`), animated by `render/buildingFx.ts` (lamp flicker, med cross heartbeat, mine LED blink, steel glints) in `BuildingView`.
- Step 2: wood / reinforced / metal barricades stand (`render/city/barricadeArt.ts`, frames in `buildingsAtlas.ts`): the rotation picks the picture (rot 0 outside, rot 2 inside, rot 1 / 3 side with the braces east / west), 2 variants fixed by the spot, sorted above the bodies by height on screen (`barricadeLook.ts › standDepth`). The picture carries its own shadow (no game shadow, no top-down cracks: wear = tint + bar).
- Step 3: corner pieces appear automatically in the free square where a front line and a side line meet (`render/wallCorners.ts › findCorners`, a pooled sprite per corner in `BuildingView`), in the front line's look; visual only (no collision change).
- The relit pictures are baked progressively (`pumpBuildingsAtlas`): the plain drawings show for the first second or two, then the relit ones replace them, so the game's start isn't blocked.
- Dev check: `?stress=5&stressbuild=fort` lays a closed fort round the player.
- The police barricade is a street prop baked into the city's ground: it gets the standing look with the street props' rollout (Epic 9), not here. Done in Story 9.14.

### Bodies behind walls (2026-11-25)

- Designer pick **C, silhouette** (of six options on `docs/art/occlusion/compare.html`): the hidden part of a body behind a standing wall shows through it as a soft shape, red for zombies, blue for survivors, alpha 0.5 ± 0.08 pulsing. In the game: `render/wallSilhouette.ts` (pure: who is behind which wall) and `render/WallSilhouetteView.ts` (pooled fill-tinted copies of the body sprites on a layer just above the walls, masked by copies of the wall pictures, so it only shows where a wall covers; hidden and unmasked when nobody is behind a wall).
- Readability sheet updated: pictures 9, 18–21, 37–40 retaken; new 63 (a closed fort).
- Zombie silhouette colour: **red** stays (designer 2026-11-25, after `docs/art/occlusion/colours.html`): "red shouldn't be only for bosses: it's the colour usually used to show danger, so it works for zombie silhouettes". Rule update: red = danger in play (boss danger and zombies), not boss-only. Survivors keep their slot colours.

## FX (photoreal group 5), 2026-11-26

- Group pick: **A, FX** (designer 2026-11-26, picked "A: FX (Recommended)" over B, icons). Covers muzzle flashes,
  hits, blood, melee arcs and sparks, building feedback rings, explosions, fire, the flamethrower, the Molotov, the
  Bloater burst, acid, gas, event smoke, dust, rain. Size from the code: about 55 baked FX pictures (atlas_fx,
  atlas_blastfx, atlas_firefx, atlas_throwfx, event smoke / vapour / dust) plus about 10 effects drawn as flat shapes
  in `FxView.ts` (muzzle flash, hit flash, blood splat, death puff, debris puff, swing arc, shotgun cone, chainsaw
  sparks, repair / upgrade / sell / snap rings).
- **The Behemoth's warning art is IN group 5** (designer 2026-11-26: "In. I'm curious to see how they would look
  like. So add them too."): slam countdown disc, throw ring, charge lane, CRASH mark, P1 warning display, ground damage.
  Every take keeps what each warning tells, its size and its timing.
- Proposal page: `docs/art/photoreal-5/compare.html` (Artifact https://claude.ai/artifact/NNKM2WsZNgH1WCxZ2QTwjV;
  source `src/`, build `node docs/art/photoreal-5/src/build.mjs`). 29 element cards in 4 families, each with Now (the
  game's own paint code through `textureShim.ts`, or the view's numbers for shapes), takes A (and B where a real
  choice exists), stills at the key moments, game size, an action plan, and a decomposition drawer (textures, frames
  and diffs, part inspector, peak sprites, performance):
  - gunfire: MZ (A/B), SG, TR, HT, BL (A/B), BT, ML, CS, BF;
  - fire: EX1, EX2, GR, MO, FI, FS, BX (A/B);
  - matter: AC (A/B), GA, EV, RD, PD, RN (A/B), BD;
  - warnings: SD, TH, CL, CR, P1, GD (each A/B).
- Game findings written on the cards (for the build story):
  - muzzle flash in normal blend, lighting nothing; SMG / rifle / turret reuse the pistol size;
  - four different blood colours, one close to the warning red; one splat size for every zombie;
  - `?fx=low` misses explosions, the Bloater pool, event vapour, flare smoke, stampede dust and place dust;
  - the acid puddle pops off at 35 %; its highlight rotates with the sprite;
  - the Molotov rag flame is untinted (white); its ring pops off while the flames fade;
  - debris and chunks have no shadows;
  - destroyed metal and police barricades throw wood puffs;
  - place dust shrinks as it spreads;
  - `fx_grit_a` reads as a white speck;
  - the CRASH word is hidden under the boss, and the amber mark fades 0.3 s after the stop although the stun lasts 2 s;
  - the slam disc is one 9.1 m full-disc additive quad;
  - the crack decal is baked below game resolution (28 px/m);
  - `fx_floodpool_a` is the floodlight light pool, not water.
- Overlaps:
  - `fx_dust_a` is shared with Story 9.15's `bossDust.ts`: redrawing it restyles the boss dust;
  - BX's gas cloud follows GA's pick;
  - blood here, dismemberment stays in Story 9.5.
- **Waiting for the designer's codes** and the open questions on the page:
  - MZ-A vs MZ-B (how much light a shot throws);
  - BL-A vs BL-B (glossy pool vs matte spatter), AC-A vs AC-B (puddle glow), RN-A vs RN-B (wet street);
  - new mark pools (hit drops, splinters, gun smoke);
  - EX1's amber edge ring and EX2's white shock ring (colour meanings);
  - CRASH: amber for the whole 2 s stun, drawn above the body;
  - TH-B: the chunk's shadow as the clock;
  - HT-A: a direction on `zombie.hit`.
- **Picks (designer 2026-11-26): "All A version. Blood A too."** This covers the cards up to the car fire only.
  The designer later said: "I didn't validate model after the car fire".
  - Picked: MZ-A, SG-A, TR-A, HT-A, BL-A, BT-A, ML-A, CS-A (with more blood), BF-A, EX1-A, EX2-A, GR-A, MO-A.
  - **Not reviewed yet (no pick):** FS, BX; the whole acid / gas / dust / rain family (AC, GA, EV, RD, PD, RN, BD);
    the Behemoth's warnings (SD, TH, CL, CR, P1, GD).

  Two changes:
  - **CS-A with more blood** ("CSA: id like more blood"). Now 6 heavy drops per cut (3 with `?fx=low`), crossing
    the body and landing 0.5–1.2 m behind it. The splats stay (the last 24), a smear grows behind the target, and the
    mist is bigger. Waiting for a look.
  - **Fire on cars, rethought** ("Fire on cars should be rethink entirely. The fire cant be a circle if the car is a
    rectangle. Circle may represent the heat. But flames in a perfect circle look weird"). FI-A is declined: it was
    the same particle code with new pictures, so it kept Story 4.11's ring of edge flames. **FI-B** is built goal
    first:
    - the goal: "show player a car is burning + zone where they get damaged";
    - flames on the car's fuel, in its shape (cabin, engine bay, tyres, a fuel pool from under the rear), downwind;
    - the 2 m circle drawn only by heat: a ground glow that ends at R, and a heat line that brightens on each 0.5 s
      damage tick;
    - black smoke born downwind of the flames; soot burnt into the street.

    Waiting for the designer's go on FI-B.
- Still open from the page: CRASH amber for the whole 2 s stun and drawn above the body; EX1's amber ring and EX2's
  white ring; the new mark pools; a direction on `zombie.hit` (needed by HT-A). The picked A takes keep today's
  timing until answered.
- Method miss, written down (designer 2026-11-26: "did you really follow model and fix skill? … you didn't follow
  the concept of picking a goal … and then think of elements needed, and then how they compose with each other").
  The first page had one idea for the whole group, but most takes were today's emitters with new pictures, and their
  "goal" lines were written after the drawing. The rule is now in `.claude/skills/dead-city-model/fx.md` › FX 4.
- **Goal-first redo, take -G on every card** (designer 2026-11-26: "redo everything. But keep what you did earlier.
  So you should add a new option where you use the corrected skills", "Also redo what I already approved").
  - Built in four cloud sessions, one per family (designer: "don't run them in the same container").
  - Every card gets a `-G` look with its goal → elements (one job each) → composition and its own timeline, shown
    in green on the card. FI keeps FI-B, which was already goal first, with its goal block added.
  - Earlier looks are all kept.
  - Main changes:
    - MO-G: the fuel is thrown forward in a fan, the flames burn on the fuel, the 3 m zone is heat.
    - EX1-G / EX2-G: no amber or white rings; the reach is the fireball's light front or the dust wall.
    - BX-G: one rim is both the blast and the gas zone.
    - SG-G: no 2.4 m cone; the pellets and dust kicks to 5 m carry the spread.
    - BF-G: the effects follow each building's own footprint, not circles.
    - CS-G: blood thrown out one side of the chain.
    - BT-G: hand prints.
    - AC-G / GA-G: the zone colour holds until the effect really ends.
    - PD-G: dust squeezed out from under the edges.
    - BD-G: 9.15's dust thrown away from the body only.
    - The warnings share one language: the red edge on the boundary is also the clock; CR-G is amber for the whole
      2 s stun, above the body.
  - Page fixes: overlapping timeline bars now stack; the TH context shows the walk frame in flight.
  - **Waiting for the designer's codes** (A or G per card, FI-B) and the -G questions written on the cards.
- Page fixes (designer 2026-11-28: "make the navigation link + animation / fix button accessible while scrolling",
  "why it's showing the old zombies?"):
  - the effect links and the animation / speed / `?fx=low` buttons sit in a bar that stays at the top while
    scrolling;
  - every body under an effect is now the game's current picture (relit zombies and default survivor of 9.13, the
    relit 9.15 Behemoth) instead of the plain fallback frames.
  - The relit Behemoth had no eyes (designer 2026-11-28: "his head is bug"): 9.15 bakes the body without them and
    draws the eyes as their own layer. The page now adds that layer the way `BossView` does (calm level, dimmed in
    the stun).
- **Picks, round 2 (designer 2026-11-28)**, every card reviewed:
  - **Kept as is:** MZ-A, SG-G, TR-G, HT-G, BL-G, BT-G, CS-A, BF-G, EX1-G, EX2-A, FS-A, BX-G, RD-G, PD-G, RN-G,
    SD-A, CL-A, P1-G.
  - **New versions asked (codes `-M` = a mix, `-R` = a revised take):**
    - **ML-M:** "Could we somehow mix MLA and MLG".
    - **GR-R:** "GR shadows are strange, they more look like mirrored images. Plz make a new version."
    - **MO-R:** "I like MOG, the fire and the cone, but our molotov is actually not a cone but a circle. Maybe we
      could rethink the Molotov shape to a more conic form, it would be more realistic, also we could make the fire
      grow for a bit, like 2m cone (I'm throwing random number) when it land and it grow to 3m or 4m after impact
      before it start to fade". This changes the game's zone shape.
    - **FI-R:** "FIB is good but I'd like to improve the circle, it's too much contrasting I think. Or something
      more subtil."
    - **AC-R:** "AC are not photoreal, plz improve".
    - **GA-M:** "I think id pick GAA, but try a mix of A and G, like just superpose the A fog to G".
    - **EV-R:** "EVA but with arrow for stampede, take inspiration of the boss warnings for the arrow".
    - **BD-R:** "BDG but currently the dust seems to come from above his hands, whereas the dust come from the
      ground."
    - **TH-R:** "THA but the crater is bad, take inspiration from our other crater, you can do way better. Also use
      same clockwork as SDA".
    - **CR-R:** "CRA but no need to show CRASH, but we should show a stun icons. We probably should make some
      animated status icon for both player and monsters because they could be affected by same statuses." This adds
      a new card, **ST, animated status icons** (one set for survivors and zombies).
    - **GD:** "why slam cracks and craters are so different?" The answer and a matched take (GD-R) follow.
- **Round 2 built** (2026-11-28, four cloud sessions, merged): ML-M, GR-R, MO-R, FI-R, AC-R, GA-M, EV-R, BD-R,
  TH-R, GD-R, CR-R and the new card ST-A (status icons). Every new look is goal first, on the page next to the
  earlier takes.
  - **GD answer:** the slam cracks are the approved `drawGroundDamage`; the crater was Story 6.6's flat `drawCrater`
    (a disc, a pit, 9 lines, no light), never redone. GD-R and TH-R draw the crater with `drawGroundDamage` (its
    own look: a deeper dish, 5 cracks, heaved slabs, slab pieces) at 6 m = 2 × the 3 m reach.
  - **MO-R (game change):** the zone is a teardrop along the throw, growing 2 → 4.5 m in 1.0 s at a 35° half-angle
    (back 0.8 m), holding to 3.4 s, fading by 4 s; damage unchanged. Area 16.4 m² (58 % of the 3 m circle) but about
    the same fire crossed by a zombie lane (5.3 m vs 6 m). Options measured: 2 → 4 m, 2.5 → 6 m (same area as
    today), 45°.
  - **ST:** statuses found in the code: boss stun; zombie ignite; bear-trap hold; survivor slow (Crawler bite, gas),
    spike slow; downed; protected; fire / acid / heal while inside. Icons are a 0.56 m dark badge with one glyph of
    light and a draining ring, colour by cause or meaning, stacked above the head (max 3). Possible sim gap noted:
    the gas slow ignores `protectTicks`.
  - **Waiting for the designer's picks** and the questions on each new look.
- **Picks, round 3 (designer 2026-11-28):** ML-A, GR-R, MO-R, FI-R, GA-M, EV-R, BD-R, TH-R, CR-R, GD-R.
  - **MO-R numbers:** "Recommended. And yes should stop at walls": 2 → 4.5 m in 1.0 s, 35° half-angle, back
    0.8 m, hold to 3.4 s, fade by 4 s, damage unchanged; the cone is clipped at the first blocker along the throw.
    This is a game change, for the build story.
  - **Crater 6 m** (2 × the 3 m reach): "Yes".
  - **Status icons:** "Yes, 24 max, ordered by most important zombie. For example we should always display the ones
    of behemoth." Survivors and the Behemoth always show theirs; zombie icons are capped at 24, ordered by the
    zombie's importance (Behemoth > Brute / Bloater / Spitter > Runner > Walker / Crawler, then nearest), halved
    with `?fx=low`.
  - **AC declined again:** "I'm pretty sure you didn't follow our skills on how to create models and animation.
    Because how is it possible ACR ressemble exactly the other AC?" AC-R kept AC-G's composition (the same splat
    inside the same glowing circle) and only re-shaded it. A new AC take is being made from the goal and the real
    material (see the skill's FX 6).
  - Q5 asked what "protected" means. It is Story 8.1's protection: a survivor who reconnects is protected for 2 s
    (no damage, no shooting), and everyone standing is protected during the evacuation (12.75 s). Spit, zombie
    hits and damage respect it; the Bloater gas slow does not.
  - **Gas slow bug: fix approved** (designer 2026-11-28: "Yes we should fix it"). `zombies/bloater.ts › gasPlayer`
    lacks the guard that spit and zombie hits have (`isGodFor` / `protectTicks > 0`). A builder in its own cloud
    session fixes it through a PR (branch `bugfix-gas-protect`): a failing repro test first, the one-line guard, a
    check of any client mirror, gate:fast, CI.
- **AC-N built** (2026-11-28, own cloud session, made per FX 6). Goal: dodge the glob (15 damage, 9 m/s, up to
  6 m); where it lands, a 1 m circle hurts 2 HP per 0.4 s per body for exactly 3 s. The real-world traits it uses:
  a viscous lump skids rather than splashes; on old asphalt the liquid wicks into the cracks; it fizzes; thick
  liquid glows while a thin film only darkens; it ends by soaking in and charring the binder. The design: a
  wobbling glob that lights the ground under it (no shadow); a skid with a ridge; the zone is a net of glowing
  cracks over a wet, darker disc cut at exactly 1 m (no pool, no ring, no glowing fill); froth bursting at crack
  crossings on each bead's own 0.4 s clock; vapour downwind; a charred crack scar after 3 s. No large additive
  quad. Waiting for the designer's look, with Q1 crack density, Q2 froth rhythm, Q3 run-out, Q4 baked headings.
- **AC-N good, edge blended** (designer 2026-11-28: "ACN is good but the circle is way to clean try to make it
  blend a bit more"). The wet patch now thins out unevenly from about 0.5–0.8 R to R, and some outer plates stay
  dry; the charred mark fades the same way. Only the acid in the cracks still ends at exactly R (the damage edge).
- **AC-N picked with the recommendations** (designer 2026-11-28: "I'll follow your reco"):
  - Q1: 0.24 m crack plates as shown;
  - Q2: each froth bead on its own 0.4 s cycle (the per-body damage clock);
  - Q3: the acid runs out to 1 m in 0.11 s (the glob's speed);
  - Q4: puddles stop turning (2 lit variants) and the skid is baked in 8 headings (+260 KB); the glob may turn.
- **Picks so far, every card:** MZ-A, SG-G, TR-G, HT-G, BL-G, BT-G, ML-A, CS-A, BF-G, EX1-G, EX2-A, GR-R, MO-R,
  FI-R, FS-A, BX-G, AC-N, GA-M, EV-R, RD-G, PD-G, RN-G, BD-R, SD-A, TH-R, CL-A, CR-R, P1-G, GD-R. **ST (status
  icons): the rules answered (above the head, 24 zombie icons max by importance, the Behemoth always), ST-A itself
  not yet picked.**
- **Last open questions, the recommendations taken** (designer 2026-11-28: "Reco"):
  1. **ST-A picked** (status icons).
  2. HT-G / BL-G: the hit direction is added to `zombie.hit` / `zombie.killed` for the client (display only).
  3. BF-G: the destroyed wreck stays 4 s although the cell frees at once (visual only).
  4. EX2-A: its shock ring becomes pale concrete grey (white = pick-ups / people).
  5. CR-R: the 0.3 s amber flash at the wall is kept, with the stun icon.
  6. GA-M: GA-A's fog at full strength.
  7. EV-R: the stampede arrow replaces today's drifting chevrons, about 6 m long in the game.
  8. BD-R: the Behemoth's dust drawn under its body (a BossView change), in the effects build story.
  9. RN-G: rain drawn under acid, gas and spit.
  10. RD-G: the falling-debris sound plays on landing, not on spawn.
- **Group 5 picks complete.** Next: the build story for the effects (Story 9.6), with `gds-create-story`.
- **Gas slow bug fixed:** PR #46 merged 2026-11-28 (476f5b5) after a fresh review (APPROVED, no findings) and green
  CI; master CI run 1146 green.
- **Build planned** (2026-11-28): the correct course `sprint-change-proposal-2026-11-28-photoreal-fx.md`, and
  stories 9.6 (foundation), 9.16–9.22, all ready-for-dev. The seven build questions take the recommendations
  (designer: "Ok with your reco"; listed in the proposal). Builders start: 9.6, 9.18's sim part, 9.22's model.

- **FI-R heat circle in the game: B, half strength** (designer 2026-11-28, "B"). Context: the Story 9.17 reviews found
  the game's circle read much stronger than the page's: inside/outside 2.2× in the game vs 1.16× on the page. The
  game's night street is about 5× darker than the page's background, so the same light stands out more. The dark
  disc and the bake's extra warm disc were removed first; the designer then saw the remaining thin orange ring and
  chose B over A (keep) and C (no ring). In the game, the heat glow alpha becomes 0.12 + 0.03 × flicker and the heat
  line 0.11 + 0.09 × pulse (half of the page's 0.24 + 0.06 and 0.22 + 0.18); the page follows.

## UI art (Story 9.7), 2026-11-29

Proposal pages under `docs/art/9-7-hud/` (one page per UI group; build: `node docs/art/9-7-hud/src/build.mjs`).

- **Page 1, in-play HUD: H1 Lumen field plates** (designer 2026-11-29, "H1"; page claude.ai/artifact/1dq1ATkgh85xGEnQKDWzNh,
  version 1). Over H2 Survivor's kit and H3 Night glass. One driving idea: "the menus' Field Ops kit, carried into the
  street". Every HUD block sits on one kind of plate (matte charcoal glass ~0.80, thin gunmetal bevel #6b727b → #262a2f
  lit from the upper left, two corner ticks; round buttons = the same plate as a disc with two ring notches). White
  Oswald numerals, steel-grey labels; ≥ 14 px text, ≥ 44 px buttons, today's positions. HP bar in 25 HP segments keeping
  the game's green → red rule and a red-ish number under 25 %; status (Burning / Acid) as an orange chip after the
  numbers; gear icons at the plate's right end; the HP plate grows to fit. Money and build prices amber; Ready carries
  the one amber accent line; shop disc with an amber ring. Weapon block: one plate with the (lightened) weapon icon,
  name + roman upgrade tag, ammo numerals (amber when < 25 %), a magazine bar that refills white with "RELOAD"; the
  other weapon as one dim line above. Wave line on its own plate ("WAVE 1 | ZOMBIES 14", build: "IN 29 S" in amber).
  No changes asked.
- **Page 2, build mode: B1 Meaning edge** (designer 2026-11-29, "B1"; page claude.ai/artifact/7k8jKuHCHkepvsxgjYyBa4,
  version 1). Over B2 One accent and B3 Commit disc. Every build-mode button is a neutral H1 plate (or disc) whose meaning
  colour is a thin band at its foot and tints its icon: Place #6fbf73 (a green ring on the Place disc), Move #4fc3b4,
  Upgrade / Sell / Take back amber #f0a640 (money; amounts in amber text), Repair #8fc9a0 (dimmed at full HP, as today).
  Icons over Oswald labels (✥ move, double chevron upgrade, spanner repair, return arrow sell / take back, check on Place,
  rotate arrow). ✕ becomes steel instead of red (in play red = danger; the page's default, not changed by the designer).
  The info lines sit on one H1 plate (glass ~0.78 so the selected building shows through) right-aligned above the bar,
  Oswald 15 / 14 px, so they fit in two lines at 568 × 320. The placement title is a plate "WOOD BARRICADE  $40" (price
  amber) with a "×6 LEFT" chip; the undo disc keeps its amber time ring. Positions and sizes unchanged. No changes asked.
- **Page 3, messages and warnings: M1 Plate banner** (designer 2026-11-29, "M1 and plz center the ready button"; page
  claude.ai/artifact/D2Rv6ZJtDs68hkb2k9nNwB, version 1). Over M2 Title card and M3 Top ribbon. A centre message is one H1
  plate: a kicker in steel caps ("STAGE 2 OF 5", "EVENT", 14 px tracked), the title in Oswald 26 px (white; amber for an
  event you can use), one plain line of what it means (15 px), an amber accent line at the foot for events. Never wraps
  badly at 568 × 320. The loot line and notices use small H1 plates. The Behemoth's P1 banner and DANGER marker stay as
  they are. Layout rules R1 (DANGER steps inward past the HUD buttons), R2 (loot line under a centre banner) and
  R3 (one bottom-centre lane for notices): **confirmed** (designer 2026-11-29, "Page 3 ok").
- **Q1, HP plate when room is short: A** (designer 2026-11-29, "A", after the comparison `docs/art/9-7-hud/hpq.html`):
  when the status chip and the gear icons don't fit beside the HP numbers (568 × 320 with Burning/Acid + several gear), the
  gear icons move to a row under the HP bar (the plate grows taller, the money plate moves down), so the wave line keeps
  its 16 px. Otherwise the gear stays at the plate's right end as built in 9.7a. Built in Story 9.7d.
- **9.7d small-screen rules** (designer 2026-11-29, "Yes all" to the recommendations): **D1 b** when the loot line has
  no room under a centre banner (it would sit on the survivor), it waits until the banner ends (≤ 1.9 s); **D2 b** when the
  bottom notice lane would touch a decay banner, the notice waits until the banner ends; **D3 a** while the Behemoth is
  on (until its bar fades), the gear icons go back beside the HP numbers so the P1 banner keeps its size (the money plate
  moves up / down once); **D4 a** the boss's SLAM / CHARGE / THROW plate and time bar step past swap / quick-use like the
  DANGER panel (R1).
- **Decay-stage lines** (shipped in 9.7c): **OK as written** (designer 2026-11-29, "Five decay ok"): Evening "Dusk falls ·
  the streets are still open"; Panic "Cars pull into the road · police lines"; Breakdown "Car fires and heavy rain ·
  sandbags for cover"; Ruins "Rubble blocks an alley · new ways in"; Collapse "The power is out · stay near the light".
- **Page 4, shop cards + gear / consumable icons: S1 Field plates** (designer 2026-11-29, "S1", "F1-f4 yes all"; page
  claude.ai/artifact/CRaHznEVMKo4evv146bezE). Over S2 Evidence tag and S3 Kit case. A card is an H1 plate with the item
  lying on it; rarity is a real tape strip across the top (14 px text), white names, amber prices, the bevel turns amber
  when selected; HUD-size gear / consumable icons have no tag. The objects (same in every take): the game's weapon
  painters relit with the static relight (9.14 atlas way); gear and consumables redrawn as real objects with the same
  silhouettes and colours, relit; the Pistol gets an upgrade-row icon (F5). Fixes, all yes: F1 the shop panel no longer
  clipped at the top and bottom; F2 stat lines fit at 568 (Oswald); F3 the tape text and tier numerals ≥ 14 px; F4 the
  always-available column shows that it scrolls / shows Grenades and Molotovs at 568. **F6 = A** (designer 2026-11-29,
  "All ok"): the Tactical flashlight card's stat line reads "80° beam · 12 m" (gear.json coneDeg / rangeM, same form as
  the weapon lines). **W1** (same message): the in-play HUD weapon plate keeps page 1's lifted silhouette drawing; the
  shop's relit weapon pictures stay in the shop.
- **Ready button centred on the screen** (designer 2026-11-29, same message): today and on page 1 it sits centred left of
  the build cluster (`READY_SHIFT_LEFT`); it moves to the screen's centre (`READY_SHIFT_LEFT_CSS_PX` 40 → 0). Built in
  Story 9.7a: where centred would come within 12 px of the open build panel's card it keeps the smallest shift that
  clears it, the same at all times (it never jumps when the panel opens): 568 × 320 (20 px; 46 px with 44 / 21 px
  insets), 640 × 360 and 667 × 375 with those insets (28 / 14.5 px). Centred everywhere else up to 1920 × 1080.
- **Page 5, menus: P1 Field plates on every screen + MF1–MF7** (designer 2026-11-29, "For page 5, all P1 field plates
  and yes to all"; page claude.ai/artifact/665tHviSjDqNweXGeJYdBm; `docs/art/9-7-hud/menus.html`). Over P2 Street glass
  and P3 Ops board. Screens: Start (+ saved game), Lobby (host / guest, SC3 line-up cards), Evac vote (voting + result
  beat, on the M1 plate banner; EX1's green / red and button positions kept), Survivor editor (ED1 + LK2 + LS1), Progress
  (Unlocks + Training). Everything is an H1 plate; the screen's one main action is a filled amber plate; Leave has a red
  band at its foot (B1 meaning edge; red allowed in menus); pictures sit in a dark asphalt well (S1). Layouts, ids and
  positions unchanged (Start tightened to fit 568). Fixes, all yes: MF1 Start fits 568 (bottom row and Resume row
  reachable, shows it scrolls); MF2 no ghost "Hordes" boot title behind the start menu; MF3 all menu text ≥ 14 px (DOM
  checks raised from 11); MF4 the squashed lobby share link dropped (Copy / Share cover it); MF5 editor swatch row and
  Head tiles show they scroll (fade + "›"); MF6 Progress shows it scrolls ("▾ N more" chip + fade); MF7 Start and the vote
  join the Lumen kit. Ping icons (in-world, `render/pingArt.ts`), Settings, Account, Report and the district sheet were not
  on the page. Built in Story 9.7g. During the build (designer 2026-11-29, after the comparison page
  claude.ai/artifact/1cFxsNKSjkAqP9eJtGqahK): **G1 a** a host who is not ready gets READY as the amber main action (then
  Start, once it can start: one amber action per state); **G2 / G3** "Ok to hide everything": while the evac vote is up the
  whole in-play HUD is hidden (HP, money, wave line, Ready, build tiles, shop, swap; nothing moves during the vote, 6.11 D4)
  except ☰ (to leave) and teammates' name tags, and the vote banner goes back to the page's top position.
- **Page 6, Results: RS1 Debrief sheet, team first + F1–F5** (designer 2026-11-29, "RS1 but move the team stat between
  the header and run reward", said in the 9.7f builder session, confirmed to the main session "Yes all"; this REPLACES the
  earlier "Ok" to RS2; page claude.ai/artifact/13HNxetqqGigDuKFZGmvuw, `docs/art/9-7-hud/results.html`). One H1 plate:
  the outcome pinned on top; one scroll: team table (TL3 kept) → Run rewards (two columns from 480 px of content; TOTAL
  alone on its row, crate + label left, number right 24 px) → new items / unlocks → Save my progress → install hint →
  seed / city code; the foot pinned: Report a problem (left) + the amber primary (right), both 200 × 44. Story 9.7 AC 3's
  fixed order becomes: outcome and wave → team (per-player kills and money) → Run rewards → new items and unlocks →
  seed / city code → Report a problem. Owned bugs: 7.13 L2 → the item line splits into a 14 px kicker ("FOUND IN WAVE
  9") and a 17 px name that wraps, never clamped; the rookie badge becomes its own line "Rookie bonus [×N] +2,000".
  Fixes, all yes: F1 player names in full; F2 all text ≥ 14 px; F3 a MORE ▾ / END scroll cue in its own strip; F4 the
  rookie line shows its amount; F5 Report a problem last, a city-code slot beside the seed (11.7). Built in Story 9.7f.
- **Story 9.7 closed** (designer 2026-11-29, "9.7 is good"): no further page; the ping icons and the Settings / Account /
  Report / district-sheet screens stay as built (they share the P1 header through the `.ph-*` rules).
- **Next pages** (same H1 language): ~~2 build mode~~; ~~3 messages and warnings~~ (action bar, build panel and I1 icons, repair panel, undo chip);
  3 messages and warnings (banners, toasts, loot line, boss bar, edge markers; owns the two HUD overlaps in
  deferred-work); 4 shop cards C3, gear and consumable icons; 5 menus (lobby, vote, editor, unlocks, training);
  6 Results in its fixed order with a layout test (also owns 7.13 L2: the item name clamped at 568 × 320, and the
  "Rookie bonus × 2" badge over a 7-digit TOTAL).

## Epic 9 art stories 9.1–9.5 (art main session), 2026-11-30

- **Order: A** (designer 2026-11-30, "A (Recommended)"): the art half of 9.1 (`docs/art/asset-spec.md`) is written in
  the background now (no pick needed); then **one proposal page for 9.4 + 9.5** (attack, death and dismemberment are one
  body's ending: one model per zombie type); then **9.3** survivor poses; then **9.2** Downtown in five decay states.
  Each page's build runs while the designer looks at the next page.
- **Helicopter and crew (X9): on the 9.2 city page** (designer 2026-11-30, "With 9.2 city (Recommended)").
- **9.4 + 9.5 proposal page published** (2026-11-30): `docs/art/9-4-9-5/compare.html` (Artifact
  https://claude.ai/artifact/KjfjZyxhY2uqdHNsXbttQF; build `node docs/art/9-4-9-5/src/build.mjs`). Per type one driving
  idea; codes AT-* (attacks), DE-*-A/B (deaths), GO-* (dismemberment), shared AN, ZC, GL, DC, GB, FD, CAP. Frames are cut
  from the game's own drawings, relit with the 9.13 relight. **Waiting for the designer's codes.**
- **9.3 proposal page published** (2026-11-30): `docs/art/9-3/compare.html` (Artifact
  https://claude.ai/artifact/39E4RBxTtDpY7qDzrpcJ73; build `node docs/art/9-3/src/build.mjs`). Brief: "a scared civilian
  who taught themself to fight". Codes SP, PS, LG, DN, WA, WK, SL, MF, BK; questions Q1–Q5. **Waiting for the designer's codes.**
- **9.2 + X9 proposal page published** (2026-11-30): `docs/art/9-2/compare.html` (Artifact
  https://claude.ai/artifact/Y4nDC6YHoswBJRqyqqBxqC; build `node docs/art/9-2/src/build.mjs`). District idea: "an old
  downtown that the rain takes apart; fire only finishes what water started". Codes DT, BD, VG, HE, CR, PL; game bugs
  found (burnt cars clean again at stages 4–5, burning car keeps its headlights, beam sweep 12.6 s instead of 2 s, heli
  shadow baked into the body); questions Q1–Q7. **Waiting for the designer's codes.**
- **New skill rules** (designer 2026-11-30): a layer-order (z) check per model and pose ("some elements are above
  elements whereas they should be below … survivors hands cover their weapon"), and a facing check for anything that
  moves; added to `dead-city-model` §6 steps 6–7 and §8. The three open pages are being re-checked with them.
- **Helicopter bug** (designer 2026-11-30): "it's not facing where it goes … it is going backward to exit the map". The
  game draws the body unrotated (`HeliView`, `heliPose` moves it east); the 9.2 page's take turns it to face its flight.
- **Pages re-checked with the layer-order and facing rules** (2026-11-30): 9.2 version 2 (helicopter turns to face its
  flight; layer table; new Q8 heading, Q9 pad ring / heli shadow / fire smoke depths), 9.3 version 2 (hands under or over
  each weapon by grip; shoulder vs hip weapons; strafe; new Q6 left-side reach, Q7 muzzle FX above the survivor), 9.4 + 9.5
  version 2 (game depths table, layer table per type, fixes; finding: zombie glow/sheen batch at 5.9 shows through
  overlapping zombies; question: pitch falls go forward along the zombie's heading, not the kill direction).
- **9.3 Q6: add, Q7: yes** (designer 2026-11-30, "Q6: add / Q7: yes", answering the survivor page's two new questions):
  Q6 a mirrored reach toward a reviver on the left (one more arms picture per look); Q7 the gunfire light, smoke and sparks
  drawn above the survivor (about depth 10.2, visual only). The rest of the 9.3 codes and Q1–Q5 still open.

### Picks for 9.2, 9.3, 9.4 + 9.5 (designer 2026-12-05)

Designer, answering "what choices do I still need to make": "1. Ok with all go with reco · 2. Ok with all go with reco ·
3. Ok with all your reco". So every recommendation on the three pages is picked. Questions the pages left without a
recommendation were then settled by the main session's recommendation (listed as "main session" below; the designer may
still change them).

- **9.4 + 9.5 zombies** (claude.ai/artifact/KjfjZyxhY2uqdHNsXbttQF, version 2): AT-W, AT-R, AT-C, AT-P, AT-B, Bloater swell
  as is; DE-W-A, DE-R-A, DE-C-A, DE-P-A, DE-B-A, DE-X; GO-W/R/P, GO-C, GO-B; AN-A; ZC-A; GL-A; DC-300 (else DC-200 with the
  reason); GB-A; FD-A; CAP-A (fx.maxDeathAnims 16 / low 8, fx.maxGorePieces 64 / low 32); pitch falls go forward along
  the zombie's heading (no face-up art); the layer-order fixes and the proposed depths (dying 4.4, landed pieces 4.42,
  Brute dust 4.35, flying pieces 6.1); zombie glow/sheen at each body's own depth (visual fix). Main session: Q1 the
  Bloater's empty skin also shows with "Blood only" (clothes and skin, no meat); Q2 the Machete keeps the plain death
  (only the Fire Axe, Chainsaw, Shotgun and explosions dismember, as the story says).
- **9.3 survivors** (claude.ai/artifact/39E4RBxTtDpY7qDzrpcJ73, version 2): SP-A, PS-A, LG-A, DN-A, WA-A, WK-B, SL-A, MF-A,
  BK-A; the layer-order fixes (hands under or over the weapon by grip, shoulder vs hip weapons, strafe); Q6 mirrored
  reach (designer "add"); Q7 gunfire light/smoke/sparks above the survivor (designer "yes"). Main session: Q1 the head
  holds 0.3 s after the last flame pulse; Q2 the step clock uses the interpolated position; Q3 downed legs in the fixed
  dark trousers; Q4 no slung second weapon (= SL-A); Q5 revive cuts straight to the holding pose (the pose follows
  control).
  **Built in Story 9.3** (2026-12-05, PR "Story 9.3: survivor animations"): the page code ported to
  `render/city/survivorPose.ts` (keys, z table), `survivorPoseArt.ts` (drawing), `survivorPoseBake.ts` (worker bake,
  pictures cropped to their drawn box), `render/survivorPosePlan.ts` + `survivorPoseAnim.ts` (timeline, visual numbers),
  `SurvivorPoseTextures.ts` (one small sheet per group: a player's base, each owned family, the shared kit) and
  `SurvivorPoseView.ts` (the composed sprites). Today's body + gun frame stay as the fallback until a player's pictures
  land.
- **9.2 Downtown + X9** (claude.ai/artifact/Y4nDC6YHoswBJRqyqqBxqC, version 3): DT-A, BD-A, VG-A, HE-A, CR-A, PL-A, LS-A;
  Q1 burnt cars stay burnt; Q2 headlights off once the running car burns; Q7 sweep fixed to the intended 2 s; Q8 the
  helicopter faces its travel; Q9 pad ring and helicopter shadow under the people, car-fire smoke over people near it;
  Q10 the searchlight from the nose pod, LS-A on the pad. Main session: Q3 broken shop fronts flicker but stay lit until
  stage 4 (keeps 4.6's "lit shop front = good build spot" cue through Panic and Breakdown); Q5 the faint nose beam in the
  rain, yes (part of the searchlight fix); Q6 crew vest tape white-grey (people), not amber (amber = an event you can use).

### 9.3 in-game checks (designer 2026-12-05)

- **R-A** (still 314): keep the revive reach as built. On a left-side reach, the right hand crosses to press the wound, because the wound is baked on the body's left side.
- **SH-A** (still 319): keep the torso and air-tank shine strips added by the builder (not on the picked page); weapons keep their 9.13 sheen.

### 11.6 Random city look (picked 2026-12-23: RF-A, LP-A)

Page: claude.ai/artifact/YV2AT6dQGfRGNDq6pCgzbv (3 cities × 5 stages, the ending on each). Codes: **RF-A** mixed roofs /
**RF-B** one roof type per block; **LP-A** a lamp about every 11 m on avenues / **LP-B** about every 6.5 m. The designer
picked **RF-A + LP-A** (the recommendation, as built).

### Living rooftops (picked 2026-12-24)

Designer 2026-12-24: **"R3"** = animate what is on the roofs (fans, steam from vents) AND add chimneys with smoke.
Page: claude.ai/artifact/RRvMsZLtyZfSmSZBkXJd94, version 1798111383-e6fb (source `docs/art/roofs/src/`). Idea: "the roofs
show who still has power, and who is still alive". Codes, recommended first: chimney **CH-M** (CH-A brick on the
apartments, CH-B steel pipe on the diner) / CH-A / CH-B / CH-C; smoke **SM-A** / SM-B; fans **FN-A** (die with the power) /
FN-B; steam **ST-A** / ST-B; Q1 random cities too, at most two chimneys (rec. yes); Q2 no glow in the blackout (rec. yes).

**Picked** (designer 2026-12-24: "CHA CHC SMA FNA STA/STB (random number)"): **CH-A + CH-C** (both brick stacks; the steel
pipe CH-B is out), **SM-A**, **FN-A**, and steam between ST-A and ST-B: a **random number of vents per roof**.
**D1, D2 confirmed** ("Yes for your reco on d1d2d3"): CH-C (long) on the apartments, CH-A (short) on the diner, whose roof is smaller; 1 to 4
steaming vents per roof, drawn from the run's seed so every player sees the same (they still die with the power). **Q1 yes** ("Yes random city should get this too"): at most two
chimneys per city. **Q2: no glow in the blackout** ("Q2 go with
your reco"). **Built**: Story 9.24, PR #85 (2026-12-24); stills in `docs/art/9-24/`.
**Kept after the build** (designer 2026-12-24: "Ok"), not on the page: fans run down over 1.2 s and smoke and steam already in
the air drift off when the power goes; vents too near a roof edge never steam; fans darken under the rain's wet patches.

- **New zombie card (Story 15.1): CD-A Field plate, MV-B moving picture** (designer 2026-12-24, "CDA MVB"; page https://claude.ai/artifact/5m78kH6txwc3qEXjR8s39n, version 1798123619-c147; spec `docs/art/15-1-card/page/card.js`). Built (Story 15.1, 2026-12-24).

## Epic 14 new zombies (2026-12-24)

Designer: "SCA SCC, RZA RZC". Screamer: SC-A the mourner and SC-C the steward. Riot zombie: RZ-A riot police and RZ-C car door. Two random looks each. Drawings: `docs/art/14-3/src/takes.ts`. Action plan (`docs/art/14-3/plan.html`, movements and the ten numbers S1-S5, R1-R5) approved the same day: "Ok". Build it as planned.

## Story 14.5 side objective props (2026-12-24)

Designer: "A, AB, AB. Maybe try new idea for GN." Generator: **GN-A** light tower for now, new ideas (GN-C and later) to be shown before the build. Ammo truck: **AT-A and AT-B**, one of the two at random. Radio: **RD-A and RD-B**, one of the two at random. Drawings: `docs/art/14-5/src/takes.ts`. The 4 m ring and "progress pauses when everyone leaves" were proposed in the same message and not commented on: treated as accepted, told to the designer.

Generator, same day, after seeing GN-C, GN-D and GN-E: "GnE". The Generator is **GN-E** only (transformer vault under the road); it replaces GN-A. Drawing: `docs/art/14-5/src/generators.ts`.

Action plan of the five props (`docs/art/14-5/plan.html`), same day: "Ok B". All proposals J1-J14, G1, T1-T4, R1 and R3 are accepted as written. R2 = "move": RD-B's four lamps stand around the place where the crate lands, not around the radio.

## Screamer in the Fog twist (2026-12-24)

Fog shows 7 m, the Screamer starts its warning at 10 m. Designer: "B" = keep 10 m in fog: it may warn and scream unseen, on purpose. Reviewers: not a bug.

## Turrets and Downtown objectives (2026-12-24)

Basic Auto-turret: "yes redraw the basic turret too, I'll pick" = looks to be proposed (Story 14.6), nothing picked yet. Side objectives on the Downtown map: "A" = the 4 m ring may overlap sidewalks and parked cars, so that nearly every run gets an objective; the prop itself still never blocks a street.

## Turrets, Story 14.6 (2026-12-24)

Designer: "BTA BTB. Camera and tv dish. Should not sit a the center so it does not overlap the gun too much". Basic turret: **BT-A drum lid and BT-B patrol car**, one of the two at random per placed turret (as with the zombies). Smart upgrade: **ST-A camera and ST-B TV dish**, one of the two at random; the turret keeps its basic look when upgraded. The smart part moves off the centre (side or back of the head, or a corner of the base) so the gun stays visible. "At random" is the main session's reading of two codes, told to the designer.

## Epic 14 answers page (2026-12-24)

Designer: "OK: S2 S3 Z1 Z2 Z3 Z4 O2 O3 O4 O5 O6 T1 T2 T3 T4 T5 T6 T7 T8 T9 / S1 Damage per bullet: 7 / Z5 Crawler's breath: Remove it too / O1 Sidewalk spot: change, i don't care if it's on the sidewalk".

- **Zombies:** $8 Screamer, $20 Riot zombie; shares 2 % then 3 % (Screamer), 3 % then 4 % (Riot); the scream speeds up Walkers, Crawlers and Spitters only; shields stop piercing bullets too.
- **Side objectives:** a sidewalk is as good a place as the street (no "only when the street is full"). Finished Generator and Radio stay solid; a hold may finish in the break; Radio plus supply drop gives both crates; the truck's level goes to everyone; wave 10 stays dark.
- **Smart turret:** **7 damage per bullet** (was "same 3 damage"); only the owner upgrades, in the break, back to full health; repair $300; sell $600 in the same break, $300 later.
- **Turret action plan** (`docs/art/14-6/plan.html`): every proposal on the page accepted.
- **Sound:** the Crawler's breath (`z_rasp`) goes too.

## TV display, Story 16.6 (2026-12-26)

Designer: "PL: A (Along the bottom) / TP: A (Top middle) / BO: A (At the top) / LN: B (Player colours)". Page: `docs/art/tv-display/index.html`.
