import { describe, expect, it } from "vitest";
import { cordPoints } from "../../../../docs/art/new-zombies/src/z/rope-kit";
import { ropeAnchor } from "./city/chainedArt";
import { anchorAt } from "./chainedAnchors";
import { BEND, DraggedLine, LINE_LINKS, bendAt, bendLine, hangLine, newLinePoints, type LinePoints } from "./chainedLine";

const N = LINE_LINKS;
const len = (p: LinePoints): number => {
  let s = 0;
  for (let i = 1; i <= N; i++) s += Math.hypot(p.x[i]! - p.x[i - 1]!, p.y[i]! - p.y[i - 1]!);
  return s;
};

describe("Story 15.8: the line's shape", () => {
  it("with nothing to spare it is straight and in the air; with more it is that long and lies on the street", () => {
    const p = newLinePoints();
    hangLine(p, 0, 0, 0.9, 3, 2, 0.9, 0, 1);
    expect(len(p)).toBeCloseTo(Math.hypot(3, 2), 3);
    expect(Math.min(...p.h)).toBeGreaterThan(0.6);
    for (const spare of [0.3, 1, 2]) {
      hangLine(p, 0, 0, 0.9, 1.6, 0, 0.9, spare, 1);
      expect(Math.abs(len(p) - 1.6 - spare)).toBeLessThan(0.12);
      expect(p.h[N / 2]).toBeLessThan(0.05);
      expect([p.x[0], p.y[0], p.x[N]!.toFixed(3), Math.abs(p.y[N]!).toFixed(3)]).toEqual([0, 0, "1.600", "0.000"]);
    }
  });
  it("tight it lies where the picked page draws it", () => {
    const p = newLinePoints();
    hangLine(p, 0, 0, 0.9, 3.8, 0, 0.9, 0, 1);
    for (const [x, y, h] of cordPoints(0, 0, 3.8, 0, 0, 0.9, 0.9)) {
      expect(Math.abs(y)).toBeLessThan(0.02);
      const i = Math.round((x / 3.8) * N);
      expect(Math.abs(p.h[i]! - h)).toBeLessThan(0.08);
    }
  });
  it("a hit bends it most where it caught, never at the hands, and it is over in a second", () => {
    for (const u of [0, 0.2, 0.5, 1]) {
      const p = newLinePoints();
      hangLine(p, 0, 0, 0.9, 4, 0, 0.9, 0, 1);
      bendLine(p, u, 0, 1, 0.2);
      expect([p.y[0], Math.abs(p.y[N]!) < 1e-6]).toEqual([0, true]);
      const top = p.y.indexOf(Math.max(...p.y));
      if (u > 0 && u < 1) expect(Math.abs(top / N - u)).toBeLessThan(0.06);
      expect(Math.max(...p.y)).toBeLessThanOrEqual(0.2001);
    }
    expect([bendAt(-0.1), bendAt(0), bendAt(BEND.endS)]).toEqual([0, 0, 0]);
    expect(bendAt(BEND.holdS)).toBeCloseTo(BEND.m, 5);
  });
  it("torn off, it keeps its length behind the runner, from either end", () => {
    for (const flip of [false, true]) {
      const p = newLinePoints();
      hangLine(p, 0, 0, 0.9, 3, 0, 0.9, 1, 1);
      const whole = len(p);
      const d = new DraggedLine();
      d.tear(p, 0.93, flip);
      let x = flip ? 3 : 0;
      for (let i = 0; i < 200; i++) {
        x += flip ? 0.1 : -0.1;
        d.follow(x, 0, 0.9, p);
      }
      expect(p.x[0]).toBeCloseTo(x, 4);
      expect(Math.abs(len(p) - whole * 0.93)).toBeLessThan(0.05);
      expect(Math.abs(p.x[N]! - x)).toBeGreaterThan(whole * 0.93 - 0.1);
      expect(p.h[N]).toBe(0);
    }
  });
  it("is tied where the drawing has the hand: in every pose, going round without a jump", () => {
    for (let v = 0; v < 6; v++)
      for (const pose of ["walk", "berserk", "rage", "dead"] as const)
        for (const k of [0, 0.5]) {
          const [left, fwd, h] = ropeAnchor(v >> 1, (v & 1) as 0 | 1, pose, k);
          const a = anchorAt(v, pose, k);
          expect(Math.hypot(a.fwd - fwd, a.side + left) + Math.abs(a.h - h), `${v} ${pose} ${k}`).toBeLessThan(0.02);
          if (pose !== "walk" && pose !== "berserk") continue;
          const { fwd: f0, side: s0 } = { ...anchorAt(v, pose, 0.9999) };
          const b = anchorAt(v, pose, 0);
          expect(Math.hypot(b.fwd - f0, b.side - s0)).toBeLessThan(0.01);
        }
  });
});
