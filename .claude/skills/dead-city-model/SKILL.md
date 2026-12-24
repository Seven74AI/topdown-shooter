---
name: dead-city-model
description: 'Design, draw, animate and build any code-drawn art for topdown-shooter in the Dead City photoreal style: models (character, boss, zombie, survivor, vehicle, prop, buildable, city piece), effects and warnings (FX), and UI / icon art, each as ONE coherent design. Covers the proposal page, the designer pick and building the picked look into the game. Use when asked to create, redraw, rework, "photoreal", animate, add detail to or propose looks for any model, effect or art group, or to build a picked look.'
---

# Dead City model creation

Rules for making a model for this game. They come from the designer unless noted, with the date and their words
where we have them. When the designer gives a new rule about models, add it here (edit the rule in place; don't
append a superseding note). Decisions per art group live in `docs/art/photoreal-decisions.md`; the style summary
is `docs/art/visual-direction.md`.

## Workflow

1. **Read the game**: the model's frames, states, durations and view code (section 6 steps 1–3).
2. **Write the brief** (section 1); for an effect, its goal (`fx.md` FX 4).
3. **Build one proposal page** (section 3) with the takes, the action plan (section 5) and the decomposition (section 6),
   as far as the table below asks for them. Every option set and every question has a code and a recommendation.
4. **Run the checklist** (section 8), publish, give the link and ask for codes. **STOP: wait for the designer.** One
   page and one answer can cover the look and the action plan; both need a yes before anything moves in the game.
5. **Record the pick** in `docs/art/photoreal-decisions.md` (their words, date, page link and version), then the story.
6. **Build it** (section 7; an effect: `fx-build.md`), compare the game with the picked page, and show in-game stills.

### What applies to what

| Kind | Brief (1) | Relight (4) | Action plan (5) | Decomposition (6) | Into the game |
| --- | --- | --- | --- | --- | --- |
| Prop, city piece, nothing moves | yes | soft-detail rules | no, but say why it is still | steps 5–7 | offline atlas |
| Prop, city piece, something moves | yes | soft-detail rules | yes, for the moving part only | all, for the moving part; 5–7 for the rest | offline atlas + a small animated layer |
| Buildable | yes | `render/city/relight.ts` | yes, for what moves or acts | all for what moves; 5–7 for the rest | `render/city/buildingsAtlas.ts` |
| Character, zombie, survivor, boss | yes | `render/city/charRelight.ts` | yes | all | worker bake |
| Effect, warning | yes | `fx.md` FX 2 | `fx.md` FX 4 | `fx.md` FX 3 | `fx-build.md` |

**Ask of every prop and structure: "does anything here move in real life?"** (designer 2026-12-24: "I'm ok for no
animation on simple crate, but some simple object or structure could have some. For example a chimney could have some
smoke animation. So no action/animation for simple props seems too much"). A crate: nothing, so it stays still. A
chimney smokes, a tarp flaps, a broken lamp flickers. Write the answer in the brief. When something moves, propose it on
the page with a small plan: what moves, why, its rhythm, its cost.

## 1. The model is ONE thing (designer 2026-11-26)

> "Rethink the whole thing together. Do not just superpose things. Each element has to be thought of, and done
> while keeping the other elements in head. The goal is to have a coherent model at the end, that follows our
> style and creation method."

Before drawing anything, write the model's **design brief** (in the source file's header and on the proposal
page):

1. **One driving idea**: a single sentence that explains the body and everything on it. For example, the
   Behemoth: *"a body that grew too fast for its skin"*.
2. **Derive every element from it**, and say for each one why it is there and where it sits *because of*
   the others. No element may be placed at random, and no layer may simply be added on top of the drawing.
   Ask, for every element: what made it, why there, what does it touch, does it agree with the light, the
   clothes, the pose and the look's identity?
   - Anatomy first (masses, grooves), then what follows from it: damage where the stretch or impact is, veins
     in the grooves feeding that damage, clothes torn where the body burst out, dirt and debris where the
     body hits things, blood only where something went in.
   - **One kind of damage**, not three (the Behemoth's random cracks, generic wounds and veins became one
     system: splits fed by veins).
   - **One glow system**: every glowing part of a model shares one source and one rhythm (veins, splits and
     eyes pulse on the same heartbeat). Identity glows of another meaning keep their own colour and do not
     join the beat (BH3's green pustules = infection).
   - Things worn or fused (clothes, armour, shields, plates) **cover** what is under them. Veins, splits and
     glow never sit on cloth, armour or a shield ("How can veins be on a shield?", 2026-11-26). Draw body
     detail under the clothes, in the body's own drawing, per part, so it also moves with the limbs.
3. **Per variant (look)**: the same anatomy, and each look's identity explains its own differences (BH1 the
   lab prototype: a split stapled shut; BH2 the site worker: concrete dust; BH3 overgrowth: tumours grew out
   of the splits; BH4 riot cop: flesh swells round the fused armour and tears at its rims).
4. **Check the whole at the end**: all looks, calm and enraged/active, every pose, frozen and animated.
   Hunt for inconsistencies and weird placement before showing it (the designer asks "double check for any
   inconsistencies or weird placement/shape").

## 2. Style: Dead City photoreal

- Gritty, realistic 2D, strictly **top-down** for sprites (barricades are the exception: standing, from a
  raised camera, heights × 0.6). Real proportions and real-world references. "Premium AAA", "photorealistic,
  like the ground damage", "not cartoonesque". Rejected: stickers, flat neon, cartoony cracks, rust on a fresh
  burn, shapes that don't match the real thing.
- **One key light from the upper left**, cool tint (0.94, 0.98, 1.06), dark ambient, soft shadow down-right. Highlights
  sit on the upper-left side (toward −0.55, −0.83, `fxKitCore.ts › KEY_LIGHT`); `palette.ts › LIGHT_DIR` (0.55, 0.83) is
  the way **shadows fall**, not where the light is. The relights own the exact light numbers: don't re-implement them.
- **Never flat fills**: weave on cloth, aggregate on concrete, mottle on skin, gloss on dark plastic, metal and
  glass.
- **Colour meanings in play**: red = danger (boss danger and zombies; menus may use red freely); amber = an
  event you can use; yellow-green = gas / acid / infection; white = pick-ups and people. Muted palette
  (`palette.ts`).
- Characters keep **today's grey see-through outline** exactly ("perfect"; don't "fix" it).

## 3. Creation method

- **Art is game code** (Canvas 2D), never pre-made images. Meshy (api.meshy.ai) only for references, credits
  are low.
- **Keep the chosen design, raise the rendering.** Keep today's silhouette, look identities and details;
  never rebuild bodies from generic shapes (zombie takes 1 and 3 were declined for losing details). A
  rethink re-organises the detail into one model; it doesn't throw the design away. (Effects differ: `fx.md`, intro.)
- Things that **stay unchanged** unless the designer says otherwise: frame size, poses and pose geometry,
  outline / "outline + eyes" frames, warnings and tells, tints, hit flash, windups, collision.
- **Proposal page** under `docs/art/<group>/`: a "Now" column next to the takes, on the same night street,
  every look and every pose, calm and active, animation toggle. **Stills, no video files; animation can play live on
  the page** (designer 2026-12-24). Publish it (Artifact) and give the link; a new round updates the same artifact.
  Build the page with esbuild from a `src/` folder that imports the game's art code. Keep page sources under
  `docs/art/**` (eslint ignores it; elsewhere they break lint for every open PR).
- **Models shown as context are the game's current pictures**, with all their play layers (`fx.md` FX 4, lessons).
- The designer **picks by code** (take letter, option code). Never infer a pick; ask. **A pick covers only what the
  designer looked at**: "All A" once covered the cards only up to where they stopped reading. When a reply could cover
  a whole page, ask how far it goes. A pick plus changes is
  recorded in `docs/art/photoreal-decisions.md` with their words and date, then built as a story.
- Draw with the game's kit (`render/city/bruteArt.ts › artKit`: `part`, `blobPath`, `drawLimb`, `fist`,
  textures), in metres around the body, facing +x, `r` = body radius. Relight with the characters' in-game
  relight (`render/city/charRelight.ts`), supersampled ×2.

## 4. Drawing for the relight (lessons, 2026-11-26)

The relight turns colour regions into volumes and colour edges into creases. So:

- **No hard-edged specks.** Every small hard-edged dot gets its own crease ring and reads as a dotted mark
  (grit on fists looked like lettering). Dust and grime are soft radial patches, low contrast.
- **No fine parallel lines** (striations): once relit they look like crumpled paper.
- **Grooves and seams soft** (a dark groove at -0.42 shade read as a second outline; use about -0.26, thin).
- Don't bake strong highlights that the relight will light again: suggest the form with soft colour steps.
- **Size detail for the game scale** (~35–36 px per metre; the 4 m Behemoth is ~144 px across): nothing
  under ~1 px there. Few, large marks beat many small ones (twelve small splits read as a rash; four large
  ones read as wounds). Teeth only when the mouth is open.
- Emissive detection (`charRelight.ts`; s = saturation, b = brightest channel, 0–1): acid h 80–135, s > 0.55, b > 0.6;
  flame h < 45 or > 330, s > 0.6, b > 0.85; pilot h 190–240, b > 0.8. A wound that must not glow is dark and
  desaturated when calm.
- **Too dark = outline.** `charRelight.ts` copies every pixel under 0.09 luminance as drawn, with no light: keep
  interior darks (wounds, folds, open mouths) above ~0.1 or they come out flat.
- **Gloss is picked by colour** (`charRelight.ts`): luminance < 0.18, saturation > 0.55, or pale (luminance > 0.78 and
  saturation < 0.25) shines. Matte cloth stays out of those ranges; plastic, metal and wet parts go into them.
- Page-side glow made from a **marker colour** (pure magenta `#ff00ff`, replaced before the relight) needs a
  dead zone: cloth stains tint faintly toward magenta and showed as round ghost glows. Convert thin
  anti-aliased marker lines fully, or they show pink.
- Things a later layer must not paint on: draw source-atop inside a clip of the part's own shape (torso
  lumps, limb ellipses), before the clothes.

## 5. Animation: goal first, then each part, then one timeline (designer 2026-11-26)

> "The goal should be determined before we animate each part. So we can then decide what each part has to do and
> how we coordinate them all together." · "They should work taken apart, but we should also check that they
> compose correctly with the other elements."

Plan every action BEFORE animating anything, as a proposal on the page (the Behemoth's: section "Action plan",
code in `docs/art/photoreal-4/src/boss4.ts › PLAN`, `actionPlan`), and get the designer's go:

1. **List the model's actions from the game** (states and frames, see section 6 step 1), with their **real
   durations** from the balance JSON (e.g. the Behemoth's slam warning, `boss.json › slam.telegraphS`).
2. **Write each action's goal**: what the player must read or feel, in one sentence ("Get out of the ring NOW:
   power builds through the warning, then everything is released at once on the hit").
3. **Give every part a job that serves that goal**: pose/frames, torso (breath, swell), eyes, glow, clothes,
   dust/debris, and the game's own warning FX. A part with nothing to do is told to stay still.
4. **Put all parts on one timeline** (a dope sheet: one lane per part, bars in seconds, accents on key moments,
   new things marked). Coordination rules that held for the Behemoth (reuse them):
   - **Tells first**: during a warning the pose carries the read; eyes and glow only build toward the hit,
     never pulse against the countdown.
   - **One clock**: steps, breath and heartbeat share one rhythm (the breath rides the steps; the enraged beat
     lands on every 3rd footfall).
   - **Release together**: at a release (hit, crash, throw, roar) everything peaks in the same ~0.15 s (glow,
     eyes, dust, game FX), then settles.
   - **Weak = dim**: helpless states turn glow and eyes down; death puts them out first.
   - **Secondary follows**: dust, falling grit and settling come after their cause.
5. **Show the composed key moments**: at each key time, the model with every element as planned at that moment
   (frame + glow level + eye level), so the composition is checked, not only the parts. Note what the
   composition shows (a pose that hides another part's job, two moments that end on the same picture).
6. **Play the plan** on the page (designer 2026-11-26: "it would be cool to be able to see action playing, not
   only frames"): an action player that runs each action in real time exactly as planned (the frames the game
   shows, breath, eyes, glow beats, dust, and a rough sketch of the game's own warning FX), calm / active, every
   look, speeds 1× ½× ¼×, at **game size** (~36 px/m) and zoomed. The Behemoth's: `boss4.ts › actionPlayer`,
   `planAt` (the plan as a function of time: the same function is the build's spec).
7. Only then animate in the game, and check each part **alone** (section 6) **and composed** (the player).

Base rules for motion:

- Subtle and continuous: breathing 1–3 % scale, weight shift, glow pulses with bloom, pulses travelling along
  lines, a sheen drifting over glossy parts. Limb motion via crossfaded frame loops (or swapped frames where the
  game swaps).
- One rhythm per model (the Behemoth: one beat every 1.2 s, enraged only, locked to the steps; the eyes on the
  same beat).
- In-game caps apply (`maxCharacterAnim` 12, sheen 6, Bloater FX 6, drips 8; `?fx=low` halves them);
  additive layers are never tinted by the hit flash; deterministic (no `Math.random`).

## 6. Decompose actions and animation (designer 2026-11-26)

> "Decorticate actions and animation, to verify that each element composing the whole model is behaving
> correctly."

Do this for every model before it is picked, on its proposal page; the table "What applies to what" says which steps a
still prop needs (the Behemoth's: `docs/art/photoreal-4`,
section "Actions and animation, decomposed", code in `src/boss4.ts › decomposed`):

1. **Start from the game, not the page.** Read the model's frame list (e.g. `bossFrames.ts › BOSS_POSES`) and
   the view that picks frames (e.g. `BossView.ts`). For every frame write *when it shows*. Flag frames that are
   baked but never shown, and states that hold an unexpected frame (the Behemoth's charge and throw warnings
   held a walk frame; its charge and throw poses were never seen).
2. **Check the active state exists in the game.** A look's "enraged" / "windup" / "swell" variant drawn on the
   page may never be baked (the Behemoth's body was only ever baked calm). Say so before designing for it.
3. **Compare page animation with game animation.** The page may animate more than the game (breathing, sheen,
   glow pulse) or blend what the game swaps. Show what the game really does.
4. **Diff consecutive frames** (walk A vs B, and so on) and mark every pixel that changes: only the moving part
   and what is on it may change. Identical frames are a bug: a swing of `sin(phase)` baked at phases 0 and 0.5
   is zero both times (the Behemoth never walked); bake at 0.25 / 0.75.
5. **Element inspector**: draw each element alone in flat cyan, the rest greyed, in every frame and every look
   (a `setHighlight(element)` switch in the drawing). Check each element: sits where the brief says, moves with
   its part, is covered by what lies on it, never floats, never lands on clothes or armour.
6. **Layer order (z) check** (designer 2026-11-30: "we need to add a step to check if each element has the right z
   axis … some elements are above elements whereas they should be below. For example survivors hands cover their
   weapon because they are placed above the weapons, which can be wrong"). Write a **layer table** per model: every
   element in draw order, bottom to top (shadow, legs, body, clothes, arms, hands, weapon, head, hat, glow …), with
   the real-world reason for its place: what physically lies on what, seen from straight above. Then check it per
   pose and frame, because the order can change with the pose (a hand wraps OVER a grip but sits UNDER a strap; the
   support hand goes under the handguard when it holds from below; a raised arm passes over the head, a lowered one
   under the shoulder). Show each pair that touches (hand/weapon, arm/torso, head/hat, piece/blood, body/shadow,
   prop/ground, character/vehicle) zoomed in, with the inspector's cyan on the upper element. Flag any element that
   covers something that should cover it. The same applies to the game's own layers (sprite depths in the views:
   a ring, marker or FX drawn over a body it should sit under). Put the table and the findings on the page.
7. **Facing and direction**: anything that moves (character, vehicle, thrown piece) faces where it goes, in every
   action (the extraction helicopter flew out tail first, designer 2026-11-30). Check the heading against the motion
   at the start, the middle and the end of each move.
8. **Rhythm step by step**: lay out the glow / pulse cycle in steps with its values (the Behemoth: 8 steps of
   0.15 s, eye brightness per step).
9. Write the findings on the page (game bugs found, fixed in the take, checked and fine) and in the decisions
   doc; ask the designer about game-side changes (they change what the game shows).

Lessons:

- **Detail on a moving part lives in that part's own frame.** Points are made once from the seed in the bone's
  coordinates (along 0–1, across in metres) and mapped onto each pose. Detail regrown from each pose's
  geometry changes shape between frames and flickers at every step (`behemoth5.ts › limbVein`).
- **Check derived colours.** The kit's `shade()` reads only `#rrggbb` but returns `rgb()`: shading a shaded
  colour gives black (every Behemoth death frame had a black head and spine). Convert back to hex.
- **The active state reads at least as strongly as the calm one** at every moment of its pulse (the enraged
  eyes dropped to 35 % between beats, dimmer than calm; the floor is now 75 %).
- In a pose where one part covers another (the raised slam arms over the torso), the covered detail may vanish;
  check the pose's tell still reads.
- **A pose's `k` is the pose's own progress, not the state's.** Many poses reach their full shape before k 1 (the
  Behemoth's charge at k 0.5: `e = min(1, 2k)`; the throw at k 0.56). A "half-way" frame baked at k 0.5 was the same
  picture as k 1 (Story 9.15): bake the in-between at the k where the pose is half done (e = 0.5), and diff it.

## 7. Into the game

- **The game shows nothing the picked page didn't, unless the designer is asked first with a still** (designer
  2026-12-24). The survivors' shine strips were added in the build without asking, and had to be ruled on afterwards.
- **Tune glows for the game's street, not the page's**: the darkest stage makes the same light read much harder
  (`fx.md` FX 7 has the method).
- Characters: baked in a Web Worker at load (Story 9.13): plain drawing first, relit frames replace it; small 512²
  sheets (`charactersAtlas.ts › CHAR_SHEET_PX`), one upload per frame, 4 ms a frame; no blank frames.
- Buildables: `buildingsAtlas.ts` through `relight.ts`, with explicit `Emissive` rules per lamp colour.
- Static art: offline atlases (Story 9.14): `npm run art:street-props`, `art:city`, `art:icons`; effects `art:fx`.
- A unique model (the Behemoth, Story 9.15): bake only the look in play (predicted from the run seed, after the
  characters' bake), in small 512² sheets; the plain drawing shows until the relit picture's sheet is uploaded.
- Levels the plan changes in play (eyes dim when stunned, snap red at the roar) are **their own layer** (the eyes as
  two additive sprites), not baked into the body; a glow from the marker is one additive picture per frame whose
  alpha the view pulses (a travelling wave would need a strip per frame: 8 × the memory).
- Visual animation numbers live in a client config (`render/bossAnim.ts › BOSS_ANIM`), not the balance JSON: they
  never touch play, and a balance change moves `balance.version`.
- Every code texture through `addGeneratedTexture`; every `ensure…()` builder covered by the gallery.
- Performance at `?stress=150`, 1× and 4×: mean FPS within 2 of master, p95 not more than one display step (16.7 ms)
  above master's spread (method: `fx-build.md`, Perf); no per-frame allocation; no canvas mask filters (≈25 % FPS).
- Verify in a real browser (Playwright, preinstalled Chromium); say what wasn't verified.

## 8. Checklist before showing a take

- [ ] Brief written: one idea, each element's reason and place; what moves in real life, or why it is still.
- [ ] Nothing on clothes/armour that belongs to skin; nothing floating; nothing duplicated by another system.
- [ ] Layer table written and checked per pose (section 6 step 6): nothing above what should cover it (hands, weapon, head layer, pieces, rings).
- [ ] Everything that moves faces where it goes, in every action (section 6 step 7).
- [ ] One light; one glow system and rhythm; colours keep their meanings.
- [ ] Frame, poses, outline frames, warnings unchanged.
- [ ] All looks × calm/active × every pose checked at 2×, frozen and animated; no console errors.
- [ ] Action plan on the page for whatever moves (section 5): goals, each part's job, one timeline, composed moments.
      Nothing is animated in the game before the designer's yes.
- [ ] Actions and animation decomposed (section 6): game frames and when they show, consecutive-frame diffs,
      element inspector, rhythm steps; findings written on the page.
- [ ] Reads at game scale (look at it small).
- [ ] Every option set and question has a code and a recommendation.
- [ ] Page published, decisions doc updated, the designer asked for a code.

## 9. Effects (FX) and warnings

For effects and the boss warnings (photoreal group 5), also read `fx.md` in this folder: the group's one idea (light, matter, the mark), how an effects page is built, and **FX 4, goal first per effect** (designer 2026-11-26). To build a picked effect into the game, read `fx-build.md` (FX 8).
