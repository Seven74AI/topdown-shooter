/**
 * Story 15.8: the Chained as the game draws them are the picked page's drawing (`docs/art/new-zombies`, looks RP-A, RP-B, RP-C) in
 * every picture, and nothing is cut by its frame. A real Canvas 2D in node (`@napi-rs/canvas`, tests only).
 */
import { createCanvas } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";
import { metres } from "../../../../../docs/art/new-zombies/src/lib";
import { zombie as page } from "../../../../../docs/art/new-zombies/src/z/rope";
import { type ChainedPose, drawChained } from "./chainedArt";
import { CHAINED_PICS, NEW_ZOMBIE_EXTENT_R } from "./newZombieFrames";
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
const PICS: readonly { key: string; pose: ChainedPose; k: number; ext: number }[] = [...Array.from({ length: 10 }, (_, i) => ({ key: `w${i}`, pose: "walk" as const, k: i / 10, ext: NEW_ZOMBIE_EXTENT_R.chained })), ...CHAINED_PICS];

describe("Story 15.8: the drawings of the Chained", () => {
  for (const v of [0, 1, 2, 3, 4, 5])
    it(`every picture of look RP-${"ABC"[v >> 1]}, body ${(v & 1) + 1}, is the picked page's, and lies clear of its frame's edge`, () => {
      const seen: Uint8ClampedArray[] = [];
      for (const p of PICS) {
        const d = raster(p.ext, (g) => drawChained(g, PX, v, p.pose, p.k));
        expect(differ(d, raster(p.ext, (g) => metres(g as never, PX / R_M, () => page.draw(g as never, v >> 1, `${p.pose}${(v & 1) + 1}`, p.k)))), p.key).toBeLessThan(60); // (of 41,616: the rounding of two ways to scale, on the cords' thin edges)
        const side = Math.sqrt(d.length / 4);
        let edge = 0;
        for (let i = 0; i < side; i++) for (const q of [i, (side - 1) * side + i, i * side, i * side + side - 1]) if ((d[q * 4 + 3] as number) > 8) edge++;
        expect(edge, `${p.key} touches its frame's edge`).toBe(0);
        for (const s of seen) if (s.length === d.length) expect(differ(s, d), `${p.key} is another picture`).toBeGreaterThan(20);
        seen.push(d);
      }
      expect(seen.length).toBe(10 + CHAINED_PICS.length);
    });
});
