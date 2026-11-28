import { describe, expect, it } from "vitest";
import { loadBalance } from "../config/balance";
import { molotovConeAt } from "../economy/consumables";
import { clipConeOutline, coneOutline, sdConeFull } from "./molotovCone";

/** Story 9.18: the teardrop's outline (the aim marker, the client's simple look). */
const cone = molotovConeAt(loadBalance(), 2)!;
const area = (p: Float64Array, n: number): number => {
  let a = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    a += (p[2 * i] as number) * (p[2 * j + 1] as number) - (p[2 * j] as number) * (p[2 * i + 1] as number);
  }
  return a / 2;
};

describe("Story 9.18: the cone's outline", () => {
  it("every point is on the edge; counter-clockwise; its area is the card's 16.4 m² (the polygon a hair under)", () => {
    for (const n of [16, 64, 200]) {
      const o = new Float64Array(2 * n);
      coneOutline(cone, n, o);
      for (let i = 0; i < n; i++) expect(Math.abs(sdConeFull(cone, o[2 * i] as number, o[2 * i + 1] as number))).toBeLessThan(1e-9);
      const a = area(o, n);
      expect(a).toBeGreaterThan(0);
      expect(a).toBeLessThan(16.37);
      if (n >= 64) expect(a).toBeGreaterThan(16.2);
    }
  });

  it("scaled by k and cut at the clip: nothing past it, the cut closes the shape; nothing left behind the back", () => {
    const o = new Float64Array(128);
    coneOutline(cone, 64, o);
    const out = new Float64Array(132);
    for (const [k, clip] of [
      [1, 4.5],
      [1, 3],
      [2 / 4.5, 1],
      [1, 0],
      [1, -0.79],
    ] as const) {
      const m = clipConeOutline(o, 64, k, clip, out);
      expect(m).toBeGreaterThan(2);
      for (let i = 0; i < m; i++) expect(out[2 * i] as number).toBeLessThanOrEqual(clip + 1e-12);
      expect(area(out, m)).toBeGreaterThan(0);
    }
    expect(clipConeOutline(o, 64, 1, -0.81, out)).toBe(0);
    expect(area(out, clipConeOutline(o, 64, 2 / 4.5, 4.5, out))).toBeCloseTo(area(o, 64) * (2 / 4.5) ** 2, 9);
  });
});
