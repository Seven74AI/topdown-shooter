import { loadBalance } from "@topdown/shared";
import { describe, expect, it, vi } from "vitest";
import { EdgeMarks, EdgePlacer, MARK_MAX, markShare } from "./edgeMarks";
import { ViewLookers, WHOLE_SCREEN, Lookers } from "./lookers";
import { ScreenLayout } from "./screenLayout";
import { SplitMap } from "./splitMap";

const W = 1280;
const H = 720;
const tv = loadBalance().controls.tv;

function at(places: readonly (readonly [number, number])[], style: "diagonal" | "straight" = "diagonal"): SplitMap {
  const m = new SplitMap(new ScreenLayout(tv));
  places.forEach(([x, y], i) => {
    m.x[i] = x;
    m.y[i] = y;
    m.here[i] = 1;
  });
  for (let k = 0; k < 200; k++) m.layout.update(0.05, m.x, m.y, m.here, W / H, 48, 32, style);
  m.on = m.layout.count > 1;
  m.screenW = W;
  m.screenH = H;
  m.ppm = W / m.layout.widthM;
  return m;
}
const FOUR = [[4, 5], [44, 5], [5, 28], [43, 27]] as const;
const HALF = 17;

describe("Story 16.5: the marks at the edges of the TV's views", () => {
  it.each(["diagonal", "straight"] as const)("%s: nine marks in each of four views stand inside their view, off the HUD, and never on each other", (style) => {
    const m = at(FOUR, style);
    expect(m.layout.count).toBe(4);
    const p = new EdgePlacer();
    const out = { x: 0, y: 0, angle: 0 };
    let placed = 0;
    for (let turn = 0; turn < 40; turn++) {
      p.begin(6);
      p.block(570, 10, 140, 26);
      p.block(1220, 12, 48, 48);
      const seen: { x: number; y: number }[] = [];
      for (let i = 0; i < 4; i++) {
        const v = m.layout.views[i]!;
        for (let k = 0; k < MARK_MAX; k++) {
          const x = 24 + Math.cos(turn * 0.16 + k * 0.02) * (6 + k);
          const y = 16 + Math.sin(turn * 0.16 + k * 0.02) * (4 + k);
          if (!p.place(m, i, x, y, 6, HALF, HALF, out)) {
            expect(v.poly.holds(x - v.x, y - v.y)).toBe(true); // that view shows it: there was room for every other
            continue;
          }
          placed++;
          for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
            expect(v.poly.holds((out.x + sx * HALF - W / 2) / m.ppm, (out.y + sy * HALF - H / 2) / m.ppm)).toBe(true);
          }
          // it points at the place, from where it stands
          const tx = (x - v.x) * m.ppm + W / 2 - out.x;
          const ty = (y - v.y) * m.ppm + H / 2 - out.y;
          expect(Math.cos(out.angle) * tx + Math.sin(out.angle) * ty).toBeCloseTo(Math.hypot(tx, ty), 6);
          for (const o of seen) expect(Math.max(Math.abs(o.x - out.x), Math.abs(o.y - out.y))).toBeGreaterThanOrEqual(2 * HALF + 6 - 1e-6);
          expect(out.x + HALF <= 570 || out.x - HALF >= 710 || out.y - HALF >= 36).toBe(true);
          expect(out.x + HALF <= 1220 || out.y - HALF >= 60).toBe(true);
          seen.push({ x: out.x, y: out.y });
        }
      }
    }
    expect(placed).toBeGreaterThan(800);
  });

  it("a view with no room goes without", () => {
    const m = at(FOUR);
    const p = new EdgePlacer();
    p.begin(0);
    p.block(0, 0, W, H);
    expect(p.place(m, 0, 44, 5, 6, HALF, HALF, { x: 0, y: 0, angle: 0 })).toBe(false);
  });

  it("views that still look at the same place share one mark; far apart each has its own", () => {
    const m = at(FOUR);
    expect([0, 1, 2, 3].map((i) => markShare(m, i, 24, -50, tv.lineFullM))).toEqual([1, 1, 1, 1]);
    const [a, b] = [m.layout.views[0]!, m.layout.views[1]!] as { x: number; y: number }[];
    b!.x = a!.x + tv.lineFullM / 4;
    b!.y = a!.y;
    expect(markShare(m, 0, 24, -50, tv.lineFullM)).toBe(1);
    expect(markShare(m, 1, 24, -50, tv.lineFullM)).toBeCloseTo(0.25, 9);
  });

  it("takes no more than it has room for, and forgets the last one's sign and time", () => {
    const e = new EdgeMarks();
    for (let i = 0; i < MARK_MAX + 3; i++) {
      const k = e.add(i, 0, "a", "b", "c", "d", 0xff0000);
      k.arc = 0.5;
      k.glyph.frame = "sign";
    }
    expect(e.n).toBe(MARK_MAX);
    e.n = 0;
    expect(e.add(1, 2, "a", "b", "c", "d")).toMatchObject({ x: 1, y: 2, alpha: 1, arc: -1, glyph: { frame: "" }, disc: { tint: 0xffffff } });
  });
});

describe("Story 16.5 review: room for the marks", () => {
  const out = { x: 0, y: 0, angle: 0 };
  it("L4: a view that has less room than a mark needs gets none, not one over its lines", () => {
    const m = at([[5, 7], [42, 25]]);
    const v = m.layout.views[0]!;
    const p = new EdgePlacer();
    let placed = 0;
    let refused = 0;
    for (let half = 5; half < 400; half += 5) {
      p.begin(0);
      if (!p.place(m, 0, 47, 31, 10, half, half, out)) {
        refused++;
        continue;
      }
      placed++;
      for (const [cx, cy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
        expect(v.poly.holds((out.x + cx * half - W / 2) / m.ppm, (out.y + cy * half - H / 2) / m.ppm)).toBe(true);
      }
    }
    expect(placed).toBeGreaterThan(5);
    expect(refused).toBeGreaterThan(5);
  });

  it("L2, L5: a full TV's boxes are all kept, without making anything", () => {
    const m = at(FOUR);
    const p = new EdgePlacer();
    p.begin(0);
    const set = vi.spyOn(Float64Array.prototype, "set");
    for (let i = 0; i < 10; i++) p.block(-1000, 0, 1, 1);
    for (let i = 0; i < 44; i++) p.keep(-1000, 0, 1, 1);
    expect(p.place(m, 0, 40, 25, 10, HALF, HALF, out)).toBe(true);
    const first = { ...out };
    expect(p.place(m, 0, 40, 25, 10, HALF, HALF, out)).toBe(true);
    expect(set).not.toHaveBeenCalled();
    set.mockRestore();
    expect(Math.max(Math.abs(out.x - first.x), Math.abs(out.y - first.y))).toBeGreaterThanOrEqual(2 * HALF - 1e-6);
  });
});

describe("Story 16.5: who sees in each view", () => {
  it("apart, each view has its own survivors only; the whole screen has everyone", () => {
    const m = at(FOUR);
    const l = new ViewLookers(tv);
    l.update(m, 0.016);
    const out = new Lookers();
    for (let i = 0; i < 4; i++) {
      const v = m.layout.views[i]!;
      l.forView(m, i, out);
      expect(out.n).toBe(1);
      const slot = Math.log2(v.mask);
      expect([out.x[0], out.y[0], out.k[0]]).toEqual([m.x[slot], m.y[slot], 1]);
    }
    expect(l.forView(m, WHOLE_SCREEN, out).n).toBe(4);
    expect(out.near(4, 6, 2)).toBe(1);
    expect(out.near(24, 16, 2)).toBe(0);
  });

  it("through a split and a join nobody's fog jumps: the share moves by little each frame, down to nothing", () => {
    const m = at([[14, 15], [34, 15]]);
    expect(m.layout.count).toBe(1);
    const l = new ViewLookers(tv);
    const out = new Lookers();
    const shares: number[] = [];
    let was = 1;
    for (let f = 0; f < 900; f++) {
      const d = f < 450 ? Math.min(20, f * 0.08) : Math.max(0, 20 - (f - 450) * 0.08);
      m.x[0] = 14 - d / 2;
      m.x[1] = 34 + d / 2;
      m.layout.update(1 / 60, m.x, m.y, m.here, W / H, 48, 32, "diagonal");
      l.update(m, 1 / 60);
      let share = 1;
      for (let i = 0; i < m.layout.count; i++) {
        const mask = m.layout.views[i]!.mask;
        if (mask === 0 || mask === 3) continue;
        l.forView(m, i, out);
        const other = mask === 1 ? m.x[1]! : m.x[0]!;
        share = Math.min(share, out.near(other, 15, 0.5));
      }
      expect(Math.abs(share - was)).toBeLessThan(0.05);
      was = share;
      shares.push(share);
    }
    expect(Math.min(...shares)).toBe(0);
    expect(was).toBe(1);
  });

  it("someone who leaves fades out over fogFadeS, and the first frame of all has no fade", () => {
    const m = at([[20, 15], [24, 15]]);
    const l = new ViewLookers(tv);
    const out = new Lookers();
    l.update(m, 0.016);
    expect(l.forView(m, 0, out).k[1]).toBe(1);
    m.here[1] = 0;
    l.update(m, tv.fogFadeS / 2);
    expect(l.forView(m, 0, out).k[1]).toBeCloseTo(0.5, 9);
    l.update(m, tv.fogFadeS);
    expect(l.forView(m, 0, out).n).toBe(1);
  });

  it.each(["diagonal", "straight"] as const)("review M1, %s: a view whose only survivor leaves slides shut with their fog fading, for them and for a neighbour they shared it with", (style) => {
    // apart, and right after a split (both views still look at almost the same place)
    for (const places of [[[5, 7], [42, 25]], [[14, 15], [34, 15]]] as const) {
      const m = at(places, style);
      const l = new ViewLookers(tv);
      const out = new Lookers();
      const step = (): void => {
        m.layout.update(1 / 60, m.x, m.y, m.here, W / H, 48, 32, style);
        l.update(m, 1 / 60);
      };
      step();
      for (let f = 0; f < 600 && m.layout.count < 2; f++) {
        m.x[0] = m.x[0]! - 0.05;
        m.x[1] = m.x[1]! + 0.05;
        step();
      }
      for (let f = 0; f < 3; f++) step();
      expect(m.layout.count).toBe(2);
      const v = m.layout.views.find((w) => w.mask === 2)!;
      const seen = (x: number, y: number): number => {
        const i = m.layout.views.indexOf(v);
        return i < m.layout.count ? l.forView(m, i, out).near(x, y, 0.5) : -1;
      };
      const was = [seen(m.x[1]!, m.y[1]!), seen(m.x[0]!, m.y[0]!)];
      expect(was[0]).toBe(1);
      m.here[1] = 0;
      let frames = 0;
      for (let f = 0; f < 120; f++) {
        step();
        const now = [seen(m.x[1]!, m.y[1]!), seen(m.x[0]!, m.y[0]!)];
        if (now[0]! < 0) break; // shut
        if (v.mask === 0) frames++;
        for (const s of [0, 1]) expect(Math.abs(now[s]! - was[s]!)).toBeLessThan(0.05);
        was.splice(0, 2, ...now);
      }
      expect(frames).toBeGreaterThan(5);
    }
  });

  it("re-review N1: someone who left long ago has no say in a view that was used again since", () => {
    const view = (mask: number, x: number): { mask: number; x: number; y: number } => ({ mask, x, y: 0 });
    const [a, b] = [view(1, 10), view(2, 10)];
    const m = { here: [1, 1, 0, 0], x: [10, 10, 40, 0], y: [0, 0, 0, 0], layout: { count: 2, views: [a, b] } };
    const map = m as unknown as SplitMap;
    const l = new ViewLookers(tv);
    const out = new Lookers();
    const wait = (s: number): void => {
      for (let t = 0; t < s; t += 1 / 60) l.update(map, 1 / 60);
    };
    wait(1);
    m.here[1] = 0; // out, beside slot 0
    b.mask = 0;
    wait(2);
    m.here[2] = 1; // their view opens again for somebody far away
    Object.assign(b, view(4, 40));
    wait(2);
    expect([l.forView(map, 1, out).near(40, 0, 0.5), out.near(10, 0, 0.5)]).toEqual([1, 0]);
    m.here[2] = 0;
    b.mask = 0;
    l.update(map, 1 / 60);
    expect(l.forView(map, 1, out).near(40, 0, 0.5)).toBeGreaterThan(0.9);
    expect(out.near(10, 0, 0.5)).toBeLessThan(0.05);
  });
});
