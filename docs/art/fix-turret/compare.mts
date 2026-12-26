// The stand-in against the real pictures, drawn in node: before | after | real, per look, and how far their colours are apart.
//   npx tsx docs/art/fix-turret/compare.mts <out.png> [<another checkout, whose stand-in is "before">]
import { writeFileSync } from "node:fs";
import { createCanvas } from "@napi-rs/canvas";
import * as F from "../../../apps/client/src/render/city/turretFrames.ts";
import { MOUNT, turn } from "../../../apps/client/src/render/city/turretDraw.ts";
const [out = "compare.png", other] = process.argv.slice(2);
const old = other ? ((await import(`${other}/apps/client/src/render/city/turretFrames.ts`)) as typeof F) : F;
type C2 = CanvasRenderingContext2D;
const mk = (w: number, h: number): HTMLCanvasElement => createCanvas(w, h) as unknown as HTMLCanvasElement;
const PX = 72, S = 176, BG = "#33363a";
const N = F.TURRET_ANGLES;
const bake = (code: F.TurretSheetCode, name: string): HTMLCanvasElement => { const it = F.turretPictureSteps(code, name, mk); let r = it.next(); while (!r.done) r = it.next(); return r.value.pic; };
const real = (g: C2, look: 0 | 1, part: -1 | 0 | 1, k: number): void => {
  const put = (code: F.TurretSheetCode, name: string, x = 0, y = 0): void => { const p = F.turretSheetSpec(code).pics.get(name)!; const c = bake(code, name); g.drawImage(c, x * PX - p.ox * c.width, y * PX - p.oy * c.height); };
  const c = F.lookSheet(look, 0), s = F.smartSheet(look);
  const [mx, my] = turn((k / N) * Math.PI * 2, MOUNT[0], MOUNT[1]);
  put(c, "base0");
  if (look === 0) { put(c, `gun${k}`); put(c, `mount${k}`); } else put(c, `mount${k}`);
  if (part >= 0) { put(s, `arm${k}`); put(s, `cable${k}`); }
  if (look === 1) put(c, `gun${k}`);
  if (part >= 0) put(F.partSheet(part as 0 | 1, 0), `part${k}`, mx, my);
};
const plain = (M: typeof F) => {
  const cv = mk(M.PLAIN_W, M.PLAIN_H);
  M.paintPlain(cv.getContext("2d") as C2);
  return (g: C2, look: 0 | 1, part: -1 | 0 | 1, k: number): void => {
    const a = (k / N) * Math.PI * 2;
    const put = (row: number, col: 0 | 1 | 2 | 3, ang: number, x = 0, y = 0): void => {
      const f = M.plainFrames().find((q) => q.name === M.plainFrame(row, col))!;
      const d = f.s * M.PLAIN_SCALE * PX;
      g.save(); g.translate(x * PX, y * PX); g.rotate(ang); g.drawImage(cv, f.x, f.y, f.s, f.s, -d / 2, -d / 2, d, d); g.restore();
    };
    put(look, 0, 0); put(look, 1, a);
    if (part >= 0) { put(look, 2, a); put(part, 3, a, ...turn(a, MOUNT[0], MOUNT[1])); }
  };
};
const LOOKS = [[0, -1], [1, -1], [0, 0], [0, 1], [1, 0], [1, 1]] as const;
const KS = [0, 5, 12, 17];
const way = [plain(old), plain(F), real];
const all = mk(S * way.length * KS.length + 12 * KS.length, S * LOOKS.length);
const G = all.getContext("2d") as C2;
G.fillStyle = "#000"; G.fillRect(0, 0, all.width, all.height);
const one = (f: (typeof way)[number], look: 0 | 1, part: -1 | 0 | 1, k: number): HTMLCanvasElement => { const c = mk(S, S); const g = c.getContext("2d") as C2; g.fillStyle = BG; g.fillRect(0, 0, S, S); g.translate(S / 2, S / 2); f(g, look, part, k); return c; };
LOOKS.forEach(([look, part], r) => {
  const err = [0, 0], mean = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  KS.forEach((k, i) => {
    const cs = way.map((f) => one(f, look, part, k));
    cs.forEach((c, j) => G.drawImage(c, (i * way.length + j) * S + i * 12, r * S));
    const px = cs.map((c) => (c.getContext("2d") as C2).getImageData(S / 2 - 45, S / 2 - 45, 90, 90).data);
    const n = 90 * 90 * KS.length;
    for (let q = 0; q < px[0]!.length; q++) { if (q % 4 === 3) continue; for (const j of [0, 1]) err[j]! += Math.abs(px[j]![q]! - px[2]![q]!) / n / 3; for (const j of [0, 1, 2]) mean[j]![q % 4]! += px[j]![q]! / n; }
  });
  console.log(`look ${"AB"[look]} part ${part < 0 ? "-" : part}: mean colour before ${mean[0]!.map(Math.round)}, after ${mean[1]!.map(Math.round)}, real ${mean[2]!.map(Math.round)}; mean difference per pixel from the real one: before ${err[0]!.toFixed(1)}, after ${err[1]!.toFixed(1)}`);
});
writeFileSync(out, (all as unknown as { toBuffer(t: string): Buffer }).toBuffer("image/png"));
const c0 = mk(F.PLAIN_W, F.PLAIN_H).getContext("2d") as C2;
const ts = Array.from({ length: 50 }, () => { const t = performance.now(); F.paintPlain(c0); c0.getImageData(0, 0, 1, 1); return performance.now() - t; }).sort((a, b) => a - b);
console.log("paintPlain in node: median", ts[25]!.toFixed(2), "ms");
