import type { StampedeLane } from "@topdown/shared";

/**
 * Story 9.20 (AC 2, EV-R; designer 2026-11-28: "EVA but with arrow for stampede, take inspiration of the boss warnings
 * for the arrow"): the stampede arrow's geometry and light per frame. Pure, no allocation (one record per view).
 * Goal: "in 3 s a herd comes from THIS edge and runs THIS way along an 8 m lane at 5 m/s".
 *
 * - The start bar: a line of amber light across the lane's full width at the edge the herd comes from (FROM); it
 *   brightens 55 → 100 % over the warning.
 * - The stem: along the lane's centre line from the bar, faint from the start, lit up to a bright front that reaches the
 *   tip at exactly `warningS` (the clock).
 * - The head: faint until the clock reaches it (the last 15 % of the warning), full at `warningS` (TO).
 * - At `warningS` bar, stem and head flare together for 0.15 s (the warnings' "release together") and fade in 0.3 s.
 * - B2: about 6 m from the bar's centre to the tip; on a lane shorter than 7 m it is the lane's length − 1 m (the whole
 *   arrow scales with it). The numbers are matter-r2.ts › drawArrow's, the textures the `ambient` atlas's.
 */
/** B2: the arrow's length (m) from the start bar's centre to the tip. */
export const ARROW_LEN_M = 6;
/** The atlas pictures' sizes at the full length (m): docs/art/photoreal-5/src/atlas/ambient.atlas.ts. */
export const ARROW_BAR_W_M = 0.9;
export const ARROW_STEM_M = 5.9;
export const ARROW_STEM_W_M = 0.8;
/** The head picture (two light lines meeting at the tip), with its 0.3 m bloom margin on every side. */
export const ARROW_HEAD_L_M = 1.8;
export const ARROW_HEAD_W_M = 3.4;
export const ARROW_HEAD_PAD_M = 0.3;
export const ARROW_FRONT_M = 0.8;
/** The release: flare 0.15 s, gone 0.3 s after the warning ends. */
export const ARROW_FLARE_S = 0.15;
export const ARROW_FADE_S = 0.3;
/** The bar's light at the warning's start and end (55 → 100 % of its top). */
const BAR_FROM = 0.44;
const BAR_TO = 0.8;

export interface ArrowLook {
  visible: boolean;
  /** Unit direction of the run (+x east, +y south) and its angle (rad; a +x picture turned by it points the run's way). */
  dx: number;
  dy: number;
  angle: number;
  /** × the full-size pictures (1 on a lane ≥ 7 m long). */
  scale: number;
  /** The bar's centre (m): on the lane's centre line at its start edge. Its long side spans `barLen` across the lane. */
  barX: number;
  barY: number;
  barLen: number;
  barA: number;
  /** The stem runs from the bar's centre `stemLen` m along the run. */
  stemLen: number;
  stemFaintA: number;
  /** The lit part: the first `clock` (0–1) of the stem. */
  clock: number;
  stemLitA: number;
  /** The clock's bright front (hidden after the warning). */
  frontX: number;
  frontY: number;
  frontA: number;
  /** The head picture's centre (the tip is `headLen / 2` further along). */
  headX: number;
  headY: number;
  headA: number;
  /** The tip (m): `ARROW_LEN_M × scale` from the bar's centre. */
  tipX: number;
  tipY: number;
}

export function newArrowLook(): ArrowLook {
  return { visible: false, dx: 1, dy: 0, angle: 0, scale: 1, barX: 0, barY: 0, barLen: 0, barA: 0, stemLen: 0, stemFaintA: 0, clock: 0, stemLitA: 0, frontX: 0, frontY: 0, frontA: 0, headX: 0, headY: 0, headA: 0, tipX: 0, tipY: 0 };
}

const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const ramp = (x: number, a: number, b: number): number => clamp01((x - a) / (b - a));

/**
 * The arrow at `t` s from the warning's start (`t` < 0: none; it shows until `warningS + ARROW_FADE_S`). Writes `out`.
 */
export function stampedeArrow(lane: Readonly<StampedeLane> | undefined, t: number, warningS: number, out: ArrowLook): ArrowLook {
  out.visible = false;
  if (!lane || !(t >= 0) || t >= warningS + ARROW_FADE_S || !(warningS > 0)) return out;
  const alongX = lane.dir === "e" || lane.dir === "w";
  const len = alongX ? lane.maxX - lane.minX : lane.maxY - lane.minY;
  const width = alongX ? lane.maxY - lane.minY : lane.maxX - lane.minX;
  if (!(len > 1) || !(width > 0)) return out;
  const dx = lane.dir === "e" ? 1 : lane.dir === "w" ? -1 : 0;
  const dy = lane.dir === "s" ? 1 : lane.dir === "n" ? -1 : 0;
  const arrowLen = Math.min(ARROW_LEN_M, len - 1);
  const s = arrowLen / ARROW_LEN_M;
  // the bar lies inside the lane, its far side on the start edge
  const inset = (ARROW_BAR_W_M * s) / 2;
  const cx = (lane.minX + lane.maxX) / 2;
  const cy = (lane.minY + lane.maxY) / 2;
  const bx = dx > 0 ? lane.minX + inset : dx < 0 ? lane.maxX - inset : cx;
  const by = dy > 0 ? lane.minY + inset : dy < 0 ? lane.maxY - inset : cy;
  const p = clamp01(t / warningS);
  const fade = t > warningS ? 1 - (t - warningS) / ARROW_FADE_S : 1;
  const rel = t >= warningS ? 1 - ramp(t, warningS, warningS + ARROW_FLARE_S) : 0;
  const inA = Math.min(1, t / ARROW_FLARE_S);
  const stemLen = ARROW_STEM_M * s;
  const headL = ARROW_HEAD_L_M * s;
  out.visible = true;
  out.dx = dx;
  out.dy = dy;
  out.angle = Math.atan2(dy, dx);
  out.scale = s;
  out.barX = bx;
  out.barY = by;
  out.barLen = width;
  out.barA = Math.min(1, inA * fade * (BAR_FROM + (BAR_TO - BAR_FROM) * p) + rel * 0.4);
  out.stemLen = stemLen;
  out.stemFaintA = 0.22 * inA * fade;
  out.clock = p;
  out.stemLitA = Math.min(1, 0.75 * inA * fade + rel * 0.3);
  out.frontX = bx + dx * stemLen * p;
  out.frontY = by + dy * stemLen * p;
  out.frontA = t < warningS ? 0.8 * inA : 0;
  out.headX = bx + dx * (arrowLen - headL / 2);
  out.headY = by + dy * (arrowLen - headL / 2);
  out.headA = Math.min(1, (0.3 + 0.7 * ramp(p, 0.85, 1)) * inA * fade + rel * 0.5);
  out.tipX = bx + dx * arrowLen;
  out.tipY = by + dy * arrowLen;
  return out;
}
