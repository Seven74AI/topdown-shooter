/**
 * Story 15.3: the Looter as the game draws it is the picked page's drawing (`docs/art/new-zombies`, looks LO-A, LO-B, LO-C) in
 * every picture (the page draws in metres, the game in pixels: a few edge pixels round differently, at worst one by 14 of 255), and nothing is cut by its frame. A real Canvas 2D in node (`@napi-rs/canvas`, tests only).
 */
import { createCanvas } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";
import { metres } from "../../../../../docs/art/new-zombies/src/lib";
import { zombie as page } from "../../../../../docs/art/new-zombies/src/z/looter";
import { LOOTER_PICS, NEW_ZOMBIE_EXTENT_R } from "./newZombieFrames";
import type { G } from "./newZombieKit";
import { drawLooter, type LooterPose } from "./looterArt";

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
const PICS: readonly { key: string; pose: LooterPose; k: number; ext: number }[] = [...LOOTER_PICS.filter((p) => p.pose !== "drop"), ...Array.from({ length: 10 }, (_, i) => ({ key: `w${i}`, pose: "sneak" as const, k: i / 10, ext: NEW_ZOMBIE_EXTENT_R.looter }))];

describe("Story 15.3: the Looter's drawings", () => {
  for (const look of [0, 1, 2])
    it(`every picture of look ${"ABC"[look]} is the picked page's, and lies clear of its frame's edge`, () => {
      const seen: Uint8ClampedArray[] = [];
      for (const p of PICS) {
        const d = raster(p.ext, (g) => drawLooter(g, PX, look, p.pose, p.k));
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
      expect(seen.length).toBe(29);
    });
  it("killed with an empty bag (not on the page): the same fall, clear of its frame's edge, with less than half the money-coloured pixels", () => {
    // the notes' pale green-grey, lit or not: brighter than the cloth, the green not below the red
    const pale = (d: Uint8ClampedArray): number => {
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if ((d[i + 3] as number) > 200 && (d[i + 1] as number) > 140 && (d[i + 1] as number) >= (d[i] as number)) n++;
      return n;
    };
    for (const look of [0, 1, 2])
      for (const p of LOOTER_PICS.filter((q) => q.pose === "drop")) {
        const d = raster(p.ext, (g) => drawLooter(g, PX, look, "drop", p.k));
        const full = raster(p.ext + 0.4, (g) => drawLooter(g, PX, look, "death", p.k));
        const side = Math.sqrt(d.length / 4);
        let edge = 0;
        for (let i = 0; i < side; i++) for (const q of [i, (side - 1) * side + i, i * side, i * side + side - 1]) if ((d[q * 4 + 3] as number) > 8) edge++;
        expect(edge, `${look} ${p.key} touches its frame's edge`).toBe(0);
        if (p.k > 0.6) expect(pale(d), `${look} ${p.key}: ${pale(d)} of ${pale(full)}`).toBeLessThan(pale(full) / 2);
      }
  });
});
