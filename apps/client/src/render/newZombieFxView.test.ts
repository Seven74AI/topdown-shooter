import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("phaser", () => ({ BlendModes: { ADD: 1 } }));

import { NewZombieFxView, SCREAM_RING_DEPTH, type ScreamSource } from "./NewZombieFxView";
import { ABOVE_DARK } from "./darkness/aboveDark";

/** A Graphics that keeps what is drawn since the last clear. */
class Pen {
  circles: { r: number; a: number; x: number }[] = [];
  lines: number[][] = [];
  depth = 0;
  private a = 1;
  clear(): this {
    this.circles = [];
    this.lines = [];
    return this;
  }
  setDepth(d: number): this {
    this.depth = d;
    return this;
  }
  lineStyle(_w: number, _c: number, a = 1): this {
    this.a = a;
    return this;
  }
  strokeCircle(x: number, _y: number, r: number): this {
    this.circles.push({ r, a: this.a, x });
    return this;
  }
  lineBetween(...p: number[]): this {
    this.lines.push(p);
    return this;
  }
  destroy(): void {}
}
const image = (): Record<string, unknown> => {
  const o: Record<string, unknown> = { visible: true, destroy: () => {} };
  for (const k of ["setDepth", "setTint", "setPosition", "setDisplaySize", "setAlpha"]) o[k] = () => o;
  o.setVisible = (v: boolean) => {
    o.visible = v;
    return o;
  };
  return o;
};
const W = 1.5;
let pens: Pen[];
let now: { id: number; t: number; u: number }[];
const src: ScreamSource = { forEachScream: (fn) => now.forEach((z) => fn(z.id, 10, 10, z.t, W, z.u, 1)) };
const make = (low = false): NewZombieFxView => {
  pens = [];
  const scene = { add: { graphics: () => (pens.push(new Pen()), pens[pens.length - 1]), image } };
  return new NewZombieFxView(scene as never, 15, low);
};
beforeEach(() => (now = []));

describe("Stories 14.3 / 14.4: the ring, the wave and the sparks", () => {
  it("the ring closes in and brightens with the warning's own time, then the wave runs out to the reach, once", () => {
    const v = make();
    const rings = (): Pen => pens[0] as Pen;
    let r = 9;
    let a = 0;
    for (let t = 0; t < W; t += 0.1) {
      now = [{ id: 3, t, u: -1 }];
      v.update(src, 0.1);
      expect(rings().circles).toHaveLength(1);
      expect(rings().circles[0]?.r).toBeLessThan(r);
      expect(rings().circles[0]?.a).toBeGreaterThan(a);
      r = rings().circles[0]?.r as number;
      a = rings().circles[0]?.a as number;
    }
    let far = 0;
    for (let u = 0; u < 1.2; u += 0.05) {
      now = [{ id: 3, t: -1, u }];
      v.update(src, 0.05);
      far = Math.max(far, ...rings().circles.map((c) => c.r));
    }
    expect(far).toBeGreaterThan(14.5);
    expect(far).toBeLessThanOrEqual(15);
    expect(v.live).toBe(0);
    expect(rings().circles).toHaveLength(0);
  });

  it("killed in the warning: the ring is gone in 0.1 s and no wave comes, even for a new zombie in its slot", () => {
    const v = make();
    now = [{ id: 3, t: 1, u: -1 }];
    v.update(src, 0.016);
    now = [];
    v.update(src, 0.05);
    expect(v.live).toBe(1);
    now = [{ id: 3, t: 0, u: -1 }];
    v.update(src, 0.016);
    expect(v.live).toBe(2);
    now = [{ id: 3, t: 0.05, u: -1 }];
    v.update(src, 0.05);
    v.update(src, 0.05);
    expect(v.live).toBe(1);
    expect(pens[0]?.circles.every((c) => c.r < 2)).toBe(true);
  });

  it("killed while it screams: the wave is out and runs on", () => {
    const v = make();
    now = [{ id: 1, t: -1, u: 0.1 }];
    v.update(src, 0.016);
    now = [];
    v.update(src, 0.1);
    const r = pens[0]?.circles[0]?.r as number;
    v.update(src, 0.1);
    expect(pens[0]?.circles[0]?.r).toBeGreaterThan(r);
    for (let i = 0; i < 8; i++) v.update(src, 0.1);
    expect(v.live).toBe(0);
  });

  it("joining in the middle: a late warning starts tight, a scream that is over shows nothing", () => {
    const v = make();
    now = [{ id: 1, t: 1.4, u: -1 }, { id: 2, t: -1, u: 0.9 }];
    v.update(src, 0.016);
    expect(pens[0]?.circles).toHaveLength(1);
    expect(pens[0]?.circles[0]?.r).toBeLessThan(0.7);
  });

  it("in a blackout the ring draws above the dark, else on the street under every body", () => {
    const v = make();
    now = [{ id: 1, t: 0.4, u: -1 }];
    v.update(src, 0.016, true);
    expect(pens[0]?.depth).toBe(ABOVE_DARK.hazard);
    v.update(src, 0.016, false);
    expect(pens[0]?.depth).toBe(SCREAM_RING_DEPTH);
  });

  it("sparks sit on the shield's face, fly ahead of it and are gone in 0.12 s; low effects draw fewer, the ring stays", () => {
    for (const low of [false, true]) {
      const v = make(low);
      // the shield points along +y; bullets from ahead, from 55 degrees to either side
      for (const d of [-0.95, 0, 0.95]) v.shieldHit(5, 5, Math.PI / 2, Math.sin(d), -Math.cos(d));
      v.update(src, 0.016);
      const l = pens[1]?.lines ?? [];
      expect(l).toHaveLength(low ? 9 : 15);
      for (const [x0, y0, x1, y1] of l as [number, number, number, number][]) {
        expect(Math.abs(x0 - 5)).toBeLessThan(0.6);
        expect(y0).toBeGreaterThan(5.4);
        expect(y1).toBeGreaterThan(5.4);
        expect(Math.hypot(x1 - x0, y1 - y0)).toBeGreaterThan(0.02);
      }
      for (let i = 0; i < 9; i++) v.update(src, 0.016);
      expect(v.sparks).toBe(0);
      now = [{ id: 1, t: 0.4, u: -1 }];
      v.update(src, 0.016);
      expect(pens[0]?.circles).toHaveLength(1);
      now = [];
    }
  });
});
