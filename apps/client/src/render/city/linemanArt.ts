/**
 * Story 15.6: the Lineman's three looks (designer 2026-12-24: LM-D the electrician, LM-H the foreman, LM-I the apprentice), walking,
 * feeding, striking and falling, ported unchanged from the picked page (`docs/art/new-zombies/src/z/lineman.ts` and
 * `lineman-parts.ts`; metres, facing +y; `drawLineman` takes the game's convention: `r` px, facing +x).
 *
 * Driving idea: an electrician, electrocuted at work: the live cable is now part of the body. Always the same: hard hat, orange
 * rubber gloves to the elbow, one tight bundle of cable sunk into the back that leaves as a tail with three bare ends. The only
 * light is the current at the bare copper ends; dead, they go out one by one, the last as the machines come back.
 */
import { ramp } from "../animSample";
import { outline } from "./bodyKit";
import { artKit } from "./bruteArt";
import { armPts, claw, clipTo, fold, hx, L2, leg, lerpRig, limb, poly, sample, shape, soft, walkRig, type ArmR, type Rig } from "./linemanKit";
import { TAU, el, frame, px, type G, type Pt } from "./newZombieKit";
const { mulberry, E, R, blobPath, fillP, strokeP, part, skinTex, drawLimb, clothTex, lerp } = artKit;

export type LinemanPose = "walk" | "drain" | "strike" | "death";
/** The page's fall: this long (s), and when a bare end at place `s` (0 at the body, 1 the far end) goes dark in it. */
export const DEATH_PAGE_S = 2;
/** The three bare ends, how far out each is (0 to 1). */
export const END_AT = [0.55, 0.95, 0.75] as const;
export const endDarkS = (s: number): number => 0.6 + 1.35 * s;
const A2 = Math.PI / 2;

// ───────────── the parts ─────────────
const RUBBER = "#33363d";
const COPPER = "#ad6c42";
const ORANGE = "#bf5f22";

/** A path moved sideways by `off(t)`. */
function beside(p: readonly Pt[], off: (t: number) => number): Pt[] {
  return p.map(([x, y], i) => {
    const a = p[Math.max(0, i - 1)] as Pt, b = p[Math.min(p.length - 1, i + 1)] as Pt;
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, o = off(i / (p.length - 1));
    return [x - (dy / l) * o, y + (dx / l) * o];
  });
}
function strand(c: G, p: readonly Pt[], w: number, col = RUBBER): void {
  const q = poly(p);
  strokeP(c, q, "rgba(5,5,7,0.95)", w + 2 * px());
  strokeP(c, q, col, w);
  strokeP(c, q, "rgba(176,186,205,0.3)", w * 0.28);
}
/** Parallel strands pulled tight along one line, the middle ones on top. */
function bundle(c: G, p: readonly Pt[], n: number, w: number, pitch: (t: number) => number = () => 1): Pt[][] {
  const s = Array.from({ length: n }, (_, i) => beside(p, (t) => (i - (n - 1) / 2) * w * 1.12 * pitch(t)));
  const m = (n - 1) / 2;
  s.map((q, i) => ({ q, d: Math.abs(i - m) })).sort((a, b) => b.d - a.d).forEach(({ q, d }) => strand(c, q, w, d > m - 0.6 ? "#2c2f35" : RUBBER));
  return s;
}
/** The burned trench the bundle lies in. */
function trench(c: G, p: readonly Pt[], w: number): void {
  for (const [m, a] of [[0.13, 0.12], [0.08, 0.2], [0.045, 0.35]] as const) strokeP(c, poly(p), `rgba(22,12,8,${a})`, w + m);
  strokeP(c, poly(p), "#150d0a", w + 0.02);
}
/** Skin and burnt cloth that closed over one edge of the bundle. */
function lip(c: G, p: readonly Pt[], side: number, off: number, skin: string, seed: number, t0 = 0, t1 = 1): void {
  const r = mulberry(seed);
  const n = 9;
  const at = (t: number, o: number): Pt => { const q = beside(p, () => side * o); return q[Math.round((t0 + (t1 - t0) * t) * (q.length - 1))] as Pt; };
  const a: Pt[] = [], b: Pt[] = [];
  for (let i = 0; i <= n; i++) { const t = i / n, e = Math.sin(Math.PI * Math.min(1, Math.max(0.04, t))) ** 0.5; a.push(at(t, off - (0.006 + r() * 0.016) * e)); b.push(at(t, off + (0.012 + r() * 0.012) * e)); }
  const q = shape([...a, ...b.reverse()]);
  part(c, q, { base: skin, lit: "radial", box: [-0.3, -0.3, 0.3, 0.2], hi: 0.12, lo: 0.2, rim: 0.3, inner: 0.3, tex: skinTex(seed, 0.4), line: 1 });
}
/** A band of scar that grew right across the bundle: the strands dive under it. */
function bridge(c: G, p: Pt, ang: number, len: number, w: number, skin: string, seed: number): void {
  c.save(); c.translate(p[0], p[1]); c.rotate(ang);
  const h = len / 2;
  const q = shape([[-h, -w * 0.95], [-h * 0.45, -w * 0.78], [h * 0.35, -w * 0.7], [h, -w * 0.85], [h * 1.12, 0], [h, w * 0.9], [h * 0.4, w * 0.75], [-h * 0.4, w * 0.8], [-h, w], [-h * 1.12, 0]]);
  part(c, q, { base: skin, lit: "radial", box: [-h, -w, h, w], hi: 0.26, lo: 0.4, rim: 0.3, tex: skinTex(seed, 0.6), line: 1.1 });
  clipTo(c, q, () => { for (const y of [-0.28, 0.22]) strokeP(c, (g) => { g.moveTo(-h, y * w * 1.6); g.quadraticCurveTo(0, y * w * 0.6, h, y * w * 1.6); }, "rgba(105,38,30,0.5)", w * 0.14); });
  c.restore();
}
/** A spark: short, thin, broken. */
function arc(c: G, a: Pt, b: Pt, seed: number, w = 0.01): void {
  const r = mulberry(seed);
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
  const n = Math.max(3, Math.round(l / 0.02));
  const p: Pt[] = [a];
  for (let i = 1; i < n; i++) { const o = (r() - 0.5) * 0.045; p.push([a[0] + (dx * i) / n - (dy / l) * o, a[1] + (dy * i) / n + (dx / l) * o]); }
  p.push(b);
  for (let i = 0; i < n; i++) strokeP(c, poly([p[i] as Pt, p[i + 1] as Pt]), "#5fb2ff", w * (1.25 - (0.8 * i) / n));
  strokeP(c, poly(p.slice(0, Math.ceil(n * 0.6) + 1)), "#eaf7ff", w * 0.4);
}
/** A cut end: the rubber stops, the copper wires stand apart. */
function bareEnd(c: G, p: readonly Pt[], w: number, seed: number, k = 1): Pt {
  const e = p[p.length - 1] as Pt, b = p[Math.max(0, p.length - 4)] as Pt;
  const a = Math.atan2(e[1] - b[1], e[0] - b[0]);
  const t: Pt = [e[0] + Math.cos(a) * 0.035 * k, e[1] + Math.sin(a) * 0.035 * k];
  const r = mulberry(seed);
  for (let i = 0; i < 4; i++) { const d = a + (i - 1.5) * 0.36 + (r() - 0.5) * 0.12, l = (0.045 + r() * 0.02) * k; const q = poly([e, t, [t[0] + Math.cos(d) * l, t[1] + Math.sin(d) * l]]); strokeP(c, q, "rgba(20,9,5,0.9)", 0.008 * k + 1.6 * px()); strokeP(c, q, COPPER, 0.009 * k); }
  strokeP(c, poly([e, t]), COPPER, w * 0.62);
  return [t[0] + Math.cos(a) * 0.04 * k, t[1] + Math.sin(a) * 0.04 * k];
}
/** The current at a bare end; `v` 0–1. */
function live(c: G, t: Pt, ang: number, v: number, seed: number, k = 1): void {
  if (v < 0.35) return;
  const r = (0.011 + 0.01 * v) * k;
  fillP(c, (q) => blobPath(q, t[0], t[1], r, r * 0.9, seed, 0.3, 16), "#66b8ff");
  fillP(c, (q) => E(q, t[0], t[1], r * 0.5, r * 0.5), "#eaf7ff");
  if (v > 0.55) for (const m of [-1, 1]) { const a = ang + m * (0.5 + (seed % 3) * 0.2); arc(c, t, [t[0] + Math.cos(a) * 0.075 * k * v, t[1] + Math.sin(a) * 0.075 * k * v], seed + 5 + m); }
}
/** The hard hat, seen from straight above: shell, front peak, raised centre ridge. `hurt` where the current left through it. */
function hardHat(c: G, x: number, y: number, tilt: number, col: string, dirt: string, seed: number, burn: Pt | null, s = 1, stripe?: string): void {
  c.save(); c.translate(x, y); c.rotate(tilt); c.scale(s, s);
  // the peak sticks out wide and flat in front; a narrow gutter runs round the rest
  const peak = shape([[0, 0.212], [0.05, 0.206], [0.09, 0.178], [0.112, 0.12], [0.118, 0.05], [0, 0.03], [-0.118, 0.05], [-0.112, 0.12], [-0.09, 0.178], [-0.05, 0.206]]);
  part(c, peak, { base: hx(col, -0.2), lit: "top", box: [-0.12, 0.03, 0.12, 0.212], hi: 0.22, lo: 0.3, rim: 0.45, line: 1.6 });
  const dome = shape([[0, 0.142], [0.07, 0.126], [0.114, 0.066], [0.126, -0.01], [0.112, -0.09], [0.064, -0.14], [0, -0.154], [-0.064, -0.14], [-0.112, -0.09], [-0.126, -0.01], [-0.114, 0.066], [-0.07, 0.126]]);
  part(c, dome, { base: col, lit: "radial", box: [-0.126, -0.154, 0.126, 0.142], hi: 0.45, lo: 0.34, rim: 0.45, line: 1.6 });
  clipTo(c, dome, () => {
    soft(c, -0.1, -0.02, 0.07, dirt, 0.35); soft(c, 0.04, -0.14, 0.09, dirt, 0.45);
    if (stripe) { strokeP(c, (q) => { q.moveTo(0, -0.17); q.lineTo(0, 0.16); }, stripe, 0.062); soft(c, 0, 0.01, 0.06, "255,214,170", 0.14, 1.6); soft(c, 0, -0.14, 0.05, dirt, 0.5); }
    // one broad raised ridge down the middle: a soft shadow on each side, a clean light top
    for (const [x, w, k] of [[0.032, 0.018, "rgba(40,32,22,0.16)"], [0.027, 0.008, "rgba(40,32,22,0.3)"], [-0.032, 0.018, "rgba(40,32,22,0.1)"], [-0.027, 0.008, "rgba(40,32,22,0.2)"]] as const) strokeP(c, (q) => { q.moveTo(x, -0.17); q.lineTo(x, 0.16); }, k, w);
  });
  if (burn) {
    soft(c, burn[0], burn[1], 0.062, "20,12,8", 0.85);
    fillP(c, (q) => blobPath(q, burn[0], burn[1], 0.022, 0.017, seed, 0.35, 20), "#150c0a");
    const r = mulberry(seed + 2);
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + r(); strokeP(c, poly([burn, [burn[0] + Math.cos(a) * 0.03, burn[1] + Math.sin(a) * 0.03], [burn[0] + Math.cos(a + 0.4) * 0.055, burn[1] + Math.sin(a + 0.4) * 0.055]]), "rgba(18,11,8,0.8)", 0.005); }
  }
  c.restore();
}
/** A rubber lineman's glove: orange to the elbow, a rolled cuff, thick stiff fingers. */
function rubberGlove(c: G, a: ArmR, seed: number, m: number, from: number, k = 1): void {
  const h: Pt = [a.W[0] + Math.cos(a.a) * 0.03, a.W[1] + Math.sin(a.a) * 0.03];
  claw(c, h, a.a, 0.054 * k, ORANGE, seed, m, 0.42, 0.28, null);
  const s = L2(a.E, a.W, from), mid = L2(a.E, a.W, from + (1 - from) * 0.5);
  drawLimb(c, [...s, ...mid, ...a.W, ...h], [0.142 * k, 0.122 * k, 0.1 * k, 0.09 * k], ORANGE, seed + 3, { tex: clothTex(seed + 3, "70,24,8"), hi: 0.32, knobs: false });
  const d = Math.atan2(a.W[1] - a.E[1], a.W[0] - a.E[0]);
  const w1 = L2(a.E, a.W, from + (1 - from) * 0.72);
  for (const [p, w] of [[w1, 0.05], [a.W, 0.045]] as const) fold(c, [p[0] - Math.sin(d) * w, p[1] + Math.cos(d) * w], [p[0] + Math.cos(d) * 0.012, p[1] + Math.sin(d) * 0.012], [p[0] + Math.sin(d) * w, p[1] - Math.cos(d) * w], 0.011, 1);
  c.save(); c.translate(s[0], s[1]); c.rotate(d);
  part(c, (q) => R(q, -0.022, -0.078 * k, 0.036, 0.156 * k, 0.015), { base: "#c96c2c", lit: "top", box: [-0.022, -0.078, 0.014, 0.078], hi: 0.3, lo: 0.35, rim: 0.35, line: 1.2 });
  c.restore();
}
/** Sleeve and arm to the wrist. */
function sleeve(c: G, a: ArmR, cut: number, ws: readonly number[], cloth: string, skin: string, stain: string, seed: number, m: number): void {
  if (cut < 1) limb(c, armPts(a), [(ws[0] as number) * 0.72, (ws[1] as number) * 0.72, 0.062], skin, seed, { tex: skinTex(seed, 1) });
  const p = armPts(a, cut);
  limb(c, p, ws, cloth, seed + 5, { tex: clothTex(seed + 5, stain), hi: 0.22 });
  const e: Pt = [p[2] as number, p[3] as number];
  fold(c, [e[0] + m * 0.05, e[1] - 0.03], e, [e[0] - m * 0.035, e[1] + 0.03], 0.013, 1.1);
  fold(c, L2(a.S, e, 0.3), L2(a.S, e, 0.55), [e[0] + m * 0.04, e[1] - 0.05], 0.012, 0.8);
  if (cut < 1) soft(c, p[4] as number, p[5] as number, 0.05, "24,14,9", 0.55);
}
/** Lightning scars: a fern of burst veins. Only on bare skin. */
function fern(c: G, at: Pt, ang: number, l: number, seed: number): void {
  const r = mulberry(seed);
  const go = (p: Pt, a: number, len: number, d: number): void => {
    const pts: Pt[] = [p];
    for (let i = 0; i < 4; i++) { a += (r() - 0.5) * 0.7; p = [p[0] + Math.cos(a) * len / 4, p[1] + Math.sin(a) * len / 4]; pts.push(p); if (d < 2 && i < 3) go(p, a + (i % 2 ? 0.75 : -0.75), len * 0.5, d + 1); }
    strokeP(c, poly(pts), "rgba(96,30,26,0.6)", 0.008 - d * 0.002);
  };
  go(at, ang, l, 0);
}
/** A short ponytail from under the back of the hat: a tie, then three thick locks to a blunt tip. */
function ponytail(c: G, [x, y]: Pt, tilt: number, sway: number, seed: number): void {
  c.save(); c.translate(x, y); c.rotate(tilt);
  const w = sway, q = shape([[-0.026, -0.13], [-0.03, -0.18], [-0.022 + w * 0.5, -0.23], [0.004 + w, -0.285], [0.026 + w, -0.312], [0.034 + w, -0.28], [0.038 + w * 0.5, -0.225], [0.032, -0.175], [0.026, -0.13]]);
  part(c, q, { base: "#8a5a32", lit: "radial", box: [-0.03, -0.3, 0.04, -0.13], hi: 0.42, lo: 0.4, rim: 0.3, line: 1.4 });
  clipTo(c, q, () => { for (const o of [-0.01, 0.012]) strokeP(c, (g) => { g.moveTo(o, -0.17); g.quadraticCurveTo(o * 1.3 + w * 0.5, -0.23, 0.022 + o * 0.4 + w, -0.31); }, "rgba(34,18,8,0.5)", 0.006); });
  part(c, (g) => R(g, -0.03, -0.177, 0.06, 0.02, 0.008), { base: "#3a3632", lit: "top", box: [-0.03, -0.177, 0.03, -0.157], hi: 0.3, lo: 0.3, line: 1 });
  void seed; c.restore();
}

// ───────────── the three of them ─────────────
interface Look {
  skin: string; cloth: string; stain: string; trousers: string; boots: string; hat: string; dirt: string; burn: Pt;
  w: number; wb: number; f: number; b: number; amp: number; drag: number; swing: number; arms: [ArmR, ArmR]; head: Pt;
}
const LOOKS: readonly Look[] = [
  // LM-D lean, upright, dark blue overalls
  { skin: "#8b8471", cloth: "#3a4d70", stain: "18,18,20", trousers: "#33435f", boots: "#4a3626", hat: "#e9e5d8", dirt: "70,52,34", burn: [0.05, -0.05], w: 0.245, wb: 0.155, f: 0.1, b: -0.25, amp: 0.21, drag: 0.15, swing: 0.055, head: [0, 0.125],
    arms: [{ S: [0.185, 0.03], E: [0.285, 0.15], W: [0.225, 0.33], a: A2 + 0.2 }, { S: [-0.185, 0.02], E: [-0.265, 0.17], W: [-0.18, 0.35], a: A2 - 0.2 }] },
  // LM-H big and heavy, charcoal work jacket, yellow hat
  { skin: "#8f7d69", cloth: "#63676b", stain: "20,18,16", trousers: "#3d3a35", boots: "#3b2c20", hat: "#d9a92e", dirt: "64,44,24", burn: [-0.076, -0.055], w: 0.315, wb: 0.225, f: 0.105, b: -0.28, amp: 0.17, drag: 0.1, swing: 0.035, head: [0, 0.14],
    arms: [{ S: [0.245, 0.03], E: [0.375, 0.15], W: [0.315, 0.35], a: A2 + 0.22 }, { S: [-0.245, 0.03], E: [-0.365, 0.17], W: [-0.29, 0.37], a: A2 - 0.24 }] },
  // LM-I small and thin, olive-brown overalls over a pale T-shirt
  { skin: "#a08d78", cloth: "#bdb7a4", stain: "70,56,40", trousers: "#756a3c", boots: "#43352a", hat: "#e9e5d8", dirt: "70,52,34", burn: [0.034, -0.1], w: 0.205, wb: 0.135, f: 0.085, b: -0.275, amp: 0.22, drag: 0.3, swing: 0.06, head: [0.008, 0.15],
    arms: [{ S: [0.155, 0.03], E: [0.29, 0.115], W: [0.25, 0.295], a: A2 + 0.1 }, { S: [-0.155, 0.03], E: [-0.278, 0.14], W: [-0.185, 0.31], a: A2 - 0.25 }] },
];
const fallen = (V: Look, look: number): Rig => {
  const m = look === 1 ? -1 : 1;
  return {
    w: V.w, wb: V.wb * 1.05, f: 0.18, b: -0.25, rot: m * (look === 2 ? 0.26 : 0.16), x: 0, y: 0.03, head: [m * 0.035, look === 2 ? 0.235 : 0.255], tilt: m * 0.6,
    arms: [{ S: [V.w - 0.06, 0.11], E: [V.w + 0.12, 0.17], W: [V.w + 0.12, 0.35], a: A2 + 0.2 }, { S: [-V.w + 0.06, 0.1], E: [-V.w - 0.12, 0.02], W: [-V.w - 0.15, -0.15], a: -A2 - 0.25 }],
    legs: [{ H: [0.085, -0.2], K: [0.16 + (m > 0 ? 0.08 : 0), -0.4], F: [m > 0 ? 0.08 : 0.19, -0.55], a: Math.PI + (m > 0 ? 1.0 : -0.15) }, { H: [-0.085, -0.2], K: [-0.16 - (m < 0 ? 0.08 : 0), -0.4], F: [m < 0 ? -0.08 : -0.19, -0.55], a: Math.PI + (m < 0 ? -1.0 : 0.15) }],
  };
};

/** `v(s)`: the charge at place s (0 near the body – 1 the far end). `up` 0–1: feeding, the loose ends lift. `e` 0–1: fallen. */
interface Now { rig: Rig; v: (s: number) => number; sway: number; up: number; e: number }
function now(V: Look, look: number, pose: LinemanPose, k: number): Now {
  const base = { w: V.w, wb: V.wb, f: V.f, b: V.b, amp: V.amp, drag: V.drag, arms: V.arms, swing: V.swing, head: V.head };
  if (pose === "death") {
    const t = k * DEATH_PAGE_S, e = ramp(t, 0, 0.6);
    // the charge runs out: the ends go dark one after the other, the last one at 2 s
    return { rig: lerpRig(walkRig(0.25, base), fallen(V, look), e), sway: 0.4 * (1 - e), up: 1 - e, e, v: (s) => (t < 0.3 ? 1 : t < endDarkS(s) ? 0.8 : 0) };
  }
  if (pose === "strike") {
    const wd = ramp(k, 0, 0.28), ht = ramp(k, 0.3, 0.68);
    const g = walkRig(0.12, base);
    const both: [ArmR, ArmR] = [{ S: [V.w - 0.07, 0.05], E: [0.21, 0.24], W: [0.11, 0.4], a: A2 + 0.15 }, { S: [-V.w + 0.07, 0.05], E: [-0.21, 0.24], W: [-0.11, 0.39], a: A2 - 0.15 }];
    const back: [ArmR, ArmR] = [{ ...g.arms[0], E: [g.arms[0].E[0] + 0.03, g.arms[0].E[1] - 0.05], W: [g.arms[0].W[0] + 0.06, g.arms[0].W[1] - 0.08] }, { ...g.arms[1], E: [g.arms[1].E[0] - 0.03, g.arms[1].E[1] - 0.05], W: [g.arms[1].W[0] - 0.06, g.arms[1].W[1] - 0.08] }];
    // both hands close on you
    const wind: Rig = { ...g, rot: 0, y: -0.02, arms: back };
    const hit: Rig = { ...g, rot: 0, y: 0.05, arms: both, tilt: 0 };
    const rig = ht > 0 ? lerpRig(wind, hit, ht) : lerpRig(g, wind, wd);
    return { rig, sway: 0.3 - ht * 0.8, up: ht, e: 0, v: () => (ht > 0 ? 0.4 + 0.6 * ht : 0.4 * (1 - wd)) };
  }
  const drain = pose === "drain", d = drain ? 1 : 0;
  const s = Math.sin(k * TAU);
  const g = walkRig(k, base);
  g.arms = [{ ...g.arms[0], E: [g.arms[0].E[0] + 0.03 * d, g.arms[0].E[1]], W: [g.arms[0].W[0] + 0.06 * d, g.arms[0].W[1] + 0.01 * d], a: g.arms[0].a - 0.2 * d }, { ...g.arms[1], E: [g.arms[1].E[0] - 0.03 * d, g.arms[1].E[1]], W: [g.arms[1].W[0] - 0.06 * d, g.arms[1].W[1] + 0.01 * d], a: g.arms[1].a + 0.2 * d }];
  // one charge runs from the body to the loose ends with every step
  const beat = (q: number): number => { const x = Math.cos((k * 2 - q + 0.5) * TAU); return x > 0 ? x : 0; };
  return { rig: g, sway: s, up: d, e: 0, v: (q) => (drain ? 0.75 + 0.25 * beat(q) : 0.25 + 0.75 * beat(q)) };
}

/** Back and shoulders: neck slope, round shoulders, ribs narrowing to the waist, a loose hem. */
function backShape(g: Rig, seed: number): (q: G) => void {
  const { w, wb, f, b } = g;
  const r = mulberry(seed);
  const half: Pt[] = [[0.05, f + 0.028], [0.115, f + 0.014], [w * 0.7, f - 0.004], [w * 0.93, f - 0.04], [w, f - 0.095], [w * 0.94, f - 0.155], [lerp(w, wb, 0.62), f - 0.215], [wb, b + 0.085], [wb * 0.96, b + 0.03]];
  const hem = [0.7, 0.35, 0, -0.35, -0.7].map((u): Pt => [u * wb, b - 0.004 + (r() - 0.6) * 0.012 + Math.abs(u) * 0.012]);
  return shape([...half, ...hem, ...half.slice().reverse().map(([x, y]) => [-x, y - 0.008] as Pt)]);
}
function body(c: G, V: Look, g: Rig, seed: number, detail: () => void): void {
  const p = backShape(g, seed);
  part(c, p, { base: V.cloth, lit: "radial", box: [-g.w, g.b, g.w, g.f], hi: 0.32, lo: 0.5, tex: clothTex(seed, V.stain), rim: 0.26 });
  clipTo(c, p, () => {
    const { w, wb, f, b } = g;
    for (const m of [1, -1]) {
      soft(c, m * w * 0.48, f - 0.1, 0.095, "228,226,214", 0.13, 1.15); soft(c, m * w * 0.84, f - 0.065, 0.075, "228,226,214", 0.13);
      // seam of the sleeve, folds from the armpit to the spine, slack cloth over the belt
      strokeP(c, (q) => { q.moveTo(m * w * 0.7, f + 0.01); q.quadraticCurveTo(m * w * 0.62, f - 0.08, m * w * 0.88, f - 0.17); }, "rgba(0,0,0,0.3)", 0.007);
      fold(c, [m * w * 0.92, f - 0.15], [m * w * 0.6, f - 0.18], [m * w * 0.2, f - 0.145], 0.015, 1.1);
      fold(c, [m * w * 0.84, f - 0.2], [m * w * 0.55, f - 0.245], [m * w * 0.25, f - 0.25], 0.013);
      fold(c, [m * wb * 0.9, b + 0.05], [m * wb * 0.7, b + 0.08], [m * wb * 0.35, b + 0.075], 0.013, 0.9);
      fold(c, [m * wb * 0.55, b - 0.01], [m * wb * 0.5, b + 0.03], [m * wb * 0.3, b + 0.05], 0.011, 0.8);
    }
    soft(c, 0, f - 0.17, 0.05, "0,0,0", 0.28, 2.6);
    detail();
  });
  outline(c, p);
}
/** The seat of the trousers and the belt under the shirt hem. */
function hips(c: G, V: Look, g: Rig, seed: number): void {
  part(c, shape([[g.wb * 0.98, g.b + 0.06], [g.wb * 0.96, g.b - 0.005], [g.wb * 0.6, g.b - 0.045], [0, g.b - 0.03], [-g.wb * 0.6, g.b - 0.045], [-g.wb * 0.96, g.b - 0.005], [-g.wb * 0.98, g.b + 0.06]]), { base: V.trousers, lit: "radial", box: [-g.wb, g.b - 0.05, g.wb, g.b + 0.06], hi: 0.2, lo: 0.4, tex: clothTex(seed, V.stain) });
}
/** The face pushing out under the peak: jaw, nose. */
function face(c: G, V: Look, x: number, y: number, tilt: number, seed: number): void {
  c.save(); c.translate(x, y); c.rotate(tilt);
  for (const m of [1, -1]) part(c, (q) => E(q, m * 0.112, -0.005, 0.022, 0.034), { base: V.skin, lit: "radial", box: [m * 0.112 - 0.02, -0.04, m * 0.112 + 0.02, 0.03], hi: 0.2, lo: 0.3, line: 0.9 });
  void seed; c.restore();
}

function figure(c: G, look: number, pose: LinemanPose, k: number): void {
  const V = LOOKS[look % LOOKS.length] as Look;
  const seed = 5100 + look * 97;
  const n = now(V, look, pose, k);
  const g = n.rig;
  const fr = Math.round(k * 9.999);
  const ends: { p: Pt; a: number; s: number; k: number }[] = [];
  const sway = (t: number): number => -n.sway * 0.04 * t; // what hangs lags behind the step
  const end = (c: G, p: readonly Pt[], w: number, s: number, sd: number, kk = 1): void => { const t = bareEnd(c, p, w, sd, kk); const q = p[p.length - 4] as Pt; ends.push({ p: t, a: Math.atan2(t[1] - q[1], t[0] - q[0]), s, k: kk }); };
  el(c, "legs", (c) => { for (const i of [1, 0] as const) leg(c, g.legs[i], V.trousers, V.boots, seed + 60 + i, [0.112, 0.138, 0.098][look] as number); });
  c.save();
  c.translate(g.x, g.y); c.rotate(g.rot);
  const cy = (g.f + g.b) / 2;

  // ───── what hangs from the body ─────
  // where the bundle lies: LM-D shoulder to hip; LM-I the other shoulder to the other hip, then once round the waist
  const spineLine: Pt[] = sample(look === 2 ? [[-0.142, g.f + 0.02], [-0.13, g.f - 0.05], [-0.07, cy - 0.005], [0.02, g.b + 0.115], [0.095, g.b + 0.06]] : [[0.165, g.f + 0.02], [0.135, g.f - 0.045], [0.03, cy - 0.005], [-0.075, g.b + 0.07], [-0.135, g.b - 0.012]]);
  const belt: Pt[] = sample([[-g.wb * 0.97, g.b + 0.062], [-g.wb * 0.6, g.b + 0.034], [g.wb * 0.3, g.b + 0.02], [g.wb * 0.97, g.b + 0.034]]);
  // LM-H: three strands over each shoulder; they meet and lie side by side down the spine
  const yoke = (m: number, j: number, tail = false): Pt[] => { const x = m * (j + 0.5) * 0.0336; return sample([[m * (0.168 + j * 0.0336), g.f + 0.02], [m * (0.16 + j * 0.0336), g.f - 0.075], [x + m * 0.03, cy + 0.0], [x, cy - 0.075], [x, g.b - 0.012], ...(tail ? [[x * 0.82 + sway(0.25), g.b - 0.09], [0.01 + x * 0.5 + sway(0.6), g.b - 0.175]] as Pt[] : [])]); };
  const T = look === 0
    ? { run: [[-0.105, g.b + 0.035], [-0.15, g.b - 0.04]], q: [-0.165, g.b - 0.18], n: 4, d: [[-0.13, -0.2, -0.08], [-0.015, -0.25, -0.015], [0.09, -0.21, 0.07]] }
    : look === 1
      ? { run: [[0, g.b + 0.035], [0, g.b - 0.05]], q: [0.012, g.b - 0.18], n: 0, d: [[-0.125, -0.19, -0.07], [-0.01, -0.235, -0.01], [0.115, -0.2, 0.07]] }
      : { run: [[0.06, g.b + 0.05], [0.13, g.b + 0.005]], q: [0.215, g.b - 0.13], n: 3, d: [[-0.01, -0.235, -0.06], [0.1, -0.2, 0.01], [0.17, -0.1, 0.05]] };
  el(c, "cable, trailing", (c) => {
    const q: Pt = [(T.q[0] as number) + sway(0.6), T.q[1] as number];
    const u = n.up;
    const run = sample([...(T.run as unknown as Pt[]), q]);
    (T.d as unknown as [number, number, number][]).forEach(([x, y, o], i) => {
      const dx = x + o * u, dy = y + [0.05, 0.02, 0.05][i]! * u;
      const p = sample([run[8] as Pt, q, [q[0] + dx * 0.4 + sway(0.8), q[1] + dy * 0.55], [q[0] + dx + sway(1.5), q[1] + dy]]);
      strand(c, p, 0.03); end(c, p, 0.03, END_AT[i] as number, seed + i);
    });
    if (look !== 1) bundle(c, run, T.n, 0.03, (t) => 1 - 0.35 * t);
  });

  // ───── arms ─────
  el(c, "arms", (c) => {
    for (const i of [1, 0] as const) {
      const a = g.arms[i], m = i ? -1 : 1;
      if (look === 0) { sleeve(c, a, 1, [0.13, 0.116, 0.1], V.cloth, V.skin, V.stain, seed + i, m); rubberGlove(c, a, seed + 20 + i, m, 0.08); }
      else if (look === 1) { sleeve(c, a, 1, [0.168, 0.15, 0.128], V.cloth, V.skin, V.stain, seed + i, m); rubberGlove(c, a, seed + 20 + i, m, 0.1, 1.16); }
      else {
        sleeve(c, a, 0.18, [0.118, 0.12, 0.112], V.cloth, V.skin, V.stain, seed + i, m);
        fern(c, L2(a.S, a.E, 0.95), Math.atan2(a.S[1] - a.E[1], a.S[0] - a.E[0]), 0.1, seed + 40 + i);
        rubberGlove(c, a, seed + 20 + i, m, 0.2, 0.92);
      }
    }
  });
  // ───── body ─────
  el(c, "body", (c) => {
    hips(c, V, g, seed + 2);
    body(c, V, g, seed + 10, () => {
      const { w, f, b } = g;
      if (look === 0) { trench(c, spineLine, 0.12); for (const m of [1]) strokeP(c, (q) => { q.moveTo(-m * 0.11, f + 0.03); q.quadraticCurveTo(-m * 0.12, f - 0.08, -m * 0.15, b); }, "rgba(0,0,0,0.25)", 0.007); }
      if (look === 1) {
        // a jacket: the seam across the shoulders, then the burned Y
        strokeP(c, (q) => { q.moveTo(-w, f - 0.12); q.quadraticCurveTo(0, f - 0.15, w, f - 0.12); }, "rgba(0,0,0,0.3)", 0.008);
        for (const m of [1, -1]) trench(c, yoke(m, 1), 0.085);
        trench(c, [[0, cy - 0.09], [0, b - 0.02]], 0.17);
      }
      if (look === 2) {
        // the overalls: a back panel with two wide straps over the T-shirt
        const o = { base: V.trousers, lit: "radial" as const, box: [-w, b, w, f] as [number, number, number, number], hi: 0.26, lo: 0.4, rim: 0.3, tex: clothTex(seed + 3, V.stain), line: 1.2 };
        part(c, shape([[-w, b + 0.12], [-0.095, b + 0.16], [-0.088, f + 0.04], [-0.04, f + 0.04], [-0.05, b + 0.145], [0.07, b + 0.145], [0.085, f + 0.04], [0.13, f + 0.04], [0.118, b + 0.15], [w, b + 0.12], [w, b - 0.03], [-w, b - 0.03]]), o);
        trench(c, spineLine, 0.075); trench(c, belt, 0.07);
      }
    });
  });

  // ───── what is fused into it ─────
  if (look === 0) {
    el(c, "cable, in the back", (c) => { c.save(); bundle(c, spineLine, 4, 0.03); c.restore(); });
    el(c, "skin over the cable", (c) => {
      lip(c, spineLine, 1, 0.074, "#7d6b5b", seed + 6, 0.16, 0.9); lip(c, spineLine, -1, 0.074, "#7d6b5b", seed + 7, 0.2, 0.92);
      bridge(c, spineLine[29] as Pt, 2.35, 0.17, 0.03, "#877463", seed + 8);
    });
  }
  if (look === 1) {
    el(c, "cable, in the back", (c) => { for (const j of [2, 1, 0]) for (const m of [1, -1]) strand(c, yoke(m, j, true), 0.03, j === 2 ? "#2c2f35" : undefined); });
    el(c, "skin over the cable", (c) => {
      for (const m of [1, -1]) { lip(c, yoke(m, 2), m, 0.022, "#806c5a", seed + 6 + m, 0.12, 0.95); lip(c, yoke(m, 0), -m, 0.02, "#806c5a", seed + 9 + m, 0.1, 0.4); }
      bridge(c, [0, g.b + 0.085], 0.06, 0.235, 0.031, "#8a7462", seed + 8);
    });
  }
  if (look === 2) {
    el(c, "cable, in the back", (c) => { bundle(c, spineLine, 3, 0.03); bundle(c, belt, 3, 0.03); });
    el(c, "skin over the cable", (c) => {
      lip(c, spineLine, 1, 0.056, "#8f7a67", seed + 6, 0.16, 0.7); lip(c, spineLine, -1, 0.056, "#8f7a67", seed + 7, 0.2, 0.74);
      bridge(c, spineLine[Math.round(spineLine.length * 0.52)] as Pt, 0.66, 0.13, 0.027, "#96806c", seed + 8);
    });
    el(c, "ponytail", (c) => ponytail(c, g.head, g.tilt + 0.3, n.sway * 0.02, seed + 9));
  }

  el(c, "hard hat", (c) => { const [x, y] = g.head; face(c, V, x, y, g.tilt, seed); hardHat(c, x, y, g.tilt, V.hat, V.dirt, seed + 30, V.burn, 0.98, look === 2 ? ORANGE : undefined); });
  el(c, "sparks", (c) => {
    ends.forEach((e, i) => live(c, e.p, e.a, n.v(e.s), 400 + fr * 7 + i * 3, e.k));
    // both hands close on you: one spark between them
    if (pose === "strike" && k > 0.6) { const h = (i: 0 | 1): Pt => { const q = g.arms[i]; return [q.W[0] + Math.cos(q.a) * 0.1, q.W[1] + Math.sin(q.a) * 0.1]; }; arc(c, h(0), h(1), 800 + fr, 0.013); }
  });
  c.restore();
}

/** Look `look` (0 = LM-D) `k` (0 to 1) of the way through `pose`: `r` px = the 0.35 m radius, facing +x. */
export function drawLineman(c: G, r: number, look: number, pose: LinemanPose, k: number): void {
  frame(c, r, 0.35, () => figure(c, look, pose, k));
}
