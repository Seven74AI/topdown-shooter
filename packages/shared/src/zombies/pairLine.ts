/**
 * Story 15.8 (Epic 15, designer 2026-12-24): the line between the two Chained, as geometry: when a moving line first touches a
 * moving circle. No World, no allocation; only + − × ÷ and square roots.
 *
 * Both ends and the circle go straight from where they were to where they are, at the same time. The distance between circle
 * and line can't shrink faster than they move together, so the search may always step on by "gap ÷ speed" and never jumps
 * over a touch, however fast the line swings (`conservative advancement`; `STEPS` has the one rounding).
 */

/** Closer than this counts as touching (the search stops there; far below a pixel). */
const TOUCH_EPS_M = 1e-4;
/**
 * The search never steps less than 1/`STEPS` of the move, so it always reaches the end (a line that slides along itself close
 * by would take a thousand tiny steps). What can slip past is a graze shallower than 1/(2 × `STEPS`) of the way they move
 * together: under 1 mm in a tick at every speed in the game.
 */
const STEPS = 256;

/** `sweepTouch`'s result (one record, reused): when (0 to 1 of the move) and where along the line (0 at A, 1 at B). */
export const touch = { t: 0, u: 0 };

/** Where on the segment A→B the point P is nearest (0 to 1). */
export function nearestOnLine(ax: number, ay: number, bx: number, by: number, px: number, py: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy;
  if (l2 <= 0) return 0;
  return Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / l2));
}

/** The line A0B0 → A1B1 touches a circle of radius `r` going P0 → P1 at some moment of the move (the first one: `touch`). */
export function sweepTouch(
  ax0: number, ay0: number, bx0: number, by0: number,
  ax1: number, ay1: number, bx1: number, by1: number,
  px0: number, py0: number, px1: number, py1: number, r: number,
): boolean {
  // Everything as the circle sees it.
  const avx = ax1 - ax0 - (px1 - px0);
  const avy = ay1 - ay0 - (py1 - py0);
  const bvx = bx1 - bx0 - (px1 - px0);
  const bvy = by1 - by0 - (py1 - py0);
  const speed = Math.sqrt(Math.max(avx * avx + avy * avy, bvx * bvx + bvy * bvy));
  let t = 0;
  for (;;) {
    const ax = ax0 - px0 + avx * t;
    const ay = ay0 - py0 + avy * t;
    const bx = bx0 - px0 + bvx * t;
    const by = by0 - py0 + bvy * t;
    const u = nearestOnLine(ax, ay, bx, by, 0, 0);
    const x = ax + (bx - ax) * u;
    const y = ay + (by - ay) * u;
    const gap = Math.sqrt(x * x + y * y) - r;
    if (gap <= TOUCH_EPS_M) {
      touch.t = t;
      touch.u = u;
      return true;
    }
    if (t >= 1 || gap >= speed * (1 - t)) return false;
    t = Math.min(1, t + Math.max(gap / speed, 1 / STEPS));
  }
}
