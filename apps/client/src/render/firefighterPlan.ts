/**
 * Story 15.5: the cold mist as a function of time, ported from the picked page (`docs/art/new-zombies/src/z/firefighter.ts › mist`,
 * `jet`; metres, seconds). Pure: no Phaser, no allocation.
 */
import { clamp01, ramp } from "./animSample";

export const MIST = Object.freeze({
  puffs: 64,
  /** `?fx=low`: only the puffs from this one on: the outer ring, where fire ends. */
  edgeFrom: 50,
  /** It rolls out to its whole reach in this time, shows in this time, and is gone this long after he falls (s). */
  rollS: 0.8,
  inS: 0.3,
  outS: 0.8,
  rimM: 0.35,
  r0: 0.55,
  r1: 0.4,
  driftM: 0.1,
  driftHz: 0.35,
  alpha0: 0.05,
  alpha1: 0.05,
  tint: 0xc4ced4,
  /** Turned this far from one puff to the next (rad): an even disc. */
  turn: 2.39996,
});
/** A jet in the cold air: grey smoke, gone this far in (m); its size over the flame's. */
export const JET_SMOKE = Object.freeze({ tint: 0x606266, alpha: 0.26, overM: 1.1, size: 1.1 });

export interface MistPuff {
  x: number;
  y: number;
  r: number;
  a: number;
}
const h1 = (n: number): number => {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
};
const SIZE = Float32Array.from({ length: MIST.puffs }, (_, i) => MIST.r0 + MIST.r1 * h1(i));

/** How far the mist has rolled out `t` s after it began (m). */
export const mistReach = (t: number, coldM: number): number => coldM * ramp(t, 0, MIST.rollS);
/** How much of it shows: `t` s after it began, `out` s after he fell. */
export const mistAlpha = (t: number, out: number): number => ramp(t, 0, MIST.inS) * (1 - ramp(out, 0, MIST.outS));

/**
 * How much of a puff shows while the mist rolls out to `reach`: as thick over its small ground as over the whole. The page has them
 * all at full, one on the other at his feet: a bright white ball for a moment, which its own rule forbids ("thin and grey").
 */
export const mistThin = (reach: number, coldM: number): number => Math.min(1, ((Math.max(0, reach - MIST.rimM) + MIST.r0) / (coldM - MIST.rimM + MIST.r0)) ** 2);

/** Puff `i` of the mist round (x, y), rolled out to `reach` of its `coldM`; `t`: the clock. */
export function mistPuff(i: number, t: number, x: number, y: number, reach: number, coldM: number, o: MistPuff): void {
  const q = i * MIST.turn;
  const d = Math.max(0, reach - MIST.rimM) * Math.sqrt((i + 0.5) / MIST.puffs);
  const w = t * MIST.driftHz + i;
  o.x = x + Math.cos(q) * d + Math.sin(w) * MIST.driftM;
  o.y = y + Math.sin(q) * d + Math.cos(w * 1.3) * MIST.driftM;
  o.r = SIZE[i] as number;
  o.a = MIST.alpha0 + MIST.alpha1 * (d / coldM);
}

/** How much of a jet's smoke is left `deep` m into the cold air. */
export const jetSmoke = (deep: number): number => JET_SMOKE.alpha * clamp01(1 - deep / JET_SMOKE.overM);
