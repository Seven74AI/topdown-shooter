import { describe, expect, it } from "vitest";
import { nearestOnLine, sweepTouch, touch } from "./pairLine";

/** Story 15.8: the Chained's line against a player's circle, by brute force: the same motion in many small steps. */

const R = 0.35;
const STEPS = 400;

/** Same numbers every run. */
function numbers(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

type Motion = [number, number, number, number, number, number, number, number, number, number, number, number];

/** Least distance of the circle's middle to the line over the motion, and when. */
function leastGap(m: Motion): { d: number; t: number } {
  let d = Infinity;
  let at = 0;
  for (let k = 0; k <= STEPS; k++) {
    const t = k / STEPS;
    const at4 = (i: number): number => m[i]! + (m[i + 4]! - m[i]!) * t;
    const ax = at4(0);
    const ay = at4(1);
    const bx = at4(2);
    const by = at4(3);
    const px = m[8] + (m[10] - m[8]) * t;
    const py = m[9] + (m[11] - m[9]) * t;
    const l2 = (bx - ax) ** 2 + (by - ay) ** 2;
    const u = l2 > 0 ? Math.min(1, Math.max(0, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / l2)) : 0;
    const g = Math.hypot(px - ax - (bx - ax) * u, py - ay - (by - ay) * u);
    if (g < d) {
      d = g;
      at = t;
    }
  }
  return { d, t: at };
}

describe("Story 15.8: the line's sweep", () => {
  it("finds the point of the line nearest to a spot", () => {
    expect(nearestOnLine(0, 0, 4, 0, 1, 3)).toBeCloseTo(0.25, 9);
    expect(nearestOnLine(0, 0, 4, 0, -2, 1)).toBe(0);
    expect(nearestOnLine(0, 0, 4, 0, 9, 1)).toBe(1);
    expect(nearestOnLine(2, 2, 2, 2, 9, 1)).toBeGreaterThanOrEqual(0); // no length: any end will do
  });

  it("20,000 motions at every speed and angle agree with 400 small steps each", () => {
    const n = numbers(158);
    let hits = 0;
    let misses = 0;
    for (let k = 0; k < 20_000; k++) {
      const turn = n() * Math.PI * 2;
      const len = 3.6 + n() * 0.4;
      const ax = n() * 4;
      const ay = n() * 4;
      const speed = (): number => (n() - 0.5) * 2 * (n() < 0.2 ? 3 : 0.4); // m in the step: a walk, or a jump of a late view
      const bx = ax + Math.cos(turn) * len;
      const by = ay + Math.sin(turn) * len;
      const px = n() * 6 - 1;
      const py = n() * 6 - 1;
      const m: Motion = [ax, ay, bx, by, ax + speed(), ay + speed(), bx + speed(), by + speed(), px, py, px + speed(), py + speed()];
      const least = leastGap(m);
      // Between two of the 400 steps the gap can shrink a little more.
      const slack = 0.03;
      // The most a graze may be overlooked by (`STEPS`): their speed together ÷ 512.
      const graze = Math.max(Math.hypot(m[4] - m[0] - m[10] + m[8], m[5] - m[1] - m[11] + m[9]), Math.hypot(m[6] - m[2] - m[10] + m[8], m[7] - m[3] - m[11] + m[9])) / 512;
      const found = sweepTouch(...m, R);
      if (least.d <= R - graze) expect(found, `missed: ${m.join(", ")}`).toBe(true);
      if (least.d > R + slack) expect(found, `touched from afar: ${m.join(", ")}`).toBe(false);
      if (found) {
        hits++;
        expect(touch.t).toBeGreaterThanOrEqual(0);
        expect(touch.t).toBeLessThanOrEqual(1);
        expect(touch.u).toBeGreaterThanOrEqual(0);
        expect(touch.u).toBeLessThanOrEqual(1);
      } else misses++;
    }
    expect(hits).toBeGreaterThan(2000);
    expect(misses).toBeGreaterThan(3000);
  });

  it("a line sliding along itself close by is followed to the end of the move", () => {
    // Slow to come nearer, fast along: a search without a least step gave up here before the touch.
    expect(sweepTouch(1.2589, 2.9806, 0.951, -0.7533, 1.02, 5.875, 0.761, -1.0758, 1.5826, 2.5578, 1.1905, 2.6528, R)).toBe(true);
    expect(touch.t).toBeGreaterThan(0.39);
    expect(touch.t).toBeLessThan(0.42);
  });

  it("a line much faster than the circle is wide goes over it, never past it", () => {
    for (let deg = 0; deg < 360; deg += 7) {
      for (const jump of [0.5, 1, 3, 10]) {
        const c = Math.cos((deg * Math.PI) / 180);
        const s = Math.sin((deg * Math.PI) / 180);
        // Across its own direction, over a circle standing in the middle of the way.
        const m: Motion = [-2 * c + (s * jump) / 2, -2 * s - (c * jump) / 2, 2 * c + (s * jump) / 2, 2 * s - (c * jump) / 2, -2 * c - (s * jump) / 2, -2 * s + (c * jump) / 2, 2 * c - (s * jump) / 2, 2 * s + (c * jump) / 2, 0, 0, 0, 0];
        expect(sweepTouch(...m, R), `${deg}° ${jump} m`).toBe(true);
        expect(touch.u).toBeCloseTo(0.5, 6);
        // First touch, not the middle: the line has R left to go.
        if (jump > 2 * R) expect(touch.t).toBeCloseTo((jump / 2 - R) / jump, 2);
      }
    }
  });

  it("a player who runs along with the line at its own speed is not touched", () => {
    expect(sweepTouch(0, 0, 4, 0, 0, 1, 4, 1, 2, R + 0.01, 2, R + 1.01, R)).toBe(false);
    expect(sweepTouch(0, 0, 4, 0, 0, 1, 4, 1, 2, R + 0.01, 2, R + 0.9, R)).toBe(true);
  });

  it("a circle on the line already is touched at once", () => {
    expect(sweepTouch(0, 0, 4, 0, 0, 0.1, 4, 0.1, 1, 0.1, 1, 0.1, R)).toBe(true);
    expect(touch.t).toBe(0);
  });
});
