import { loadBalance } from "@topdown/shared";
import type * as Phaser from "phaser";
import { describe, expect, it } from "vitest";
import { SLOT_COLORS } from "../playerColors";
import { EdgePlacer } from "./edgeMarks";
import { ScreenLayout } from "./screenLayout";
import { SplitMap } from "./splitMap";
import { SplitOverlay } from "./splitOverlay";

const W = 1920;
const H = 1080;
const tv = loadBalance().controls.tv;
interface Tri { rgb: number; a: number; p: number[] }

/** What the overlay draws in one frame. */
class Pen {
  fills: Tri[] = [];
  lines: { rgb: number; a: number }[] = [];
  private rgb = 0;
  private a = 0;
  private line = { rgb: 0, a: 0 };
  setDepth = (): this => this;
  setVisible = (): this => this;
  clear = (): this => ((this.fills = []), (this.lines = []), this);
  fillStyle = (rgb: number, a: number): this => ((this.rgb = rgb), (this.a = a), this);
  fillTriangle = (...p: number[]): this => (this.fills.push({ rgb: this.rgb, a: this.a, p }), this);
  lineStyle = (_w: number, rgb: number, a: number): this => ((this.line = { rgb, a }), this);
  lineBetween = (): this => (this.lines.push(this.line), this);
  strokeTriangle = (): this => this;
  fillCircle = (): this => this;
}
function rig(): { map: SplitMap; pen: Pen; step: (at: readonly (readonly [number, number])[], n?: number) => void } {
  const pen = new Pen();
  const overlay = new SplitOverlay({ add: { graphics: () => pen } } as unknown as Phaser.Scene, tv);
  const map = new SplitMap(new ScreenLayout(tv));
  const placer = new EdgePlacer();
  map.screenW = W;
  map.screenH = H;
  const step = (at: readonly (readonly [number, number])[], n = 1): void => {
    at.forEach(([x, y], i) => ((map.x[i] = x), (map.y[i] = y), (map.here[i] = 1)));
    for (let i = 0; i < n; i++) map.layout.update(1 / 60, map.x, map.y, map.here, W / H, 48, 32, "diagonal");
    map.on = map.layout.count > 1;
    map.ppm = W / map.layout.widthM;
    placer.begin(8);
    overlay.draw(map, 0, placer);
  };
  return { map, pen, step };
}
/** The lines' strips (the arrows are solid; the glows and the edges lie along the sides). */
const viewOf = (map: SplitMap, t: Tri): number => {
  const cx = (t.p[0]! + t.p[2]! + t.p[4]!) / 3;
  const cy = (t.p[1]! + t.p[3]! + t.p[5]!) / 3;
  for (let i = 0; i < map.layout.count; i++) if (map.layout.views[i]!.poly.holds((cx - W / 2) / map.ppm, (cy - H / 2) / map.ppm)) return i;
  return -1;
};
const glows = (pen: Pen): Tri[] => pen.fills.filter((t) => t.a < 0.5);

describe("Story 16.6 part B AC 4 (LN B): the split's lines in the players' colours", () => {
  it.each([
    ["2 views of two", [[5, 7], [7, 6], [42, 25], [43, 23]], 2],
    ["3 views", [[5, 6], [43, 7], [24, 28], [26, 28]], 3],
    ["4 views", [[4, 5], [44, 5], [5, 28], [43, 27]], 4],
  ] as const)("%s: each side shows the colours of the view it lies in, and all of them", (_n, at, count) => {
    const { map, pen, step } = rig();
    step(at, 300);
    expect(map.layout.count).toBe(count);
    const seen = map.layout.views.map(() => new Set<number>());
    for (const t of glows(pen)) {
      const i = viewOf(map, t);
      expect(i).toBeGreaterThanOrEqual(0);
      seen[i]!.add(t.rgb);
    }
    for (let i = 0; i < count; i++) {
      const mask = map.layout.views[i]!.mask;
      expect([...seen[i]!].sort()).toEqual([0, 1, 2, 3].filter((s) => mask & (1 << s)).map((s) => SLOT_COLORS[s]!).sort());
    }
    expect(pen.lines.length).toBeGreaterThan(0);
  });

  it("one view: no line; as two part and meet again the colours come on once and fade out once, and never lie in a neighbour's view", () => {
    const { map, pen, step } = rig();
    step([[24, 16], [25, 16]], 100);
    expect(pen.fills.length).toBe(0);
    let last = 0;
    let most = 0;
    let frames = 0;
    let gone = 0;
    for (let f = 0; f < 900; f++) {
      const d = 21 * Math.sin((Math.PI * f) / 900);
      step([[24 - d, 16 - d / 3], [25 + d, 16 + d / 3]]);
      const a = Math.max(0, ...pen.lines.map((t) => t.a));
      if (a < last - 1e-9) gone++;
      else if (gone > 0) expect(a, `frame ${f}: it is going out`).toBeLessThanOrEqual(last + 1e-9);
      expect(last - a, `frame ${f}`).toBeLessThan(0.25); // (the views part fast: `tv.lineFullM` in a frame or two)
      last = a;
      most = Math.max(most, a);
      if (a > 0) frames++;
      for (const t of a === 1 ? glows(pen) : []) {
        const i = viewOf(map, t);
        if (i >= 0) expect(map.layout.views[i]!.mask & (1 << SLOT_COLORS.indexOf(t.rgb as never))).not.toBe(0);
      }
    }
    expect(frames).toBeGreaterThan(200);
    expect(most).toBe(1);
    expect(last).toBe(0);
    expect(gone).toBeGreaterThan(5); // it faded, on once and off once: no flicker
  });
});
