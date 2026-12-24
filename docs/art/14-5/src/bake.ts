/** Bundled into the build's bake page: lights every part of every prop, bakes the extras and runs the checks. See build.mjs. */
import { artKit } from "../../../../apps/client/src/render/city/bruteArt";
import { relightCharSteps } from "../../../../apps/client/src/render/city/charRelight";
import { drawWalker2 } from "../../../../apps/client/src/render/city/commonzArt";
import { LIGHT_DIR } from "../../../../apps/client/src/render/city/palette";
import { drawGameSurvivor } from "../../../../apps/client/src/render/editorPreview";
import { DEFAULT_RESOLVED_LOOK } from "../../../../apps/client/src/render/city/survivorLook";
import type { G } from "../../../../apps/client/src/render/city/lootObjects";
import { bakeLook, groupShadow, renderGroup, type Group } from "./kit";
import { drawGlow, drawParts, lookOf, opsOf, picsOf, type Lib, type Pic } from "./models";
import { CODES, FRAME, HELD_U, MOVERS, ORDER, partsAt, type Code } from "./plan";

const RM = 120; // px per metre on the page: the game's art runs at about half of it
const SHADE_RM = 40; // shadows are soft
const make = (w: number, h: number): HTMLCanvasElement => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
};
const ctx = (c: HTMLCanvasElement): G => c.getContext("2d", { willReadFrequently: true }) as G;
const data = (c: HTMLCanvasElement): Uint8ClampedArray => ctx(c).getImageData(0, 0, c.width, c.height).data;
const W = window as unknown as Record<string, unknown>;

/* ---------------------------------------------------------------- the props' parts */

function shadeOf(d: Group, c: Code): { img: HTMLCanvasElement | null; at: Pic["shadeAt"] } {
  const look = { ...lookOf(c), w: 12, h: 9 };
  const s = make(look.w * SHADE_RM, look.h * SHADE_RM);
  const g = ctx(s);
  g.translate(s.width / 2, s.height / 2);
  g.scale(SHADE_RM, SHADE_RM);
  groupShadow(g, d, look, SHADE_RM);
  const a = data(s);
  let x0 = s.width, y0 = s.height, x1 = -1, y1 = -1;
  for (let y = 0; y < s.height; y++) for (let x = 0; x < s.width; x++) if (a[(y * s.width + x) * 4 + 3]! > 2) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 < 0) return { img: null, at: [0, 0, 1, 1] };
  const o = make(x1 - x0 + 1, y1 - y0 + 1);
  ctx(o).drawImage(s, -x0, -y0);
  return { img: o, at: [x0 / SHADE_RM - look.w / 2, y0 / SHADE_RM - look.h / 2, o.width / SHADE_RM, o.height / SHADE_RM] };
}
/** The ammo mark alone: what the printed tarp adds to the plain one, as paint with its own see-through. */
function markPic(withMark: HTMLCanvasElement, plain: HTMLCanvasElement): HTMLCanvasElement {
  const a = data(withMark);
  const b = data(plain);
  const o = make(plain.width, plain.height);
  const img = ctx(o).createImageData(o.width, o.height);
  const lum = (q: Uint8ClampedArray, i: number): number => q[i]! + q[i + 1]! + q[i + 2]!;
  const all: number[] = [];
  for (let i = 0; i < a.length; i += 4) if (lum(a, i) - lum(b, i) > 60) all.push(lum(a, i));
  all.sort((p, q) => p - q);
  const top = all[Math.floor(all.length * 0.6)] ?? 600;
  for (let i = 0; i < a.length; i += 4) {
    const k = Math.max(0, Math.min(1, (lum(a, i) - lum(b, i)) / Math.max(40, top - lum(b, i))));
    if (k < 0.06) continue;
    for (let j = 0; j < 3; j++) img.data[i + j] = Math.max(0, Math.min(255, (a[i + j]! - (1 - k) * b[i + j]!) / k));
    img.data[i + 3] = Math.round(k * 255);
  }
  ctx(o).putImageData(img, 0, 0);
  return o;
}
const LIBS: Partial<Record<Code, Record<string, Pic>>> = {};
/** Boxes cut a few drawings of the picks: here the frame grows until nothing is cut. */
const CUT: string[] = [];
function lit(d: Group, name: string): { img: HTMLCanvasElement; box: Group["box"] } {
  let box = d.box;
  for (let n = 0; n < 6; n++) {
    const img = renderGroup({ ...d, box }, RM);
    const a = data(img);
    const w = img.width;
    const h = img.height;
    let cut = 0;
    for (let x = 0; x < w; x++) cut += (a[x * 4 + 3]! > 40 ? 1 : 0) + (a[((h - 1) * w + x) * 4 + 3]! > 40 ? 1 : 0);
    for (let y = 0; y < h; y++) cut += (a[y * w * 4 + 3]! > 40 ? 1 : 0) + (a[(y * w + w - 1) * 4 + 3]! > 40 ? 1 : 0);
    if (!cut) return { img, box };
    if (!n) CUT.push(name);
    box = [box[0] - 0.1, box[1] - 0.1, box[2] + 0.1, box[3] + 0.1];
  }
  throw new Error("still cut: " + name);
}
W.bakeParts = (c: Code) => {
  const lib: Record<string, Pic> = {};
  const out: Record<string, unknown> = {};
  const src = picsOf(c);
  for (const [k, d] of Object.entries(src)) {
    const r = lit(d, `${c} ${k}`);
    const [x0, y0, x1, y1] = r.box;
    let img = r.img;
    if (k === "mark") img = markPic(renderGroup({ ...d, box: r.box }, RM), renderGroup({ ...(src.tarp as Group), box: r.box }, RM));
    const s = k === "mark" ? { img: null, at: [0, 0, 1, 1] as Pic["shadeAt"] } : shadeOf({ ...d, box: r.box }, c);
    const at: Pic["at"] = [x0, y0, x1 - x0, y1 - y0];
    lib[k] = { img, at, shade: s.img, shadeAt: s.at };
    out[k] = [img.toDataURL("image/webp", 0.86), at, s.img ? s.img.toDataURL("image/webp", 0.7) : "", s.at.map((v) => Math.round(v * 1000) / 1000)];
  }
  LIBS[c] = lib;
  return out;
};
W.cutFrames = () => CUT;

/* ---------------------------------------------------------------- people and street */

function person(draw: (g: G, r: number) => void, ext: number, px: number, turn: number): string {
  const n = Math.ceil(2 * ext * px) * 2;
  const c = make(n, n);
  const g = ctx(c);
  g.translate(n / 2, n / 2);
  g.rotate(turn);
  draw(g, px * 2);
  const it = relightCharSteps(c, n / 2, 2, px * 2, 907, make as never);
  let r = it.next();
  while (!r.done) r = it.next();
  return r.value.base.toDataURL("image/webp", 0.9);
}
/** Survivors looking out of the ring (turn in rad), then the same two on their way back in; Walkers going right. Half sizes: 2.4 and 1.55 radii. */
W.bakePeople = () => ({
  survivors: [0.5, 2.4, -1.2, 0.5 + Math.PI, -1.2 + Math.PI].map((a) => person((g, r) => drawGameSurvivor(g, r, DEFAULT_RESOLVED_LOOK), 2.4, 40, a)),
  walkers: Array.from({ length: 10 }, (_, i) => person((g, r) => drawWalker2(g, r, 0, i / 10), 1.55, 36, 0)),
});
W.bakeGround = () => { // the night street of the 14.3 page
  const n = 512;
  const c = make(n, n);
  const g = ctx(c);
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

/* ---------------------------------------------------------------- the checks */

function draw(c: Code, u: number, v: number, px: number, mode: Parameters<typeof drawParts>[4] = { kind: "show" }): HTMLCanvasElement {
  const l = lookOf(c);
  const o = make(Math.ceil(l.w * px), Math.ceil(l.h * px));
  const g = ctx(o);
  g.imageSmoothingQuality = "high";
  g.translate(o.width / 2, o.height / 2);
  g.scale(px, px);
  drawParts(g, c, LIBS[c] as Lib, opsOf(c, u, partsAt(c, u, v), v > 0 ? 1 : 0), mode);
  return o;
}
const differs = (a: Uint8ClampedArray, b: Uint8ClampedArray, i: number, lim: number): boolean => Math.abs(a[i]! - b[i]!) + Math.abs(a[i + 1]! - b[i + 1]!) + Math.abs(a[i + 2]! - b[i + 2]!) + Math.abs(a[i + 3]! - b[i + 3]!) > lim;
/** The prop with its lamps: what fills the bar can be light too (the vault's coils). */
function drawLit(c: Code, u: number, px: number): HTMLCanvasElement {
  const o = draw(c, u, 0, px);
  const l = make(o.width, o.height);
  const q = ctx(l);
  q.translate(o.width / 2, o.height / 2);
  q.scale(px, px);
  q.globalCompositeOperation = "lighter";
  drawGlow(q, c, u, partsAt(c, u, 0), { beacon: 1, work: 1, white: 0 });
  const g = ctx(o);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = "lighter";
  g.drawImage(l, 0, 0);
  g.globalCompositeOperation = "source-over";
  return o;
}
const STRIP_PX = 40;
/** Only the prop's own piece of street, so it fills the small picture. */
function cropped(c: Code, i: HTMLCanvasElement): HTMLCanvasElement {
  const [w, h, x, y] = FRAME[c];
  const o = make(Math.round(w * STRIP_PX), Math.round(h * STRIP_PX));
  ctx(o).drawImage(i, Math.round(o.width / 2 - x * STRIP_PX - i.width / 2), Math.round(o.height / 2 - y * STRIP_PX - i.height / 2));
  return o;
}
/** Brightness on a part's light side against its far side, from the slope of its outline. */
function lightOf(p: Pic): number {
  const i = p.img as HTMLCanvasElement;
  const w = i.width;
  const h = i.height;
  const c = make(w + 8, h + 8);
  ctx(c).drawImage(i, 4, 4, w, h);
  const a = data(c);
  const W2 = c.width;
  const al = (x: number, y: number): number => a[(y * W2 + x) * 4 + 3]!;
  let on = 0, onN = 0, off = 0, offN = 0;
  for (let y = 3; y < c.height - 3; y++) for (let x = 3; x < W2 - 3; x++) {
    if (al(x, y) < 200) continue;
    const gx = al(x - 2, y) - al(x + 2, y); // outward normal
    const gy = al(x, y - 2) - al(x, y + 2);
    const m = Math.hypot(gx, gy);
    if (m < 120) continue;
    const d = (gx * LIGHT_DIR.x + gy * LIGHT_DIR.y) / m; // >0: this edge looks away from the light
    const q = (y * W2 + x) * 4;
    const l = a[q]! + a[q + 1]! + a[q + 2]!;
    if (d < -0.5) { on += l; onN++; } else if (d > 0.5) { off += l; offN++; }
  }
  return onN && offN ? on / onN / Math.max(1, off / offN) : 1;
}
/** How much further a part's shadow reaches past it on the far side of the light than on the light side (m). */
function shadeDir(p: Pic): number {
  if (!p.shade) return 1;
  const box = (img: HTMLCanvasElement, at: readonly number[]): number[] => {
    const a = data(img);
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) if (a[(y * img.width + x) * 4 + 3]! > 24) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    return [at[0]! + (x0 / img.width) * at[2]!, at[1]! + (y0 / img.height) * at[3]!, at[0]! + (x1 / img.width) * at[2]!, at[1]! + (y1 / img.height) * at[3]!];
  };
  const b = box(p.img as HTMLCanvasElement, p.at);
  const s = box(p.shade as HTMLCanvasElement, p.shadeAt);
  return s[2]! - b[2]! - (b[0]! - s[0]!) + (s[3]! - b[3]!) - (b[1]! - s[1]!);
}
export const STATES: readonly { key: string; u: (c: Code) => number; v: number }[] = [
  { key: "idle", u: () => 0, v: 0 }, { key: "early", u: () => 0.12, v: 0 }, { key: "held", u: (c) => HELD_U[c], v: 0 }, { key: "late", u: () => 0.86, v: 0 }, { key: "done", u: () => 1, v: 1 },
];
W.runChecks = (c: Code) => {
  const l = lookOf(c);
  const lib = LIBS[c] as Lib;
  // 1. the picked pictures, still the same
  const same = [[0, 0, 0], [HELD_U[c], 0, 1], [1, 1, 2]].map(([u, v, s]) => {
    const a = data(bakeLook(l, s!, 60).base);
    const b = data(draw(c, u!, v!, 60));
    let n = 0;
    let px = 0;
    for (let i = 0; i < a.length; i += 4) {
      if (a[i + 3]! < 128 && b[i + 3]! < 128) continue;
      n++;
      if (differs(a, b, i, 110)) px++;
    }
    return Math.round((1000 * px) / n) / 10;
  });
  // 2. draw order, at every per cent and through the finishing beat
  const bad: string[] = [];
  const at: (readonly [number, number])[] = [...Array.from({ length: 501 }, (_, i) => [i / 500, 0] as const), ...Array.from({ length: 21 }, (_, i) => [1, i / 20] as const)];
  const used = new Set<string>();
  for (const [u, v] of at) {
    const els = opsOf(c, u, partsAt(c, u, v), v > 0 ? 1 : 0).map((o) => { used.add(o.pic); return o.el; });
    let last = -1;
    for (const e of els) {
      const i = ORDER[c].indexOf(e);
      if (i < last || i < 0) bad.push(`${e} at ${u}/${v}`);
      last = Math.max(last, i);
    }
  }
  // 3. how much of each part shows, per state
  const PX = 30;
  const states = STATES.map((s) => {
    const u = s.u(c);
    const els = ORDER[c].filter((e) => opsOf(c, u, partsAt(c, u, s.v), s.v).some((o) => o.el === e));
    const masks = els.map((e) => data(draw(c, u, s.v, PX, { kind: "only", el: e })));
    const seen = els.map((e, i) => {
      let own = 0, vis = 0;
      for (let q = 3; q < masks[0]!.length; q += 4) {
        if (masks[i]![q]! < 100) continue;
        own++;
        if (!masks.slice(i + 1).some((m) => m[q]! > 200)) vis++;
      }
      return { el: e, seen: own ? Math.round((100 * vis) / own) : 0 };
    });
    return { key: s.key, seen };
  });
  // 4. from one picture to the next: every 5 % something moves, and only what may
  const N = 20;
  const px: number[] = [];
  const moved = new Set<string>();
  const strip: string[] = [];
  const steps: string[][] = [];
  const shots = Array.from({ length: N + 1 }, (_, i) => drawLit(c, i / N, PX));
  const only = ORDER[c].map((e) => Array.from({ length: N + 1 }, (_, i) => data(draw(c, i / N, 0, PX, { kind: "only", el: e }))));
  for (let i = 0; i < N; i++) {
    const a = data(shots[i]!);
    const b = data(shots[i + 1]!);
    let n = 0;
    for (let q = 0; q < a.length; q += 4) if (differs(a, b, q, 40)) n++;
    px.push(n);
    const m = ORDER[c].filter((_, e) => { let k = 0; for (let q = 0; q < a.length; q += 4) if (differs(only[e]![i]!, only[e]![i + 1]!, q, 40)) k++; return k > 1; });
    m.forEach((e) => moved.add(e));
    steps.push(m);
  }
  for (let i = 0; i < 10; i++) {
    const big = cropped(c, drawLit(c, (i + 1) / 10, STRIP_PX));
    const a = data(cropped(c, drawLit(c, i / 10, STRIP_PX)));
    const g = ctx(big);
    const img = g.getImageData(0, 0, big.width, big.height);
    for (let q = 0; q < a.length; q += 4) {
      const diff = differs(a, img.data, q, 40);
      const l0 = 32 + (img.data[q]! + img.data[q + 1]! + img.data[q + 2]!) / 4.5;
      const k = img.data[q + 3]! / 255;
      img.data[q] = diff ? 25 : l0 * k + 32 * (1 - k);
      img.data[q + 1] = diff ? 227 : l0 * k + 37 * (1 - k);
      img.data[q + 2] = diff ? 242 : l0 * k + 42 * (1 - k);
      img.data[q + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    strip.push(big.toDataURL("image/webp", 0.8));
  }
  // 5. the light, on every picture of every part
  const src = picsOf(c);
  const light = Object.entries(lib).filter(([k]) => k !== "mark" && src[k]!.z > 0.05 && !src[k]!.shadowIn).map(([k, p]) => ({ pic: k, ratio: Math.round(lightOf(p) * 100) / 100, shade: Math.round(shadeDir(p) * 1000) / 1000 }));
  return { code: c, same, order: [...new Set(bad)], unused: Object.keys(lib).filter((k) => !used.has(k)), states, px, moved: [...moved], wrong: [...moved].filter((e) => !MOVERS[c].includes(e)), still: MOVERS[c].filter((e) => !moved.has(e)), steps, strip, light, pics: Object.keys(lib).length };
};
/** Contact sheet, for looking at it while building. */
W.sheet = (c: Code, list: readonly (readonly [number, number])[], px: number) => list.map(([u, v]) => {
  const o = draw(c, u, v, px);
  const g = ctx(o);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = "destination-over";
  g.fillStyle = "#2c3035";
  g.fillRect(0, 0, o.width, o.height);
  return o.toDataURL("image/png");
});
