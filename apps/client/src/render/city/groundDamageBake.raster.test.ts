/**
 * Story 9.21 (GD-R): the Behemoth's two marks as one family, baked from `drawGroundDamage` (a real Canvas 2D in node,
 * `@napi-rs/canvas`, tests only).
 */
import { createCanvas } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";
import { CRATER_DAMAGE, SLAM_DAMAGE, drawGroundDamage, groundDamageSteps } from "./groundDamageArt";
import { CRATER_DECAL_M, DECAL_FRAMES, DECAL_PX_PER_M, DECAL_TEX_H, DECAL_TEX_W, SLAM_DECAL_M, decalFrameFor, decalSpecs, newDecalBake, runDecalBake } from "./groundDamageBake";

const make = (): HTMLCanvasElement => createCanvas(1, 1) as unknown as HTMLCanvasElement;
const canvas = (w: number, h: number): HTMLCanvasElement => createCanvas(w, h) as unknown as HTMLCanvasElement;
const ctx = (c: HTMLCanvasElement): CanvasRenderingContext2D => c.getContext("2d") as CanvasRenderingContext2D;

let baked: HTMLCanvasElement | null = null;
function bake(): HTMLCanvasElement {
  if (baked) return baked;
  const b = newDecalBake(make);
  let n = 0;
  while (!runDecalBake(b, Number.POSITIVE_INFINITY)) if (++n > 10) break;
  baked = b.canvas;
  return baked;
}

describe("Story 9.21: the ground damage family (GD-R)", () => {
  it("drawGroundDamage is its steps run to the end (the same pixels), and the slam's look is the approved one, untouched", () => {
    expect(SLAM_DAMAGE).toEqual({ bowl: 1, cracks: 11, soot: 0.6, rays: 0.55, debris: 260, fine: 9, seed: 7 });
    expect(CRATER_DAMAGE).toMatchObject({ bowl: 1.7, cracks: 5, soot: 0.62, rays: 0.8, debris: 300, fine: 3, slabs: 6 });
    const a = canvas(128, 128);
    const b = canvas(128, 128);
    drawGroundDamage(ctx(a), 0, 0, 128, SLAM_DAMAGE, make);
    const it = groundDamageSteps(ctx(b), 0, 0, 128, SLAM_DAMAGE, make);
    let steps = 0;
    while (!it.next().done) steps++;
    expect(steps).toBeGreaterThan(20); // resumable: many small slices
    const da = ctx(a).getImageData(0, 0, 128, 128).data;
    const db = ctx(b).getImageData(0, 0, 128, 128).data;
    let diff = 0;
    for (let i = 0; i < da.length; i++) if (da[i] !== db[i]) diff++;
    expect(diff).toBe(0);
  });

  it("both marks at 43 px/m: the slam's 9 m at 384 px, the crater's 6 m (2 × the 3 m reach) at 256 px; 2 seeds each, picked by the attack id", () => {
    expect(Math.round(SLAM_DECAL_M * DECAL_PX_PER_M)).toBe(384);
    expect(Math.round(CRATER_DECAL_M * DECAL_PX_PER_M)).toBe(256);
    const specs = decalSpecs();
    expect(specs.map((s) => s.n)).toEqual([384, 384, 256, 256]);
    for (const s of specs) {
      expect(s.x + s.n).toBeLessThanOrEqual(DECAL_TEX_W);
      expect(s.y + s.n).toBeLessThanOrEqual(DECAL_TEX_H);
    }
    expect(decalFrameFor("slam", 4)).toBe(DECAL_FRAMES.slam[0]);
    expect(decalFrameFor("slam", 5)).toBe(DECAL_FRAMES.slam[1]);
    expect(decalFrameFor("crater", 7)).toBe(DECAL_FRAMES.crater[1]);
    expect(decalFrameFor("crater", -1)).toBe(DECAL_FRAMES.crater[1]);
  });

  it("the crater's fractures end inside 3 m of its centre (its picture is 6 m): nothing drawn in the corners", () => {
    const c = bake();
    const s = decalSpecs()[2] as { x: number; y: number; n: number };
    const d = ctx(c).getImageData(s.x, s.y, s.n, s.n).data;
    const r0 = s.n / 2;
    let inside = 0;
    let outside = 0;
    for (let y = 0; y < s.n; y++)
      for (let x = 0; x < s.n; x++) {
        const a = d[(y * s.n + x) * 4 + 3] as number;
        if (a < 40) continue;
        if (Math.hypot(x + 0.5 - r0, y + 0.5 - r0) > r0) outside++;
        else inside++;
      }
    expect(inside).toBeGreaterThan(5000);
    expect(outside / inside).toBeLessThan(0.01);
  });

  it("same light as the slam cracks: from the upper left (the lip facing the light brighter than the one facing away)", () => {
    const c = bake();
    for (const s of [decalSpecs()[0], decalSpecs()[2]] as { x: number; y: number; n: number }[]) {
      const d = ctx(c).getImageData(s.x, s.y, s.n, s.n).data;
      const lum = (cx: number, cy: number, r: number): number => {
        let sum = 0;
        let w = 0;
        for (let y = Math.floor(cy - r); y < cy + r; y++)
          for (let x = Math.floor(cx - r); x < cx + r; x++) {
            const j = (y * s.n + x) * 4;
            const a = (d[j + 3] as number) / 255;
            sum += a * ((d[j] as number) + (d[j + 1] as number) + (d[j + 2] as number));
            w += 1;
          }
        return sum / w;
      };
      // the dish's far wall faces the light: its lower-right inner slope is lit, its upper-left inner slope in shade
      const k = s.n * 0.15 * 0.75;
      const m = s.n / 2;
      expect(lum(m + k * 0.7, m + k * 0.7, s.n * 0.04)).toBeGreaterThan(lum(m - k * 0.7, m - k * 0.7, s.n * 0.04));
    }
  });
});

import { DECAL_RELIT_WAIT_S, decalBakeGate } from "./groundDamageBake";

/** Review L2 (Story 9.21): when the decals bake. */
describe("Story 9.21 review L2: the decal bake's gate", () => {
  it("a Behemoth warning / on the street: bake now, whatever the phase or the relit bake", () => {
    expect(decalBakeGate(true, false, false, 0)).toBe(true);
  });
  it("in a build phase, after the relit boss look; a relit bake that never completes doesn't block it past the wait", () => {
    expect(decalBakeGate(false, true, true, 0)).toBe(true);
    expect(decalBakeGate(false, true, false, 1)).toBe(false);
    expect(decalBakeGate(false, true, false, DECAL_RELIT_WAIT_S)).toBe(true);
  });
  it("never mid-wave without a Behemoth", () => {
    expect(decalBakeGate(false, false, true, 99)).toBe(false);
  });
});

import { decalsIntact, repairIfWiped } from "./groundDamageBake";

/** Review L9 (Story 9.21): a canvas wiped while the sliced bake runs is caught before the texture is made. */
describe("Story 9.21 review L9: a wipe during the bake", () => {
  it("every mark's centre is opaque once baked (so the check and the registry's probe cover all four)", () => {
    expect(decalsIntact(bake())).toBe(true);
  });
  it("a wipe mid-bake is seen and the bake redone before registering", () => {
    const b = newDecalBake(make);
    for (let i = 0; i < 200; i++) runDecalBake(b, 0); // part of it
    b.canvas.width = DECAL_TEX_W; // the browser empties the canvas (Android, in the background)
    while (!runDecalBake(b, Number.POSITIVE_INFINITY));
    expect(decalsIntact(b.canvas)).toBe(false);
    expect(repairIfWiped(b, make)).toBe(true);
    expect(decalsIntact(b.canvas)).toBe(true);
    expect(repairIfWiped(b, make)).toBe(false);
  });
});

import { DECAL_SENTINEL, decalBakeSteps } from "./groundDamageBake";

/**
 * Re-review round 1, LOW 1 (Story 9.21): the mark centres alone missed wipes inside a crater's later steps (a step after
 * the dish repaints the centre). A sentinel pixel no step touches catches a wipe at ANY step.
 */
describe("Story 9.21 re-review LOW 1: a wipe at any step of the bake is caught", () => {
  it("the sentinel is drawn first, outside every mark, and no later step changes it (stateful sweep over every step)", () => {
    for (const s of decalSpecs()) {
      const inside = DECAL_SENTINEL.x >= s.x && DECAL_SENTINEL.x < s.x + s.n && DECAL_SENTINEL.y >= s.y && DECAL_SENTINEL.y < s.y + s.n;
      expect(inside).toBe(false);
    }
    const c = canvas(DECAL_TEX_W, DECAL_TEX_H);
    const g = ctx(c);
    const it = decalBakeSteps(g, make);
    it.next(); // the first step draws the sentinel
    const px = (): string => Array.from(g.getImageData(DECAL_SENTINEL.x, DECAL_SENTINEL.y, 1, 1).data).join(",");
    const first = px();
    expect(first.split(",")[3]).not.toBe("0");
    let steps = 1;
    while (!it.next().done) {
      steps++;
      expect(px()).toBe(first); // a wipe after this step would clear it, and nothing paints it back
    }
    expect(steps).toBeGreaterThan(600);
  });

  it("the reviewer's missed wipes (steps 446 and 606: inside the craters' late steps) are caught now", () => {
    for (const k of [446, 606]) {
      const b = newDecalBake(make);
      for (let i = 0; i < k; i++) runDecalBake(b, 0);
      b.canvas.width = DECAL_TEX_W; // wiped between two slices
      while (!runDecalBake(b, Number.POSITIVE_INFINITY));
      expect(decalsIntact(b.canvas)).toBe(false);
      expect(repairIfWiped(b, make)).toBe(true);
      expect(decalsIntact(b.canvas)).toBe(true);
    }
  });
});
