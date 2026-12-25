/**
 * Story 15.6: the Lineman as the game draws it is the picked page's drawing (`docs/art/new-zombies`, looks LM-D, LM-H, LM-I) in
 * every picture (the page draws in metres, the game in pixels: a few edge pixels round differently), and nothing is cut by its frame. A real Canvas 2D in node (`@napi-rs/canvas`, tests only).
 */
import { createCanvas } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";
import { metres } from "../../../../../docs/art/new-zombies/src/lib";
import { zombie as page } from "../../../../../docs/art/new-zombies/src/z/lineman";
import { LINEMAN_PICS, NEW_ZOMBIE_EXTENT_R } from "./newZombieFrames";
import type { G } from "./newZombieKit";
import { DEATH_PAGE_S, END_AT, drawLineman, endDarkS, type LinemanPose } from "./linemanArt";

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
const PICS: readonly { key: string; pose: LinemanPose; k: number; ext: number }[] = [...LINEMAN_PICS, ...Array.from({ length: 10 }, (_, i) => ({ key: `w${i}`, pose: "walk" as const, k: i / 10, ext: NEW_ZOMBIE_EXTENT_R.lineman }))];

describe("Story 15.6: the Lineman's drawings", () => {
  for (const look of [0, 1, 2])
    it(`every picture of look ${"DHI"[look]} is the picked page's, and lies clear of its frame's edge`, () => {
      const seen: Uint8ClampedArray[] = [];
      for (const p of PICS) {
        const d = raster(p.ext, (g) => drawLineman(g, PX, look, p.pose, p.k));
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
      expect(seen.length).toBe(10 + 10 + 4 + 9);
    });

  it("the bare ends go dark one by one, the last in the last picture; only what glows at them tells the pictures apart by then", () => {
    // the current's own colour (`live`: #66b8ff, #eaf7ff): how many px of it a picture has
    const blue = (d: Uint8ClampedArray): number => {
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if ((d[i + 3] as number) > 200 && (d[i + 2] as number) > 190 && (d[i + 2] as number) - (d[i] as number) > 60) n++;
      return n;
    };
    for (const look of [0, 1, 2]) {
      const lit = Array.from({ length: 9 }, (_, i) => blue(raster(2.5, (g) => drawLineman(g, PX, look, "death", (i + 1) / 9))));
      expect(lit[8], `look ${look}: dark at the end`).toBe(0);
      expect(lit[7], `look ${look}: one still lit just before`).toBeGreaterThan(0);
      expect(lit[2] as number, `look ${look}: more of them lit when he is down`).toBeGreaterThan(lit[7] as number);
    }
    expect(Math.max(...END_AT.map(endDarkS))).toBeLessThan(DEATH_PAGE_S);
    expect(Math.max(...END_AT.map(endDarkS))).toBeGreaterThan((DEATH_PAGE_S * 8) / 9);
  });
});
