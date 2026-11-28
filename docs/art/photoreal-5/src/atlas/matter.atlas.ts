/**
 * Story 9.19 (T1): the `matter` family atlas — the picked AC-N (blended: designer 2026-11-28 "the circle is way to
 * clean try to make it blend a bit more"), BX-G and GA-M (designer "just superpose the A fog to G", "Reco": GA-A's
 * fog at full strength). `npm run art:fx` renders it into `apps/client/src/render/fx/atlas/matter.{webp,json}`;
 * `render/AcidView.ts` and `render/BloaterView.ts` draw from these frames.
 *
 * - AC-N without its two run-out frames (−415 KB; the view reveals the zone by scale instead): 4 wobble frames of the
 *   glob, its bloom and its light on the street (ADD), 2 zones and 2 charred marks (2 R at 72 px/m, never turned), the
 *   skid fresh and soaked baked at 8 headings (Q4: the street light stays upper-left), its glow (ADD), 3 froth frames,
 *   2 vapour strands.
 * - GA-M: GA-G's thin inside, its rolling front (outside face = R) and its break-up wisp; GA-A's two fog layers.
 * - BX-G: A's gas puffs (2 tones × 3 variants: the front thrown out to R), the gas flash (ADD), the bile relit ×4 and
 *   its shadow, the cloth scraps relit in the Bloater's colours ×3.
 */
import { acnZone, acnMark, acnSkidAt, acnGlob, acnLight, acnFoam, acnWisp, SKID_HEADINGS } from "../matter-ac-n-tex";
import { gasLayer } from "../matter-g-tex";
import { litPuff } from "../matter-tex";
import { G, gameAtlases, relitFrame, shadowOf } from "../fire-kit";
import { gk } from "../fire-gkit";

const frames: Record<string, HTMLCanvasElement> = {};

/* ---------------- AC-N (matter-ac-n.ts › acN.bake, the same calls) ---------------- */
[0, 1, 2, 3].forEach((i) => (frames[`fx_matter_glob_${i}`] = acnGlob(i)));
frames.fx_matter_globbloom_0 = acnLight(32, 32, "150,235,50", 0.55, 1.8);
frames.fx_matter_globlight_0 = acnLight(48, 48, "120,215,40", 0.75, 1.6);
[5, 12].forEach((seed, v) => {
  frames[`fx_matter_zone_${v}`] = acnZone(seed);
  frames[`fx_matter_mark_${v}`] = acnMark(seed);
});
for (let h = 0; h < SKID_HEADINGS; h++) {
  const a = (h / SKID_HEADINGS) * Math.PI * 2;
  frames[`fx_matter_skidfresh_${h}`] = acnSkidAt(0, a);
  frames[`fx_matter_skidsoaked_${h}`] = acnSkidAt(1, a);
}
frames.fx_matter_skidglow_0 = acnLight(56, 32, "140,225,40", 0.5, 1.5);
([0, 1, 2] as const).forEach((f) => (frames[`fx_matter_froth_${f}`] = acnFoam(f, 2)));
frames.fx_matter_vapour_0 = acnWisp(1);
frames.fx_matter_vapour_1 = acnWisp(4);

/* ---------------- GA-M: GA-G (matter-g.ts › gaG.bake) + GA-A's fog (matter.ts › gaA.bake) ---------------- */
frames.fx_matter_gasinner_0 = gasLayer(192, 5, false);
frames.fx_matter_gasfront_0 = gasLayer(256, 7, true);
frames.fx_matter_gaswisp_0 = litPuff(64, 17, { rag: 0.4, scale: 1.8, alpha: 0.75, rgb: [0.78, 0.84, 0.44], shade: 2 });
frames.fx_matter_fog_a = litPuff(192, 5, { fill: 0.78, rag: 0.35, scale: 2.6, alpha: 0.85, rgb: [0.74, 0.8, 0.42], shade: 2.2 });
frames.fx_matter_fog_b = litPuff(192, 13, { fill: 0.7, rag: 0.5, scale: 4.2, alpha: 0.7, rgb: [0.8, 0.86, 0.46], shade: 2.6 });

/**
 * Story 9.19 (B13): the cheap tier for the clouds past `controls.json › fx.maxGasFull`: GA-M's layers pre-blended at
 * their full alphas and rest turns (body = G's inside twice + A's fog a / b; rim = G's front twice), 2 R wide.
 */
function blend(layers: [HTMLCanvasElement, number, number, number][]): HTMLCanvasElement {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = S;
  c.height = S;
  const g = c.getContext("2d") as CanvasRenderingContext2D;
  for (const [src, k, rot, a] of layers) {
    g.save();
    g.translate(S / 2, S / 2);
    g.rotate(rot);
    g.globalAlpha = a;
    g.drawImage(src, (-S * k) / 2, (-S * k) / 2, S * k, S * k);
    g.restore();
  }
  return c;
}
frames.fx_matter_gasbody_0 = blend([
  [frames.fx_matter_gasinner_0, 1, 1.7, 0.95],
  [frames.fx_matter_gasinner_0, 1, 4.1, 0.65],
  [frames.fx_matter_fog_a, 0.96, 1.7, 0.62],
  [frames.fx_matter_fog_b, 0.9, 0.9, 0.38],
]);
frames.fx_matter_gasrim_0 = blend([
  [frames.fx_matter_gasfront_0, 1, 0, 0.85],
  [frames.fx_matter_gasfront_0, 1, 2.4, 0.6],
]);

/* ---------------- BX-G (fire-g.ts › bxG.bake) ---------------- */
gameAtlases();
const K = gk();
for (let tone = 0; tone < 2; tone++) for (let v = 0; v < 3; v++) frames[`fx_matter_puff${tone}_${v}`] = (K.A.gas[tone] as HTMLCanvasElement[])[v] as HTMLCanvasElement;
frames.fx_matter_flash_0 = K.A.flashGas;
const bile = G.bile().map((b, i) => relitFrame(b, 64, 31 + i, 64 * 0.7));
bile.forEach((c, i) => (frames[`fx_matter_bile_${i}`] = c));
frames.fx_matter_bileshadow_0 = shadowOf(bile[2] as HTMLCanvasElement, 2, 0.55);
[0x8f8a78, 0x4a4f58, 0x3c5d5e].forEach((col, i) => {
  const s = G.scrap();
  const t = document.createElement("canvas");
  t.width = s.width;
  t.height = s.height;
  const tg = t.getContext("2d") as CanvasRenderingContext2D;
  tg.drawImage(s, 0, 0);
  tg.globalCompositeOperation = "multiply";
  tg.fillStyle = `#${col.toString(16).padStart(6, "0")}`;
  tg.fillRect(0, 0, t.width, t.height);
  tg.globalCompositeOperation = "destination-in";
  tg.drawImage(s, 0, 0);
  frames[`fx_matter_scrap_${i}`] = relitFrame(t, 40, 41 + i, 40 * 0.8);
});

export { frames };
