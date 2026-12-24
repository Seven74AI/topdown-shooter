/** Bundled into the build's bake page: draws and relights every picture, runs the checks. See build.mjs. */
import { artKit } from "../../../../apps/client/src/render/city/bruteArt";
import { relightCharSteps } from "../../../../apps/client/src/render/city/charRelight";
import { drawWalker2 } from "../../../../apps/client/src/render/city/commonzArt";
import { drawRiot, drawScreamer, withMode, type ElMode, type G, type RiotKey, type ScreamKey } from "./models";
import { ACTIONS, LOOKS, PICS, REF_R, WALK_MOVERS, WALK_N, orderOf, planAt, type Pic, type TypeId } from "./plan";
import { TAKES } from "./takes";

const make = (w: number, h: number): HTMLCanvasElement => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
};
type Draw = (g: G, r: number) => void;
const drawPic = (type: TypeId, look: number, p: Pic): Draw => (g, r) => (type === "screamer" ? drawScreamer(g, r, look, p.k as ScreamKey, p.ph) : drawRiot(g, r, look, p.k as RiotKey, p.ph));
/** Facing down the page, so the light comes from the upper left of what you see. */
function plain(draw: Draw, ext: number, px: number, ss = 2): HTMLCanvasElement {
  const n = Math.ceil(2 * ext * px) * ss;
  const c = make(n, n);
  const g = c.getContext("2d", { willReadFrequently: true }) as G;
  g.translate(n / 2, n / 2);
  g.rotate(Math.PI / 2);
  draw(g, px * ss);
  return c;
}
function lit(draw: Draw, ext: number, px: number): { url: string; glow: boolean } {
  const src = plain(draw, ext, px);
  const it = relightCharSteps(src, src.width / 2, 2, px * 2, 907, make as never);
  let r = it.next();
  while (!r.done) r = it.next();
  return { url: r.value.base.toDataURL("image/webp", 0.93), glow: r.value.glow !== null };
}
const data = (c: HTMLCanvasElement): Uint8ClampedArray => (c.getContext("2d") as G).getImageData(0, 0, c.width, c.height).data;
const W = window as unknown as Record<string, unknown>;

/** Page density: twice the game's 34 px per radius. */
W.bakePics = (type: TypeId, look: number) => {
  const out: Record<string, string> = {};
  const glows: string[] = [];
  for (const p of PICS[type]) {
    const r = lit(drawPic(type, look, p), p.ext, p.ext > 2 ? 60 : 84);
    out[p.key] = r.url;
    if (r.glow) glows.push(p.key);
  }
  return { out, glows };
};
W.bakePicked = () => {
  const out: Record<string, string> = {};
  for (const t of TAKES) if (!t.id.endsWith("-B")) for (const k of [false, true]) out[`${t.id}${k ? "x" : ""}`] = lit((g, r) => t.draw(g, r, t.v, k), t.ext, 84).url;
  return out;
};
W.bakeWalkers = () => [0, 1].map((v) => Array.from({ length: WALK_N }, (_, i) => lit((g, r) => drawWalker2(g, r, v, i / WALK_N), 1.55, 56).url));

/** The night street: worn asphalt, two cracks, one lamp's pool from the upper left. */
W.bakeGround = () => {
  const n = 512;
  const c = make(n, n);
  const g = c.getContext("2d") as G;
  g.fillStyle = "#23272b";
  g.fillRect(0, 0, n, n);
  const r = artKit.mulberry(41);
  const wrap = (x: number, y: number, rr: number, col: string, a: number): void => {
    for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) {
      if (x + dx + rr < 0 || x + dx - rr > n || y + dy + rr < 0 || y + dy - rr > n) continue;
      const q = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rr);
      q.addColorStop(0, `rgba(${col},${a})`);
      q.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = q;
      g.fillRect(x + dx - rr, y + dy - rr, 2 * rr, 2 * rr);
    }
  };
  for (let i = 0; i < 60; i++) wrap(r() * n, r() * n, 20 + r() * 70, r() < 0.5 ? "10,12,14" : "70,76,82", 0.12 + r() * 0.12);
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = r() < 0.5 ? `rgba(120,128,136,${0.05 + r() * 0.13})` : `rgba(4,5,6,${0.1 + r() * 0.2})`;
    g.fillRect(r() * n, r() * n, 1 + r() * 1.4, 1 + r() * 1.4);
  }
  return c.toDataURL("image/webp", 0.8);
};

/** The checks, on the plain drawing. */
W.runChecks = () => {
  const res: unknown[] = [];
  for (const type of ["screamer", "riot"] as const) for (const look of [0, 1]) {
    const code = LOOKS[type][look]!.code;
    const els = new Set<string>();
    const poses: { key: string; orderOk: boolean; order: string[]; cut: number; hidden: { el: string; seen: number }[] }[] = [];
    const seen: Record<string, Record<string, number>> = {};
    for (const p of PICS[type]) {
      const d = drawPic(type, look, p);
      const order: string[] = [];
      withMode({ kind: "log", out: order }, () => plain(d, p.ext, 8, 1));
      const want = orderOf(type, look, p.k);
      order.forEach((e) => els.add(e));
      const full = data(plain(d, p.ext, 40, 1));
      const n = Math.sqrt(full.length / 4);
      let cut = 0;
      for (let i = 0; i < n; i++) for (const q of [i, (n - 1) * n + i, i * n, i * n + n - 1]) if (full[q * 4 + 3]! > 8) cut++;
      // how much of each element shows once everything above it is drawn
      const masks = order.map((e) => data(plain((g, r) => withMode({ kind: "only", el: e } as ElMode, () => d(g, r)), p.ext, 40, 1)));
      const hidden = order.map((e, i) => {
        let own = 0;
        let vis = 0;
        for (let q = 3; q < full.length; q += 4) {
          if (masks[i]![q]! < 128) continue;
          own++;
          let top = true;
          for (let j = i + 1; j < order.length; j++) if (masks[j]![q]! > 240) { top = false; break; }
          if (top) vis++;
        }
        return { el: e, seen: own ? vis / own : 0 };
      });
      for (const h of hidden) (seen[h.el] ??= {})[p.key] = Math.round(h.seen * 100);
      poses.push({ key: p.key, orderOk: order.join() === want.join(), order, cut, hidden });
    }
    // consecutive walk pictures: which elements change
    const allowed = WALK_MOVERS[code]!;
    const names = [...new Set(orderOf(type, look, "walk"))];
    const px = 60;
    const steps: { from: number; to: number; moved: string[]; bad: string[]; px: number }[] = [];
    const cache = names.map((e) => Array.from({ length: WALK_N }, (_, i) => data(plain((g, r) => withMode({ kind: "only", el: e } as ElMode, () => drawPic(type, look, PICS[type][i]!)(g, r)), PICS[type][i]!.ext, px, 1))));
    const full = Array.from({ length: WALK_N }, (_, i) => plain(drawPic(type, look, PICS[type][i]!), PICS[type][i]!.ext, px, 1));
    const diff = (a: Uint8ClampedArray, b: Uint8ClampedArray, cb?: (i: number) => void): number => {
      let c = 0;
      for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i]! - b[i]!) + Math.abs(a[i + 1]! - b[i + 1]!) + Math.abs(a[i + 2]! - b[i + 2]!) + Math.abs(a[i + 3]! - b[i + 3]!) > 24) {
        c++;
        cb?.(i);
      }
      return c;
    };
    const strip: string[] = [];
    for (let i = 0; i < WALK_N; i++) {
      const j = (i + 1) % WALK_N;
      const moved = names.filter((_, e) => diff(cache[e]![i]!, cache[e]![j]!) > 0);
      const o = make(full[0]!.width, full[0]!.height);
      const g = o.getContext("2d") as G;
      g.drawImage(full[j]!, 0, 0);
      const img = g.getImageData(0, 0, o.width, o.height);
      for (let q = 0; q < img.data.length; q += 4) {
        const l = 40 + (img.data[q]! + img.data[q + 1]! + img.data[q + 2]!) / 5;
        img.data[q] = img.data[q + 1] = img.data[q + 2] = l;
      }
      const c = diff(data(full[i]!), data(full[j]!), (q) => {
        img.data[q] = 25;
        img.data[q + 1] = 227;
        img.data[q + 2] = 242;
        img.data[q + 3] = 255;
      });
      g.putImageData(img, 0, 0);
      strip.push(o.toDataURL("image/webp", 0.85));
      steps.push({ from: i, to: j, moved, bad: moved.filter((m) => !allowed.includes(m)), px: c });
    }
    const facing = ACTIONS[type].map((a) => { // every stretch of movement along the heading
      const runs: { t0: number; t1: number; d: number }[] = [];
      for (let t = 0; t < a.len - 0.01; t += 0.01) {
        const p0 = planAt(type, look, a.id, t);
        const v = p0.speed + (planAt(type, look, a.id, t + 0.01).fwd - p0.fwd) / 0.01;
        const d = v > 0.04 ? 1 : v < -0.04 ? -1 : 0;
        const l = runs[runs.length - 1];
        if (l && l.d === d) l.t1 = t + 0.01;
        else runs.push({ t0: t, t1: t + 0.01, d });
      }
      return { name: a.name, runs: runs.filter((r) => r.d !== 0 && r.t1 - r.t0 > 0.025) };
    });
    res.push({ type, look, code, elements: [...els], poses, seen, steps, strip, facing });
  }
  return res;
};
