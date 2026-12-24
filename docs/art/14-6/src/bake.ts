/** Bundled into the build's bake page: lights every picture of the plan, bakes the extras, measures. See build.mjs. */
import "../../14-5/src/bake"; // for `bakePeople` and `bakeGround`: the same street as the 14.5 page
import { LIGHT_DIR } from "../../../../apps/client/src/render/city/palette";
import { NIGHT_DARKEN } from "../../../../apps/client/src/render/city/raisedLook";
import { relightCharSteps } from "../../../../apps/client/src/render/city/charRelight";
import { drawScreamer } from "../../../../apps/client/src/render/city/screamerArt";
import { drawWalker2 } from "../../../../apps/client/src/render/city/commonzArt";
import type { G } from "../../../../apps/client/src/render/city/lootObjects";
import { at, groupShadow, renderGroup, type Group, type Look } from "../../14-5/src/kit";
import { BASICS, type Hurt } from "./basic";
import { MOUNT, asTake, first, layerGroups, partGlow, partGroups, turret, type LayerId, type LookId, type PartId } from "./smart";
import { GUN_PARTS } from "./smart";
import { AT, NUM } from "./plan";
import { TAKES, type Take } from "./takes";

const W = window as unknown as Record<string, unknown>;
const RM = 130; // px per metre: 3.6 x the game's
const FR = 2.4;
const TAU = Math.PI * 2;
const make = (w: number, h: number): HTMLCanvasElement => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
const ctx = (c: HTMLCanvasElement): G => c.getContext("2d", { willReadFrequently: true }) as G;
const data = (c: HTMLCanvasElement): Uint8ClampedArray => ctx(c).getImageData(0, 0, c.width, c.height).data;
const bbox = (c: HTMLCanvasElement, lim = 2): [number, number, number, number] | null => {
  const a = data(c);
  let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (a[(y * c.width + x) * 4 + 3]! > lim) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : [x0, y0, x1 + 1, y1 + 1];
};
/** Only the piece of the frame the shapes need: the light costs per pixel. */
function snug(d: Group, rm = RM): Group {
  const k = 50;
  const c = make(2.4 * k, 2.4 * k);
  const g = ctx(c);
  g.translate(1.2 * k, 1.2 * k);
  g.scale(k, k);
  g.fillStyle = g.strokeStyle = "#000";
  d.parts.forEach((p) => p.shape(g));
  const b = bbox(c, 0)!;
  const q = (v: number): number => Math.round((v / k - 1.2) * rm) / rm;
  return { ...d, box: [q(b[0] - 3), q(b[1] - 3), q(b[2] + 3), q(b[3] + 3)] };
}
/** Brightness of a picture's edges towards the light against those away from it (over 1 = lit from the upper left). */
function lightOf(i: HTMLCanvasElement): number {
  const c = make(i.width + 8, i.height + 8);
  ctx(c).drawImage(i, 4, 4);
  const a = data(c);
  const w = c.width;
  const al = (x: number, y: number): number => a[(y * w + x) * 4 + 3]!;
  let on = 0, onN = 0, off = 0, offN = 0;
  for (let y = 3; y < c.height - 3; y++) for (let x = 3; x < w - 3; x++) {
    if (al(x, y) < 200) continue;
    const gx = al(x - 2, y) - al(x + 2, y), gy = al(x, y - 2) - al(x, y + 2);
    const m = Math.hypot(gx, gy);
    if (m < 120) continue;
    const d = (gx * LIGHT_DIR.x + gy * LIGHT_DIR.y) / m;
    const q = (y * w + x) * 4;
    const l = a[q]! + a[q + 1]! + a[q + 2]!;
    if (d < -0.6) { on += l; onN++; } else if (d > 0.6) { off += l; offN++; }
  }
  return onN && offN ? on / onN / Math.max(1, off / offN) : 1;
}
const LIGHT: Record<string, number[]> = {};
/** One lit picture with the shadows it throws, at the night level of the street, `wear` darker. */
function picture(groups: readonly Group[], wear = 0, key?: string): { c: HTMLCanvasElement; ox: number; oy: number } {
  const n = Math.round(FR * RM);
  const c = make(n, n);
  const g = ctx(c);
  g.translate(n / 2, n / 2);
  g.scale(RM, RM);
  for (const raw of groups) {
    const d = snug(raw);
    groupShadow(g, d, { w: FR, h: FR } as Look, RM);
    const i = renderGroup(d, RM);
    if (key && raw.z > 0.045) (LIGHT[`${key}|${raw.name}`] ??= []).push(Math.round(lightOf(i) * 100) / 100);
    g.drawImage(i, d.box[0], d.box[1], d.box[2] - d.box[0], d.box[3] - d.box[1]);
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = "source-atop";
  g.fillStyle = `rgba(14,18,30,${NIGHT_DARKEN * 0.8 + wear})`;
  g.fillRect(0, 0, n, n);
  const b = bbox(c)!;
  const o = make(b[2] - b[0], b[3] - b[1]);
  ctx(o).drawImage(c, -b[0], -b[1]);
  return { c: o, ox: b[0] / RM - FR / 2, oy: b[1] / RM - FR / 2 };
}
/** A whole turret at `k` px per metre: body and light apart (as `stage.ts › bake`, but only the pixels it needs). */
function whole(t: Take, k: number, wear = 0): { base: HTMLCanvasElement; glow: HTMLCanvasElement } {
  const n = Math.round(FR * k);
  const base = make(n, n);
  const g = ctx(base);
  g.translate(n / 2, n / 2);
  g.scale(k, k);
  for (const raw of t.groups({ gun: 0, brain: 0, hurt: false, light: 1 })) {
    const d = snug(raw, k);
    groupShadow(g, d, { w: FR, h: FR } as Look, k);
    g.drawImage(renderGroup(d, k), d.box[0], d.box[1], d.box[2] - d.box[0], d.box[3] - d.box[1]);
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = "source-atop";
  g.fillStyle = `rgba(14,18,30,${NIGHT_DARKEN * 0.8 + wear})`;
  g.fillRect(0, 0, n, n);
  const glow = make(n, n);
  const l = ctx(glow);
  l.translate(n / 2, n / 2);
  l.scale(k, k);
  l.globalCompositeOperation = "lighter";
  t.glow(l, { gun: 0, brain: 0, hurt: false, light: 1 });
  return { base, glow };
}
export type Rect = readonly [number, number, number, number, number, number]; // x, y, w, h in the sheet (px); its corner from the pin (m)
export interface Sheet { url: string; rects: Rect[]; rm: number }
function sheetOf(pics: { c: HTMLCanvasElement; ox: number; oy: number }[], q = 0.86): Sheet {
  const maxW = 1000;
  const order = pics.map((_, i) => i).sort((a, b) => pics[b]!.c.height - pics[a]!.c.height);
  const rects: Rect[] = [];
  let x = 0, y = 0, row = 0, w = 0;
  for (const i of order) {
    const p = pics[i]!;
    if (x + p.c.width > maxW) { x = 0; y += row + 2; row = 0; }
    rects[i] = [x, y, p.c.width, p.c.height, Math.round(p.ox * 1e4) / 1e4, Math.round(p.oy * 1e4) / 1e4];
    x += p.c.width + 2;
    w = Math.max(w, x);
    row = Math.max(row, p.c.height);
  }
  const o = make(w, y + row);
  const g = ctx(o);
  pics.forEach((p, i) => g.drawImage(p.c, rects[i]![0], rects[i]![1]));
  return { url: o.toDataURL("image/webp", q), rects, rm: RM };
}
const N = NUM.angles;
const angles = Array.from({ length: N }, (_, i) => (i / N) * TAU);
const WEAR = 0.06;
/** `job`: "0gun", "0mount1", "1base2", "part0/1", "old1" … */
export const JOBS: readonly string[] = [
  ...[0, 1].flatMap((l) => [`${l}gun0`, `${l}arm0`, `${l}cable0`, ...[0, 1, 2].flatMap((h) => [`${l}mount${h}`, `${l}base${h}`])]),
  ...[0, 1].flatMap((p) => [0, 1, 2].map((h) => `part${p}/${h}`)), "old0", "old1",
];
W.jobs = () => JOBS;
W.bakeJob = (job: string): Sheet => {
  if (job.startsWith("part")) {
    const [p, h] = [Number(job[4]) as PartId, Number(job[6]) as Hurt];
    return sheetOf(angles.map((a) => picture(partGroups(p, a, h), h * WEAR, job)));
  }
  if (job.startsWith("old")) {
    const floor = new Set(["planks", "plate", "ring", "barrel", "head"]);
    return sheetOf(angles.map((a) => picture(TAKES[Number(job[3])]!.groups({ gun: 0, brain: a, hurt: false, light: 1 }).filter((d) => !floor.has(d.name)))), 0.8);
  }
  const look = Number(job[0]) as LookId;
  const layer = job.slice(1, -1) as LayerId;
  const h = Number(job.slice(-1)) as Hurt;
  return sheetOf((layer === "base" ? [0] : angles).map((a) => picture(layerGroups(look, layer, a, h), h * WEAR, job)));
};
W.lightTable = () => LIGHT;
W.bakeGlow = () => [0, 1, 2, 3].map((i) => { // camera, camera torn, dish, dish bent; then the first proposal's two
  const m = 1.7, k = 100;
  const c = make(m * k, m * k);
  const g = ctx(c);
  g.translate((m * k) / 2, (m * k) / 2);
  g.scale(k, k);
  g.globalCompositeOperation = "lighter";
  partGlow(g, (i >> 1) as PartId, i % 2 === 1);
  return { url: c.toDataURL("image/webp", 0.9), m };
}).concat([0, 1].map((i) => {
  const m = 1.9, k = 80;
  const c = make(m * k, m * k);
  const g = ctx(c);
  g.translate((m * k) / 2, (m * k) / 2);
  g.scale(k, k);
  g.globalCompositeOperation = "lighter";
  TAKES[i]!.glow(g, { gun: 0, brain: 0, hurt: false, light: 1 });
  return { url: c.toDataURL("image/webp", 0.9), m };
}));

/* ---------------------------------------------------------------- close-ups: the first proposal, and now */
W.bakeClose = (look: LookId) => {
  const k = 260, m = 1.72;
  const D = Math.PI / 180;
  const out: Record<string, string> = {};
  for (const part of [0, 1] as const) for (const now of [0, 1]) {
    const g0 = 20 * D, b0 = -55 * D;
    const t = now ? asTake(look, part, g0, b0, 0, 1) : first(look, part, g0, b0, 1);
    const pics = whole(t, k);
    const c = make(m * k, m * k);
    const g = ctx(c);
    g.drawImage(pics.base, (c.width - pics.base.width) / 2 - 12, (c.height - pics.base.height) / 2 + 8);
    const l = make(c.width, c.height);
    ctx(l).drawImage(pics.glow, (c.width - pics.glow.width) / 2 - 12, (c.height - pics.glow.height) / 2 + 8);
    // two pictures: the page lays the light on its own street
    out[`${look}${part}${now}`] = c.toDataURL("image/webp", 0.86);
    out[`${look}${part}${now}l`] = l.toDataURL("image/webp", 0.8);
  }
  return { m, out };
};

/* ---------------------------------------------------------------- how much of the gun is covered */
const MK = 150;
function mask(groups: readonly Group[], turnBy = 0, x = 0, y = 0): Uint8Array {
  const n = Math.ceil(2.2 * MK);
  const c = make(n, n);
  const g = ctx(c);
  g.translate(n / 2, n / 2);
  g.scale(MK, MK);
  g.fillStyle = g.strokeStyle = "#000";
  for (const d of groups) for (const p of d.parts) at(x, y, turnBy, p.shape)(g);
  const a = data(c);
  const o = new Uint8Array(n * n);
  for (let i = 0; i < o.length; i++) o[i] = a[i * 4 + 3]! > 127 ? 1 : 0;
  return o;
}
/** The share of `of` (what shows of it without a part) that `by` hides. */
const share = (of: Uint8Array, by: Uint8Array): number => { let n = 0, c = 0; for (let i = 0; i < of.length; i++) if (of[i]) { n++; if (by[i]) c++; } return n ? c / n : 0; };
/** Only the angle BETWEEN gun and part matters (turning both turns the whole picture): 360 steps are the full turn of both. */
W.covered = () => {
  const arms = [0, 1].map((l) => mask([...layerGroups(l as LookId, "arm", 0, 0), ...layerGroups(l as LookId, "cable", 0, 0)]));
  const out: Record<string, { worst: number; mean: number; at: number; front: number; headWorst: number; headMean: number; reach: number; every: number[] }> = {};
  for (const look of [0, 1] as const) {
    const lay = BASICS[look]!.layers(0, 0, 0);
    const tops = [...lay.low, ...lay.mid, ...lay.top];
    const names = GUN_PARTS[look];
    const gun = new Uint8Array(mask([]).length);
    for (const [i, d] of tops.entries()) { // what shows: not under a later group of the turret itself
      if (!names.includes(d.name)) continue;
      const own = mask([d]);
      const over = mask(tops.slice(i + 1).filter((x) => !names.includes(x.name)));
      own.forEach((v, j) => { if (v && !over[j]) gun[j] = 1; });
    }
    const head = mask(tops.filter((d) => ["barrel", "lid", "cheeks", "shield", "cradle", "drums", "rifle", "seat"].includes(d.name)));
    for (const part of [0, 1] as const) for (const now of [0, 1]) {
      const all = Array.from({ length: 360 }, (_, i) => {
        const r = (i * Math.PI) / 180;
        const m = now ? mask(partGroups(part, 0, 0), r, ...MOUNT) : mask(TAKES[part]!.groups({ gun: 0, brain: 0, hurt: false, light: 1 }).filter((d) => !["planks", "plate", "ring", "barrel", "head"].includes(d.name)), r);
        // the bracket and cable lie UNDER BT-B's rifle: only what is above the gun can hide it
        const top = now ? m.slice() : m;
        if (now) arms[look]!.forEach((v, j) => { if (v) { m[j] = 1; if (look === 0) top[j] = 1; } });
        let far = 0;
        const n = Math.sqrt(m.length);
        m.forEach((v, j) => { if (v) { const dx = (j % n) - n / 2 + 0.5, dy = Math.floor(j / n) - n / 2 + 0.5; far = Math.max(far, dx * dx + dy * dy); } });
        far = Math.sqrt(far) / MK;
        return { g: share(gun, top), h: share(head, m), far };
      });
      const gs = all.map((x) => x.g);
      const worst = Math.max(...gs);
      const r3 = (v: number): number => Math.round(v * 1000) / 1000;
      out[`${look}${part}${now}`] = { worst: r3(worst), mean: r3(gs.reduce((a, b) => a + b, 0) / 360), at: gs.indexOf(worst), front: r3(gs[0]!), headWorst: r3(Math.max(...all.map((x) => x.h))), headMean: r3(all.reduce((a, b) => a + b.h, 0) / 360), reach: r3(Math.max(...all.map((x) => x.far))), every: gs.filter((_, i) => i % 5 === 0).map(r3) };
    }
  }
  // the same for a damaged part (knocked aside), and for the health bar at every angle of the gun
  const bad = Math.max(...[0, 1].flatMap((look) => [0, 1].flatMap((part) => {
    const names = GUN_PARTS[look as LookId];
    const gun = mask(layerGroups(look as LookId, "gun", 0, 2).filter((d) => names.includes(d.name)).concat(look === 0 ? layerGroups(0, "mount", 0, 2).filter((d) => d.name === "cheeks") : []));
    return Array.from({ length: 360 }, (_, i) => share(gun, mask([...partGroups(part as PartId, 0, 2)], (i * Math.PI) / 180, ...MOUNT)));
  })));
  const barAt = (y: number): number => Math.max(...[0, 1].flatMap((look) => {
    const names = GUN_PARTS[look as LookId];
    return Array.from({ length: 180 }, (_, i) => {
      const a = (i * Math.PI) / 90;
      const tops = turret(look as LookId, undefined, a, a, 0);
      const under = look === 0 ? mask(tops.filter((d) => d.name === "lid")) : null;
      const gun = mask(tops.filter((d) => names.includes(d.name)));
      if (under) under.forEach((v, j) => { if (v) gun[j] = 0; });
      const n = Math.sqrt(gun.length);
      let c = 0, all = 0;
      gun.forEach((v, j) => { if (!v) return; all++; const px = ((j % n) - n / 2) / MK, py = (Math.floor(j / n) - n / 2) / MK; if (Math.abs(px) <= NUM.bar.w / 2 + 0.02 && Math.abs(py - y) <= NUM.bar.h / 2 + 0.02) c++; });
      return c / all;
    });
  }));
  const r3 = (v: number): number => Math.round(v * 1000) / 1000;
  return { out, bad: r3(bad), bar: { now: r3(barAt(0)), edge: r3(barAt(0.43)), new: r3(barAt(NUM.bar.y)) } };
};

/* ---------------------------------------------------------------- the others, and the flash */
function body(draw: (g: G, r: number) => void, ext: number, px: number, a: number): string {
  const n = Math.ceil(2 * ext * px) * 2;
  const c = make(n, n);
  const g = ctx(c);
  g.translate(n / 2, n / 2);
  g.rotate(a);
  draw(g, px * 2);
  const it = relightCharSteps(c, n / 2, 2, px * 2, 907, make as never);
  let r = it.next();
  while (!r.done) r = it.next();
  return r.value.base.toDataURL("image/webp", 0.88);
}
const face = (p: readonly [number, number]): number => Math.atan2(-p[1], -p[0]);
/** Everyone looks at the turret. Half sizes: Walker 1.55 radii, Screamer 1.7. */
W.bakeFoes = () => ({
  walker: Array.from({ length: 10 }, (_, i) => body((g, r) => drawWalker2(g, r, 0, i / 10), 1.55, 40, face(AT.walker))),
  biter: Array.from({ length: 10 }, (_, i) => body((g, r) => drawWalker2(g, r, 1, i / 10), 1.55, 40, face(AT.biter))),
  calm: body((g, r) => drawScreamer(g, r, 0, "walk", 0.25), 1.7, 40, face(AT.screamer)),
  warn: body((g, r) => drawScreamer(g, r, 0, "warn", 0), 1.7, 40, face(AT.screamer)),
});
W.flash = async (webp: string, frames: { x: number; y: number; w: number; h: number; ox: number; oy: number; sw: number; sh: number }[]) => {
  const im = new Image();
  im.src = webp;
  await im.decode();
  return frames.map((f) => { const c = make(f.sw, f.sh); ctx(c).drawImage(im, f.x, f.y, f.w, f.h, f.ox, f.oy, f.w, f.h); return c.toDataURL("image/webp", 0.92); });
};
/** Contact sheet, for looking at it while building. */
W.sheet = (look: LookId, part: PartId | -1, list: readonly (readonly [number, number, number])[], k: number) => list.map(([a, b, h]) => {
  const D = Math.PI / 180;
  const p = whole(asTake(look, part === -1 ? undefined : part, a * D, b * D, h as Hurt, h === 2 ? NUM.light.bad : 1), k, h * WEAR);
  const c = make(p.base.width, p.base.height);
  const g = ctx(c);
  g.fillStyle = "#25292d";
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(p.base, 0, 0);
  g.globalCompositeOperation = "lighter";
  g.drawImage(p.glow, 0, 0);
  return c.toDataURL("image/png");
});
