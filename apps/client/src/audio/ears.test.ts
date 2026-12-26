import { loadBalance } from "@topdown/shared";
import { afterEach, describe, expect, it } from "vitest";
import { ScreenLayout, type LayoutView } from "../render/split/screenLayout";
import { SplitMap } from "../render/split/splitMap";
import { TV_EAR_FOLLOW_S, clearListener, nearEar, positionalGain, positionalPan, setListener, setTvEars, setTvSound, withinHearing } from "./ears";

const W = 1280;
const H = 720;
const MAP_W = 48;
const MAP_H = 32;
const tv = loadBalance().controls.tv;

function step(m: SplitMap, dtS: number): void {
  m.layout.update(dtS, m.x, m.y, m.here, W / H, MAP_W, MAP_H, "diagonal");
  m.on = m.layout.count > 1;
  m.ppm = W / m.layout.widthM;
}
function at(places: readonly (readonly [number, number])[]): SplitMap {
  const m = new SplitMap(new ScreenLayout(tv));
  m.screenW = W;
  m.screenH = H;
  places.forEach(([x, y], i) => {
    m.x[i] = x;
    m.y[i] = y;
    m.here[i] = 1;
  });
  for (let i = 0; i < 300; i++) step(m, 1 / 60);
  setTvSound(true);
  setTvEars(m);
  return m;
}
/** Story 9.10's page: what a phone hears `m` metres away. */
const phoneGain = (m: number): number => Math.max(0, Math.min(1, 1 - (m - 2) / 22)) ** 1.6;

afterEach(() => {
  setTvSound(false);
  clearListener();
});

describe("Story 16.6 AC 11: a phone hears what it heard", () => {
  it("the same volume and pan as Story 9.10's curve, all over the map", () => {
    let heard = 0;
    for (let i = 0; i < 4000; i++) {
      const [lx, ly, x, y] = [(i * 7.31) % 48, (i * 3.77) % 32, (i * 11.13) % 48, (i * 5.91) % 32] as const;
      setListener(lx, ly);
      const g = positionalGain(x, y);
      expect(g).toBeCloseTo(phoneGain(Math.hypot(x - lx, y - ly)), 12);
      expect(positionalPan(x, y)).toBeCloseTo(Math.max(-0.85, Math.min(0.85, (x - lx) / 12)), 12);
      if (g > 0) heard++;
    }
    expect(heard).toBeGreaterThan(2000);
  });
});

describe("Story 16.6 AC 1-3: a TV's ears", () => {
  const PLACES = [
    [[24, 16]],
    [[4, 5], [44, 27]],
    [[4, 5], [44, 5], [24, 28]],
    [[4, 5], [44, 5], [5, 28], [43, 27]],
  ] as const;

  it("1 to 4 views: a sound is as loud as for the survivor nearest to it, whatever view that is; silence where nobody hears it", () => {
    let silent = 0;
    for (const places of PLACES) {
      const m = at(places);
      expect(m.layout.count).toBe(places.length);
      for (let x = 1; x < MAP_W; x += 3) {
        for (let y = 1; y < MAP_H; y += 3) {
          const near = Math.min(...places.map(([px, py]) => Math.hypot(px - x, py - y)));
          expect(positionalGain(x, y)).toBeCloseTo(phoneGain(near), 12);
          expect(withinHearing(x, y, 11)).toBe(near <= 11);
          expect(nearEar(x, y, 11, -99, -99)).toBe(near <= 11);
          if (positionalGain(x, y) === 0) silent++;
        }
      }
    }
    expect(silent).toBeGreaterThan(5);
  });

  it("one view with one survivor in the middle of it sounds as a phone does there", () => {
    at([[24, 16]]);
    for (const [x, y] of [[24, 16], [20, 14], [30, 18], [33, 16], [15, 12]] as const) {
      const [g, p] = [positionalGain(x, y), positionalPan(x, y)];
      setTvSound(false);
      setListener(24, 16);
      expect(g).toBeCloseTo(positionalGain(x, y), 12);
      expect(p).toBeCloseTo(positionalPan(x, y), 2);
      at([[24, 16]]);
    }
  });

  it("left and right are the screen's, not the map's", () => {
    // stacked at the map's left side: whichever view is at the screen's right, its sounds come from the right
    for (const places of PLACES.slice(1)) {
      const m = at(places);
      const p = { x: 0, y: 0 };
      places.forEach(([x, y], slot) => {
        m.project(x, y, p, slot);
        expect(positionalPan(x, y)).toBeCloseTo(Math.max(-0.85, Math.min(0.85, (p.x / W) * 2 - 1)), 6);
      });
    }
    const m = at([[2, 16], [22, 2], [22, 30]]); // everyone in the left half of the map
    expect(m.layout.count).toBeGreaterThan(1);
    expect(Math.max(...[0, 1, 2].map((i) => positionalPan(m.x[i]!, m.y[i]!)))).toBeGreaterThan(0.3);
  });

  it("a place no view shows comes from the edge of the view that hears it best", () => {
    const m = at([[4, 5], [44, 27]]);
    let checked = 0;
    for (let x = 0.5; x < MAP_W; x += 1.5) {
      for (let y = 0.5; y < MAP_H; y += 1.5) {
        if (m.viewAt(x, y) >= 0 || positionalGain(x, y) === 0) continue;
        checked++;
        const near = Math.hypot(4 - x, 5 - y) <= Math.hypot(44 - x, 27 - y) ? 0 : 1;
        const v = m.layout.views.find((w, i) => i < m.layout.count && (w.mask & (1 << near)) !== 0) as LayoutView;
        const pan = (positionalPan(x, y) * m.layout.widthM) / 2;
        expect(pan).toBeGreaterThanOrEqual(Math.max(v.poly.minX, (-0.85 * m.layout.widthM) / 2) - 1e-9);
        expect(pan).toBeLessThanOrEqual(Math.min(v.poly.maxX, (0.85 * m.layout.widthM) / 2) + 1e-9);
      }
    }
    expect(checked).toBeGreaterThan(20);
  });

  it("walking apart and back (split, turn, join): the volume never steps, and what is heard glides", () => {
    // a running sound's volume and pan as Web Audio follows them (`setTargetAtTime`)
    const FPS = 60;
    const k = 1 - Math.exp(-1 / FPS / TV_EAR_FOLLOW_S);
    let worstGain = 0;
    let worstPan = 0;
    let changes = 0;
    let rawPan = 0;
    for (const [sx, sy] of [[25, 14], [30, 18], [12, 20], [40, 25]] as const) {
      const m = at([[5, 8], [6, 8]]);
      let pan = positionalPan(sx, sy);
      let lastRaw = pan;
      let gain = positionalGain(sx, sy);
      let count = m.layout.count;
      const before = changes;
      const L = 30 * FPS;
      for (let f = 0; f < L; f++) {
        // out to the far side, round the other survivor, and home, at about the run's 4.5 m/s
        const t = f / L;
        const r = 42 * Math.sin(Math.PI * t);
        const a = 0.5 * Math.PI * t;
        m.x[1] = Math.max(0.5, Math.min(47.5, 6 + r * Math.cos(a)));
        m.y[1] = Math.max(0.5, Math.min(31.5, 8 + r * Math.sin(a)));
        step(m, 1 / FPS);
        if (m.layout.count !== count) changes++;
        count = m.layout.count;
        const g = positionalGain(sx, sy);
        worstGain = Math.max(worstGain, Math.abs(g - gain)); // raw: before any gliding
        gain = g;
        const p = positionalPan(sx, sy);
        rawPan = Math.max(rawPan, Math.abs(p - lastRaw));
        lastRaw = p;
        const next = pan + (p - pan) * k;
        worstPan = Math.max(worstPan, Math.abs(next - pan));
        pan = next;
      }
      expect(changes - before).toBeGreaterThanOrEqual(2); // it did split and join
    }
    console.info(`sweep: ${changes} splits and joins; volume ≤ ${worstGain.toFixed(4)}, pan ≤ ${worstPan.toFixed(4)} a frame (unglided ${rawPan.toFixed(3)})`);
    expect(worstGain).toBeLessThan(0.006);
    expect(worstPan).toBeLessThan(0.05);
  });
});
