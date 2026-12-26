/**
 * Story 14.6: the turrets' sheets, drawn with a real Canvas 2D (`@napi-rs/canvas`, tests only). Their frames' sizes come from
 * `turretBoxes.ts` (measured by `docs/art/14-6/measure-boxes.mts`).
 */
import { describe, expect, it } from "vitest";
import { nodeCanvas, pixelsOf } from "../objectiveView.testkit";
import { TURRET_BOXES } from "./turretBoxes";
import { PLAIN_H, PLAIN_W, TURRET_SHEETS, TURRET_SHEET_MAX_PX, paintPlain, plainFrame, plainFrames, turretPictureNames, turretPictureSteps, turretSheetSpec, type TurretSheetCode } from "./turretFrames";

/** x0, y0, x1, y1 (inclusive) of what shows (alpha over `lim`), or null. */
function shown(c: HTMLCanvasElement, lim: number): [number, number, number, number] | null {
  const d = pixelsOf(c);
  const w = c.width;
  let [x0, y0, x1, y1] = [w, c.height, -1, -1];
  for (let i = 3; i < d.length; i += 4) {
    if ((d[i] as number) <= lim) continue;
    const x = ((i - 3) / 4) % w;
    const y = Math.floor((i - 3) / 4 / w);
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  return x1 < 0 ? null : [x0, y0, x1, y1];
}
const bake = (code: TurretSheetCode, name: string): HTMLCanvasElement => {
  const it = turretPictureSteps(code, name, nodeCanvas);
  let r = it.next();
  while (!r.done) r = it.next();
  return r.value.pic;
};
const LIM = 6;

describe("Story 14.6: the turrets' sheets", () => {
  it("small sheets: each at most 1024 px and under 1.5 MB, all of them under 8", () => {
    let all = 0;
    for (const c of TURRET_SHEETS) {
      const s = turretSheetSpec(c);
      const mb = (s.w * s.h * 4) / 1e6;
      expect(Math.max(s.w, s.h), s.key).toBeLessThanOrEqual(TURRET_SHEET_MAX_PX);
      expect(mb, s.key).toBeLessThan(1.5);
      expect([...s.pics.keys()].sort()).toEqual(turretPictureNames(c).sort());
      expect(Object.values(TURRET_BOXES[c] ?? {}).flat().length).toBe(s.pics.size);
      all += mb;
    }
    expect(all).toBeLessThan(8);
  });

  for (const c of TURRET_SHEETS) it(`${c}: no picture is cut by its frame, and none wastes room`, () => {
    const spec = turretSheetSpec(c);
    const bad: string[] = [];
    // every third angle: neighbours are the same drawing 15 degrees on
    for (const name of turretPictureNames(c).filter((n) => Number(/\d+$/.exec(n)?.[0]) % 3 === 0 || n.startsWith("halves"))) {
      const f = spec.frames.get((spec.pics.get(name) as { frame: string }).frame) as { w: number; h: number };
      const pic = bake(c, name);
      expect([pic.width, pic.height], name).toEqual([f.w, f.h]);
      const q = shown(pic, LIM);
      if (!q) { bad.push(`${name}: empty`); continue; }
      const free = [q[0], q[1], f.w - 1 - q[2], f.h - 1 - q[3]];
      if (Math.min(...free) < 1) bad.push(`${name} touches its frame's edge: ${free.join(" ")}`);
      if (Math.max(...free) > 5) bad.push(`${name} wastes room: ${free.join(" ")}`);
    }
    expect(bad).toEqual([]);
  });

  it("the plain turret shows every part inside its cell", () => {
    const cv = nodeCanvas(PLAIN_W, PLAIN_H);
    paintPlain(cv.getContext("2d") as CanvasRenderingContext2D);
    for (const f of plainFrames()) {
      const one = nodeCanvas(f.s, f.s);
      (one.getContext("2d") as CanvasRenderingContext2D).drawImage(cv, -f.x, -f.y);
      const q = shown(one, 200);
      expect(q, f.name).not.toBeNull();
      if (q) expect(Math.min(q[0], q[1], f.s - 1 - q[2], f.s - 1 - q[3]), f.name).toBeGreaterThanOrEqual(1);
    }
  });

  it("the plain turret is as dark as the real one: no pale picture that jumps to the real one", () => {
    const cv = nodeCanvas(PLAIN_W, PLAIN_H);
    paintPlain(cv.getContext("2d") as CanvasRenderingContext2D);
    /** Mean brightness of what is solid. */
    const light = (c: HTMLCanvasElement): number => {
      const d = pixelsOf(c);
      let [sum, n] = [0, 0];
      for (let i = 0; i < d.length; i += 4) if ((d[i + 3] as number) > 200) { sum += (d[i] as number) + (d[i + 1] as number) + (d[i + 2] as number); n += 3; }
      expect(n).toBeGreaterThan(300);
      return sum / n;
    };
    for (const [row, col, code, name] of [[0, 0, "a0", "base0"], [1, 0, "b0", "base0"], [0, 1, "a0", "mount0"], [1, 1, "b0", "mount0"], [0, 3, "c0", "part0"], [1, 3, "d0", "part0"]] as const) {
      const f = plainFrames().find((q) => q.name === plainFrame(row, col)) as { x: number; y: number; s: number };
      const one = nodeCanvas(f.s, f.s);
      (one.getContext("2d") as CanvasRenderingContext2D).drawImage(cv, -f.x, -f.y);
      const ratio = light(one) / light(bake(code, name));
      expect(ratio, `${code} ${name}`).toBeGreaterThan(0.7);
      expect(ratio, `${code} ${name}`).toBeLessThan(1.35);
    }
  });
});
