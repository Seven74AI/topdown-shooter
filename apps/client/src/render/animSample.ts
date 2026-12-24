/** Stories 9.4 / 14.3 / 14.4: one moment of a zombie's timeline, and the curves the timelines share. Pure, no allocation per sample. */
export const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
/** Smoothstep from a to b. */
export const ramp = (t: number, a: number, b: number): number => {
  const x = clamp01((t - a) / (b - a));
  return x * x * (3 - 2 * x);
};
export const easeOut = (x: number): number => 1 - Math.pow(1 - clamp01(x), 3);

/** One moment of a timeline: picture `a` (alpha 1) under picture `b` (alpha `w`). */
export interface AnimSample {
  a: number;
  b: number;
  w: number;
  /** Shift along the zombie's heading (m): a Runner's skid, a Crawler's haul. */
  fwd: number;
  /** Shift along the kill direction (m): a crumple pushed back onto its pool. */
  back: number;
  /** Multiply darkening (0 none … 1 black). */
  dark: number;
  /** The body's alpha (ZC-A fade). */
  alpha: number;
  /** The Spitter's glow layer on its standing picture (0–1). */
  glow: number;
  /** Story 9.5: a turn added to the body's heading (rad, in the kill's frame: a heavy blow's). */
  turn: number;
}
export const newSample = (): AnimSample => ({ a: -1, b: -1, w: 0, fwd: 0, back: 0, dark: 0, alpha: 1, glow: 0, turn: 0 });

/** The game's two-picture crossfade (B19): `a` alone, `b` over it in the middle half of `k` 0–1, then `b` alone. */
export function xfade(s: AnimSample, a: number, b: number, k: number): void {
  const w = clamp01((k - 0.25) / 0.5);
  if (w >= 1) {
    s.a = b;
    s.b = -2;
    s.w = 0;
  } else {
    s.a = a;
    s.b = w > 0 ? b : -2;
    s.w = w;
  }
}
