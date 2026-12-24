/** The game's own bodies, for scale and for the action stages: survivor (blue / orange jacket look), walker, runner, brute, turret-like box. */
import { drawWalker2, drawRunner2 } from "../../../../apps/client/src/render/city/commonzArt";
import { drawBrute, setArtPixel } from "../../../../apps/client/src/render/city/bruteArt";
import { drawSurvivor } from "../../../../apps/client/src/render/city/spriteArt";
import { bake, type Baked, type G } from "./lib";
interface Ref { r: number; ext: number; seed: number; draw(c: G, r: number, k: number): void; frames: number }
export const REFS: Record<string, Ref> = {
  "ref:survivor": { r: 0.4, ext: 1.08, seed: 1, frames: 1, draw: (c, r) => drawSurvivor(c, r) },
  "ref:walker": { r: 0.35, ext: 0.62, seed: 2, frames: 10, draw: (c, r, k) => drawWalker2(c, r, 0, k) },
  "ref:runner": { r: 0.35, ext: 0.53, seed: 3, frames: 10, draw: (c, r, k) => drawRunner2(c, r, 0, k) },
  "ref:brute": { r: 0.6, ext: 0.9, seed: 4, frames: 1, draw: (c, r) => { setArtPixel(0.6 / r); drawBrute(c, r, 0, false); } },
};
export const bakeRef = (id: string, k: number, ppm: number): Baked => {
  const f = REFS[id];
  if (!f) throw new Error("no ref " + id);
  return bake((c, m) => f.draw(c, f.r * m, k), f.r, f.ext, f.seed, ppm);
};
