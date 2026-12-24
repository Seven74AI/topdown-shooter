/** Bakes one zombie's frames (or the reference bodies) into one picture: relit base + glow, for the page. */
import { zombie as z } from "@zombie";
import { bakeZombie, make, metres, poseK, recordLayers, type Baked } from "./lib";
import { REFS, bakeRef } from "./refs";
const refs = location.hash.includes("refs");
const PPM = 130;
type Item = { id: string; b: () => Baked; wM: number };
const items: Item[] = [];
if (refs) for (const [id, r] of Object.entries(REFS)) for (let i = 0; i < r.frames; i++) items.push({ id: `${id}/0/${i}`, b: () => bakeRef(id, i / r.frames, PPM), wM: 2 * r.ext });
else for (let l = 0; l < z.looks.length; l++) for (const p of z.poses) for (let i = 0; i < p.frames; i++) items.push({ id: `${p.id}/${l}/${i}`, b: () => bakeZombie(z, l, p.id, poseK(p, i), PPM), wM: 2 * z.extentM });
const frames: Record<string, number[]> = {};
const placed: { c: HTMLCanvasElement; x: number; y: number; sx: number; sy: number; w: number; h: number }[] = [];
const W = 4000;
let x = 0, y = 0, row = 0;
/** Crops to the drawn box and shelf-packs it. */
function add(id: string, c: HTMLCanvasElement, wM: number): void {
  const n = c.width;
  const d = c.getContext("2d")!.getImageData(0, 0, n, n).data;
  let x0 = n, y0 = n, x1 = -1, y1 = -1;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (d[(j * n + i) * 4 + 3]! > 2) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; }
  if (x1 < 0) return;
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  if (x + w + 2 > W) { x = 0; y += row + 2; row = 0; }
  frames[id] = [x, y, w, h, x0, y0, n, wM];
  placed.push({ c, x, y, sx: x0, sy: y0, w, h });
  x += w + 2; row = Math.max(row, h);
}
for (const it of items) { const b = it.b(); add(it.id, b.base, it.wM); if (b.glow) add(it.id + "/g", b.glow, it.wM); }
const out = make(W, y + row);
const g = out.getContext("2d")!;
for (const p of placed) g.drawImage(p.c, p.sx, p.sy, p.w, p.h, p.x, p.y, p.w, p.h);
const layers: Record<string, string[]> = {};
if (!refs) for (const p of z.poses) { const c = make(4, 4).getContext("2d")!; layers[p.id] = [...new Set(recordLayers(() => metres(c, 10, () => z.draw(c, 0, p.id, p.loop ? 0.25 : 1))))]; }
(window as unknown as { __out: unknown }).__out = { url: out.toDataURL("image/webp", 0.88), meta: { frames, layers, w: out.width, h: out.height } };
document.body.dataset.done = "1";
