import { loadBalance } from "@topdown/shared";
import { describe, expect, it } from "vitest";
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
});
