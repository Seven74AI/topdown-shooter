import { loadBalance } from "@topdown/shared";
import { describe, expect, it } from "vitest";
import { ScreenLayout, type LayoutView, type SplitStyle } from "./screenLayout";
import { ASPECT, MAP_H, MAP_W, insideM, sweep, type Path, type Worst } from "./sweepKit";

/**
 * Story 16.4 (AC 1–5, 7, 10): the TV's views while the survivors walk in 0.01 m steps with the state kept. Limits are stated
 * per test: at rest every survivor is 2 m inside their view and no view is under a fifth of the screen; during a slide
 * a view may be smaller (it opens from its line), but everyone is always in some view.
 */
const tv = loadBalance().controls.tv;
const make = (): ScreenLayout => new ScreenLayout(tv);
const EPS = 0.01;

/** The rules that hold on every walk. */
function holdsRules(w: Worst, lengthM: number): void {
  expect(w.steps).toBeGreaterThan(lengthM * 10); // something was walked
  expect(w.marginAtRestM).toBeGreaterThanOrEqual(tv.edgeM - EPS);
  expect(w.shareAtRest).toBeGreaterThanOrEqual(tv.leastShare - EPS);
  expect(w.seenM).toBeGreaterThanOrEqual(-EPS);
  expect(w.outsideM).toBeLessThan(1e-5);
  expect(w.minW).toBeGreaterThanOrEqual(tv.viewMinM - 1e-6);
  expect(w.maxW).toBeLessThanOrEqual(tv.viewMaxM + 1e-6);
}

const circle = (n: number): Path => (d, s, o) => {
  o.x = 24 + 21 * Math.cos((2 * Math.PI * s) / n + d / 14);
  o.y = 16 + 14 * Math.sin((2 * Math.PI * s) / n + d / 14);
};
/** There and back between two x, `len` m each way. */
const pace = (d: number, len: number): number => Math.abs((((d % (2 * len)) + 2 * len) % (2 * len)) - len);

interface Walk {
  slots: number;
  lengthM: number;
  path: Path;
  /** The numbers of views it must show. */
  views: number[];
  /** At most this many changes of the grouping. */
  changes: number;
  /** No line moves more than this in one 0.01 m step (m on a 36 m screen). */
  lineM: number;
}
const WALKS: Record<string, Walk> = {
  "two circle": { slots: 2, lengthM: 100, path: circle(2), views: [2], changes: 0, lineM: 0.1 },
  "three circle": { slots: 3, lengthM: 100, path: circle(3), views: [3], changes: 0, lineM: 0.1 },
  "four circle": { slots: 4, lengthM: 100, path: circle(4), views: [4], changes: 0, lineM: 0.1 },
  "two cross close by": { slots: 2, lengthM: 80, path: (d, s, o) => ((o.x = s ? 44 - pace(d, 40) : 4 + pace(d, 40)), (o.y = s ? 18 : 14)), views: [1, 2], changes: 6, lineM: 0.5 },
  "two meet and part": { slots: 2, lengthM: 120, path: (d, s, o) => ((o.x = 24 + (s ? 1 : -1) * pace(d, 20)), (o.y = 16)), views: [1, 2], changes: 6, lineM: 0.5 },
  "four meet and part": { slots: 4, lengthM: 120, path: (d, s, o) => ((o.x = 24 + (s % 2 ? 1 : -1) * pace(d, 20)), (o.y = 16 + (s < 2 ? 1 : -1) * 0.6 * pace(d, 20))), views: [1, 2, 4], changes: 14, lineM: 0.5 },
  "two pairs swap sides": { slots: 4, lengthM: 80, path: (d, s, o) => ((o.x = s < 2 ? 4 + pace(d, 40) : 44 - pace(d, 40)), (o.y = 8 + 16 * (s < 2 ? pace(d, 40) / 40 : 1 - pace(d, 40) / 40) + (s % 2) * 2)), views: [2], changes: 10, lineM: 0.6 },
  "four in a line along the map": { slots: 4, lengthM: 40, path: (d, s, o) => ((o.x = 3 + s * 14), (o.y = 6 + pace(d, 20))), views: [4], changes: 0, lineM: 0.1 },
  "four in a line across the map": { slots: 4, lengthM: 40, path: (d, s, o) => ((o.x = 6 + pace(d, 30)), (o.y = 1 + s * 10)), views: [4], changes: 0, lineM: 0.1 },
  "all to one corner": { slots: 4, lengthM: 70, path: (d, s, o) => ((o.x = 0.5 + (s % 2) * Math.max(1, 40 - d)), (o.y = 0.5 + (s >> 1) * Math.max(1, 28 - d))), views: [1, 4], changes: 8, lineM: 0.6 },
};

describe("the diagonal split on a walk", () => {
  for (const [name, q] of Object.entries(WALKS)) {
    it(name, () => {
      const w = sweep(make(), q.slots, q.lengthM, q.path);
      holdsRules(w, q.lengthM);
      for (const n of q.views) expect([...w.views]).toContain(n);
      expect(w.changes).toBeLessThanOrEqual(q.changes);
      expect(w.lineJumpM).toBeLessThanOrEqual(q.lineM);
      expect(w.cuts).toBe(0);
    });
  }

  for (const slots of [2, 3, 4]) {
    it(`${slots} wander over the whole map: someone is never out of sight, the picture never flickers`, () => {
      let seed = 11 * slots;
      const r = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
      let changes = 0;
      for (let k = 0; k < 6; k++) {
        const p = Array.from({ length: 4 }, () => [r() * 6, r() * 6, r() * 0.5 + 0.5, r() * 0.5 + 0.5] as const);
        const w = sweep(make(), slots, 100, (d, s, o) => {
          const q = p[s] as readonly [number, number, number, number];
          o.x = 24 + 24 * Math.sin(q[0] + (d / 24) * q[2]);
          o.y = 16 + 16 * Math.sin(q[1] + (d / 16) * q[3]);
        });
        expect(w.seenM).toBeGreaterThanOrEqual(-EPS);
        expect(w.outsideM).toBeLessThan(1e-5);
        expect(w.shareAtRest).toBeGreaterThanOrEqual(tv.leastShare - EPS);
        expect(w.marginAtRestM).toBeGreaterThanOrEqual(tv.edgeM - EPS);
        expect(w.changes).toBeLessThanOrEqual(20);
        changes += w.changes;
      }
      expect(changes).toBeGreaterThan(0);
    });
  }
});

/** A layout with two survivors `apart` m from each other on a level line in the middle of the map; stood there for `s` seconds. */
function stand(l: ScreenLayout, apart: number, s: number, style: SplitStyle = "diagonal"): number {
  const x = Float64Array.of(24 - apart / 2, 24 + apart / 2, 0, 0);
  const y = Float64Array.of(16, 16, 0, 0);
  const here = Uint8Array.of(1, 1, 0, 0);
  for (let t = 0; t < s; t += 0.02) l.update(0.02, x, y, here, ASPECT, MAP_W, MAP_H, style);
  return l.count;
}

describe("splitting and joining", () => {
  /** They part when their box and the room round it no longer fit the widest view. */
  const limit = tv.viewMaxM - 2 * tv.fitEdgeM;

  it("shows one view 24 m wide when close, growing smoothly to 36 m", () => {
    const l = make();
    stand(l, 2, 1);
    expect(l.widthM).toBeCloseTo(tv.viewMinM);
    let last = l.widthM;
    for (let apart = 2; apart <= limit; apart += 0.01) {
      stand(l, apart, 0.02);
      expect(l.count).toBe(1);
      expect(Math.abs(l.widthM - last)).toBeLessThan(0.05);
      last = l.widthM;
    }
    expect(last).toBeGreaterThan(tv.viewMaxM - 0.1);
  });

  for (const style of ["diagonal", "straight"] as const) {
    it(`${style}: splits past the limit, not at it, and joins again only at 80 % of it`, () => {
      const l = make();
      expect(stand(l, limit - 1e-6, 3, style)).toBe(1);
      const from = l.changes;
      expect(stand(l, limit + 0.01, 3, style)).toBe(2);
      expect(stand(l, limit - 0.1, 3, style)).toBe(2);
      // where a view of two halves the screen, joining asks for the whole group in one view with 1 / joinAt the room
      expect(stand(l, limit * tv.joinAt + 0.1, 3, style)).toBe(2);
      expect(stand(l, limit * tv.joinAt - 0.1, 4, style)).toBe(1);
      expect(l.changes - from).toBe(2);
    });

    it(`${style}: walking 0.1 m to and fro at either limit changes the picture once at most`, () => {
      for (const at of [limit, limit * tv.joinAt]) {
        for (const start of [2, 34]) {
          const l = make();
          stand(l, start, 3, style);
          const from = l.changes;
          for (let k = 0; k < 400; k++) stand(l, at + (k % 2 ? 0.1 : -0.1), 0.04, style);
          expect(l.changes - from).toBeLessThanOrEqual(1);
        }
      }
    });
  }

  it("cuts the line across the real direction between them, each on their own side", () => {
    for (let deg = 0; deg < 360; deg += 15) {
      const a = (deg * Math.PI) / 180;
      const l = make();
      // far enough apart in every direction that they never share a view
      const x = Float64Array.of(24 - 15 * Math.cos(a), 24 + 15 * Math.cos(a), 0, 0);
      const y = Float64Array.of(16 - 15 * Math.sin(a), 16 + 15 * Math.sin(a), 0, 0);
      if (Math.abs(Math.sin(a)) * 30 < 16 && Math.abs(Math.cos(a)) * 30 < 31) continue;
      l.update(0.02, x, y, Uint8Array.of(1, 1, 0, 0), ASPECT, MAP_W, MAP_H, "diagonal");
      expect(l.count).toBe(2);
      const [p, q] = l.views.slice(0, 2).sort((m, n) => m.mask - n.mask) as [LayoutView, LayoutView];
      const dx = q.poly.cx - p.poly.cx;
      const dy = q.poly.cy - p.poly.cy;
      expect(dx * Math.cos(a) + dy * Math.sin(a)).toBeGreaterThan(0);
      let square = 0;
      for (let k = 0; k < p.poly.n; k++) {
        if ((p.poly.e[k] as number) < 0) continue;
        const j = (k + 1) % p.poly.n;
        const ex = (p.poly.x[j] as number) - (p.poly.x[k] as number);
        const ey = (p.poly.y[j] as number) - (p.poly.y[k] as number);
        expect(Math.abs(ex * Math.cos(a) + ey * Math.sin(a)) / Math.hypot(ex, ey)).toBeLessThan(1e-6);
        square++;
      }
      expect(square).toBe(1);
    }
  });

  it("shows the fewest views, then the tightest groups", () => {
    const l = make();
    // two pairs far apart
    l.update(0.02, Float64Array.of(3, 45, 5, 43), Float64Array.of(16, 16, 18, 14), new Uint8Array(4).fill(1), ASPECT, MAP_W, MAP_H, "diagonal");
    expect(l.views.slice(0, l.count).map((v) => v.mask).sort((a, b) => a - b)).toEqual([0b0101, 0b1010]);
  });
});

describe("who comes and goes", () => {
  const x = Float64Array.of(3, 45, 5, 44);
  const y = Float64Array.of(4, 28, 28, 4);
  const run = (l: ScreenLayout, here: number[], s: number): void => {
    for (let t = 0; t < s; t += 0.02) {
      l.update(0.02, x, y, here, ASPECT, MAP_W, MAP_H, "diagonal");
      let area = 0;
      for (let k = 0; k < l.count; k++) area += (l.views[k] as LayoutView).poly.area;
      if (l.count > 0) expect(area).toBeCloseTo(l.widthM * l.heightM, 3); // the screen is always full
      for (let i = 0; i < 4; i++) if (here[i]) expect(l.views.slice(0, l.count).some((v) => insideM(v, x[i] as number, y[i] as number) >= -EPS)).toBe(true);
    }
  };

  it("closes the view of one who is out and opens one for who returns", () => {
    const l = make();
    run(l, [1, 1, 1, 1], 1);
    expect(l.count).toBe(4);
    run(l, [1, 1, 0, 1], 3);
    expect(l.count).toBe(3);
    expect(l.views.slice(0, 3).every((v) => (v.mask & 0b0100) === 0 && v.mask !== 0)).toBe(true);
    run(l, [1, 1, 1, 1], 3);
    expect(l.count).toBe(4);
    run(l, [0, 0, 0, 0], 0.1);
    expect(l.count).toBe(0);
    run(l, [0, 1, 0, 0], 0.1);
    expect(l.count).toBe(1);
  });
});

describe("the straight layout", () => {
  for (const slots of [2, 3, 4]) {
    it(`${slots}: halves and quarters at rest, everyone inside and always in sight`, () => {
      let seed = 7 * slots;
      const r = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let k = 0; k < 6; k++) {
        const p = Array.from({ length: 4 }, () => [r() * 6, r() * 6, r() * 0.5 + 0.5, r() * 0.5 + 0.5] as const);
        const l = make();
        const w = sweep(
          l,
          slots,
          100,
          (d, s, o) => {
            const q = p[s] as readonly [number, number, number, number];
            o.x = 24 + 24 * Math.sin(q[0] + (d / 24) * q[2]);
            o.y = 16 + 16 * Math.sin(q[1] + (d / 16) * q[3]);
          },
          "straight",
        );
        expect(w.seenM).toBeGreaterThanOrEqual(-EPS);
        expect(w.marginAtRestM).toBeGreaterThanOrEqual(tv.edgeM - EPS);
        expect(w.shareAtRest).toBeGreaterThanOrEqual(0.25 - EPS);
        expect(w.outsideM).toBeLessThan(1e-5);
        // stand still until it rests: every line is level or upright
        const x = Float64Array.of(4, 44, 5, 40);
        const y = Float64Array.of(4, 28, 28, 4);
        for (let t = 0; t < 4; t += 0.02) l.update(0.02, x, y, new Uint8Array(4).fill(1, 0, slots), ASPECT, MAP_W, MAP_H, "straight");
        expect(l.count).toBe(slots);
        for (const v of l.views.slice(0, l.count)) {
          const box = (v.poly.maxX - v.poly.minX) * (v.poly.maxY - v.poly.minY);
          expect(v.poly.area / box).toBeGreaterThan(0.999);
        }
      }
    });
  }
});

it("hands out the same view objects all along", () => {
  const l = make();
  const before = new Set(l.views);
  sweep(l, 4, 20, WALKS["four meet and part"]?.path as Path);
  expect(new Set(l.views)).toEqual(before);
  expect([...l.views].every((v) => before.has(v))).toBe(true);
});
