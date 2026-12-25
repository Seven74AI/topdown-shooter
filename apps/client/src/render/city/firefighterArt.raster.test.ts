/**
 * Story 15.5: the Firefighter as the game draws it is the picked page's drawing (`docs/art/new-zombies`, looks FF-A, FF-B, FF-C) in
 * every picture (the page draws in metres, the game in pixels: a few edge pixels round differently), and nothing is cut by its frame. A real Canvas 2D in node (`@napi-rs/canvas`, tests only).
 */
import { createCanvas } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";
import { metres } from "../../../../../docs/art/new-zombies/src/lib";
import { zombie as page } from "../../../../../docs/art/new-zombies/src/z/firefighter";
import { FIREFIGHTER_PICS, NEW_ZOMBIE_EXTENT_R } from "./newZombieFrames";
import type { G } from "./newZombieKit";
import { drawFirefighter, type FirefighterPose } from "./firefighterArt";

const R_M = 0.35;
const PX = 34;
function raster(ext: number, draw: (g: G) => void): Uint8ClampedArray {
  const n = Math.ceil(2 * ext * PX);
  const g = createCanvas(n, n).getContext("2d");
  g.translate(n / 2, n / 2);
  draw(g as unknown as G);
  return new Uint8ClampedArray(g.getImageData(0, 0, n, n).data);
}
/** How many colour values differ by more than `by`. */
const differ = (a: Uint8ClampedArray, b: Uint8ClampedArray, by = 2): number => {
  let n = 0;
  for (let i = 0; i < a.length; i++) if (Math.abs((a[i] as number) - (b[i] as number)) > by) n++;
  return n;
};
const PICS: readonly { key: string; pose: FirefighterPose; k: number; ext: number }[] = [...FIREFIGHTER_PICS, ...Array.from({ length: 10 }, (_, i) => ({ key: `w${i}`, pose: "walk" as const, k: i / 10, ext: NEW_ZOMBIE_EXTENT_R.firefighter }))];

describe("Story 15.5: the Firefighter's drawings", () => {
  for (const look of [0, 1, 2])
    it(`every picture of look ${"ABC"[look]} is the picked page's, and lies clear of its frame's edge`, () => {
      const seen: Uint8ClampedArray[] = [];
      for (const p of PICS) {
        const d = raster(p.ext, (g) => drawFirefighter(g, PX, look, p.pose, p.k));
        const picked = raster(p.ext, (g) => metres(g as never, PX / R_M, () => page.draw(g as never, look, p.pose, p.k)));
        expect(differ(d, picked, 15), p.key).toBe(0);
        expect(differ(d, picked), p.key).toBeLessThan(40);
        const side = Math.sqrt(d.length / 4);
        let edge = 0;
        for (let i = 0; i < side; i++) for (const q of [i, (side - 1) * side + i, i * side, i * side + side - 1]) if ((d[q * 4 + 3] as number) > 8) edge++;
        expect(edge, `${p.key} touches its frame's edge`).toBe(0);
        expect(d.some((v) => v > 0), p.key).toBe(true);
        for (const s of seen) if (s.length === d.length) expect(differ(s, d), `${p.key} is another picture`).toBeGreaterThan(20);
        seen.push(d);
      }
      expect(seen.length).toBe(10 + 10 + 4 + 8);
    });
});
