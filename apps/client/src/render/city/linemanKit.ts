/**
 * Story 15.5: one human rig seen from above (a stooping man in heavy clothes: torso, sleeved limbs that bend, boots, hands), ported
 * unchanged from the picked page (`docs/art/new-zombies/src/z/lineman-kit.ts`; metres, facing +y; +x is his left hand side). The page
 * shares it between the Firefighter and the Lineman (Story 15.6). Pure: the bake worker imports it.
 */
import { artKit } from "./bruteArt";
import { TAU, px, type G, type Pt } from "./newZombieKit";
const { mulberry, shade, E, blobPath, fillP, strokeP, part, skinTex, drawLimb, lerp, clothTex } = artKit;

/** `shade` that can be shaded again (the kit's returns rgb()). */
export const hx = (h: string, t: number): string => "#" + (shade(h, t).match(/\d+/g) as string[]).slice(0, 3).map((v) => Number(v).toString(16).padStart(2, "0")).join("");
export const L2 = (a: Pt, b: Pt, t: number): Pt => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

/** Catmull-Rom samples through points. */
export function sample(pts: readonly Pt[], closed = false, per = 12): Pt[] {
  const n = pts.length;
  const g = (i: number): Pt => (closed ? pts[((i % n) + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]) as Pt;
  const out: Pt[] = [];
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)];
    for (let j = 0; j < per; j++) {
      const t = j / per, t2 = t * t, t3 = t2 * t;
      const f = (q: 0 | 1): number => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3);
      out.push([f(0), f(1)]);
    }
  }
  out.push(closed ? (out[0] as Pt) : g(n - 1));
  return out;
}
export const poly = (p: readonly Pt[], close = false) => (q: G): void => { p.forEach(([x, y], i) => (i ? q.lineTo(x, y) : q.moveTo(x, y))); if (close) q.closePath(); };
/** A smooth closed shape through points. */
export const shape = (pts: readonly Pt[]) => poly(sample(pts, true), true);
export const boxOf = (pts: readonly Pt[]): [number, number, number, number] => [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
export function clipTo(c: G, path: (c: G) => void, fn: () => void): void { c.save(); c.beginPath(); path(c); c.clip(); fn(); c.restore(); }
/** Soft radial patch (burns, soot, dust: never hard specks). */
export function soft(c: G, x: number, y: number, r: number, rgb: string, a: number, sy = 1): void {
  c.save(); c.translate(x, y); c.scale(1, sy);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(0.55, `rgba(${rgb},${a * 0.6})`); g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g; c.fillRect(-r, -r, 2 * r, 2 * r); c.restore();
}
/** A cloth fold: a soft dark valley with a pale ridge beside it. */
export function fold(c: G, a: Pt, m: Pt, b: Pt, w = 0.014, k = 1): void {
  const p = (d: number) => (q: G): void => { q.moveTo(a[0] + d, a[1] + d * 0.4); q.quadraticCurveTo(m[0] + d, m[1] + d * 0.4, b[0] + d, b[1] + d * 0.4); };
  strokeP(c, p(0), `rgba(0,0,0,${0.13 * k})`, w * 1.7);
  strokeP(c, p(0), `rgba(0,0,0,${0.2 * k})`, w * 0.7);
  strokeP(c, p(w * 1.1), `rgba(235,235,225,${0.1 * k})`, w * 0.8);
}

// ───────────── the rig ─────────────
export interface ArmR { S: Pt; E: Pt; W: Pt; a: number }
export interface LegR { H: Pt; K: Pt; F: Pt; a: number }
export interface Rig {
  /** Torso: half width at the shoulders and hips, front and back edge, turn, shift. */
  w: number; wb: number; f: number; b: number; rot: number; x: number; y: number;
  /** [his left (+x), his right (−x)] */
  arms: [ArmR, ArmR]; legs: [LegR, LegR];
  head: Pt; tilt: number;
}
const lerpArm = (a: ArmR, b: ArmR, t: number): ArmR => ({ S: L2(a.S, b.S, t), E: L2(a.E, b.E, t), W: L2(a.W, b.W, t), a: lerp(a.a, b.a, t) });
const lerpLeg = (a: LegR, b: LegR, t: number): LegR => ({ H: L2(a.H, b.H, t), K: L2(a.K, b.K, t), F: L2(a.F, b.F, t), a: lerp(a.a, b.a, t) });
export function lerpRig(a: Rig, b: Rig, t: number): Rig {
  const n = (k: "w" | "wb" | "f" | "b" | "rot" | "x" | "y" | "tilt"): number => lerp(a[k], b[k], t);
  return { w: n("w"), wb: n("wb"), f: n("f"), b: n("b"), rot: n("rot"), x: n("x"), y: n("y"), tilt: n("tilt"), head: L2(a.head, b.head, t), arms: [lerpArm(a.arms[0], b.arms[0], t), lerpArm(a.arms[1], b.arms[1], t)], legs: [lerpLeg(a.legs[0], b.legs[0], t), lerpLeg(a.legs[1], b.legs[1], t)] };
}
/** The back of a stooping man from above: neck, sloping trapezius, round shoulders, ribs, waist, hips. */
export function backPts(r: { w: number; wb: number; f: number; b: number }, bulge = 0): Pt[] {
  const { w, wb, f, b } = r;
  const h = f - b;
  const s: Pt[] = [[0.05, f + 0.012], [w * 0.55, f - 0.004], [w * 0.9, f - h * 0.13], [w, f - h * 0.3], [w * 0.93 + bulge * 0.4, f - h * 0.52], [lerp(w, wb, 0.72) + bulge, f - h * 0.76], [wb * 0.92, b + h * 0.06], [wb * 0.45, b]];
  return [[0, f + 0.015], ...s, [0, b - 0.006], ...s.slice().reverse().map(([x, y]) => [-x, y - 0.012] as Pt)];
}
/** Walking (k 0–1): feet, arms, shoulders and head on the same step. `amp` how far the feet go, `drag` 0–1 how much his right leg drags. */
export function walkRig(k: number, o: { w: number; wb: number; f: number; b: number; amp: number; drag: number; arms: [ArmR, ArmR]; swing: number; head: Pt }): Rig {
  const s = Math.sin(k * TAU);
  const c2 = Math.cos(k * TAU * 2);
  const leg = (m: number): LegR => {
    const v = m * s * (m < 0 ? 1 - o.drag * 0.45 : 1);
    const y = -0.06 + v * o.amp - (m < 0 ? o.drag * 0.05 : 0);
    return { H: [m * o.wb * 0.55, -0.1], K: [m * (o.wb * 0.6 + 0.015), y * 0.45 + 0.01], F: [m * o.wb * 0.62, y], a: m * -0.12 - (m < 0 ? o.drag * 0.35 : 0) };
  };
  const arm = (i: 0 | 1): ArmR => {
    const m = i ? -1 : 1;
    const A = o.arms[i];
    const d = -m * s * o.swing;
    return { S: A.S, E: [A.E[0], A.E[1] + d * 0.6], W: [A.W[0] + m * d * 0.15, A.W[1] + d], a: A.a + m * d * 0.8 };
  };
  return { w: o.w, wb: o.wb, f: o.f, b: o.b, rot: s * 0.055, x: s * 0.012, y: c2 * 0.006, arms: [arm(0), arm(1)], legs: [leg(1), leg(-1)], head: [o.head[0] - s * 0.012, o.head[1]], tilt: s * 0.1 };
}

export function limb(c: G, pts: readonly number[], ws: readonly number[], col: string, seed: number, o: { tex?: ReturnType<typeof clothTex> | null; hi?: number } = {}): void {
  // three points (shoulder, elbow, wrist) become a rounded bend, so elbows and knees are not corners
  const [a, b, d] = [[pts[0], pts[1]], [pts[2], pts[3]], [pts[4], pts[5]]] as unknown as [Pt, Pt, Pt];
  const p1 = L2(a, b, 0.62), p2 = L2(b, d, 0.38);
  const P: Pt[] = [a, L2(a, b, 0.32)], W: number[] = [ws[0]!, lerp(ws[0]!, ws[1]!, 0.32)];
  for (let i = 0; i <= 6; i++) { const t = i / 6; P.push(L2(L2(p1, b, t), L2(b, p2, t), t)); W.push(t < 0.5 ? lerp(ws[0]!, ws[1]!, 0.62 + 0.76 * t) : lerp(ws[1]!, ws[2]!, (t - 0.5) * 0.76)); }
  P.push(L2(b, d, 0.7), d); W.push(lerp(ws[1]!, ws[2]!, 0.7), ws[2]!);
  drawLimb(c, P.flat(), W, col, seed, { hi: o.hi ?? 0.3, knobs: false, ...(o.tex === undefined ? {} : { tex: o.tex }) });
}
export function boot(c: G, at: Pt, a: number, s: number, col: string, seed: number): void {
  c.save(); c.translate(at[0], at[1]); c.rotate(a); c.scale(s, s);
  const p = shape([[0, 0.088], [0.034, 0.07], [0.042, 0.03], [0.032, -0.02], [0.034, -0.06], [0, -0.078], [-0.034, -0.06], [-0.032, -0.02], [-0.042, 0.03], [-0.034, 0.07]]);
  part(c, p, { base: col, lit: "radial", box: [-0.045, -0.08, 0.045, 0.09], hi: 0.32, lo: 0.45, rim: 0.3, line: 1.2 });
  clipTo(c, p, () => { strokeP(c, (q) => { q.moveTo(-0.05, 0.036); q.quadraticCurveTo(0, 0.056, 0.05, 0.036); }, "rgba(0,0,0,0.4)", 1.4 * px()); soft(c, 0.01, 0.06, 0.05, "150,140,120", 0.18 + (seed % 3) * 0.03); });
  c.restore();
}
export function leg(c: G, l: LegR, col: string, boots: string, seed: number, w = 0.115, stain = "40,30,20"): void {
  boot(c, l.F, l.a, 1, boots, seed);
  const ank: Pt = [l.F[0] - Math.sin(-l.a) * -0.03, l.F[1] - 0.03];
  limb(c, [...l.H, ...l.K, ...ank], [w * 1.15, w, w * 0.8], col, seed, { tex: clothTex(seed, stain), hi: 0.22 });
}
/** Sleeve from the shoulder to `cut` (0–1 of the arm) over the bare arm. */
export function armPts(a: ArmR, cut = 1): number[] {
  const u = Math.hypot(a.E[0] - a.S[0], a.E[1] - a.S[1]);
  const v = Math.hypot(a.W[0] - a.E[0], a.W[1] - a.E[1]);
  const d = cut * (u + v);
  if (d <= u) { const t = d / u; return [...a.S, ...L2(a.S, a.E, t * 0.5), ...L2(a.S, a.E, t)]; }
  return [...a.S, ...a.E, ...L2(a.E, a.W, (d - u) / v)];
}
/** A hand of flesh: palm, four fingers that bend, thumb. `mit` 0–1 thickens it (gloves). `side` +1 his left. */
export function claw(c: G, at: Pt, ang: number, s: number, col: string, seed: number, side: number, spread = 0.5, curl = 0.35, nail: string | null = "rgba(35,27,22,0.85)"): void {
  c.save(); c.translate(at[0], at[1]); c.rotate(ang - Math.PI / 2); c.scale(side * s, s);
  const lens = [1.0, 1.22, 1.2, 0.98];
  drawLimb(c, [-0.3, 0.1, -0.86, 0.5, -0.82, 0.95], [0.5, 0.36, 0.26], col, seed + 9, { tex: null, hi: 0.25, knobs: false });
  for (let k = 0; k < 4; k++) {
    const x = (k - 1.5) * 0.4;
    const a = (k - 1.5) * spread * 0.5;
    const l = lens[k] as number;
    const m: Pt = [x + Math.sin(a) * l * 0.6, 0.45 + Math.cos(a) * l * 0.6];
    const a2 = a - curl * (0.6 + k * 0.12);
    const e: Pt = [m[0] + Math.sin(a2) * l * 0.55, m[1] + Math.cos(a2) * l * 0.55 * (1 - curl * 0.4)];
    drawLimb(c, [x, 0.25, ...m, ...e], [0.42, 0.34, 0.24], col, seed + k, { tex: null, hi: 0.25, knobs: false });
    if (nail) fillP(c, (q) => E(q, e[0], e[1] + 0.03, 0.1, 0.09), nail);
  }
  part(c, (q) => blobPath(q, 0, 0.08, 0.82, 0.68, seed, 0.08, 32), { base: col, lit: "radial", box: [-1, -0.8, 1, 0.9], hi: 0.3, lo: 0.45, rim: 0.3, tex: skinTex(seed, 0.4), line: 1 });
  c.restore();
}
export const ragged = (n: number, seed: number, at: (t: number, j: number) => Pt): Pt[] => { const r = mulberry(seed); return Array.from({ length: n }, (_, i) => at(i / (n - 1), (r() - 0.5) * 2)); };
