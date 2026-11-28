/**
 * Story 9.20: the `ambient` FX atlas (event smoke / vapour / dust / flare and the stampede arrow, the Ruins' falls and
 * ash, the place dust, the rain). The picked looks (docs/art/photoreal-decisions.md › FX group 5):
 *   - EV-R = EV-A (matter.ts › evA.bake) + the stampede arrow (matter-r2.ts › bakeArrow), drawn at the game's 6 m;
 *   - RD-G (matter-g.ts › rdG.bake: the -G dust, A's chips, the chip shadow, A's ash);
 *   - PD-G (matter-g.ts › pdG.bake: the shared -G dust, its chip, the 100 × 60 contact shadow);
 *   - RN-G (matter-g.ts › rnG.bake: the short drop, two hit frames, RN-B's two wet patches).
 * The same texture calls with the same seeds as each look's own `bake()`; the page imports only the texture modules
 * (not the cards' look files), so a change to another family's look (acid, gas: 9.19) does not mark this atlas stale.
 * Lit puffs, chips and the dust are baked NEUTRAL where the game tints them (the Ruins material's dust colour, the
 * place dust's a89c88): Phaser's tint is the card's `tinted()` multiply.
 */
import { idle } from "../kit";
import { ashFlake, flareStick, glowTex, gritChip, litPuff, silhouette, tinted, wetPatch } from "../matter-tex";
import { contactShadow, rainHit, rainShort } from "../matter-g-tex";
import { amberHead, amberStrip } from "../matter-r2-tex";
import { EVENT_SMOKE_RGB } from "../../../../../apps/client/src/render/city/eventArt";

const SMOKE_RGB = EVENT_SMOKE_RGB.split(",").map(Number) as [number, number, number];
const ASH_TINT: [number, number, number] = [0xb8, 0xb2, 0xa8];
const PD_COL: [number, number, number] = [0xa8, 0x9c, 0x88];
/** The arrow at the game's size (Story 9.20 B2: about 6 m from the start bar to the tip; the card's is 3.75 m). */
const ARROW_PXM = 24;
const LANE_W = 8; // events.json › stampede.laneWidthM
const STEM_M = 5.9;
const STEM_W = 0.8;
const HEAD_L = 1.8;
const HEAD_W = 3.4;

export const frames: Record<string, HTMLCanvasElement> = {};

// EV-A (matter.ts › evA.bake, same calls and seeds)
[1, 2].forEach((s, i) => (frames[`fx_ambient_vapour_${i}`] = litPuff(64, 40 + s, { rag: 0.55, scale: 2.4, alpha: 0.7, rgb: [0.86, 0.9, 0.48], shade: 1.6 })));
await idle();
const sm: [number, number, number] = [SMOKE_RGB[0] / 255 + 0.12, SMOKE_RGB[1] / 255, SMOKE_RGB[2] / 255 + 0.08];
[1, 2, 3].forEach((s, i) => (frames[`fx_ambient_smoke_${i}`] = litPuff(72, 50 + s, { rag: 0.6, scale: 2.3, alpha: 0.85, rgb: sm, shade: 2.2 })));
await idle();
[1, 2, 3].forEach((s, i) => (frames[`fx_ambient_dust_${i}`] = litPuff(64, 60 + s, { rag: 0.5, scale: 2.6, alpha: 0.75, rgb: [0.72, 0.62, 0.5], shade: 1.8 })));
frames.fx_ambient_flare_stick = flareStick();
frames.fx_ambient_flare_light = glowTex(64, "120,255,140", 0.9, 0.3);
frames.fx_ambient_grit_kick = tinted(gritChip(7), [176, 150, 120]);
// EV-R's arrow (matter-r2.ts › bakeArrow, same calls and seeds; the stem and head at the game's 6 m)
frames.fx_ambient_arrow_bar = amberStrip(LANE_W, 0.9, ARROW_PXM, 61);
frames.fx_ambient_arrow_stem = amberStrip(STEM_M, STEM_W, ARROW_PXM, 63);
frames.fx_ambient_arrow_head = amberHead(HEAD_L, HEAD_W, ARROW_PXM, 65);
frames.fx_ambient_arrow_front = glowTex(48, "255,200,110", 0.95, 0.3);
await idle();
// RD-G / PD-G: the shared -G dust (matter-g.ts › bakeDustG), neutral (the game tints it)
for (const [i, s] of [1, 2, 3].entries()) {
  frames[`fx_ambient_fall_dust_${i}`] = litPuff(80, 90 + s, { rag: 0.6, scale: 2.2, alpha: 0.8, shade: 1.5 });
  await idle();
}
// RD-G's chips (A's, neutral: tinted by the material in the game), the chip shadow, A's ash (fixed tint)
[3, 5, 9].forEach((s, i) => (frames[`fx_ambient_fall_chip_${i}`] = gritChip(s)));
frames.fx_ambient_chip_shadow = silhouette(gritChip(3), "rgba(0,0,0,0.5)", 1.5);
frames.fx_ambient_ash_face = tinted(ashFlake(false, 2), ASH_TINT);
frames.fx_ambient_ash_edge = tinted(ashFlake(true, 2), ASH_TINT);
frames.fx_ambient_ash_shadow = silhouette(ashFlake(false, 2), "rgba(0,0,0,0.6)", 1);
// PD-G (pdG.bake): its chip and the contact shadow
frames.fx_ambient_place_chip = tinted(gritChip(12), PD_COL);
frames.fx_ambient_place_shadow = contactShadow(80, 40);
// RN-G (rnG.bake)
frames.fx_ambient_rain_drop = rainShort();
frames.fx_ambient_rain_hit_0 = rainHit(0, 3);
frames.fx_ambient_rain_hit_1 = rainHit(1, 3);
frames.fx_ambient_wet_patch_0 = wetPatch(1);
frames.fx_ambient_wet_patch_1 = wetPatch(4);
