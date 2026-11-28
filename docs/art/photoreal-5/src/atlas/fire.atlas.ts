/**
 * Story 9.17: the `fire` family atlas (designer picks 2026-11-28, `docs/art/photoreal-decisions.md` › FX group 5:
 * EX1-G, EX2-A, GR-R, FI-R, FS-A, and the bottle's flight from MO-R). `npm run art:fx` renders it into
 * `apps/client/src/render/fx/atlas/fire.{webp,json}`; the game draws from these frames in `ExplosionView`,
 * `GrenadeView`, `city/FireView` and `FlameView` (layouts in `render/fireLook.ts`).
 *
 * - take A's shared pictures (`fire-kit.ts › takeA`): flames by temperature (6 steps × 4 variants), FS2's blue torch
 *   core, lit soot and lit concrete dust (3 tones × 3 variants), the spark, the flash, the light pool, the scorch and
 *   its embers, six relit chunks and their shadows;
 * - EX1-G's blast front at three temperatures (`fire-gkit.ts › gk().front`, edge at 96 % of the half size);
 * - GR-R: the relit round, hand grenades and bottles (one per throw variant) and their flat shadow blobs, crisp (low)
 *   and soft (high). A blob frame is the item's own page canvas doubled (2 N px for an N px item canvas): drawn twice
 *   the item's width (× the height growth), centred on the item, its ellipse is the footprint measured from the relit
 *   picture's opacity (the pin ring weighs little), turned and offset as the picture's body is;
 * - FI-R: the car fire's heat glow and heat line (soft, `fire-car.ts › bakeSubtle`), the soot mark and the fuel stain.
 */
import { G, gameAtlases, relitFrame, takeA } from "../fire-kit";
import { gk } from "../fire-gkit";
import { fiRTextures } from "../fire-car";
import { make } from "../kit";

gameAtlases();
const A = takeA();
const K = gk();
const C = fiRTextures();

/** The footprint ellipse of a picture (its opacity's second moments), in the picture's pixels. */
function footprint(c: HTMLCanvasElement): { cx: number; cy: number; w: number; h: number; rot: number } {
  const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
  let m0 = 0, mx = 0, my = 0, mxx = 0, myy = 0, mxy = 0;
  for (let y = 0; y < c.height; y++)
    for (let x = 0; x < c.width; x++) {
      const a = (d[(y * c.width + x) * 4 + 3] as number) / 255;
      if (a < 0.05) continue;
      m0 += a;
      mx += a * x;
      my += a * y;
      mxx += a * x * x;
      myy += a * y * y;
      mxy += a * x * y;
    }
  const cx = mx / m0, cy = my / m0;
  const sxx = mxx / m0 - cx * cx, syy = myy / m0 - cy * cy, sxy = mxy / m0 - cx * cy;
  const tr = (sxx + syy) / 2;
  const det = Math.sqrt(Math.max(0, ((sxx - syy) / 2) ** 2 + sxy * sxy));
  return { cx: cx + 0.5, cy: cy + 0.5, w: 4 * Math.sqrt(tr + det), h: 4 * Math.sqrt(Math.max(1e-6, tr - det)), rot: 0.5 * Math.atan2(2 * sxy, sxx - syy) };
}

/**
 * GR-R's blob (`fire-r2.ts › blob`): a flat cool near-black ellipse (6, 8, 12) with an umbra and a penumbra of `soft`
 * (0 crisp, 12 % penumbra … 1 all penumbra, 35 % paler core), on a canvas twice the item's, at the item's footprint.
 */
function shadowOf(item: HTMLCanvasElement, soft: number): HTMLCanvasElement {
  const f = footprint(item);
  const W = item.width * 2;
  const H = item.height * 2;
  const c = make(W, H);
  const g = c.getContext("2d")!;
  const img = g.createImageData(W, H);
  const ox = f.cx + item.width / 2;
  const oy = f.cy + item.height / 2;
  const rx = f.w / 2;
  const ry = f.h / 2;
  const ca = Math.cos(f.rot);
  const sa = Math.sin(f.rot);
  const pen = 0.12 + 1.1 * soft;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const px = x + 0.5 - ox;
      const py = y + 0.5 - oy;
      const lx = (px * ca + py * sa) / rx;
      const ly = (-px * sa + py * ca) / ry;
      const u = (Math.hypot(lx, ly) - (1 - pen * 0.5)) / pen;
      if (u >= 1) continue;
      const k = u <= 0 ? 1 : 1 - u * u * (3 - 2 * u);
      const a = k * (1 - 0.35 * soft);
      if (a <= 0.004) continue;
      const j = (y * W + x) * 4;
      img.data[j] = 6;
      img.data[j + 1] = 8;
      img.data[j + 2] = 12;
      img.data[j + 3] = Math.round(255 * Math.min(1, a));
    }
  g.putImageData(img, 0, 0);
  return c;
}

// the items, relit as on the GR-R / MO-R cards (round 40 px, hand 64 px, bottle 72 px half sizes; one per variant)
const round = relitFrame(G.round(), 40, 11, 40 * 0.9);
const hands = G.hand().map((h, v) => relitFrame(h, 64, v === 1 ? 12 : 112 + v, 64 * 0.9));
const bottles = G.bottle().map((b, v) => relitFrame(b, 72, v === 1 ? 21 : 121 + v, 72 * 0.9));

export const frames: Record<string, HTMLCanvasElement> = {
  fx_fire_spark_0: A.spark,
  fx_fire_flash_0: A.flash,
  fx_fire_pool_0: A.pool,
  fx_fire_scorch_0: A.scorch,
  fx_fire_scorchglow_0: A.scorchGlow,
  fx_fire_round_0: round,
  fx_fire_roundshadow_crisp: shadowOf(round, 0),
  fx_fire_roundshadow_soft: shadowOf(round, 1),
  fx_fire_heat_0: C.heat,
  fx_fire_heatline_0: C.line,
  fx_fire_stain_0: C.stain,
  fx_fire_fuel_0: C.fuel,
};
A.flame.forEach((row, s) => row.forEach((c, v) => (frames[`fx_fire_flame${s}_${v}`] = c)));
A.torch.forEach((c, v) => (frames[`fx_fire_torch_${v}`] = c));
A.soot.forEach((row, t) => row.forEach((c, v) => (frames[`fx_fire_soot${t}_${v}`] = c)));
A.dust.forEach((row, t) => row.forEach((c, v) => (frames[`fx_fire_dust${t}_${v}`] = c)));
A.chunks.forEach((c, k) => (frames[`fx_fire_chunk_${k}`] = c));
A.chunkShadows.forEach((c, k) => (frames[`fx_fire_chunkshadow_${k}`] = c));
K.front.forEach((c, k) => (frames[`fx_fire_front_${k}`] = c));
hands.forEach((c, v) => {
  frames[`fx_fire_hand_${v}`] = c;
  frames[`fx_fire_handshadow${v}_crisp`] = shadowOf(c, 0);
  frames[`fx_fire_handshadow${v}_soft`] = shadowOf(c, 1);
});
bottles.forEach((c, v) => {
  frames[`fx_fire_bottle_${v}`] = c;
  frames[`fx_fire_bottleshadow${v}_crisp`] = shadowOf(c, 0);
  frames[`fx_fire_bottleshadow${v}_soft`] = shadowOf(c, 1);
});
