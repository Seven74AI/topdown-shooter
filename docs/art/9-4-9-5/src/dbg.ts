import { drawCrawler2, drawRunner2, drawWalker2 } from "../../../../apps/client/src/render/city/commonzArt";
import { drawZombie } from "../../../../apps/client/src/render/city/spriteArt";
import { drawBloater } from "../../../../apps/client/src/render/city/bloaterArt";
const T: [string, number, number, number, (g: CanvasRenderingContext2D, r: number, v: number) => void][] = [
  ["walker", 0.35, 1, 0, (g, r, v) => drawWalker2(g, r, v, 0)],
  ["runner", 0.35, 1, 0, (g, r, v) => drawRunner2(g, r, v, 0)],
  ["crawler", 0.35, 1, 0, (g, r, v) => drawCrawler2(g, r, v, 0)],
  ["spitter", 0.35, 1.7, 0.02, (g, r, v) => drawZombie(g, "spitter", r, v, false)],
  ["spitterW", 0.35, 1.7, 0.02, (g, r, v) => drawZombie(g, "spitter", r, v, true)],
  ["brute", 0.6, 1, 0, (g, r, v) => drawZombie(g, "brute", r, v, false)],
  ["bruteW", 0.6, 1, 0, (g, r, v) => drawZombie(g, "brute", r, v, true)],
  ["bloater", 0.5, 1, 0, (g, r, v) => drawBloater(g, r, v, 0)],
];
const v = Number(new URLSearchParams(location.search).get("v") ?? 0);
for (const [name, refR, sc, cyRef, fn] of T) {
  const k = 500;
  const c = document.createElement("canvas");
  c.width = 600; c.height = 700;
  const g = c.getContext("2d")!;
  g.fillStyle = "#444"; g.fillRect(0, 0, 600, 700);
  const cx = 300, cy = 350;
  g.setTransform(0, -1, -1, 0, cx, cy);
  fn(g, (k * refR) / sc, v);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.strokeStyle = "rgba(0,255,255,0.35)"; g.fillStyle = "#0ff"; g.font = "10px sans-serif"; g.lineWidth = 1;
  for (let i = -6; i <= 6; i++) {
    const x = cx + i * 0.1 * k; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 700); g.stroke(); g.fillText((i / 10).toFixed(1), x + 2, 10);
    const y = cy - (i * 0.1 - 0) * k; g.beginPath(); g.moveTo(0, y); g.lineTo(600, y); g.stroke(); g.fillText((i / 10 + cyRef).toFixed(2), 2, y - 2);
  }
  g.fillStyle = "#fff"; g.font = "16px sans-serif"; g.fillText(name + " v" + v, 400, 690);
  document.body.appendChild(c);
}
