/**
 * Story 15.7: the Grabber as the game draws it is the picked page's drawing (`docs/art/new-zombies`, looks GR-B, GR-C) in every
 * picture, and nothing is cut by its frame. A real Canvas 2D in node (`@napi-rs/canvas`, tests only).
 */
import { createCanvas } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";
import { metres } from "../../../../../docs/art/new-zombies/src/lib";
import { zombie as page } from "../../../../../docs/art/new-zombies/src/z/grabber";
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
});
