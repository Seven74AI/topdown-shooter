/**
 * Story 9.18: the `molotov` family atlas (MO-R, designer 2026-11-28, `docs/art/photoreal-decisions.md` › MO-R).
 * `npm run art:fx` renders it into `apps/client/src/render/fx/atlas/molotov.{webp,json}`; `render/MolotovView.ts`
 * draws the cone from these frames.
 *
 * - the five full-size teardrop textures (40 px/m over the box `BOX` round the impact, x = the throw): fuel, scorch,
 *   heat zone, heat line, light pool — the view scales them by the growth k(t) from the impact and cuts them at the clip;
 * - the shared flames by temperature (6 steps × 4 variants, additive) and soot (3 ages × 3 variants);
 * - the glass shard and the soft glow of the ignition whoosh;
 * - `heatline`: the heat zone and the heat line pre-blended (additive, at their mean alphas) — the cheap tier for the
 *   zones past `consumables.json › fx.coneMaxFull` (one full-teardrop quad instead of two; no flicker, no tick pulse).
 */
import { moR, bakeMo } from "../fire-r2";
import { gk } from "../fire-gkit";

await moR().bake();
const T = bakeMo();
const K = gk();

/** The heat at its mean alpha (0.18 + 0.05 × the flicker's mean 0.72) and the line at its mean (0.22 + 0.2 × the pulse's ≈ 0.17). */
const HEAT_MEAN = 0.18 + 0.05 * 0.72;
const LINE_MEAN = 0.22 + 0.2 * 0.17;
const heatline = document.createElement("canvas");
heatline.width = T.heat.width;
heatline.height = T.heat.height;
{
  const g = heatline.getContext("2d") as CanvasRenderingContext2D;
  g.globalCompositeOperation = "lighter";
  g.globalAlpha = HEAT_MEAN;
  g.drawImage(T.heat, 0, 0);
  g.globalAlpha = LINE_MEAN;
  g.drawImage(T.line, 0, 0);
}

export const frames: Record<string, HTMLCanvasElement> = {
  fx_molotov_heatline_0: heatline,
  fx_molotov_fuel_0: T.fuel,
  fx_molotov_scorch_0: T.scorch,
  fx_molotov_heat_0: T.heat,
  fx_molotov_line_0: T.line,
  fx_molotov_pool_0: T.pool,
  fx_molotov_shard_0: K.shard,
  fx_molotov_glow_0: K.A.pool,
};
K.A.flame.forEach((row, step) => row.forEach((c, v) => (frames[`fx_molotov_flame${step}_${v}`] = c)));
K.A.soot.forEach((row, age) => row.forEach((c, v) => (frames[`fx_molotov_soot${age}_${v}`] = c)));
