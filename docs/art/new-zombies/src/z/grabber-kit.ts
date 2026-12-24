/** Anatomy helpers shared by the Grabber and the Sleeper: curved limbs, a back seen from above, real hands, shoes, stuck litter. */
import { artKit, px, TAU, type G, type Pt } from "../lib";
const { mulberry, E, blobPath, fillP, strokeP, part, drawLimb } = artKit;

const rgb = (h: string): number[] => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
/** Blend of two hex colours, as hex (the kit's shade() can't shade its own result). */
export const mix = (a: string, b: string, t: number): string => { const A = rgb(a), B = rgb(b); return "#" + A.map((v, i) => Math.round(v + (B[i]! - v) * t).toString(16).padStart(2, "0")).join(""); };
export const tone = (h: string, t: number): string => mix(h, t < 0 ? "#000000" : "#ffffff", Math.abs(t));

// ───────────── keyed poses: any nest of numbers and arrays blends ─────────────
export function blend<T>(a: T, b: T, t: number): T {
  if (typeof a === "number") return (a + ((b as number) - a) * t) as T;
  if (Array.isArray(a)) return a.map((v, i) => blend(v, (b as unknown[])[i], t)) as T;
  if (a && typeof a === "object") { const o: Record<string, unknown> = {}; for (const k in a) o[k] = blend(a[k], (b as T)[k], t); return o as T; }
  return a;
}
export function keyed<T>(keys: readonly (readonly [number, T])[], k: number): T {
  if (k <= keys[0]![0]) return keys[0]![1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, b] = keys[i]!, [t0, a] = keys[i - 1]!;
    if (k <= t1) { const x = (k - t0) / (t1 - t0); return blend(a, b, x * x * (3 - 2 * x)); }
  }
  return keys[keys.length - 1]![1];
}

// ───────────── tubes: limbs along a smooth curve, detail kept in the limb's own frame ─────────────
export interface Tube { path: (c: G) => void; at: (u: number, v: number) => Pt; ang: (u: number) => number; w: (u: number) => number; box: [number, number, number, number] }
export function tube(ctrl: readonly Pt[], ws: readonly number[], n = 22): Tube {
  const P = (i: number): Pt => ctrl[Math.min(ctrl.length - 1, Math.max(0, i))]!;
  const D: Pt[] = [];
  for (let s = 0; s < ctrl.length - 1; s++) for (let j = 0; j < 14; j++) {
    const t = j / 14, a = P(s - 1), b = P(s), c = P(s + 1), d = P(s + 2);
    const f = (q: 0 | 1): number => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t);
    D.push([f(0), f(1)]);
  }
  D.push(P(ctrl.length - 1));
  const L = [0];
  for (let i = 1; i < D.length; i++) L.push(L[i - 1]! + Math.hypot(D[i]![0] - D[i - 1]![0], D[i]![1] - D[i - 1]![1]));
  const T = L[L.length - 1]! || 1e-6;
  const pt = (u: number): Pt => {
    const x = Math.min(1, Math.max(0, u)) * T;
    let i = 1;
    while (i < L.length - 1 && L[i]! < x) i++;
    const f = (x - L[i - 1]!) / (L[i]! - L[i - 1]! || 1);
    return [D[i - 1]![0] + (D[i]![0] - D[i - 1]![0]) * f, D[i - 1]![1] + (D[i]![1] - D[i - 1]![1]) * f];
  };
  const ang = (u: number): number => { const a = pt(u - 0.03), b = pt(u + 0.03); return Math.atan2(b[1] - a[1], b[0] - a[0]); };
  const w = (u: number): number => { const x = Math.min(1, Math.max(0, u)) * (ws.length - 1), i = Math.min(ws.length - 2, Math.floor(x)), f = x - i, s = f * f * (3 - 2 * f); return ws[i]! + (ws[i + 1]! - ws[i]!) * s; };
  const at = (u: number, v: number): Pt => { const p = pt(u), a = ang(u), h = (w(u) / 2) * v; return [p[0] - Math.sin(a) * h, p[1] + Math.cos(a) * h]; };
  const box: [number, number, number, number] = [1e9, 1e9, -1e9, -1e9];
  for (let i = 0; i <= n; i++) for (const v of [-1, 1]) { const q = at(i / n, v); box[0] = Math.min(box[0], q[0]); box[1] = Math.min(box[1], q[1]); box[2] = Math.max(box[2], q[0]); box[3] = Math.max(box[3], q[1]); }
  const path = (c: G): void => {
    for (let i = 0; i <= n; i++) { const q = at(i / n, 1); if (i) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); }
    const e = pt(1), ae = ang(1), re = w(1) / 2;
    for (let i = 1; i < 8; i++) { const a = ae + Math.PI / 2 - (i / 8) * Math.PI; c.lineTo(e[0] + Math.cos(a) * re, e[1] + Math.sin(a) * re); }
    for (let i = n; i >= 0; i--) { const q = at(i / n, -1); c.lineTo(q[0], q[1]); }
    const s = pt(0), as = ang(0), rs = w(0) / 2;
    for (let i = 1; i < 8; i++) { const a = as - Math.PI / 2 - (i / 8) * Math.PI; c.lineTo(s[0] + Math.cos(a) * rs, s[1] + Math.sin(a) * rs); }
    c.closePath();
  };
  return { path, at, ang, w, box };
}
/** A soft patch (no hard edge: the relight would ring it). */
export function soft(c: G, x: number, y: number, r: number, col: string, a: number, sq = 1, rot = 0): void {
  c.save(); c.translate(x, y); c.rotate(rot); c.scale(1, sq);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(0.55, `rgba(${col},${a * 0.55})`); g.addColorStop(1, `rgba(${col},0)`);
  c.fillStyle = g; c.fillRect(-r, -r, 2 * r, 2 * r); c.restore();
}
/** [along 0–1, across −1..1, radius m, "r,g,b", alpha] */
export type Mark = readonly [number, number, number, string, number];
export function drawTube(c: G, t: Tube, base: string, o: { marks?: readonly Mark[]; folds?: readonly number[]; weave?: number; hi?: number; lo?: number; line?: number; more?: (c: G, t: Tube) => void } = {}): void {
  part(c, t.path, {
    base, lit: "top", box: t.box, hi: o.hi ?? 0.26, lo: o.lo ?? 0.42, rim: 0.36, inner: 0.34, line: o.line ?? 1.2,
    tex: (q) => {
      if (o.weave) mottle(q, t, o.weave);
      for (const m of o.marks ?? []) { const p = t.at(m[0], m[1]); soft(q, p[0], p[1], m[2], m[3], m[4], 0.7, t.ang(m[0])); }
      // creases bite in from alternate edges and die out: full rings would read as bandages
      (o.folds ?? []).forEach((u, i) => { const e = i % 2 ? 1 : -1; fold(q, t.at(u, e * 1.1), t.at(u + 0.035, e * 0.45), t.at(u + 0.085, -e * 0.3), 0.012, 0.34); });
      o.more?.(q, t);
    },
  });
}
function mottle(c: G, t: Tube, seed: number): void {
  const r = mulberry(seed);
  for (let i = 0; i < 12; i++) { const u = r(), p = t.at(u, r() * 1.8 - 0.9); soft(c, p[0], p[1], t.w(u) * (0.35 + r() * 0.4), i % 3 ? "18,18,16" : "190,195,180", i % 3 ? 0.2 : 0.09); }
}
/** One cloth fold: a soft dark valley with its lit ridge beside it. */
export function fold(c: G, a: Pt, m: Pt, b: Pt, w = 0.016, al = 0.3): void {
  const q = (d: number) => (g: G): void => { g.moveTo(a[0] + d, a[1] + d); g.quadraticCurveTo(m[0] + d, m[1] + d, b[0] + d, b[1] + d); };
  strokeP(c, q(0), `rgba(0,0,0,${al * 0.55})`, w * 1.7);
  strokeP(c, q(0), `rgba(0,0,0,${al * 0.7})`, w * 0.7);
  strokeP(c, q(w * 0.75), `rgba(205,215,230,${al * 0.42})`, w * 0.7);
}

// ───────────── hands and feet ─────────────
/** The back of a hand at the wrist `at`, fingers toward `ang`. `m`: body side (thumb turns inward). `long`: finger length ×. `glove`: cloth colour, fingertips bare. */
export function claw(c: G, at: Pt, ang: number, s: number, skin: string, m: number, o: { spread?: number; curl?: number; long?: number; glove?: string; dirt?: string; fingers?: readonly number[]; only?: "tips" } = {}): void {
  const spread = o.spread ?? 0.5, curl = o.curl ?? 0.25, long = o.long ?? 1;
  c.save(); c.translate(at[0], at[1]); c.rotate(ang - Math.PI / 2); c.scale(m, 1);
  const len = [0.8, 1.02, 1.08, 0.92];
  // thumb (inner side, −x after the mirror), lower than the palm
  drawLimb(c, [-s * 0.3, s * 0.25, -s * (0.72 + spread * 0.2), s * 0.62, -s * (0.7 + spread * 0.25 - curl * 0.3), s * (1.02 - curl * 0.3) * (0.7 + long * 0.3)], [s * 0.4, s * 0.32, s * 0.2], o.glove ?? skin, 3, { tex: null, hi: 0.24, knobs: false });
  for (let i = 0; i < 4; i++) {
    const cu = Math.min(1, curl + (o.fingers?.[i] ?? 0)), x = (i - 1.5) * s * 0.36, a = (i - 1.5) * spread * 0.42, l = s * len[3 - i]! * long;
    const y0 = s * (0.98 - Math.abs(i - 1.4) * 0.07), d1 = l * 0.55, d2 = l * 0.62 * (1 - cu * 1.05);
    const mx = x + Math.sin(a) * d1, my = y0 + Math.cos(a) * d1, ex = mx + Math.sin(a - (i - 1.5) * cu * 0.5) * d2, ey = my + Math.cos(a) * d2;
    drawLimb(c, [x, y0 - s * 0.2, mx, my, ex, ey], [s * 0.34, s * 0.29, s * 0.2], skin, 5 + i, { tex: null, hi: 0.26, knobs: false });
    if (o.glove) drawLimb(c, [x, y0 - s * 0.2, x + Math.sin(a) * d1 * 0.7, y0 + Math.cos(a) * d1 * 0.7], [s * 0.38, s * 0.35], o.glove, 5 + i, { tex: null, hi: 0.2, knobs: false });
    fillP(c, (q) => E(q, ex, ey + s * 0.03, s * 0.085, s * 0.12, -a), "rgba(34,26,20,0.9)");
  }
  if (o.only !== "tips") {
    const palm = (q: G): void => { q.moveTo(-s * 0.3, -s * 0.08); q.bezierCurveTo(-s * 0.62, s * 0.3, -s * 0.76, s * 0.7, -s * 0.66, s * 0.98); q.quadraticCurveTo(0, s * 1.2, s * 0.72, s * 0.86); q.bezierCurveTo(s * 0.7, s * 0.5, s * 0.5, s * 0.2, s * 0.3, -s * 0.08); q.closePath(); };
    part(c, palm, { base: o.glove ?? skin, lit: "radial", box: [-s * 0.75, 0, s * 0.75, s * 1.1], hi: 0.28, lo: 0.4, rim: 0.28, line: 1, tex: (q) => { for (let i = 0; i < 4; i++) soft(q, (i - 1.5) * s * 0.38, s * 0.92, s * 0.22, "225,215,195", 0.28); soft(q, 0, s * 0.35, s * 0.6, "40,34,40", 0.22); } });
  }
  if (o.dirt) soft(c, 0, s * 1.15, s * 1.15, o.dirt, 0.6);
  c.restore();
}
/** A shoe seen from above (`sole` 0) or lying toes-down with its sole up (`sole` 1), heel at `at`, toe toward `ang`. */
export function shoe(c: G, at: Pt, ang: number, s: number, col: string, soleCol: string, sole: number, m: number): void {
  c.save(); c.translate(at[0], at[1]); c.rotate(ang - Math.PI / 2); c.scale(m, 1);
  const p = (q: G): void => { q.moveTo(-s * 0.2, -s * 0.12); q.bezierCurveTo(-s * 0.3, s * 0.3, -s * 0.36, s * 0.75, -s * 0.16, s * 1.02); q.bezierCurveTo(s * 0.02, s * 1.14, s * 0.32, s * 1.0, s * 0.34, s * 0.7); q.bezierCurveTo(s * 0.34, s * 0.4, s * 0.24, s * 0.25, s * 0.22, -s * 0.1); q.quadraticCurveTo(0, -s * 0.28, -s * 0.2, -s * 0.12); q.closePath(); };
  part(c, p, { base: sole > 0.5 ? soleCol : col, lit: "radial", box: [-s * 0.36, -s * 0.25, s * 0.36, s * 1.1], hi: 0.3, lo: 0.45, rim: 0.35, line: 1.2, tex: (q) => {
    if (sole > 0.5) { // heel block, arch, ball: the worn sole
      soft(q, 0, s * 0.42, s * 0.3, "0,0,0", 0.45, 0.6); soft(q, s * 0.02, s * 0.78, s * 0.26, "200,195,180", 0.22); soft(q, 0, s * 0.02, s * 0.2, "200,195,180", 0.2);
      for (let i = 0; i < 4; i++) strokeP(q, (g) => { g.moveTo(-s * 0.24, s * (0.62 + i * 0.12)); g.lineTo(s * 0.27, s * (0.62 + i * 0.12)); }, "rgba(0,0,0,0.3)", s * 0.045);
    } else { soft(q, 0, s * 0.9, s * 0.28, "215,220,230", 0.2); for (let i = 0; i < 3; i++) strokeP(q, (g) => { g.moveTo(-s * 0.12, s * (0.32 + i * 0.12)); g.lineTo(s * 0.13, s * (0.35 + i * 0.12)); }, "rgba(205,205,200,0.45)", s * 0.05); }
  } });
  c.restore();
}
/** A bare foot from above (heel at `at`), or sole up. */
export function bareFoot(c: G, at: Pt, ang: number, s: number, skin: string, m: number): void {
  c.save(); c.translate(at[0], at[1]); c.rotate(ang - Math.PI / 2); c.scale(m, 1);
  for (let i = 0; i < 5; i++) part(c, (q) => E(q, -s * 0.21 + i * s * 0.115, s * (0.99 - i * i * 0.012), s * (i ? 0.062 : 0.095), s * (i ? 0.085 : 0.12)), { base: skin, lit: "radial", box: [-s * 0.3, s * 0.8, s * 0.35, s * 1.1], hi: 0.3, lo: 0.3, line: 0.9 });
  part(c, (q) => { q.moveTo(-s * 0.17, -s * 0.06); q.bezierCurveTo(-s * 0.2, s * 0.35, -s * 0.34, s * 0.6, -s * 0.28, s * 0.9); q.quadraticCurveTo(0, s * 1.05, s * 0.3, s * 0.82); q.bezierCurveTo(s * 0.3, s * 0.5, s * 0.18, s * 0.3, s * 0.17, -s * 0.06); q.quadraticCurveTo(0, -s * 0.22, -s * 0.17, -s * 0.06); q.closePath(); }, { base: skin, lit: "radial", box: [-s * 0.34, -s * 0.2, s * 0.34, s], hi: 0.3, lo: 0.4, line: 1.1, tex: (q) => { soft(q, 0, s * 0.72, s * 0.3, "96,70,58", 0.45); soft(q, 0, 0, s * 0.2, "96,70,58", 0.4); } });
  c.restore();
}

// ───────────── the back: drawn once at full length (shoulders y 0, hips y −0.5), then placed and foreshortened ─────────────
export interface Build { sh: number; wa: number; hi: number }
export function smooth(pts: readonly Pt[]): (c: G) => void {
  return (q) => {
    const n = pts.length, p = (i: number): Pt => pts[((i % n) + n) % n]!;
    q.moveTo(p(0)[0], p(0)[1]);
    for (let i = 0; i < n; i++) { const a = p(i - 1), b = p(i), d = p(i + 1), e = p(i + 2); q.bezierCurveTo(b[0] + (d[0] - a[0]) / 6, b[1] + (d[1] - a[1]) / 6, d[0] - (e[0] - b[0]) / 6, d[1] - (e[1] - b[1]) / 6, d[0], d[1]); }
    q.closePath();
  };
}
/** Neck, sloping traps, shoulder caps, lats, waist, hips. */
export function backPath(b: Build, dl = 0, dr = 0): (c: G) => void {
  const half = (d: number): Pt[] => [[0.055, 0.075], [0.13, 0.05], [b.sh - 0.035, 0.022 - d], [b.sh, -0.045 - d], [b.sh - 0.022, -0.15], [(b.sh + b.wa) / 2 - 0.005, -0.235], [b.wa, -0.335], [b.hi - 0.01, -0.42], [b.hi * 0.94, -0.495], [b.hi * 0.5, -0.525]];
  return smooth([...half(dr), ...half(dl).reverse().map(([x, y]) => [-x, y] as Pt)]);
}
/** Runs `fn` in the back's own frame, from the shoulders' middle `s` to the hips' middle `h`. */
export function onBack(c: G, s: Pt, h: Pt, fn: () => void): void {
  const dx = s[0] - h[0], dy = s[1] - h[1], L = Math.hypot(dx, dy);
  c.save(); c.translate(s[0], s[1]); c.rotate(Math.atan2(dy, dx) - Math.PI / 2); c.scale(1, L / 0.5); fn(); c.restore();
}
/** The point of the back at (x, y) in its own frame. */
export function backPt(s: Pt, h: Pt, x: number, y: number): Pt {
  const dx = s[0] - h[0], dy = s[1] - h[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, k = L / 0.5;
  return [s[0] + uy * x + ux * y * k, s[1] - ux * x + uy * y * k];
}
/** Shoulder blades and spine under thin cloth or skin: soft lit masses, soft grooves. */
export function bones(c: G, b: Build, a = 1): void {
  for (const m of [-1, 1]) {
    soft(c, m * b.sh * 0.5, -0.1, 0.095, "228,232,235", 0.2 * a, 1.25, m * 0.25);
    strokeP(c, (q) => { q.moveTo(m * 0.055, -0.03); q.quadraticCurveTo(m * 0.05, -0.12, m * b.sh * 0.62, -0.2); }, `rgba(0,0,0,${0.2 * a})`, 0.022);
    soft(c, m * b.wa * 0.55, -0.36, 0.07, "0,0,0", 0.16 * a, 1.5);
  }
  strokeP(c, (q) => { q.moveTo(0, 0.02); q.quadraticCurveTo(0.006, -0.25, 0, -0.47); }, `rgba(0,0,0,${0.24 * a})`, 0.02);
}
export function clipTo(c: G, path: (c: G) => void, fn: () => void): void { c.save(); c.beginPath(); path(c); c.clip(); fn(); c.restore(); }

// ───────────── the street's litter ─────────────
/** A wet fallen leaf, flat on what it fell on: pointed, a little curled, a stalk and a midrib. `s`: half its length. */
export function leaf(c: G, x: number, y: number, s: number, rot: number, col: string): void {
  c.save(); c.translate(x, y); c.rotate(rot);
  strokeP(c, (q) => { q.moveTo(-s * 0.8, 0); q.quadraticCurveTo(-s * 1.15, -s * 0.02, -s * 1.4, s * 0.16); }, "#2f2518", Math.max(px(), s * 0.12));
  const p = (q: G): void => { q.moveTo(-s * 0.9, 0); q.bezierCurveTo(-s * 0.55, -s * 0.66, s * 0.3, -s * 0.72, s * 1.05, s * 0.12); q.bezierCurveTo(s * 0.4, s * 0.56, -s * 0.45, s * 0.6, -s * 0.9, 0); q.closePath(); };
  part(c, p, { base: col, lit: "radial", box: [-s, -s, s, s], hi: 0.22, lo: 0.4, rim: 0.2, line: 0.9, tex: (q) => soft(q, s * 0.4, s * 0.2, s * 0.6, "20,14,8", 0.55) });
  strokeP(c, (q) => { q.moveTo(-s * 0.9, 0); q.quadraticCurveTo(0, -s * 0.14, s * 0.9, s * 0.08); }, "rgba(24,16,8,0.6)", Math.max(px(), s * 0.09));
  c.restore();
}
/** A sodden newspaper page, moulded to what lies under it. */
export function paper(c: G, x: number, y: number, w: number, h: number, rot: number, seed: number): void {
  c.save(); c.translate(x, y); c.rotate(rot);
  const r = mulberry(seed), j = (): number => (r() - 0.5) * 0.028;
  const pts: Pt[] = [[-w / 2 + j(), -h / 2 + j()], [-w * 0.1, -h / 2 + j()], [w / 2 + j(), -h / 2 + j()], [w / 2 + j(), 0], [w / 2 - 0.05, h / 2 - 0.012], [w * 0.05, h / 2 + j()], [-w / 2 + j(), h / 2 + j()], [-w / 2 + j(), h * 0.1]];
  const p = (q: G): void => { pts.forEach((a, i) => (i ? q.lineTo(a[0], a[1]) : q.moveTo(a[0], a[1]))); q.closePath(); };
  part(c, p, { base: "#8d8a7e", lit: "top", box: [-w / 2, -h / 2, w / 2, h / 2], hi: 0.22, lo: 0.35, rim: 0.3, line: 1, tex: (q) => {
    q.fillStyle = "rgba(28,28,28,0.62)"; q.fillRect(-w * 0.42, h * 0.27, w * 0.72, h * 0.11); // headline
    q.fillStyle = "rgba(40,40,40,0.5)"; q.fillRect(-w * 0.42, -h * 0.16, w * 0.38, h * 0.34); // picture
    q.fillStyle = "rgba(40,40,40,0.3)"; for (const cx of [0.02, 0.25]) q.fillRect(w * cx, -h * 0.4, w * 0.18, h * 0.58); q.fillRect(-w * 0.42, -h * 0.4, w * 0.38, h * 0.18);
    fold(q, [-w * 0.5, h * 0.02], [0, h * 0.1], [w * 0.5, -h * 0.05], 0.014, 0.4);
    soft(q, w * 0.2, -h * 0.2, w * 0.4, "62,52,38", 0.5);
  } });
  c.restore();
}
/** A head lying on its cheek, seen from above: face toward `m` (±x), crown toward +y. */
export function headSide(c: G, at: Pt, s: number, skin: string, hair: string, m: number, rot: number, o: { long?: number; bald?: number } = {}): void {
  c.save(); c.translate(at[0], at[1]); c.rotate(rot); c.scale(m, 1);
  if (o.long) for (let i = 0; i < 5; i++) drawTube(c, tube([[-s * 0.3, -s * 0.1 + i * s * 0.14], [-s * (0.95 + i * 0.06), -s * (0.5 - i * 0.3)], [-s * (1.2 + o.long * (0.7 + (i % 2) * 0.35)), -s * (0.95 - i * 0.42)]], [s * 0.5, s * 0.36, s * 0.1]), i % 2 ? tone(hair, 0.06) : hair, { hi: 0.2 });
  const face = (q: G): void => { q.moveTo(-s * 0.55, -s * 0.8); q.bezierCurveTo(-s * 1.0, -s * 0.5, -s * 1.05, s * 0.6, -s * 0.4, s * 0.95); q.bezierCurveTo(s * 0.1, s * 1.15, s * 0.66, s * 0.85, s * 0.74, s * 0.42); q.lineTo(s * 0.7, s * 0.2); q.quadraticCurveTo(s * 0.98, s * 0.0, s * 0.98, -s * 0.12); q.lineTo(s * 0.76, -s * 0.16); q.quadraticCurveTo(s * 0.88, -s * 0.3, s * 0.78, -s * 0.42); q.quadraticCurveTo(s * 0.8, -s * 0.78, s * 0.5, -s * 0.86); q.quadraticCurveTo(-s * 0.1, -s * 0.8, -s * 0.55, -s * 0.8); q.closePath(); };
  part(c, face, { base: skin, lit: "radial", box: [-s, -s, s, s], hi: 0.32, lo: 0.5, rim: 0.3, line: 1.2, tex: (q) => { soft(q, s * 0.5, s * 0.2, s * 0.26, "35,22,30", 0.75); soft(q, s * 0.3, -s * 0.35, s * 0.4, "60,48,60", 0.35); strokeP(q, (g) => { g.moveTo(s * 0.86, -s * 0.36); g.lineTo(s * 0.55, -s * 0.42); }, "rgba(30,10,12,0.75)", s * 0.08); } });
  // hair over the crown, back and nape; the ear stays clear
  const hp = o.bald ? (q: G): void => { q.moveTo(-s * 0.5, -s * 0.78); q.bezierCurveTo(-s * 1.05, -s * 0.5, -s * 1.02, s * 0.35, -s * 0.72, s * 0.55); q.quadraticCurveTo(-s * 0.5, s * 0.1, -s * 0.16, s * 0.12); q.quadraticCurveTo(-s * 0.3, -s * 0.4, -s * 0.5, -s * 0.78); q.closePath(); }
    : (q: G): void => { q.moveTo(-s * 0.5, -s * 0.82); q.bezierCurveTo(-s * 1.12, -s * 0.5, -s * 1.12, s * 0.65, -s * 0.42, s * 1.02); q.bezierCurveTo(s * 0.1, s * 1.2, s * 0.62, s * 0.92, s * 0.66, s * 0.6); q.quadraticCurveTo(s * 0.3, s * 0.62, s * 0.2, s * 0.2); q.quadraticCurveTo(-s * 0.02, s * 0.2, -s * 0.16, s * 0.05); q.quadraticCurveTo(-s * 0.24, -s * 0.4, -s * 0.5, -s * 0.82); q.closePath(); };
  part(c, hp, { base: hair, lit: "radial", box: [-s, -s, s * 0.6, s], hi: 0.3, lo: 0.4, rim: 0.2, line: 0.9, tex: (q) => { const r = mulberry(31); for (let i = 0; i < 16; i++) { const y = (r() * 2 - 1) * s; strokeP(q, (g) => { g.moveTo(-s * 0.1 + r() * s * 0.6, y + s * 0.35); g.quadraticCurveTo(-s * 0.5, y + s * 0.15, -s * 0.95, y - s * 0.3); }, i % 3 ? "rgba(0,0,0,0.4)" : "rgba(190,195,205,0.22)", s * 0.06); } } });
  part(c, (q) => E(q, s * 0.02, -s * 0.12, s * 0.15, s * 0.23, 0.25), { base: tone(skin, -0.06), lit: "radial", box: [-s * 0.2, -s * 0.4, s * 0.2, s * 0.15], hi: 0.3, lo: 0.4, line: 1, tex: (q) => soft(q, s * 0.03, -s * 0.12, s * 0.1, "40,18,20", 0.7) });
  c.restore();
}
/** A broad oily tyre track along a curve: chunky tread blocks, a dark crushed bed and rolled-up edges. */
export function tyre(c: G, a: Pt, b: Pt, w: number, bend = 0, al = 1, dust?: string): void {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  c.save(); c.translate(a[0], a[1]); c.rotate(Math.atan2(b[1] - a[1], b[0] - a[0]));
  const y = (x: number): number => bend * Math.sin((x / L) * Math.PI);
  const band = (e: number) => (q: G): void => { for (let i = 0; i <= 12; i++) { const x = (i / 12) * L; if (i) q.lineTo(x, y(x) - e); else q.moveTo(x, y(x) - e); } for (let i = 12; i >= 0; i--) { const x = (i / 12) * L; q.lineTo(x, y(x) + e); } q.closePath(); };
  fillP(c, band(w * 0.6), `rgba(12,11,10,${0.22 * al})`); fillP(c, band(w * 0.5), `rgba(16,14,13,${0.42 * al})`);
  for (const m of [-1, 1]) strokeP(c, (q) => { for (let i = 0; i <= 12; i++) { const x = (i / 12) * L; if (i) q.lineTo(x, y(x) + m * w * 0.58); else q.moveTo(x, y(x) + m * w * 0.58); } }, `rgba(200,200,195,${0.16 * al})`, 0.014);
  const st = 0.075, ink = dust ? `rgba(${dust},${0.42 * al})` : `rgba(14,13,12,${0.8 * al})`;
  for (let x = -st; x < L; x += st) for (const m of [-1, 1]) {
    const yy = y(x + st / 2), h = w * 0.5;
    // a swept bar from the middle groove to the shoulder, cut in two blocks
    const bar = (a: number, z: number): void => fillP(c, (q) => { q.moveTo(x + st * a * 1.1, yy + m * h * a); q.lineTo(x + st * (a * 1.1 + 0.58), yy + m * h * a); q.lineTo(x + st * (z * 1.1 + 0.58), yy + m * h * z); q.lineTo(x + st * z * 1.1, yy + m * h * z); q.closePath(); }, ink);
    bar(0.1, 0.52); bar(0.66, 0.98);
  }
  c.restore();
}
export const rag = (c: G, x: number, y: number, r: number, col: string, seed: number): void => part(c, (q) => blobPath(q, x, y, r, r * 0.75, seed, 0.4, 24), { base: col, lit: "radial", box: [x - r, y - r, x + r, y + r], hi: 0.25, lo: 0.45, line: 1 });
/** Hair from above in a few wet locks around the crown (`bare`: forehead showing, 0–1). Drawn in the head's own frame, face +y. */
export function hairCap(c: G, s: number, hair: string, bare: number, seed: number): void {
  const f = s * (0.72 - bare * 0.5);
  const p = smooth([[0, f], [s * 0.55, f - s * 0.12], [s * 0.86, s * 0.12], [s * 0.88, -s * 0.45], [s * 0.5, -s * 0.98], [0, -s * 1.08], [-s * 0.5, -s * 0.98], [-s * 0.9, -s * 0.45], [-s * 0.84, s * 0.12], [-s * 0.5, f - s * 0.04]]);
  part(c, p, { base: hair, lit: "radial", box: [-s, -s, s, s], hi: 0.34, lo: 0.5, rim: 0.25, line: 1.1, tex: (q) => {
    // locks combed back from the brow, parting off-centre, spreading at the nape
    const r = mulberry(seed), part0 = -s * 0.18;
    for (let i = 0; i < 17; i++) {
      const x = ((i + 0.5) / 17 * 2 - 1) * s * 0.85, d = x - part0, y = f - s * (0.05 + r() * 0.5), e = x + d * 0.22 + (r() - 0.5) * s * 0.16;
      strokeP(q, (g) => { g.moveTo(part0 + d * 0.45, y); g.quadraticCurveTo(x + d * 0.35, y - s * 0.55, e, -s * (0.85 + r() * 0.3)); }, i % 3 ? "rgba(0,0,0,0.38)" : "rgba(205,205,210,0.2)", s * (i % 3 ? 0.06 : 0.1));
    }
  } });
}
/** Action sketches: a muzzle flash and tracer between two stage points; a short dust puff. */
export function shotLine(g: G, x0: number, y0: number, x1: number, y1: number, a: number): void {
  if (a <= 0) return;
  strokeP(g, (q) => { q.moveTo(x0, y0); q.lineTo(x1, y1); }, `rgba(255,236,190,${0.75 * a})`, 0.03);
  soft(g, x0, y0, 0.22, "255,225,160", 0.95 * a); soft(g, x1, y1, 0.14, "120,16,12", 0.9 * a);
}
export function puff(g: G, x: number, y: number, r: number, a: number): void { if (a > 0) for (let i = 0; i < 5; i++) { const q = (i / 5) * TAU; soft(g, x + Math.cos(q) * r * 0.6, y + Math.sin(q) * r * 0.6, r * 0.6, "150,150,145", a * 0.35); } }
