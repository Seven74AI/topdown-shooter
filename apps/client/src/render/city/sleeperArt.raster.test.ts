/**
 * Story 15.2: the Sleeper as the game draws it is the picked page's drawing (`docs/art/new-zombies`, looks SL-B and SL-C), to the
 * pixel, in every picture; nothing is cut by its frame; and an ordinary body is the Sleeper lying still.
 * A real Canvas 2D in node (`@napi-rs/canvas`, tests only).
 */
import { createCanvas } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";
import { metres } from "../../../../../docs/art/new-zombies/src/lib";
import { zombie as page } from "../../../../../docs/art/new-zombies/src/z/sleeper";
import { NEW_ZOMBIE_EXTENT_R, SLEEPER_PICS } from "./newZombieFrames";
import type { G } from "./newZombieKit";
import { drawSleeper, type SleeperPose } from "./sleeperArt";

const LOOKS = [0, 1] as const; // SL-B, SL-C: the page's 1 and 2
const R_M = 0.35;
function raster(px: number, ext: number, draw: (g: G) => void): Uint8ClampedArray {
  const n = Math.ceil(2 * ext * px);
  const c = createCanvas(n, n);
  const g = c.getContext("2d");
  g.translate(n / 2, n / 2);
  draw(g as unknown as G);
  return new Uint8ClampedArray(g.getImageData(0, 0, n, n).data);
}
const game = (look: number, p: { pose: SleeperPose; k: number; ext: number }, px = 34): Uint8ClampedArray => raster(px, p.ext, (g) => drawSleeper(g, px, look, p.pose, p.k));
const picked = (look: number, p: { pose: SleeperPose; k: number; ext: number }, px = 34): Uint8ClampedArray =>
  raster(px, p.ext, (g) => metres(g as never, px / R_M, () => page.draw(g as never, look + 1, p.pose, p.k)));
const differ = (a: Uint8ClampedArray, b: Uint8ClampedArray): number => {
  let n = 0;
  for (let i = 0; i < a.length; i++) if (Math.abs((a[i] as number) - (b[i] as number)) > 2) n++;
  return n;
};
/** The pictures of the sheets, and the walk's ten. */
const PICS: readonly { key: string; pose: SleeperPose; k: number; ext: number }[] = [
  ...SLEEPER_PICS.map((p) => ({ key: p.key, pose: p.pose, k: p.k ?? 0, ext: p.ext })),
  ...Array.from({ length: 10 }, (_, i) => ({ key: `w${i}`, pose: "walk" as const, k: i / 10, ext: NEW_ZOMBIE_EXTENT_R.sleeper })),
];

describe("Story 15.2: the Sleeper's drawings", () => {
  it("every picture of both looks is the picked page's, to the pixel, and lies clear of its frame's edge", () => {
    let n = 0;
    for (const look of LOOKS) for (const p of PICS) {
      const what = `${look} ${p.key}`;
      const d = game(look, p);
      expect(differ(d, picked(look, p)), what).toBe(0);
      const side = Math.sqrt(d.length / 4);
      let edge = 0;
      for (let i = 0; i < side; i++) for (const q of [i, (side - 1) * side + i, i * side, i * side + side - 1]) if ((d[q * 4 + 3] as number) > 8) edge++;
      expect(edge, `${what} touches its frame's edge`).toBe(0);
      n++;
    }
    expect(n).toBe(2 * 30);
  });

  it("a body is the lying Sleeper's still picture; a twitch moves the hand and nothing else", () => {
    for (const look of LOOKS) {
      const body = game(look, { pose: "body", k: 0, ext: 3.05 });
      expect(differ(body, game(look, { pose: "lie", k: 0, ext: 3.05 }))).toBe(0);
      const px = body.length;
      for (const p of PICS.filter((q) => q.pose === "lie")) {
        const d = differ(body, game(look, p));
        expect(d, p.key).toBeGreaterThan(40);
        expect(d / px, p.key).toBeLessThan(0.03);
      }
    }
  });
});
