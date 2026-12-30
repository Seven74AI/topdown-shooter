import { loadBalance } from "@topdown/shared";
import { describe, expect, it } from "vitest";
import { ScreenLayout } from "./screenLayout";
import { SplitMap } from "./splitMap";

const W = 1280;
const H = 720;
/** The views at rest for these survivors on a 48 × 32 m map. */
function at(places: readonly (readonly [number, number])[]): SplitMap {
  const m = new SplitMap(new ScreenLayout(loadBalance().controls.tv));
  places.forEach(([x, y], i) => {
    m.x[i] = x;
    m.y[i] = y;
    m.here[i] = 1;
  });
  for (let i = 0; i < 300; i++) m.layout.update(1 / 60, m.x, m.y, m.here, W / H, 48, 32, "diagonal");
  m.on = m.layout.count > 1;
  m.ppm = W / m.layout.widthM;
  m.screenW = W;
  m.screenH = H;
  return m;
}

describe("Story 16.4: world places on the TV's split screen", () => {
  it("puts every survivor in their own view, and a place nobody shows in none", () => {
    const m = at([[4, 5], [44, 27]]);
    expect(m.layout.count).toBe(2);
    const p = { x: 0, y: 0 };
    const q = { x: 0, y: 0 };
    expect(m.project(4, 5, p, 0)).toBe(true);
    expect(m.project(44, 27, q, 1)).toBe(true);
    for (const s of [p, q]) {
      expect(s.x).toBeGreaterThan(0);
      expect(s.x).toBeLessThan(W);
      expect(s.y).toBeGreaterThan(0);
      expect(s.y).toBeLessThan(H);
    }
    expect(p.x).toBeLessThan(q.x); // on the side where they really are
    // two places 5 m apart in one view are 5 m apart on the screen
    const r = { x: 0, y: 0 };
    m.project(4, 10, r, 0);
    expect(r.y - p.y).toBeCloseTo(5 * m.ppm, 6);
    expect(m.project(46, 1, p)).toBe(false);
    expect(m.viewAt(46, 1)).toBe(-1);
  });

  it("a label over a survivor at any edge of the map or of their view stands whole inside that view", () => {
    const d = { x: 0, y: 0 };
    let moved = 0;
    for (const ys of [[0.35, 31.65], [31.65, 0.35], [0.35, 0.35], [16, 16]] as const) {
      for (const xs of [[0.35, 47.65], [5, 43]] as const) {
        const m = at([[xs[0], ys[0]], [xs[1], ys[1]]]);
        expect(m.layout.count).toBe(2);
        for (const slot of [0, 1]) {
          const p = { x: 0, y: 0 };
          m.project(m.x[slot]!, m.y[slot]!, p, slot);
          m.keepIn(m.x[slot]!, m.y[slot]!, slot, p.x, p.y - 40, 45, 25, d);
          if (Math.hypot(d.x, d.y) > 1e-6) moved++;
          const v = m.layout.views[m.viewAt(m.x[slot]!, m.y[slot]!, slot)]!;
          for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
            const x = (p.x + d.x + sx * 44.9 - W / 2) / m.ppm;
            const y = (p.y - 40 + d.y + sy * 24.9 - H / 2) / m.ppm;
            expect(v.poly.holds(x, y)).toBe(true);
          }
        }
      }
    }
    expect(moved).toBeGreaterThan(4);
  });

  it("an arrow stands inside its view, on the way to the survivor it doesn't show; none for one it shows", () => {
    const m = at([[4, 5], [44, 5], [5, 28], [43, 27]]);
    expect(m.layout.count).toBe(4);
    const a = { x: 0, y: 0, angle: 0 };
    let arrows = 0;
    for (let i = 0; i < 4; i++) {
      const v = m.layout.views[i]!;
      for (let slot = 0; slot < 4; slot++) {
        const shown = m.arrow(i, m.x[slot]!, m.y[slot]!, 20, a);
        expect(shown).toBe((v.mask & (1 << slot)) === 0);
        if (!shown) continue;
        arrows++;
        const px = (a.x - W / 2) / m.ppm;
        const py = (a.y - H / 2) / m.ppm;
        expect(v.poly.holds(px, py)).toBe(true);
        const tx = m.x[slot]! - v.x - px;
        const ty = m.y[slot]! - v.y - py;
        expect(Math.cos(a.angle) * tx + Math.sin(a.angle) * ty).toBeCloseTo(Math.hypot(tx, ty), 6); // points at them
      }
    }
    expect(arrows).toBe(12);
  });

  it("Story 17.3: a screen point read back through a survivor's own view is the place that was drawn there (the keyboard seat's mouse)", () => {
    const m = at([[4, 5], [44, 27]]);
    const s = { x: 0, y: 0 };
    const w = { x: 0, y: 0 };
    for (const [slot, x, y] of [[0, 4, 5], [1, 44, 27]] as const) {
      // a place 3 m right of and 2 m under the survivor, in its view
      expect(m.project(x + 3, y + 2, s, slot)).toBe(true);
      expect(m.unproject(s.x, s.y, x, y, slot, w)).toBe(true);
      expect(w.x).toBeCloseTo(x + 3, 5);
      expect(w.y).toBeCloseTo(y + 2, 5);
    }
    // the same screen point means another place for the other seat
    m.project(7, 7, s, 0);
    m.unproject(s.x, s.y, 44, 27, 1, w);
    expect(Math.hypot(w.x - 7, w.y - 7)).toBeGreaterThan(10);
    expect(new SplitMap(new ScreenLayout(loadBalance().controls.tv)).unproject(1, 1, 0, 0, 0, w)).toBe(false);
  });
});
