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
        // nearer than 2 m only while a join waits for its hold time in a corner without room for the views apart (AC 4)
        expect(w.tightS).toBeLessThanOrEqual(tv.joinHoldS);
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

type Spot = readonly [number, number];
const all = Uint8Array.of(1, 1, 1, 1);
/** How far the worst placed survivor stands inside the view that shows them best (below 0: out of sight). */
const seenM = (l: ScreenLayout, x: ArrayLike<number>, y: ArrayLike<number>, n: number): number => {
  let worst = Infinity;
  for (let s = 0; s < n; s++) {
    let best = -Infinity;
    for (let k = 0; k < l.count; k++) best = Math.max(best, insideM(l.views[k] as LayoutView, x[s] as number, y[s] as number));
    worst = Math.min(worst, best);
  }
  return worst;
};
const random = (seed: number) => (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
const onMap = (v: number, m: number): number => Math.min(m - 0.35, Math.max(0.35, v));

describe("nobody is ever out of sight", () => {
  const spots: Record<string, Spot[]> = {
    "four, three of them by the left border": [[1.63, 0.35], [0.35, 15.54], [8.7, 20.86], [2.66, 9.13]],
    "three, two of them in the lower left corner": [[7.26, 11.29], [0.35, 19.4], [0.35, 31.65]],
  };
  for (const [name, at] of Object.entries(spots)) {
    it(`${name}: a spot whose first grouping has room for nobody's margin`, () => {
      const l = make();
      const x = Float64Array.from(at.map((p) => p[0]));
      const y = Float64Array.from(at.map((p) => p[1]));
      for (let t = 0; t < 3; t += 1 / 60) {
        l.update(1 / 60, x, y, all.subarray(0, at.length), ASPECT, MAP_W, MAP_H, "diagonal");
        expect(seenM(l, x, y, at.length)).toBeGreaterThanOrEqual(tv.edgeM - EPS);
      }
      expect(l.changes).toBeLessThanOrEqual(1);
    });
  }

  it("60,000 random places, half of them crowded towards one side", () => {
    const r = random(77);
    const l = make();
    const x = new Float64Array(4);
    const y = new Float64Array(4);
    let worst = Infinity;
    for (let k = 0; k < 60_000; k++) {
      const n = 2 + (k % 3);
      for (let s = 0; s < n; s++) {
        x[s] = onMap(r() * (k % 2 ? 22 : 52) - (k % 2 ? 0 : 2), MAP_W);
        y[s] = onMap(r() * 36 - 2, MAP_H);
      }
      l.reset();
      l.update(1 / 60, x, y, all.subarray(0, n), ASPECT, MAP_W, MAP_H, "diagonal");
      worst = Math.min(worst, seenM(l, x, y, n));
    }
    expect(worst).toBeGreaterThanOrEqual(-1e-3);
  });

  // Seeds from `from` on for three and four survivors, the rest for two; `joins`: walks that lost someone for one frame as views joined.
  const RUNS = {
    diagonal: { from: 1000, joins: [1004, 1256, 1397, 1578] },
    straight: { from: 5_000_300, joins: [5_000_319, 5_000_419, 5_000_451, 5_000_627] },
  } as const;
  /** 30 s of walking from place to place, turning at will. */
  const wander = (seed: number, n: number, style: SplitStyle): { l: ScreenLayout; worst: number; near: number } => {
    const r = random(seed);
    const l = make();
    const x = new Float64Array(4);
    const y = new Float64Array(4);
    const gx = new Float64Array(4);
    const gy = new Float64Array(4);
    r();
    r(); // small seeds start alike
    for (let s = 0; s < 4; s++) {
      x[s] = gx[s] = onMap(r() * MAP_W, MAP_W);
      y[s] = gy[s] = onMap(r() * MAP_H, MAP_H);
    }
    let worst = Infinity;
    let near = 0;
    for (let i = 0; i < 1800; i++) {
      for (let s = 0; s < n; s++) {
        const dx = (gx[s] as number) - (x[s] as number);
        const dy = (gy[s] as number) - (y[s] as number);
        const d = Math.hypot(dx, dy);
        if (d < 0.3 || r() < 0.002) {
          const far = r() < 0.5;
          gx[s] = far ? r() * MAP_W : (x[s] as number) + r() * 6 - 3;
          gy[s] = far ? r() * MAP_H : (y[s] as number) + r() * 6 - 3;
        } else {
          x[s] = onMap((x[s] as number) + (dx / d) * (5 / 60), MAP_W);
          y[s] = onMap((y[s] as number) + (dy / d) * (5 / 60), MAP_H);
        }
      }
      l.update(1 / 60, x, y, all.subarray(0, n), ASPECT, MAP_W, MAP_H, style);
      const seen = seenM(l, x, y, n);
      worst = Math.min(worst, seen);
      if (seen < 1.99) near++;
    }
    return { l, worst, near };
  };
  for (const style of ["diagonal", "straight"] as const) {
    it(`${style}: as views join (the frame in which they become one)`, () => {
      for (const seed of RUNS[style].joins) expect(wander(seed, 3 + (seed % 2), style).worst, `seed ${seed}`).toBeGreaterThanOrEqual(-1e-3);
    });

    it(`${style}: 360,000 frames of walking from place to place`, () => {
      let near = 0;
      let changes = 0;
      let cuts = 0;
      for (let run = 0; run < 200; run++) {
        const seed = RUNS[style].from + run;
        const w = wander(seed, run < 150 ? 3 + (seed % 2) : 2, style);
        expect(w.worst, `seed ${seed}`).toBeGreaterThanOrEqual(-1e-3);
        near += w.near;
        changes += w.l.changes;
        cuts += w.l.cuts;
      }
      expect(changes).toBeGreaterThan(500);
      expect(cuts).toBeLessThan(changes / (style === "straight" ? 25 : 100)); // slides are seldom cut short for it
      expect(near / 360_000).toBeLessThan(0.03); // nearer than 2 m to an edge, slides included
    });
  }
});

describe("to and fro at a limit, three and four survivors", () => {
  /** Slot 0 goes `amp` m to and fro round `c` at `speed` for `s` seconds; the changes from the first picture on. */
  const oscillate = (others: readonly Spot[], c: Spot, angle: number, amp: number, speed: number, s: number): { changes: number; seen: number } => {
    const n = others.length + 1;
    const l = make();
    const x = Float64Array.from([0, ...others.map((p) => p[0])]);
    const y = Float64Array.from([0, ...others.map((p) => p[1])]);
    let first = 0;
    let seen = Infinity;
    for (let i = 0; i < s * 60; i++) {
      const o = Math.abs((((i + 1) * speed) / 60) % (4 * amp) - 2 * amp) - amp;
      x[0] = onMap(c[0] + o * Math.cos(angle), MAP_W);
      y[0] = onMap(c[1] + o * Math.sin(angle), MAP_H);
      l.update(1 / 60, x, y, all.subarray(0, n), ASPECT, MAP_W, MAP_H, "diagonal");
      if (i === 0) first = l.changes;
      seen = Math.min(seen, seenM(l, x, y, n));
    }
    return { changes: l.changes - first, seen };
  };

  it("three, where the shares begin to give way: the picture stays", () => {
    for (const speed of [0.5, 1, 2, 3, 5]) expect(oscillate([[38.9888, 29.9765], [40.687, 10.5343]], [43.6, 18.81], 0.9983, 0.4, speed, 15).changes).toBeLessThanOrEqual(1);
  });

  it("four without room for the views apart: at most one change a second", () => {
    for (const speed of [1, 3, 5]) expect(oscillate([[40.23, 14.061], [39.651, 24.643], [35.037, 1.925]], [35.75, 4.22], 2.4267, 0.4, speed, 15).changes).toBeLessThanOrEqual(14);
  });

  it("250 places where the grouping changes, up to 0.5 m each way in a random direction: at most one change a second", () => {
    const r = random(4242);
    const x = new Float64Array(4);
    const y = new Float64Array(4);
    let tried = 0;
    let changed = 0;
    for (let k = 0; tried < 250; k++) {
      const n = 3 + (k % 2);
      const crowd = k % 3 > 0;
      const x0 = crowd ? r() * 26 : 0;
      const y0 = crowd ? r() * 10 : 0;
      for (let s = 0; s < n; s++) {
        x[s] = onMap(x0 + r() * (crowd ? 22 : MAP_W), MAP_W);
        y[s] = onMap(y0 + r() * (crowd ? 22 : MAP_H), MAP_H);
      }
      const angle = r() * 2 * Math.PI;
      // walk slot 0 along the direction to where the grouping changes
      const l = make();
      l.update(1 / 60, x, y, all.subarray(0, n), ASPECT, MAP_W, MAP_H, "diagonal");
      const from = l.changes;
      for (let i = 0; i < 240 && l.changes === from; i++) {
        x[0] = onMap((x[0] as number) + Math.cos(angle) / 12, MAP_W);
        y[0] = onMap((y[0] as number) + Math.sin(angle) / 12, MAP_H);
        l.update(1 / 60, x, y, all.subarray(0, n), ASPECT, MAP_W, MAP_H, "diagonal");
      }
      if (l.changes === from) continue;
      tried++;
      const others = Array.from({ length: n - 1 }, (_, i): Spot => [x[i + 1] as number, y[i + 1] as number]);
      const w = oscillate(others, [x[0] as number, y[0] as number], angle, 0.1 + r() * 0.4, 1 + r() * 4, 9);
      expect(w.changes, JSON.stringify({ others, at: [x[0], y[0]], angle })).toBeLessThanOrEqual(8);
      expect(w.seen).toBeGreaterThanOrEqual(-1e-3);
      if (w.changes > 0) changed++;
    }
    expect(changed).toBeGreaterThan(0);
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

  it("widens the picture step by step when a third comes far away", () => {
    const l = make();
    const px = Float64Array.of(8, 10, 44, 0);
    const py = Float64Array.of(8, 9, 28, 0);
    for (let t = 0; t < 2; t += 0.02) l.update(0.02, px, py, [1, 1, 0, 0], ASPECT, MAP_W, MAP_H, "diagonal");
    expect(l.widthM).toBeCloseTo(tv.viewMinM);
    let last = l.widthM;
    for (let t = 0; t < 2; t += 0.02) {
      l.update(0.02, px, py, [1, 1, 1, 0], ASPECT, MAP_W, MAP_H, "diagonal");
      expect(l.widthM - last).toBeLessThan(2.5);
      expect(seenM(l, px, py, 3)).toBeGreaterThanOrEqual(-1e-3);
      last = l.widthM;
    }
    expect(last).toBeCloseTo(tv.viewMaxM, 1);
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
