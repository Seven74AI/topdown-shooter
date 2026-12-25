/**
 * Story 15.8: the Chained as the game draws them are the picked page's drawing (`docs/art/new-zombies`, looks RP-A, RP-B, RP-C) in
 * every picture, and nothing is cut by its frame. A real Canvas 2D in node (`@napi-rs/canvas`, tests only).
 */
import { createCanvas } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";
import { metres } from "../../../../../docs/art/new-zombies/src/lib";
import { zombie as page } from "../../../../../docs/art/new-zombies/src/z/rope";
import { zombie as leash } from "../../../../../docs/art/new-zombies/src/z/dog";
import { OWNER_LOOK, type ChainedPose, drawChained } from "./chainedArt";
import { drawDog } from "./chainedDogArt";
import { CHAINED_PICS, DOG_PICS, NEW_ZOMBIE_EXTENT_R, type ChainedPic } from "./newZombieFrames";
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
type Pic = Pick<ChainedPic, "pose" | "k" | "ext"> & { key: string };
const pics = (type: "chained" | "chained_dog", more: readonly ChainedPic[]): readonly Pic[] => [...Array.from({ length: 10 }, (_, i) => ({ key: `w${i}`, pose: "walk" as const, k: i / 10, ext: NEW_ZOMBIE_EXTENT_R[type] })), ...more];
/** The dog is drawn 8 cm further back than on the page: nose and rump as far from the middle, where bullets meet it. */
const BACK_M = 0.08;
/** The page's names of the four poses, for a person of a rope, an owner and a dog. */
const DOG_POSE: Readonly<Record<ChainedPose, string>> = { walk: "dog_trot", rage: "dog_rage", berserk: "dog_gallop", dead: "dog_dead" };
interface Body {
  name: string;
  pics: readonly Pic[];
  draw(g: G, p: Pic): void;
  page(g: never, p: Pic): void;
}
const BODIES: readonly Body[] = [
  ...[0, 1, 2, 3, 4, 5].map((v) => ({ name: `RP-${"ABC"[v >> 1]}, body ${(v & 1) + 1}`, pics: pics("chained", CHAINED_PICS), draw: (g: G, p: Pic) => drawChained(g, PX, v, p.pose, p.k), page: (g: never, p: Pic) => page.draw(g, v >> 1, `${p.pose}${(v & 1) + 1}`, p.k) })),
  ...[0, 1, 2].map((v) => ({ name: `DG-${"ABC"[v]}, owner`, pics: pics("chained", CHAINED_PICS), draw: (g: G, p: Pic) => drawChained(g, PX, OWNER_LOOK + v, p.pose, p.k), page: (g: never, p: Pic) => leash.draw(g, v, `owner_${p.pose}`, p.k) })),
  ...[0, 1, 2].map((v) => ({
    name: `DG-${"ABC"[v]}, dog`, pics: pics("chained_dog", DOG_PICS), draw: (g: G, p: Pic) => drawDog(g, PX, v, p.pose, p.k),
    page: (g: never, p: Pic) => {
      (g as unknown as G).translate(0, -BACK_M);
      leash.draw(g, v, DOG_POSE[p.pose], p.k);
    },
  })),
];

describe("Story 15.8: the drawings of the Chained", () => {
  for (const b of BODIES)
    it(`every picture of look ${b.name}, is the picked page's, and lies clear of its frame's edge`, () => {
      const seen: Uint8ClampedArray[] = [];
      for (const p of b.pics) {
        const d = raster(p.ext, (g) => b.draw(g, p));
        expect(differ(d, raster(p.ext, (g) => metres(g as never, PX / R_M, () => b.page(g as never, p)))), p.key).toBeLessThan(65); // (of 28,000 to 113,000: the rounding of a few edge pixels; the most is owner C's 61)
        const side = Math.sqrt(d.length / 4);
        let edge = 0;
        for (let i = 0; i < side; i++) for (const q of [i, (side - 1) * side + i, i * side, i * side + side - 1]) if ((d[q * 4 + 3] as number) > 8) edge++;
        expect(edge, `${p.key} touches its frame's edge`).toBe(0);
        for (const s of seen) if (s.length === d.length) expect(differ(s, d), `${p.key} is another picture`).toBeGreaterThan(20);
        seen.push(d);
      }
      expect(seen.length).toBe(10 + 18);
    });
});
