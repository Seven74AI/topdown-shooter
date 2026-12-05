/**
 * Story 9.2 (PL-A): Downtown's materials atlas, rendered offline. Runs on a blank page in headless Chromium (driven by
 * `tools/art/cityMaterials.ts`, `npm run art:city`): every material tile of the game's `cityMaterials.ts` (the
 * approved page's `mat.ts`, ported), shelf-packed like the page's measure (tallest first, 2 px padding, ≤ 2048 wide).
 * Exposes `window.__cityMaterials` = { width, height, frames, webp }.
 */
import { MATERIAL_KEYS, makeMaterialTile, type Tile } from "../../../../apps/client/src/render/city/cityMaterials";

const W = 2048;
const PAD = 2;
const tiles: [string, Tile][] = MATERIAL_KEYS.map((k) => [k, makeMaterialTile(k)]);
tiles.sort((a, b) => b[1].canvas.height - a[1].canvas.height || (a[0] < b[0] ? -1 : 1));
let x = 0;
let y = 0;
let row = 0;
const frames: Record<string, { x: number; y: number; w: number; h: number; m: number }> = {};
for (const [k, t] of tiles) {
  if (x + t.canvas.width > W) {
    x = 0;
    y += row + PAD;
    row = 0;
  }
  frames[k] = { x, y, w: t.canvas.width, h: t.canvas.height, m: t.m };
  x += t.canvas.width + PAD;
  row = Math.max(row, t.canvas.height);
}
const width = Math.max(...Object.values(frames).map((f) => f.x + f.w));
const height = y + row;
const c = document.createElement("canvas");
c.width = width;
c.height = height;
const g = c.getContext("2d")!;
for (const [k, t] of tiles) g.drawImage(t.canvas, frames[k]!.x, frames[k]!.y);
(globalThis as unknown as { __cityMaterials: unknown }).__cityMaterials = { width, height, frames, webp: c.toDataURL("image/webp", 1) };
