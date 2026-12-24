/** The working contact sheet of one zombie (shot.mjs): looks, poses, game size, actions' key moments, or the element inspector. */
import { zombie } from "@zombie";
import { bakeZombie, make, metres, poseK, recordLayers, setHighlight, type Baked, type G, type PoseDef } from "./lib";
import { REFS, bakeRef } from "./refs";
import { drawAction, put, street, type PicOf } from "./stage";
const q = new URLSearchParams(location.hash.slice(1));
const mode = q.get("mode") ?? "looks";
const onlyLook = q.get("look");
const z = zombie;
const looks = z.looks.map((_, i) => i).filter((i) => onlyLook === null || i === Number(onlyLook));
const PPM = Number(q.get("ppm") ?? 200);
const cache = new Map<string, Baked>();
const snap = (p: PoseDef, k: number): number => (p.loop ? Math.floor((((k % 1) + 1) % 1) * p.frames + 1e-6) % p.frames : Math.round(Math.min(1, Math.max(0, k)) * (p.frames - 1)));
const picOf = (ppm: number): PicOf => (frame, look, k, glow) => {
  const p = z.poses.find((x) => x.id === frame);
  const ref = REFS[frame];
  if (!p && !ref) throw new Error(`action uses unknown frame "${frame}"`);
  const i = p ? snap(p, k) : Math.floor((((k % 1) + 1) % 1) * (ref as { frames: number }).frames);
  const id = `${frame}/${look}/${i}/${ppm}`;
  let b = cache.get(id);
  if (!b) { b = p ? bakeZombie(z, look, p.id, poseK(p, i), ppm) : bakeRef(frame, i / (ref as { frames: number }).frames, ppm); cache.set(id, b); }
  const c = glow ? b.glow : b.base;
  return c ? { c, sx: 0, sy: 0, sw: c.width, sh: c.height, wM: 2 * (p ? z.extentM : (ref as { ext: number }).ext) } : null;
};
const out: HTMLCanvasElement[] = [];
const text = (g: G, s: string, x: number, y: number, col = "#f2b544", size = 14): void => { g.fillStyle = col; g.font = `600 ${size}px sans-serif`; g.fillText(s, x, y); };
const W = 1500;
function band(h: number): G { const c = make(W, h); const g = c.getContext("2d")!; g.fillStyle = "#14181c"; g.fillRect(0, 0, W, h); out.push(c); return g; }
if (mode === "looks") {
  const cell = Math.floor(W / looks.length);
  const h = Math.min(cell, 520);
  const g = band(h + 26);
  const pxm = Math.min(cell, h) / (2 * z.extentM * 1.04);
  looks.forEach((l, i) => { g.drawImage(street(cell - 6, h, 60), i * cell, 0); put(g, picOf(Math.max(PPM, Math.round(pxm))), { frame: z.poses[0]!.id, x: 0, y: 0, rot: -Math.PI / 2, k: 0.25 }, l, i * cell + cell / 2, h / 2, pxm); text(g, `${z.looks[l]!.code} ${z.looks[l]!.name}`, i * cell + 8, h + 18); });
  // game size, ×1 and ×3 (a 3× phone), among the others
  const g2 = band(330);
  g2.drawImage(street(W, 300, 108), 0, 0);
  const at = (f: string, l: number, x: number, y: number, m: number, rot: number, k = 0.25): void => put(g2, picOf(97), { frame: f, x: 0, y: 0, rot, k }, l, x, y, m);
  let x = 120;
  for (const l of looks) { at(z.poses[0]!.id, l, x, 150, 108, 0.4); x += Math.max(150, 2 * z.extentM * 108 * 0.9); }
  for (const f of ["ref:walker", "ref:survivor", "ref:brute"]) { at(f, 0, x + 40, 150, 108, 0.4); x += 180; }
  x = W - 330;
  g2.drawImage(street(330, 300, 36), x, 0);
  [["ref:walker", 40, 60], ["ref:runner", 90, 40], ["ref:survivor", 160, 150], ["ref:walker", 60, 230], ["ref:brute", 270, 230], ["ref:walker", 280, 60]].forEach(([f, a, b]) => at(f as string, 0, x + Number(a), Number(b), 36, Math.atan2(150 - Number(b), 160 - Number(a))));
  looks.forEach((l, i) => at(z.poses[0]!.id, l, x + 100 + i * 62, 100 + (i % 2) * 110, 36, 0.6 + i));
  text(g2, "3x phone density: looks, walker, survivor, brute", 8, 322); text(g2, "true size (36 px/m)", x + 8, 322);
} else if (mode === "poses") {
  for (const l of looks) for (const p of z.poses) {
    const n = Math.min(p.frames, 10);
    const cell = Math.min(300, Math.floor(W / Math.max(5, n)));
    const g = band(cell + 24);
    for (let j = 0; j < n; j++) { g.drawImage(street(cell - 4, cell, 60), j * cell, 0); put(g, picOf(PPM), { frame: p.id, x: 0, y: 0, rot: 0, k: poseK(p, j) }, l, j * cell + cell / 2, cell / 2, cell / (2 * z.extentM)); }
    text(g, `${z.looks[l]!.code} · ${p.id} (${p.frames} frames${p.loop ? ", loop" : ""})`, 8, cell + 17);
  }
} else if (mode === "actions") {
  for (const l of looks) for (const a of z.actions) {
    const n = a.keys.length;
    const v = a.view ?? [3.2, 1.8];
    const cell = Math.floor(W / Math.max(3, n));
    const pxm = (cell - 4) / (2 * v[0]);
    const h = Math.round(2 * v[1] * pxm);
    const g = band(h + 40);
    a.keys.forEach(([t, s], j) => { drawAction(g, picOf(150), a, t, l, j * cell, 0, cell - 4, h, pxm); text(g, `${t.toFixed(2)} s: ${s}`.slice(0, Math.floor(cell / 6.6)), j * cell + 4, h + 15, "#c9d1d9", 12); });
    text(g, `${z.looks[l]!.code} · ${a.name}`, 8, h + 34);
  }
} else if (mode === "layers") {
  // every element alone in cyan, in each pose (first look unless #look)
  const l = looks[0] as number;
  for (const p of z.poses) {
    const k = p.loop ? 0.25 : 1;
    const c0 = make(4, 4).getContext("2d")!;
    const seq = recordLayers(() => metres(c0, 10, () => z.draw(c0, l, p.id, k)));
    const names = [...new Set(seq)];
    const cell = 210;
    const per = Math.floor(W / cell);
    const g = band(Math.ceil(names.length / per) * (cell + 20) + 22);
    names.forEach((n, i) => {
      const s = make(cell - 6, cell - 6);
      const q2 = s.getContext("2d")!;
      q2.fillStyle = "#23282d"; q2.fillRect(0, 0, cell, cell);
      q2.translate((cell - 6) / 2, (cell - 6) / 2); q2.rotate(-Math.PI / 2);
      setHighlight(n); metres(q2, (cell - 6) / (2 * z.extentM), () => z.draw(q2, l, p.id, k)); setHighlight(null);
      const X = (i % per) * cell, Y = Math.floor(i / per) * (cell + 20);
      g.drawImage(s, X, Y);
      text(g, `${i + 1}. ${n}${z.elements[n] ? "" : "  (NO REASON IN elements!)"}`, X + 4, Y + cell + 8, z.elements[n] ? "#c9d1d9" : "#ff6a5a", 12);
    });
    text(g, `${z.looks[l]!.code} · ${p.id}: bottom to top`, 8, g.canvas.height - 6);
  }
}
// clipped frames: any opaque pixel on a frame's edge
const cut: string[] = [];
for (const [id, b] of cache) {
  const c = b.base, g = c.getContext("2d")!;
  const n = c.width;
  for (const [x, y, w, h] of [[0, 0, n, 1], [0, n - 1, n, 1], [0, 0, 1, n], [n - 1, 0, 1, n]] as const) { const d = g.getImageData(x, y, w, h).data; for (let i = 3; i < d.length; i += 4) if (d[i]! > 20) { cut.push(id); break; } }
}
document.body.dataset.cut = [...new Set(cut)].join(" ");
out.forEach((c) => { c.style.display = "block"; document.body.appendChild(c); });
document.body.dataset.done = "1";
