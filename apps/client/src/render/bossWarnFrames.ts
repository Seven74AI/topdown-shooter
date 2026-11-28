/**
 * Story 9.21: the `boss` FX atlas's frame names and the shapes the atlas page (`docs/art/photoreal-5/src/atlas/
 * boss.atlas.ts`) and the game (`bossWarnFx.ts`) must agree on. Kept apart from `bossWarnLook.ts`: the atlas's drift check
 * hashes every file the page pulls in, so only these numbers send the page to `npm run art:fx`.
 */
/** The atlas family (9.6). */
export const BOSS_FX_FAMILY = "boss";

/** Frame names in `fx_boss` (`fx_<family>_<name>_<variant>`). */
export const BW_FRAME = {
  sdRim: "fx_boss_sdrim_a",
  thRim: "fx_boss_thrim_a",
  tick: "fx_boss_tick_a",
  head: "fx_boss_head_a",
  pool: "fx_boss_pool_a",
  poolAmber: "fx_boss_poolamber_a",
  spark: "fx_boss_spark_a",
  chunk: ["fx_boss_chunk_road", "fx_boss_chunk_rubble", "fx_boss_chunk_car"].map((n) => `${n}_a`) as readonly string[],
  shadow: "fx_boss_shadow_a",
  bit: ["fx_boss_bit_a", "fx_boss_bit_b", "fx_boss_bit_c"] as readonly string[],
  edge: "fx_boss_edge_a",
  front: "fx_boss_front_a",
  chevron: "fx_boss_chevron_a",
  crashBar: "fx_boss_crashbar_a",
  billow: ["fx_boss_billow_a", "fx_boss_billow_b", "fx_boss_billow_c"] as readonly string[],
  grit: "fx_boss_grit_a",
  plate: {
    tag: "fx_boss_plate_tag_a",
    danger: "fx_boss_plate_danger_a",
    slam: "fx_boss_plate_slam_a",
    charge: "fx_boss_plate_charge_a",
    throw: "fx_boss_plate_throw_a",
    banner: "fx_boss_plate_banner_a",
  },
} as const;

/** A ring of light's 45° segment (`telegraphs-art.ts › ringSegment`): radius, bloom inside / outside, core, page px/m, seed. */
export interface RingSegSpec {
  readonly R: number;
  readonly inM: number;
  readonly outM: number;
  readonly core: number;
  readonly pxm: number;
  readonly seed: number;
}
/** SD-A's rim: 8 segments of ≈ 1.8 × 3.9 m round the 4.5 m slam. */
export const SD_RIM: RingSegSpec = { R: 4.5, inM: 1.2, outM: 0.35, core: 0.07, pxm: 40, seed: 11 };
/** TH-A's rim (kept by TH-R) round the 3 m landing zone. */
export const TH_RIM: RingSegSpec = { R: 3, inM: 0.9, outM: 0.3, core: 0.06, pxm: 44, seed: 31 };
/** A segment's footprint (m): `ringSegment`'s box (its angle half-span is π/8 + 0.02). */
export function ringSegBox(s: RingSegSpec): { x0: number; y0: number; w: number; h: number } {
  const half = Math.PI / 8 + 0.02;
  const x0 = (s.R - s.inM) * Math.cos(half);
  const rOut = s.R + s.outM;
  const y0 = -rOut * Math.sin(half);
  return { x0, y0, w: rOut - x0, h: -2 * y0 };
}
/** The page canvas of a rim segment: a square centred on the ring's centre (the tool crops it; `cropOrigin` = the centre). */
export const ringPageSidePx = (s: RingSegSpec): number => Math.ceil(2 * (s.R + s.outM) * s.pxm);

/** CL-A's edge strip (`edgeStrip(14, 0.9, 24, 51)`): the longest lane × 0.9 m at 24 px/m, cropped to each lane's length. */
export const CL_EDGE = { lenM: 14, wM: 0.9, pxm: 24, seed: 51 } as const;
/** Page sizes (px) of the small pictures, and the size (m) each is drawn at. */
export const BW_PX = { tick: [40, 10], head: 64, pool: 128, spark: [48, 10], chunk: 112, shadow: 64, bit: 28, front: [32, 160], chevron: [48, 64], crashBar: [40, 240], billow: 80, grit: 24 } as const;

