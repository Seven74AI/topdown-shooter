# Art asset spec (Story 9.1, art half)

Written 2026-11-30 against commit `7af5c0c` (the base of branch `art-spec-9-1`). This is a list of what exists today, derived from the code, the maps, the
frame JSON and the done story files. **No new decisions.** The audio half is `docs/audio/asset-spec.md` (another session).
Anything not measured is marked "not measured". Frame lists were enumerated by importing the frame modules
(`spriteAtlas.ts`, `charactersFrames.ts`, `buildingsFrames.ts`, `bossFrames.ts`, `blastFxAtlas.ts`, `fireFxAtlas.ts`,
`throwArt.ts`, `eventArt.ts`, `bossAtlas.ts`) and reading `streetProps.json` and `render/fx/atlas/*.json`; counts below are those counts.

Contents: 1 Pipelines and naming · 2 Art groups at a glance · 3 Atlases and frames per group · 4 Picked look ids ·
5 Dead City palette and mood · 6 Budgets and today's spend · 7 Not measured.

## 1. Pipelines and naming

Three ways art gets into the game (epic 9 intro, `epics.md`), plus the HTML/CSS overlays:

| Pipeline | What it is | Used for | Safety net |
| --- | --- | --- | --- |
| **code only** | Canvas 2D drawn at load or at a decay-stage change, registered with `addGeneratedTexture` (`tools/checks/noUnregisteredTextures.test.ts` enforces it; a lost context repaints) | the city bake, plain atlases, HUD plates, icons, ping art, loot bag, event pins, heli | — |
| **worker relight** | The same code drawing, relit at load in a Web Worker (`render/city/relight.ts`, `charRelight.ts`; `buildingsBakeWorker.ts`, `charactersBakeWorker.ts`, `bossBakeWorker.ts`), pictures land one per frame into small sheets; kept cache, graphics-restore re-bake, main-thread sliced fallback | animated or per-player art: things you build, survivors and zombies, the Behemoth | plain code drawing shows until the relit picture lands |
| **pre-rendered atlas** | Rendered offline from the approved code in headless Chromium into a lossless WebP + frame JSON (`x, y, w, h, ox, oy, sw, sh`), with `sourcesHash` (sha256 of every source file, first 16 hex) and `imageSha`; a check test fails when sources change and the atlas was not rebuilt | static art: street props (9.14), the eight effect families (9.6, 9.16–9.22), the shop pictures (9.7e), the home-screen icons (10.5) | the code drawing stays the fallback; a view picks atlas or code once per run (`fxAtlasReady`, `ensureAtlases`) |

Build commands and drift checks (all pre-rendered atlases need the preinstalled Chromium):

| Command | Output | Drift check |
| --- | --- | --- |
| `npm run art:street-props` | `render/city/streetProps.webp` + `streetProps.json` (page `docs/art/photoreal-1/src/atlas.ts`) | `tools/checks/streetPropsAtlas.test.ts` |
| `npm run art:fx` (all families) or `npm run art:fx -- <family>` | `render/fx/atlas/<family>.webp` + `.json` from `docs/art/photoreal-5/src/atlas/<family>.atlas.ts`; fails over 2048 × 2048 or 2 MB | `tools/checks/fxAtlases.test.ts` (+ `gunfireAtlas.test.ts`, `shopArtAtlas.test.ts`) |
| `npm run art:icons` | `apps/client/public/icons/*.png` + `icons.json` (IC3, node canvas) | `tools/art/icons/drawIcon.test.ts` |

**Frame names** are `category_name_variant`, lower-case snake case, three or more parts (`atlasLayout.ts › isFrameName`);
atlases ≤ 2048 × 2048, 2 px padding, shelf packer (`packAtlas`). Exceptions that are not atlas frames: relit character
layers (`<frame>_glow`, `_sheen<k>`, `_vein<k>`), the boss's relit frames (`bossr_<pose>[_e][_vein|_sheen<k>]`), and the
HUD plate slices (`<kind>_<0..8>`).

**Caps** for animated extras are `controls.fx` in `packages/shared/src/config/balance/controls.json`; `?fx=low` halves them
(`render/fx/fxQuality.ts`). Today's values: `maxCharacterAnim` 12, `maxCharacterSheen` 6, `maxBloaterFx` 6, `maxSpitterDrips` 8,
`maxGunSmoke` 24, `maxShotDust` 32, `maxHitDrops` 64, `maxBloodPools` 200, `maxSawSplats` 24, `maxSplinters` 48, `maxZombieStatusIcons` 24,
`maxWallSilhouettes` 24, `maxSwingArcs` 8, `maxChainsawSparks` 32, `maxBloaterParticles` 240, `maxFuseRings` 16, `maxAcidFroth` 8,
`maxGasFull` 4, `maxFloodLights` 4, `maxPlaceDust` 64, `maxOwnerTabs` 12.

## 2. Art groups at a glance

Photoreal state is from `docs/art/photoreal-decisions.md` and the done story files. "In game" = approved and built.

| # | Art group | Pipeline | Photoreal state | Owner story |
| --- | --- | --- | --- | --- |
| 1 | Street props and vehicles (cars ×5, burnt cars ×5, bus, dumpster, pump, rubble block, sandbags, 2 barriers, police sets) | **pre-rendered atlas**: `npm run art:street-props` → `streetProps.webp` / `.json`, hash `4cf813232d155faa` | approved 2026-11-25, **in game** | 9.14 (page: photoreal-1) |
| 2 | Things you build: traps, mine, floodlights, med station, barricades (standing, 3 types × 2 variants × 4 views) + corner pieces | **worker relight**: `buildingsBakeWorker.ts`, 4 sheets, animated by `buildingFx.ts` | approved "All OK" 2026-11-25, **in game** | 9.11 (page: photoreal-3) |
| 3 | Survivors (per-player body + held-gun frames) | **worker relight**: `charactersBakeWorker.ts`, per-player textures `survivorlook_<id>`, gun sheets `chars_survivorgun_*` | take 4 grey outline approved 2026-11-25, **in game** (poses: group 10) | 9.13 |
| 4 | Zombies: Walker, Runner, Crawler (10-picture walk loops), Spitter, Brute, Bloater (swell stages, veins, acid sacs) | **worker relight**: same worker, 34 sheets (with the guns and Bloater vein sheets), capped animation (`controls.fx`) | take 4 grey outline approved, **in game** (attack and death: group 11) | 9.13 |
| 5 | Behemoth BH1–BH4 | **worker relight**: `bossBakeWorker.ts`, the look in play only (30 jobs, 12 sheets); plain atlas `boss_atlas` stays as fallback | picked take C / G2 A / G3 E2 / G4 A, **in game** | 9.15 (page: photoreal-4) |
| 6 | Effects, 8 families: gunfire, fire, molotov, matter, ambient, boss, status (+ shop pictures, group 9) | **pre-rendered atlas**: `npm run art:fx` → `render/fx/atlas/<family>.webp` / `.json` | group 5 picks complete (all cards), **in game** | 9.6 (foundation), 9.16–9.22 |
| 7 | Code-drawn effects not in an effect family: eyes, rain/splash, glow/vignette/edge, tier marks, event pins and arrows, thrown rounds and grenade sprites, fire-lab sprites, lamp/scorch, heli, loot bag, boss HUD plates and tele disc | **code only** (small canvas atlases, see §3) | no photoreal pick; some are superseded in play by group 6 and kept as fallback | none (9.20 / 9.21 replace parts of them) |
| 8 | Downtown buildings, ground and decay props (facades, roofs, shop fronts, asphalt, sidewalks, markings, Ruins and Collapse ground, rubble, fires and scorch, vegetation) | **pre-rendered atlas** for the materials: `npm run art:city` → `cityMaterials.webp` / `.json` (12 tiles, 1930 × 642, 787 924 B); **code** for the line work, decals and placement at the stage bake (`downtownTake.ts`, baked per decay stage into one 2016 × 1344 tile); code fallback = today's `drawCity.ts` look for a run whose city is built before the image lands | DT-A / BD-A / VG-A / PL-A approved 2026-12-05, **in game (Story 9.2, in review)** | **9.2** |
| 9 | UI art: HUD plates (H1), build mode (B1), messages (M1), shop cards (S1) + gear / consumable / weapon pictures, menus (P1), Results (RS1); icons I1 / T1 / M1 | HUD plates and icons **code only** (baked atlases `hud_h1_plates`, `hud_build`, `hud_gear`, `hud_consumable`); shop pictures **pre-rendered** (`shop` family); screens are Preact + CSS | all pages picked, **in game** | 9.7 (a–g) |
| 10 | Survivor poses (holding, fire/swing, reload per weapon family, downed) | **worker relight**: pose groups in `charactersBakeWorker.ts`, per-player sheets `survivorpose_<id>_<group>_<n>`, shared `survivorpose_kit_a` | picks 2026-12-05, **in game** | 9.3 |
| 11 | Zombie attack and death animations (6 types) | planned worker relight / pre-rendered (story decides) | **not started** | **9.4** |
| 12 | Gore and dismemberment (pieces per zombie type) | planned worker relight / pre-rendered | **not started** (blood itself is in group 6, 9.16) | **9.5** (needs 10.1) |
| 13 | Helicopter and crew (X9) | **code only**: `heliArt.ts` (`atlas_heli`, HE-A); **relit** crew (`crewArt.ts`, `atlas_crew`, 9.13 relight in main-thread slices, plain drawing until it lands) | HE-A / CR-A / LS-A approved 2026-12-05, **in game (Story 9.2, in review)** | **9.2** (city page) |
| 14 | Home-screen icons (IC3), loading screen | **pre-rendered** (`art:icons`); loading screen is inline CSS in `index.html` | picked, in game | 10.5, 10.4 |

(Groups 10–13 are listed after the in-game groups. Not started: 11 (9.4), 12 (9.5). Groups 8 and 13 are built by Story 9.2.)

## 3. Atlases and frames per group

Frame size is in px at the atlas density. Characters: 34 px per collision radius. Buildings: 96 px per metre. Street props: 64 px
per metre (police 96). Boss: 36 px per metre (252 px = 7 m).

### 3.1 Characters (groups 3 and 4)

**Plain atlas `atlas_characters`** (code, 2048 × 728, 60 frames; fallback and Story 7.8's digest pin):

| Frames | Count | Size (px) |
| --- | --- | --- | --- |
| `zombie_walker_a`–`d` | 4 | 106 × 106 |
| `zombie_runner_a`–`b` | 2 | 102 × 102 |
| `zombie_crawler_a`–`b` | 2 | 119 × 119 |
| `zombie_spitter_a`–`b`, `zombie_spitter_windup_a`–`b` | 4 | 160 × 160 |
| `zombie_brute_a`–`e`, `zombie_brute_windup_a`–`e` | 10 | 102 × 102 |
| `zombie_bloater_a`–`e`, `zombie_bloater_swell1..3_a`–`e` | 20 | 123 × 123 |
| `survivor_body_a` and `survivor_<weapon>_a` (shotgun, assault_rifle, fire_axe, chainsaw, grenade_launcher, flamethrower, gas_torch), `survivor_chainsaw_b` (running) | 9 | 184 × 184 |
| `survivorgun_plain_a`, `survivorgun_<weapon>_a` ×7, `survivorgun_chainsaw_b` (gun without body, Story 7.9) | 9 | 184 × 184 |

SMG, Hunting Rifle and Machete have a shop icon only (`WEAPON_ICON_ART`): no held frame, they use the plain gun.

**Relit sheets** (worker relight, `charactersFrames.ts`; 34 sheets, 123 relit frames; sheet sizes computed with `packAtlas`; 28.9 MB RGBA computed, not measured on the GPU):

| Sheet(s) | Frames per sheet (incl. layers) | Sheet size | Poses and frame counts |
| --- | --- | --- | --- |
| `chars_walker_a`–`d` | 18 | 1524 × 112 | walk loop `zombie_walker_<v>_w0..w9` (10 pictures, crossfaded); phase 0 also has `_sheen0..k` (+ glow where the drawing glows) |
| `chars_runner_a`–`b` | 18 | 1468 × 108 | loop `zombie_runner_<v>_w0..w9` |
| `chars_crawler_a`–`b` | 18 | 1708 × 124 | loop `zombie_crawler_<v>_w0..w9` |
| `chars_spitter_a`–`b` | 20 | 1964 × 164 | `zombie_spitter_<v>`, `zombie_spitter_windup_<v>` (rear-back, glowing mouth) + `_glow`, sheen |
| `chars_brute_a`–`e` | 18 (BR2: 20) | 1060 × 108 (BR2 1268 × 108) | `zombie_brute_<v>`, `zombie_brute_windup_<v>` (arms under the clothes); BR2 has a glow frame |
| `chars_bloater_a`–`e` | 36 | 2040 × 192 | `zombie_bloater_<v>` + `swell1..3_<v>`, each with sheen |
| `chars_bloaterveins_a`–`e` | 16 | 2004 × 128 | vein pulse pictures `_vein0..k` per swell stage |
| `chars_survivorgun_<weapon>_a` ×8 | 9 (flamethrower, gas torch: 10) | 940 × 188 (1128 × 188) | gun frame + sheen (+ glow for the two flame weapons) |
| `survivorlook_<id>` (per player) | 2 | not measured | body with and without the pack (Story 7.9), relit, no glow (the fallback until the pose sheets land, Story 9.3) |
| `survivorpose_kit_a` (shared, Story 9.3) | 21 + glows + sheen steps | 504 × 284 (559 KB) | 11 held weapons (WA-A adds Pistol, SMG, Hunting Rifle, Machete), running saw, torch without canister, tanks, shoe, 6 items |
| `survivorpose_<id>_base_<n>` (per player) | 9 + torso sheen steps | 444 × 108 (187 KB) | torso with / without pack, head, downed body, 5 downed arms (Q6 mirrored reach) |
| `survivorpose_<id>_<family>_<n>` (per player, per owned family) | 2–7 | 100 × 64 … 276 × 76 (25–82 KB) | arms per pose key and z group; start set 14 pictures per look, ≈ 0.89 MB for 4 players + the kit |

Variants per type: Walker 4, Runner 2, Crawler 2, Spitter 2 (P4), Brute 5 (BR1–BR5), Bloater 5 (BL1–BL5). Survivor look
parts (`cosmetics.json`): head 21, pack 9, skin 8, hair 7, top 6; drawn by `survivorParts.ts` (`drawHead/Hair/Top/Pack/Skin/Arms`), turned to portrait tiles by `partTiles.ts` (DOM data URLs, 128 px tiles).
Decay layer groups: none (characters have no decay states). Generators: `spriteArt.ts` (survivor, `drawZombie`), `spitterArt.ts`, `bruteArt.ts`, `bloaterArt.ts`, `bloaterFxArt.ts`, `charBloaterFx.ts`, `commonzArt.ts` (new Walker / Runner / Crawler designs), `weaponArt.ts`, `survivorParts.ts`, `survivorLook.ts`, `survivorLayers.ts`.
Pipeline: bake worker (`charactersBakeWorker.ts`, `charRelight.ts`), caps `maxCharacterAnim` 12 / `maxCharacterSheen` 6 / `maxBloaterFx` 6 / `maxSpitterDrips` 8.

### 3.2 Behemoth (group 5)

| Atlas | Pipeline | Frames |
| --- | --- | --- | --- |
| `boss_atlas` (plain, 2036 × 2036) | code | 4 looks × 16 body frames `boss_bh<1–4>_<pose>` = 64; 4 looks × 2 outline frames `boss_bh<n>_outline_a/b` (2036 × 256); each 252 × 252 |
| `boss_fx` (848 × 260) | code | `boss_decal_crack_a` 256, `boss_chunk_road_a` / `rubble_a` / `car_a` 64, `boss_decal_crater_a` 128, `boss_mark_crash_a` 256 |
| `boss_eyes` | code | `boss_eye_calm`, `boss_eye_enraged` |
| `boss_tele_disc`, `boss_hud` (P1 plates `hud_target_tag`, `hud_danger`, `hud_plate_slam`, `hud_plate_charge`, `hud_plate_throw`, `hud_banner`), `boss_decals` (9.21 baked slam / crater, 2 seeds each) | code | see `bossAtlas.ts`, `hudWarnArt.ts`, `groundDamageBake.ts` |
| relit sheets (look in play only) | worker relight | 11 sheets of 512² + one 1008 × 504 sheen sheet; names `bossr_<pose>[_e]`, `_vein`, `_sheen<k>`; ≈ 13.5 MB GPU (9.15 doc) |

Poses (16, `BOSS_POSES`): `walk_a` (phase 0.25), `walk_b` (0.75), `slam_a` / `_b` / `_c` (k 0.15 / 0.5 / 1), `slamhit_a`, `charge_b` (half-way) / `charge_a`, `rush_a`, `throw_b` (half-way) / `throw_a`, `stun_a`, `roar_a`, `dead_a` / `_b` / `_c`. Every pose but death also has an enraged version (13 enraged) and a vein + split glow picture; walk frames have sheen strips; 30 bake jobs (16 calm, 13 enraged, the death glow).
Looks: BH1 prototype, BH2 site worker, BH3 overgrowth, BH4 riot cop (one random per Behemoth).
Generators: `behemothArt.ts` (take C), `bossFrames.ts`, `bossAtlas.ts`, `bossRelit.ts`, `bossAnim.ts`, `bossDust.ts`, `bossMarker.ts`, `bossTelegraph.ts`, `bossWarnLook.ts`, `bossWarnFrames.ts`.

### 3.3 Things you build (group 2) and build icons

`atlas_buildings` and three wall sheets (`atlas_buildings_wood`, `_reinforced`, `_metal`), worker relight, 96 px/m. Sheet sizes (computed): 736 × 196, 3 × 1716 × 276 (6.0 MB RGBA computed).

| Frames | Count | Size (px) |
| --- | --- | --- | --- |
| `building_wall_<wood\|reinforced\|metal>out<0\|1>`, `...in<0\|1>` (front outside / inside, 2 × 1 m) | 12 | 192 × 96 |
| `building_wall_<style>sidee<0\|1>`, `...sidew<0\|1>` (side, braces east / west, 1 × 2.8 m) | 12 | 96 × 269 |
| `building_wall_<style>cnw0`, `cne0`, `csw0`, `cse0` (corner pieces, 1.4 × 2 m) | 12 | 134 × 192 |
| `building_spiketrap_a` (T1 nailboard) | 1 | 192 × 192 |
| `building_mine_a` (N6 pressure mine, red LED) | 1 | 48 × 48 |
| `prop_floodlight_a` (FL1), `prop_floodlight_b` (FL5, unused for now) | 2 | 96 × 96 |
| `prop_medstation_a` (MS10) | 1 | 96 × 96 |
| `building_beartrap_open`, `building_beartrap_closed` (B-T1) | 2 | 96 × 96 |

Total 43 frames, all relit. Animation (`buildingFx.ts`): floodlight flicker, med cross heartbeat, mine LED blink, steel glints (capped shared pool); corner pieces are pooled sprites in `BuildingView` (`wallCorners.ts`). Variants fixed by the spot (`wallVariant`). Generators: `buildingArt.ts`, `barricadeArt.ts`, `objectArt.ts`, `propArt.ts`, `relight.ts`.
Decay layer groups: wear is tint + bar; no per-stage frames.

**Build-bar icons** `hud_build` (code, I1 tilted style, frame 48 × 36 CSS px at 2× = 96 × 72 px): `icon_build_barricade_a`, `_spiketrap_a`, `_turret_a` (T1 sentry gun), `_turret_b` (T2 dome, baked, not mapped), `_mine_a` (M1), `_floodlight_a` (FL1), `_medstation_a` (MS10), `_beartrap_a` (B-T1): 8 frames.

### 3.4 Street props and vehicles (group 1), pre-rendered

`streetProps.webp`, 2032 × 536, 26 frames, lossless; `pxPerM` props 64, police 96; `lamps` lists lamp spots per police frame.

| Frames | Count | Size (px) |
| --- | --- | --- | --- |
| `vehicle_car_a`–`e` (real sedan body, 5 colours) | 5 | 288 × 128 |
| `vehicle_carburnt_a`–`e` (burnt, no rust) | 5 | 288 × 128 |
| `vehicle_bus_a` | 1 | 640 × 160 |
| `prop_dumpster_a`, `prop_block_a` (rubble box, Ruins art) | 2 | 96 × 96 |
| `prop_pump_a` | 1 | 128 × 64 |
| `prop_sandbags_a` | 1 | 192 × 64 |
| `prop_barrier_a` (sawhorse look B1+B3), `prop_barrier_b` (concrete, stays flat) | 2 | 384 × 32 |
| `prop_policefront_<1\|2\|3>a/b` (standing sawhorse lines of 1, 2, 3 units) | 6 | 192 × 96 |
| `prop_policeside_a/b` (side sawhorse), `prop_policedrum_a` (traffic drum, 134 × 192) | 3 | 96 × 269 / 134 × 192 |

The street props are still baked into the ground tile; the police lines are 14 pooled sprites at stages 2–4 (`PoliceLineView.ts`). Code fallback: the code `atlas_downtown` (17 frames, 1940 × 360: cars 288 × 128, bus 640 × 160, pump 128 × 64, barriers 384 × 32, sandbags 192 × 64, dumpster / block 96 × 96) when the image has not landed.

### 3.5 Effects: pre-rendered families (group 6)

Each family: one `<family>.webp` + `<family>.json` in `apps/client/src/render/fx/atlas/`, built from `docs/art/photoreal-5/src/atlas/<family>.atlas.ts`; texture key `fx_<family>`; frame `fx_<family>_<name>_<variant>`. Sizes below are the atlas size; GPU size is computed as w × h × 4 in MiB (the story docs quote decimal MB: `fire` 4.56 MB, `matter` 3.6 MB).

| Family | Story | Atlas px | WebP bytes | Frames | GPU MB (computed) | sourcesHash | imageSha |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `gunfire` | 9.16 | 2037 × 242 | 240 644 | 91 | 1.88 | `681ec80feaf876b2` | `947a3f255b5c1e63` |
| `fire` | 9.17 | 2034 × 560 | 1 098 370 | 91 | 4.35 | `8a980e5b5aec0556` | `cc60eb688514b143` |
| `molotov` | 9.18 | 2036 × 369 | 654 866 | 41 | 2.87 | `0416473dcf89a6ea` | `384d4f4fa0f9d18a` |
| `matter` | 9.19 | 2048 × 441 | 813 218 | 54 | 3.45 | `5ac16a5284cfa585` | `ee5fea470af42b4d` |
| `ambient` | 9.20 | 2004 × 116 | 164 008 | 32 | 0.89 | `470461c9c2a9cb6a` | `757dc221722b2985` |
| `boss` | 9.21 | 2048 × 486 | 520 230 | 28 | 3.80 | `f68d2b67458fef19` | `ef71b9a166848916` |
| `status` | 9.22 | 1180 × 100 | 117 484 | 20 | 0.45 | `d11f46f6c4b9253d` | `8b0b217c4a60db0e` |
| `shop` | 9.7e | 2030 × 291 | 306 914 | 29 | 2.25 | `23a3d8806a905db7` | `4a14b94776947540` |
| total | | | 3 915 734 | 386 | 19.9 | | |

Chromium 158.0.8127.36 for all. Frame names by group (variant count, source size px; `sw × sh` is before cropping):

| Family | Frame groups (`fx_<family>_…`) |
| --- | --- |
| gunfire | `mz_pistol` / `mz_rifle` / `mz_shotgun` / `mz_turret` ×3 (96 × 48), `mz_pool` (64), `sg_bloom` ×3, `sg_light`, `pellet_dust` ×3, `round_head` ×2 / `round_tail` ×2, `gunsmoke` ×2 (48), `gunsmoke_big` ×2 (64), `hit_drop` ×3 (16), `hit_mist` ×2 (48), `kill_drop` ×2, `kill_mist` ×3 (56), `blood_pool` ×3 / `blood_gloss` ×3 (128), `hand_print` ×2, `sweep_axe` ×4 (180), `sweep_machete` ×4 (148), `saw_wedge` (148), `saw_drop` ×2, `saw_mist`, `saw_light`, `sawdust` ×3, `splinter_wood` ×6 / `splinter_metal` ×6 (55), `spark` ×3 (32 × 8), `glint`, `mote`, `outline_repair` / `outline_upgrade` (173 × 77), `sold_print`, `trap_jaw`, `wreck_half`, `trail_gloss` / `trail_smear` ×3 (96) |
| fire | `flame0..5` ×4 (96), `torch` ×4, `front` ×3 (256), `heat` (192), `heatline` (256), `flash` (192), `scorch` / `scorchglow`, `fuel`, `pool`, `stain`, `soot0..2` ×3 (96), `dust0..2` ×3 (96), `chunk` ×6 / `chunkshadow` ×6, `bottle` ×3 + `bottleshadow0..2` ×2, `hand` ×3 + `handshadow0..2` ×2, `round` + `roundshadow` ×2, `spark` (40 × 10) |
| molotov | `flame0..5` ×4 (96), `fuel` / `heat` / `heatline` / `line` / `pool` / `scorch` (220 × 184, the cone), `glow` (128), `shard`, `soot0..2` ×3 |
| matter | `glob` ×4 (40), `globbloom`, `globlight`, `skidfresh` ×8 / `skidsoaked` ×8 (88: the skid in 8 headings), `skidglow`, `zone` ×2 (144), `mark` ×2, `froth` ×3, `bile` ×4 + `bileshadow`, `scrap` ×3, `flash` (192), `puff0` / `puff1` ×3, `gasbody` / `gasfront` / `gasrim` (256), `gasinner` (192), `gaswisp`, `fog` ×2 (192), `vapour` ×2 |
| ambient | `arrow_bar` / `front` / `head` / `stem` (stampede arrow, 192 × 22), `smoke` ×3 (72), `vapour` ×2, `flare_light` / `flare_stick`, `dust` ×3, `fall_dust` ×3 / `fall_chip` ×3, `ash_edge` / `face` / `shadow`, `chip_shadow`, `grit_kick`, `place_chip` / `place_shadow`, `rain_drop` (4 × 28), `rain_hit` ×2, `wet_patch` ×2 (192 × 112) |
| boss | `plate_slam` / `charge` / `throw` (522 × 180), `plate_danger` (432 × 192), `plate_banner` (972 × 234), `plate_tag` (264 × 132), `sdrim` (388), `thrim` (291), `edge` (336 × 22), `front`, `chevron`, `tick`, `crashbar` (40 × 240), `pool` / `poolamber` (128), `billow` ×3, `bit` ×3, `chunk_road` / `rubble` / `car` (112), `grit`, `head`, `shadow`, `spark` |
| status | `badge`, `swirl`, `splash`, `star`, `plus`, `heart`, `drop`, `shield`, `chevron`, `flame` ×3, `jaw_top` / `jaw_bot`, `sheen` ×6 (96 each) |
| shop | weapons `wpn_<id>_<i\|iii\|iv>`: pistol, smg (i, iii, iv), shotgun (i, iii), assault_rifle (i, iii), hunting_rifle (i, iii, iv), machete (i, iii, iv), fire_axe, chainsaw, grenade_launcher (i, iii, iv), flamethrower, gas_torch; items `item_<id>_a`: body_armor_1, body_armor_2, grenades, medkit, molotovs, revive_kit, running_shoes, tactical_flashlight |

Views that read them: `GunfireFx.ts`, `gunFx.ts`, `ProjectileView.ts`, `BloodTrailView.ts` (gunfire); `ExplosionView.ts`, `FlameView.ts`, `GrenadeView.ts`, `city/FireView.ts`, `fireLook.ts` (fire); `MolotovView.ts`, `molotovConeLook.ts` (molotov); `AcidView.ts`, `BloaterView.ts` (matter); `city/DustView.ts`, `city/RainView.ts`, `EventView.ts`, `PlaceFxView.ts`, `fx/ambientAtlas.ts` (ambient); `bossWarnFx.ts`, `bossWarnFrames.ts` (boss); `StatusIconView.ts` (status); `shopItemArt.ts` (shop).

### 3.6 Code-drawn small atlases (group 7) and UI atlases (group 9)

All drawn through `addGeneratedTexture`. "Replaced in play" = the pre-rendered family (3.5) is used when it has landed, this atlas is the fallback.

| Atlas (texture key) | Source | Size | Frames |
| --- | --- | --- | --- |
| `atlas_fx` | `spriteAtlas.ts` | 1480 × 164 | 26: `fx_rain_a` 4 × 28, `fx_splash_a` 40 × 20, `fx_glow_a`, `fx_floodpool_a` (FL1 light pool, 64), `fx_vignette_a`, `fx_edge_a` (8 × 64), `fx_spit_glob_01` 48, `fx_acid_puddle_01/02` 128, `fx_gascloud_a/b` 160, `fx_explosionbloater_a` 96, `fx_bilesplat_a–d` 40, `fx_clothscrap_a`, `fx_eyes_a` 16 × 40, `fx_eyes_brute` 24 × 64, `fx_lampdark_a`, `fx_dust_a` 48, `fx_grit_a`, `fx_ash_a`, `fx_tiermark_b/c/d` (U1 upgrade marks, 36 px tall) |
| `atlas_blastfx` | `blastFxAtlas.ts` | 1260 × 196 | 14: `fx_blastflame_a–d`, `fx_blastsmoke_a–c` (96), `fx_blastember_a`, `fx_blastflash_a`, `fx_blastglow_a` (128), `fx_scorch_a` (192), `fx_debris_a`, `fx_grenaderound_a`, `fx_grenadeshadow_a` — EX1 / EX2; replaced in play by `fire` |
| `atlas_firefx` | `fireFxAtlas.ts` (masks in `fireSprites.ts`) | 852 × 132 | 9: `fx_fireflame_a–d`, `fx_firesmoke_a–c` (96), `fx_fireember_a`, `fx_firelight_a` (128); fire-lab panel D |
| `atlas_throwfx` | `throwArt.ts` | 1016 × 260 | 7: `fx_handgrenade_a–c` (80 × 44; HG1 pineapple, HG2, HG3), `fx_molotov_a–c` (168 × 52; MB1 wine bottle, MB2, MB3), `fx_molotovring_a` (256) |
| `event_atlas` | `eventArt.ts` | 2028 × 152 | 34: pins (`event_pin_bell/bang/flame/gun/person/flag_a`, 64 × 96), arrows, `event_ring_pulse_a`, `event_chevron_a`, `event_dust_a–c`, `event_glow_a`, `event_tank_a`, `event_vapour_a`, `event_smoke_a`, `event_crate_a`, `event_chute_a`, `event_flare_a`, `event_shadow_a`, `event_npc_sv1–3_stand/crouch` (64) |
| `atlas_lootbag` | `lootBagAtlas.ts` | 1024 × 256 | 8: `fx_lootbag_a–e` (LB4–LB8, 168 px cells), `_ring`, `_glint`, `_badge` |
| `atlas_heli` | `heliArt.ts` | 610 × 500 | 7 (Story 9.2 HE-A): `heli_body_0` 292 × 88, `heli_shadow_0` 316 × 112, `heli_rotor_0` 304, `heli_pad_0` 256, `heli_beam_0` 128, `heli_beacon_0` 12, `heli_cone_0` 128 × 64 |
| `atlas_crew` | `crewArt.ts` | 194 × 96 | 2 (Story 9.2 CR-A): `crew_body_0` 96, `crew_arm_0` 96 (34 px per radius, relit) |
| `hud_build`, `hud_gear`, `hud_consumable` | `buildIcons.ts`, `gearIcons.ts`, `consumableIcons.ts`, painters in `itemIcons.ts` | gear frame 96 px, consumable frame 120 px (372 × 120), build frame 96 × 72 | gear: `icon_gear_armor1_a`, `_armor2_a`, `_shoes_a`, `_revivekit_a`, `_flashlight_a`; consumables: `icon_consumable_medkit_a`, `_grenade_a`, `_molotov_a`; build icons see 3.3 |
| `hud_h1_plates` | `hudPlates.ts` | not measured | H1 plates as nine-slice sources (`<kind>_0..8`: plate, plain, badge, burn, acid, tag), fixed buttons (menu, ping, ready), discs (swap, consumable, shop, place, rotate, close, undo), icons (move, upgrade, repair, sell, close, cart, more), weapon-look icons, a sheen frame; 3 px per CSS px |
| lobby portrait, editor part tiles | `survivorPortrait.ts`, `partTiles.ts` | DOM data URLs, 128 px tiles | lobby portrait, editor part tiles (owned / milestone / loot) |

Map layer note: the sprite frames above are the only image atlases; the Downtown ground is drawn into canvases (3.7).

### 3.7 Downtown: buildings, ground, decay (group 8, Story 9.2: DT-A, BD-A, VG-A, PL-A)

Map (`tools/maps/downtown.tmj`, built by `tools/maps/buildDowntown.ts`): 48 × 32 m, 32 px per metre, 0.5 m collision grid; baked into one 2016 × 1344 tile at 844 × 390 DPR 2.

| Layer | Content (counts from the tmj) |
| --- | --- |
| collision | 10 boxes: 6 buildings (`nw_corner_shop` 8 × 10 m, `nw_apartments` 7 × 10, `gas_kiosk` 7 × 6, `sw_diner` 7 × 10, `se_offices` 8 × 10, `se_warehouse` 7 × 10), 2 pumps, the bus, `parking_wall` |
| cover | 13: bus hull, 3 parked cars, 2 street cars, 5 curb cars, `police_barrier_north`, `sandbags_south` |
| decay (mutations) | 34: 8 remove, 8 block, 8 add, 3 ignite, 7 look (Ruins looks, Collapse styles) |
| spawns / hazards / events | 21 spawns, 1 hazard (`gas_leak_zone`), 29 event objects |

Decay layer groups (visual, `stage1_evening` … `stage5_collapse`; `stageFilter.ts` swaps stage N over the stage-1 base):

| Stage | Name | Visual props in the map | Light (`palette.ts NIGHT_BY_STAGE`) |
| --- | --- | --- | --- |
| 1 | Evening | `stage1_ground` 16 (5 sidewalk, forecourt, lot, 4 crosswalk, 4 lane, canopy), `stage1_shopfronts` 5 | dusk: ambient 124,134,172, lamp 0.5, rain 0.5 |
| 2 | Panic | `stage2_props` 2 debris | night: 104,114,140, lamp 0.62, rain 0.5 |
| 3 | Breakdown | `stage3_props` 2 debris | deep night: 84,92,118, lamp 0.62, rain 1 |
| 4 | Ruins | `stage4_props` 7 (4 debris, 3 spill); caved roof corners, breach holes, RU1 concrete / RU2 brick / RU3 slabs / RU4 gutted | late night: 72,78,102, lamp 0.6, spill 0.3, neon 0.3 |
| 5 | Collapse | `stage5_props` 10 (4 debris, 5 spill, 1 fallen lamp); CO1 dead grid + haze, CO2 fog bank, CO3 ash, CO4 flood | before dawn: 62,66,88, neon 0, rain 1 |

Generators (all code, per-stage bake `CityView.showStage` → `bakeTiles.ts`): `drawCity.ts`, `dressing.ts` (building dressing, windows, roofs, `ruinedRoofs`), `buildingArt.ts`, `propArt.ts`, `ruinsArt.ts` (RU1–RU4, rubble piles, chunks, rebar, beams, dust skirt, gravel, broken roofs, breach, soot, dead / fallen lamps, flood puddles), `groundDamageArt.ts`, `lampFlicker.ts`, `windowSpill`, `raisedLook.ts`, `stageFilter.ts`. Roof colours: `palette.ts ROOFS` (six named buildings). Lighting layers (`render/darkness/*`, `render/fog/*`) are code only and have no photoreal pick. A fire's art is group 6 (`fire`); a car fire stays Story 4.5's per-run pick.
Story 9.2 (approved page `docs/art/9-2/`, code ported to `cityMaterials.ts` + `downtownTake.ts`): the materials (asphalt ×4, sidewalk, forecourt, six roof decks) are a pre-rendered atlas (`npm run art:city`, `cityMaterials.{webp,json}`, sources hash checked by `tools/checks/cityMaterialsAtlas.test.ts`), loaded at Boot in the background like the street props; the line work (cracks, markings, curbs, skids), decals and placement are code at the stage bake (`bakeTiles` painters `downtownBase` / `downtownOverlay`); the light is unchanged except Q2 (the running car's headlights out once it burned); the broken shop fronts flicker (one pooled additive glow each, `CityView`, Q3); burnt cars stay burnt at stages 4–5 (`cityLook.ts › burntCarsOf`, Q1). The run that starts before the image lands draws today's `drawCity.ts` (B1).

### 3.8 Helicopter and crew (group 13, X9, Story 9.2: HE-A, CR-A, LS-A)

`heliArt.ts` draws `atlas_heli` (HE-A: the Guard olive Little Bird with the searchlight pod under the nose, motion-blurred rotor, the beacon glow, its own ground-shadow frame, the beam cone; pad ring and pool unchanged); `HeliView.ts` / `heliPose.ts` (`heliFacing`: Q8 heading; `heliLight`: Q10 / LS-A searchlight, Q7 2 s sweep) / `heliSync.ts` animate it. The pad ring and shadow draw under the people (1.42 / 1.43; `ABOVE_DARK.pad` in a blackout, Q9). `crewArt.ts` draws the CR-A crew chief (white-grey tape, Q6) into `atlas_crew`, relit with the 9.13 relight in ≤ 4 ms slices; `CrewView.ts` moves two sprites and a contact shadow; poses in `crewPose.ts` (unchanged).

## 4. Picked look ids and where they live

Rule: first pick = base look, second = upgrade / skin look; kept variants stay in the code.

| Id | What | Where in code |
| --- | --- | --- | --- |
| **P4** | Spitter (gaunt, pustules, acid trail) | `city/spitterArt.ts`, `spriteArt.ts › drawZombie`, `charactersFrames.ts` |
| **BR1–BR5** | Brute, five looks as random per-Brute variants | `city/bruteArt.ts`, frames `zombie_brute_a–e` |
| **BL1–BL5** | Bloater, five looks | `city/bloaterArt.ts`, `bloaterFxArt.ts`, `charBloaterFx.ts` (veins, sacs: every look) |
| **FL1 / FL5** | Floodlight: tripod work light (base) / stadium lamp on sandbags (upgrade-skin, unused) | `city/propArt.ts › drawFloodlightFL1 / FL5`, `FRAME_FLOODLIGHT(_B)`, light pool `fx_floodpool_a` |
| **MS10** | Med station: case stack, glowing green-cross LED panel | `propArt.ts › drawMedStation`, `FRAME_MED_STATION`, icon `icon_build_medstation_a` |
| **GR6** | Gear icons: GR4 painted objects on GR2 embossed steel tag | `city/gearIcons.ts`, `itemIcons.ts`; shop pictures `fx_shop_item_*` (9.7e) |
| **CI4** | Consumable icons: painted objects, no tag | `city/consumableIcons.ts`, `itemIcons.ts` |
| **HG1** | Hand grenade, pineapple (HG2 smooth M67, HG3 can kept) | `city/throwArt.ts` (`fx_handgrenade_a–c`), `GrenadeView.ts` |
| **MB1** | Molotov, wine bottle (MB2 beer, MB3 flask kept) | `throwArt.ts` (`fx_molotov_a–c`), `GrenadeView.ts`, `MolotovView.ts` |
| **C3** | Shop cards "police evidence tag" (rarity tape, number, category icon, name, price, one stat line; 9.7e then re-plated the cards as S1 field plates, rarity tape kept) | `ui/ShopScreen.tsx` (card), `ui/overlay.css` |
| **I1 / T1 / M1** | Build-bar icons: I1 tilted objects (barricade, spike trap), T1 sentry gun (T2 dome kept), M1 pressure mine | `city/buildIcons.ts` (`hud_build`); FL1 / MS10 / B-T1 icons added in 5.27 |
| **fire-lab D** | Fuel-fire particle flames, smoke, embers, scorch + soft ground light | `city/fireSprites.ts`, `fireFxAtlas.ts`, `fireParticles.ts`, `fireRing.ts`, `fireLook.ts` (today the fire's pictures are the `fire` family: FI-R) |
| **EX1 / EX2** | Explosions: fireball (Grenade Launcher) / shockwave + debris (mine, hand grenade) | `city/blastFxAtlas.ts`, `grenadeFx.ts`, `ExplosionView.ts`; photoreal EX1-G, EX2-A in `fire` |
| **FS1 / FS2** | Flame streams: FS1 fuel jet (Flamethrower), FS2 gas-torch cone | `render/flameJet.ts`, `FlameView.ts`; photoreal FS-A in `fire` |
| **Photoreal take 4, grey outline** | Zombies and survivors: today's drawings relit, outline exactly as today | `city/charactersFrames.ts` (`take 4` seeds), `charRelight.ts`, `charactersBakeWorker.ts`; page `docs/art/photoreal-2/take4-grey.html` |
| **Take C, G2 A, G3 E2, G4 A** | Behemoth: one model; charge / throw poses shown during warnings; enraged frames with pulsing glow; idle breath and sheen | `city/behemothArt.ts`, `bossFrames.ts`, `bossRelit.ts`, `BossView.ts` |
| **Street props, police sets** | Real-sedan cars, burnt cars, sharp dumpster, pump, rubble, sandbags, 2 barriers; police barrier looks B1 + B3, drums at line ends | `streetProps.webp` / `.json`, `streetPropsFrames.ts`, `PoliceLineView.ts` |
| Things you build | Traps, floodlights, med station "All OK"; standing barricades "Perfect" (wood, reinforced B8, metal M1c without the yellow plate); corner pieces; spike trap T1; mine N6; bear trap B-T1 (open and closed) | `buildingsFrames.ts`, `barricadeArt.ts`, `buildingArt.ts` |
| **C silhouette** | Bodies behind walls: soft shape, red zombies / blue survivors, alpha 0.5 ± 0.08 | `render/wallSilhouette.ts`, `WallSilhouetteView.ts` |
| Weapon art | Shotgun G1 (G3 at III–IV), Assault Rifle R2 (R1), Fire Axe AX1, Chainsaw CS1, Grenade Launcher GL1 (GL2 / GL3), Flamethrower FT1, Gas torch FT2, SMG S1, Hunting Rifle H2, Machete M2 (+ tiers); upgrade marks U1 | `city/weaponArt.ts`, `spriteAtlas.ts › FX_TIER_MARKS` |
| **Group 5 FX codes** | **Picks (final):** MZ-A, SG-G, TR-G, HT-G, BL-G, BT-G, ML-A, CS-A, BF-G, EX1-G, EX2-A, GR-R, MO-R, FI-R, FS-A, BX-G, AC-N, GA-M, EV-R, RD-G, PD-G, RN-G, BD-R, SD-A, TH-R, CL-A, CR-R, P1-G, GD-R, ST-A | `render/fx/atlas/*`, views in 3.5; MO-R is a rule change (teardrop zone, Story 9.18) |
| **9.7 UI codes** | H1 Lumen field plates (HUD); B1 meaning edge (build mode); M1 plate banner (+ layout rules R1–R3, D1–D4, Q1 A); S1 field plates (shop; F1–F6); P1 field plates on every screen + MF1–MF7 (menus, G1 a, G2 / G3 hide HUD in vote); RS1 debrief sheet, team first + F1–F5 (Results); decay-stage lines OK; Ready button centred | `city/hudPlates.ts`, `scenes/HudScene.ts`, `ui/*.tsx` + `overlay.css` (`.ph-*`), `city/shopArtFrames.ts`, `shopItemArt.ts` |
| Earlier looks still in code | Events CA3 (car alarm bell), ST1 (stampede chevrons), GL1 (gas vapour), SD2 + SD3 (green smoke, crate on pallet), SV1–SV3 (survivors), loot bags LB4–LB8, OA2 badge; Ruins RU1–RU4; Collapse CO1–CO4; blackout BL3 / BL2 beams; Behemoth P1 warning display (`city/hudWarnArt.ts`); EX1 vote, DW1 / DW2 dawn; IC3 home icon | `city/eventArt.ts`, `lootBagAtlas.ts`, `ruinsArt.ts`, `render/darkness/*`, `tools/art/icons/drawIcon.ts` |

Picked 2026-12-05 (`photoreal-decisions.md` › Picks for 9.2, 9.3, 9.4 + 9.5): Downtown DT-A, BD-A, VG-A, PL-A; helicopter HE-A, crew CR-A, searchlight LS-A (built by 9.2); 9.3 / 9.4 / 9.5 in their stories.

## 5. The Dead City palette and mood

Source: `render/city/palette.ts` (Story 4.9, "look B" of `downtown-look-study.html`); direction in `docs/art/visual-direction.md`.

**Ground** (`GROUND`): asphalt `#1c1d20`, alley `#161719`, sidewalk `#2d2d2e`, forecourt `#28292a`, lot `#1e1f22`, curb `#4b4b48`, joint `rgba(0,0,0,0.32)`, lane `rgba(190,160,60,0.45)`, zebra `rgba(205,205,195,0.28)`, lot line `rgba(205,205,195,0.3)`, wet sheen `rgba(120,132,150,0.12)`.
**Roofs:** default `#7e7b75`; `nw_corner_shop` `#80776a`, `nw_apartments` `#757882`, `gas_kiosk` `#7a7f79`, `sw_diner` `#837469`, `se_offices` `#777c84`, `se_warehouse` `#81796f`; every roof keeps `ROOF_MARGIN` 18 (0–255 luma) over the brightest lit sidewalk.
**Light:** one key light from the upper left, `LIGHT_DIR` (0.55, 0.83); shadows `SHADOW_PX_PER_M` 5.5, cap 60 px; relight tint (0.93, 0.98, 1.06), ambient about 0.14. Moon on cover tops `TOP_LIGHT` `120,130,155`. Streetlight `LAMP` `255,165,85` (pool 185 px, flicker 0.1), lamp glow `255,190,110`, tail `255,170,90`, halo 110 px.
**Night per stage** (`NIGHT_BY_STAGE`): dusk / night / deep night / late night / before dawn, values in §3.7. One night per run, no day-night cycle; dawn only on Extract (DW1 sunrise, DW2 blue hour on a lost endless run).
**Colour rules:** red = danger in play (boss danger and zombie silhouettes; allowed in menus); amber `#ffb648` = an event you can use; yellow-green `#dfe878` = gas; white `#e8e6e0` = pick-ups and people; green smoke `70,190,90`; P1 boss HUD line `#ff3b30`, accent `#ff6a5a`, fill `rgba(40,4,4,0.72)`; H1 plates matte charcoal ~0.80 with gunmetal bevel `#6b727b → #262a2f`, amber for money; B1 meaning colours Place `#6fbf73`, Move `#4fc3b4`, amber `#f0a640`, Repair `#8fc9a0`. Type: Oswald 600 / 700 (`@fontsource/oswald` 5.3.0).
**Mood references:** `docs/art/visual-direction.md` ("premium AAA", "photorealistic like the ground damage", real-world proportions, never flat fills, no stickers or neon icon sets); the boss slam ground damage (`docs/art/asset-fixes-1/looks-2.html`) as the quality bar; P1 warning display (`looks-5.html`); Meshy images as references only (`docs/art/photoreal-2/refs/`, `docs/art/photoreal-3/refs/`; credits are low); style labs and the downtown look study (`style-lab-r3.html`, `downtown-look-study.html`). Techniques to reuse: relief renderer `docs/art/photoreal-1/src/relief.ts`, texture helpers `docs/art/asset-fixes-1/src/lib.ts`, the `dead-city-model` skill (one coherent model, goal first).

## 6. Budgets and today's spend

Budgets are the Epic 9 intro's (`epics.md` › Epic 9). All performance rows use the 9.13 method: `?stress=150` at 844 × 390 DPR 2, 8 s warm-up, 12 s count, two rounds reversed, CDP CPU throttle 1× and 4× (Mi 11i stand-in), headless Chromium on the CPU renderer (compare columns, not absolutes), run-to-run noise about ±2 FPS.

| Budget | Limit | Today | Headroom | Source |
| --- | --- | --- | --- | --- |
| Atlas size | ≤ 2048 × 2048 | largest sides: 2048 (`boss`, `matter`, plain `boss_atlas` 2036 × 2036, `atlas_characters` 2048 × 728) | the plain `boss_atlas` is nearly full (2036²); a new atlas has no room to grow past 2048 | §3 |
| Each pre-rendered atlas | ≤ 2 MB | largest `fire.webp` 1 098 370 B (1.05 MB); `matter` 813 218; `molotov` 654 866; `streetProps` 544 190 (2032 × 536); `boss` 520 230; the rest ≤ 307 KB | `fire` has 0.95 MB left; the 9.14 street-props atlas is 531 KB | measured (file sizes) |
| First load | < 15 MB total | **0.99 MB** over the wire to "playable" (Fast 4G, 1× CPU, 1 run, 2026-11-30); **5.48 MB** until the characters' bake is done in `?solo` (all atlas images and the bake workers loaded); the whole `dist` is **9 125 749 B raw** (71 files; js 3 779 502, webp 4 459 924, woff / woff2 397 576, png 393 180, css 89 043); music none (all sound synthesized) | about 5.9 MB under the budget on the raw `dist`; about 9.5 MB under on the 5.48 MB run | measured today (`tools/perf/load.cjs`, one run) and `npm run build` |
| Bake long task | ≤ 6 ms at 1× (report 1× and 4×) | characters: **3.6 ms** (2.3–5.7) at 1×, **10.5 ms** (8.1–15.1) at 4×; buildings: **3.6 ms** at 1×, **16.5 ms** at 4×; Behemoth: landing ≤ 2–9 ms, sheet made ≤ 4–10 ms at 1×, ≤ 16–22 ms at 4× | 1× has about 2.4 ms headroom (characters), 4× is over 6 ms by design (the budget is judged at 1×) | `epic-9-characters.md`, `overnight-run-log-2026-11-25.md`, `epic-9-behemoth.md` |
| Full bake of a group | ≤ 15 s at 4× | characters (123 frames + body): **13.7 s** (12.9–14.3) at 4×, 7.0 s at 1×; wave-1 set 9.6 s at 4×; buildings: 8 s at 1×, 15 s at 4×; Behemoth look: 4.1–5.4 s at 4× (2.9–3.9 s at 1×) | characters have 1.3 s headroom at 4× | same docs |
| `?stress=150` vs master | within 2 FPS and +1 ms p95, at 1× and 4× | 9.13: steady state −0.6 FPS at 1× (18.8 vs 19.4), −1.0 at 4× (14.3 vs 15.3), p95 same bucket; 9.14: 0.0 / −0.3 FPS (stage 1), +0.2 / +1.4 (stage 2); 9.15: +0.2 / +0.1; 9.16–9.22: each story's final run is within the budget per its own table, e.g. (stress or the family's scene, 1× / 4×) 9.16 stress +0.5 / −0.4, 9.17 `fx` +0.2 / −0.1, 9.19 `matter` +0.2 / +0.1, 9.20 `fx` −0.5 / 0, 9.21 +0.4 / −0.6, 9.22 −0.1 / −0.1 | 9.13's margin at 1× is thin: all six 1× steady runs together gave −1.8 FPS | `epic-9-characters.md`, `epic-9-street-props.md`, `epic-9-behemoth.md`, `epic-9-fx.md` |
| Animated extras | capped and pooled, `?fx=low` halves, no per-frame allocation | caps in §1; 9.13 caps 12 / 6 (16 / 8 and 20 / 10 put the 4× p95 one bucket up); draw calls per frame 14.1 vs 9 (master) with 150 zombies; 9.15 dust pool 40 (`?fx=low` 20) | each extra layer costs fill, not JS (< 0.2 % of samples) | `epic-9-characters.md`, `epic-9-behemoth.md` |
| SFX audio sprites, music streamed | see the audio spec | no music file exists today | — | `docs/audio/asset-spec.md`, `epic-10-loading.md` |

Spend by group (what each group adds):

| Group | Download | CPU-side / GPU memory | Bake or build time |
| --- | --- | --- | --- |
| Street props (9.14) | 544 190 B (531 KB) in the background at Boot, nothing waits | decoded image 4.4 MB kept for repaints, atlas canvas 4.4 MB (2032 × 536), shadow stamps about 2–3 MB; GPU copy of the loader removed | first city bake +28 ms at 1× (128 vs 100), +102 ms at 4× (682 / 555 vs 522 / 511); a stage change 50 vs 56 ms at 1×, 251 vs 249 ms at 4× |
| Characters (9.13) | `charactersBakeWorker` 324 KB raw, no images | sheets 24.9 MB CPU-backed (the GPU holds the same again), kept pictures 7.8 MB JS heap; JS heap whole game `?stress=150` 83–111 MB (master 72.5) | see the table above |
| Buildings (9.11) | `buildingsBakeWorker` 45 KB raw | 4 sheets, 6.0 MB computed | 8 s (1×) / 15 s (4×); main thread max 3.6 / 16.5 ms |
| Behemoth (9.15) | `bossBakeWorker` 29 KB raw | ≈ 13.5 MB GPU (one look) + plain atlas 2048² 16 MB | 30 jobs, ~126 ms per frame on an idle page |
| Effect families (9.16–9.22, 9.7e) | 3 915 734 B in the background at Boot (8 images) | 19.9 MiB GPU computed (w × h × 4) | no bake: pre-rendered |
| Home icons, fonts | icons 393 KB png, Oswald subsets 12–16 KB each | — | — |

First-load table (`docs/perf/epic-10-loading.md`, 2026-11-27, master `2338209`, before the effect atlases): Slow 4G 4× CPU 7.5 s to playable and 0.87 MB; return visit 2.3 s. Today's one Fast 4G run (load average not recorded during the run, 0.47 just before): 2.2 s to playable, 0.99 MB (`first`), 1.15 s return, `?solo` → run 4.5 s, → characters baked 9.7 s, 5.48 MB. The Slow 4G rows were not re-run for this spec.

## 7. Not measured

- Today's Slow 4G first load and return load (only one Fast 4G, 1× run was repeated on 2026-11-30).
- A real phone or GPU (Xiaomi Mi 11i), iOS Safari (OffscreenCanvas worker path, `OffscreenCanvasRenderingContext2D.reset()`) and every FPS number outside the headless CPU renderer.
- GPU texture memory of the whole game at once (the MB figures above are computed from sizes, or taken from the story docs where marked measured).
- The `hud_h1_plates` atlas size, the `survivorlook_<id>` texture size, and the city bake's 2016 × 1344 tile memory.
- Master FPS and p95 at today's head: the table quotes each story's own comparison against the master of its day, not one re-run on `7af5c0c`.
- Bake times of the Epic 9 groups on today's head (quoted from the stories' own runs).
- The Downtown tile's per-stage bake time since 9.14 (measured then: 41–68 ms at 1×).
- Anything about the audio files (see the audio half).
