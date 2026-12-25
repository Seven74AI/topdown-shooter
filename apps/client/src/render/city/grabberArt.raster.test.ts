/**
 * Story 15.7: the Grabber as the game draws it is the picked page's drawing (`docs/art/new-zombies`, looks GR-B, GR-C) in every
 * picture, and nothing is cut by its frame. A real Canvas 2D in node (`@napi-rs/canvas`, tests only).
 */
import { createCanvas } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";
import { metres } from "../../../../../docs/art/new-zombies/src/lib";
import { zombie as page } from "../../../../../docs/art/new-zombies/src/z/grabber";
import { holdAt, newPoseSample, overAt } from "../newZombiePlan";
import { SHEEN_STEPS, sheenSide } from "./charRelight";
import { trimFrames } from "./charactersAtlas";
import { type ArtBox, CHAR_PX_PER_R, type CharArt, artBox, artSide, charArt, charFrameSteps, glowFrame, sheenBox, sheenFrame } from "./charactersFrames";
import { type GrabberPose, drawGrabber } from "./grabberArt";
import { GRABBER_PICS, NEW_ZOMBIE_EXTENT_R } from "./newZombieFrames";
import type { G } from "./newZombieKit";

const R_M = 0.35;
const PX = 30;
function raster(ext: number, draw: (g: G) => void): Uint8ClampedArray {
  const n = Math.ceil(2 * ext * PX);
  const g = createCanvas(n, n).getContext("2d");
  g.translate(n / 2, n / 2);
  draw(g as unknown as G);
  return new Uint8ClampedArray(g.getImageData(0, 0, n, n).data);
}
const differ = (a: Uint8ClampedArray, b: Uint8ClampedArray, by = 2): number => {
  let n = 0;
  for (let i = 0; i < a.length; i++) if (Math.abs((a[i] as number) - (b[i] as number)) > by) n++;
  return n;
};
const PICS: readonly { key: string; pose: GrabberPose; k: number; ext: number }[] = [...Array.from({ length: 10 }, (_, i) => ({ key: `w${i}`, pose: "walk" as const, k: i / 10, ext: NEW_ZOMBIE_EXTENT_R.grabber })), ...GRABBER_PICS];

describe("Story 15.7: the Grabber's drawings", () => {
  for (const look of [0, 1])
    it(`every picture of look ${"BC"[look]} is the picked page's, and lies clear of its frame's edge`, () => {
      const seen: Uint8ClampedArray[] = [];
      for (const p of PICS) {
        const d = raster(p.ext, (g) => drawGrabber(g, PX, look, p.pose, p.k));
        // the page's look A was not picked
        expect(differ(d, raster(p.ext, (g) => metres(g as never, PX / R_M, () => page.draw(g as never, look + 1, p.pose, p.k)))), p.key).toBeLessThan(40);
        const side = Math.sqrt(d.length / 4);
        let edge = 0;
        for (let i = 0; i < side; i++) for (const q of [i, (side - 1) * side + i, i * side, i * side + side - 1]) if ((d[q * 4 + 3] as number) > 8) edge++;
        expect(edge, `${p.key} touches its frame's edge`).toBe(0);
        expect(d.some((v) => v > 0), p.key).toBe(true);
        for (const s of seen) if (s.length === d.length) expect(differ(s, d), `${p.key} is another picture`).toBeGreaterThan(20);
        seen.push(d);
      }
      expect(seen.length).toBe(10 + 5 + 4 + 4 + 4 + 4 + 4);
    });
  it("the arms' last picture of the snatch is the hold's first, both halves together: nothing jumps when it closes", () => {
    for (const look of [0, 1]) {
      const shut = raster(3.05, (g) => drawGrabber(g, PX, look, "snatch", 1));
      const held = raster(3.05, (g) => {
        drawGrabber(g, PX, look, "hold", 0);
        drawGrabber(g, PX, look, "holdover", 0);
      });
      let ink = 0;
      for (let i = 3; i < held.length; i += 4) if ((held[i] as number) > 128) ink++;
      let apart = 0;
      for (let i = 3; i < held.length; i += 4) if ((held[i] as number) > 128 !== (shut[i] as number) > 128) apart++;
      expect(apart / ink, `look ${look}`).toBeLessThan(0.1);
    }
  });
  it("choice 27 B: a squeeze shows all six pictures of the picked page, in its order, under and over", () => {
    const def = page.poses.find((p) => p.id === "hold");
    expect(def?.frames).toBe(6);
    const s = newPoseSample();
    for (const look of [0, 1])
      for (const [at, pose] of [[holdAt, "hold"], [overAt, "holdover"]] as const) {
        const six: Uint8ClampedArray[] = [];
        for (let i = 0; i < 6; i++) {
          at((i + 0.001) / 6, s); // the picture it starts step `i` in
          const pic = GRABBER_PICS[s.a] as (typeof GRABBER_PICS)[number];
          expect(pic.pose).toBe(pose);
          const d = raster(pic.ext, (g) => drawGrabber(g, PX, look, pic.pose, pic.k));
          expect(differ(d, raster(pic.ext, (g) => metres(g as never, PX / R_M, () => page.draw(g as never, look + 1, pose, i / 6)))), `${pose} ${i}`).toBeLessThan(40);
          six.push(d);
        }
        for (let i = 0; i < 6; i++) expect(differ(six[i] as Uint8ClampedArray, six[(i + 1) % 6] as Uint8ClampedArray), `${pose} ${i} moves on`).toBeGreaterThan(20);
      }
  });
});

const make = (w: number, h: number): HTMLCanvasElement => createCanvas(Math.max(1, w), Math.max(1, h)) as unknown as HTMLCanvasElement;
const bake = (a: CharArt): { base: HTMLCanvasElement; glow: HTMLCanvasElement | null; sheen: HTMLCanvasElement | null } => {
  const g = charFrameSteps(a, make);
  let r = g.next();
  while (!r.done) r = g.next();
  return r.value;
};
const pixels = (c: HTMLCanvasElement): Uint8ClampedArray => (c.getContext("2d") as CanvasRenderingContext2D).getImageData(0, 0, c.width, c.height).data;
/** Pixels of `whole` (`steps` squares side by side) that `part` (the same, each cut to `b`) does not show in their place. */
function lost(whole: HTMLCanvasElement, part: HTMLCanvasElement, b: ArtBox, steps = 1): number {
  const [w, p] = [pixels(whole), pixels(part)];
  const n = whole.width / steps;
  let bad = 0;
  for (let y = 0; y < whole.height; y++)
    for (let x = 0; x < whole.width; x++) {
      const [k, u, v] = [Math.floor(x / n), (x % n) - b.x, y - b.y];
      const inside = u >= 0 && v >= 0 && u < b.w && v < b.h;
      for (let c = 0; c < 4; c++) {
        const is = w[(y * whole.width + x) * 4 + c] as number;
        const shown = inside ? (p[(v * part.width + k * b.w + u) * 4 + c] as number) : 0;
        if (Math.abs(is - shown) > 2) bad++;
      }
    }
  return bad;
}

describe("choice 27 B: the Grabber's sharper walk", () => {
  const walk = [0, 1].flatMap((v) => Array.from({ length: 10 }, (_, i) => charArt(`zombie_grabber_${"ab"[v]}_w${i}`) as CharArt));
  it("is as sharp as every other zombie's, in fewer pixels than it had at 57 px/m", () => {
    for (const a of walk) {
      expect(a.pxPerR ?? CHAR_PX_PER_R, a.frame).toBe(CHAR_PX_PER_R);
      const b = artBox(a);
      expect(b.w * b.h, a.frame).toBeLessThan(141 * 141);
    }
  });
  for (const v of [0, 1])
    it(`look ${"BC"[v]}: the cut takes only empty pixels away, of the picture and of its light`, () => {
      for (const a of walk.slice(v * 10, v * 10 + 10)) {
        const whole = bake({ ...a, crop: undefined } as unknown as CharArt);
        const part = bake(a);
        expect(whole.base.width).toBe(artSide(a));
        expect([part.base.width, part.base.height]).toEqual([artBox(a).w, artBox(a).h]);
        expect(lost(whole.base, part.base, artBox(a)), a.frame).toBe(0);
        expect(part.sheen !== null, `${a.frame}: a loop's first picture has the light layers`).toBe(a.primary);
        if (whole.sheen && part.sheen) expect(lost(whole.sheen, part.sheen, sheenBox(a), SHEEN_STEPS), `${a.frame} sheen`).toBe(0);
        expect(part.glow === null).toBe(whole.glow === null);
      }
    });
  it("shows as the whole square, its light in step: every layer is trimmed at its own place", () => {
    const a = walk[0] as CharArt;
    expect(a.primary).toBe(true);
    const trims = new Map<string, number[]>();
    trimFrames({ get: (name: string) => ({ setTrim: (...n: number[]) => trims.set(name, n) }) } as never, a);
    const n = artSide(a);
    const b = artBox(a);
    expect(trims.get(a.frame)).toEqual([n, n, b.x, b.y, b.w, b.h]);
    expect(trims.has(glowFrame(a.frame))).toBe(a.glows === true);
    for (let k = 0; k < SHEEN_STEPS; k++) {
      const [sw, sh, x, y, w, h] = trims.get(sheenFrame(a.frame, k)) as [number, number, number, number, number, number];
      expect([sw, sh]).toEqual([sheenSide(n), sheenSide(n)]);
      expect([x * 2, y * 2]).toEqual([b.x, b.y]);
      expect(x + w).toBeLessThanOrEqual(sw);
      expect(y + h).toBeLessThanOrEqual(sh);
    }
  });
});
