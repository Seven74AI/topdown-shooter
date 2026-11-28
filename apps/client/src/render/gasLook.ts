/**
 * Story 9.19 (AC 6–8, BX-G + GA-M): the Bloater burst's and its gas cloud's look on their clocks, pure (no Phaser).
 * Numbers from the cards (`docs/art/photoreal-5/src/matter.ts › gaM`, `matter-g.ts › gaG`, `fire-g.ts › bxG`); the
 * game's numbers (R 2.5 m, gasS 4 s) are passed in. Visual numbers only: nothing here changes the sim.
 *
 * B3, two clocks: the LOOK runs to gasS + `GAS_LOOK_TAIL_S` (the rim breaks at exactly gasS and its wisps drift out
 * by gasS + 0.2 s); the gameplay read (`BloaterFx.inCloud`, the HUD glow) is the sim's [0, gasS) only.
 */

/** The rim's break-up after the slow ends (s). */
export const GAS_LOOK_TAIL_S = 0.2;
/** The flash (s; the only light), the front out to R (s), the burst puffs handing over to the rim (s). */
export const BURST_FLASH2_S = 0.1;
export const BURST_FRONT_S = 0.1;
export const BURST_PUFF_END_S = 0.4;
/** Per burst, BX-G: rim puffs, bile drops, cloth scraps (`?fx=low`: 8, 6, 2). */
export const BX_PUFFS = 16;
export const BX_DROPS = 12;
export const BX_SCRAPS = 3;
/** GA-M's layers: G's inside ×2, A's fog a / b, G's front ×2; break-up wisps (low 4). */
export const GA_WISPS = 8;
/** GA-A's fog sizes (× 2R: inside the slow edge) and alphas, its turning speeds (rad/s). */
export const GA_FOG = Object.freeze({ aK: 0.96, bK: 0.9, aAlpha: 0.62, bAlpha: 0.38, aRot0: 1.7, aSpin: 0.05, bRot0: 0.9, bSpin: -0.08 });
/** GA-G's inside (one texture drawn twice) and front (one texture drawn twice): alphas, turns. */
export const GA_INNER = Object.freeze({ a1: 0.95, a2: 0.65, r1: 1.7, s1: 0.05, r2: 4.1, s2: -0.08 });
export const GA_FRONT = Object.freeze({ a1: 0.85, a2: 0.6, r1: 0, s1: 0.05, r2: 2.4, s2: -0.04 });

const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const ramp = (x: number, a: number, b: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** 1 − (1 − u)²: fast out, slowing at the end. */
export const easeOut = (u: number): number => {
  const v = clamp01(u);
  return 1 - (1 - v) * (1 - v);
};

/** G's inside and A's fog together (in over 0.4 s, thin over gasS − 0.4 → gasS, 0 from gasS). */
export function fogAlpha(t: number, gasS: number): number {
  if (t < 0 || t >= gasS) return 0;
  return ramp(t, 0, 0.4) * (1 - ramp(t, gasS - 0.4, gasS));
}

/** G's rolling front: fades in over 0.1 s, holds to gasS, breaks over the tail. */
export function frontAlpha(t: number, gasS: number): number {
  if (t < 0) return 0;
  const a = Math.min(1, t / 0.1);
  return t < gasS ? a : a * (1 - clamp01((t - gasS) / GAS_LOOK_TAIL_S));
}

/** The break-up wisps' progress 0–1 (−1 before gasS or after the tail). */
export function wispU(t: number, gasS: number): number {
  if (t < gasS || t >= gasS + GAS_LOOK_TAIL_S) return -1;
  return (t - gasS) / GAS_LOOK_TAIL_S;
}

/** The flash's alpha (ADD, 0.1 s). */
export function flashAlpha(t: number): number {
  return t < 0 || t >= BURST_FLASH2_S ? 0 : (1 - t / BURST_FLASH2_S) ** 2;
}

/** A stable 0–1 per integer (fire-gkit.ts › hash, the card's). */
export function gasHash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Rim puff `k` of `n` at `t`: its centre offset (m), size (m) and alpha; the front reaches R in 0.1 s (the blast's
 * reach) and the puff's outside edge never passes R (`d = R − 0.45 size`), then hands over to G's rim by 0.4 s.
 */
export function puffAt(k: number, n: number, t: number, R: number, seed: number, out: { x: number; y: number; s: number; a: number }): { x: number; y: number; s: number; a: number } {
  const o = easeOut(t / BURST_FRONT_S);
  const ang = (k / n) * Math.PI * 2 + gasHash(k * 17 + seed) * 0.3 + t * 0.05;
  out.s = (0.9 + 0.4 * gasHash(k * 19)) * (0.55 + 0.45 * o);
  const d = Math.max(0, R - out.s * 0.45) * o;
  out.x = Math.cos(ang) * d;
  out.y = Math.sin(ang) * d;
  out.a = t < 0 || t >= BURST_PUFF_END_S ? 0 : 0.5 * (1 - ramp(t, BURST_FRONT_S, BURST_PUFF_END_S));
  return out;
}
