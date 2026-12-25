/**
 * Story 15.4: what the Stalker's drawing is made of (limbs with real curves, wet hair as one mass, bony hands, bare feet, soft
 * folds), ported unchanged from the picked page (`docs/art/new-zombies/src/z/stalker-kit.ts`; metres, facing +y). Pure: the bake
 * worker imports it.
 */
import { artKit } from "./bruteArt";
import { px, type G, type Pt } from "./newZombieKit";
const { mulberry, E, blobPath, fillP, strokeP, part, skinTex, drawLimb } = artKit;

export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const mixP = (a: Pt, b: Pt, t: number): Pt => [mix(a[0], b[0], t), mix(a[1], b[1], t)];

/** Points along a smooth curve through `p`, with the widths `w` eased between them. */
export function spline(p: readonly Pt[], w: readonly number[], n = 6): { pts: number[]; ws: number[] } {
  const at = (i: number): Pt => p[Math.max(0, Math.min(p.length - 1, i))] as Pt;
  const pts: number[] = [];
  const ws: number[] = [];
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let j = 0; j < n + (i === p.length - 2 ? 1 : 0); j++) {
      const t = j / n;
      const f = (k: 0 | 1): number => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
      pts.push(f(0), f(1));
      ws.push(mix(w[i] as number, w[i + 1] as number, t * t * (3 - 2 * t)));
    }
  }
  return { pts, ws };
}
type Tex = NonNullable<Parameters<typeof drawLimb>[5]>["tex"];
/** A limb with real curves: no corner at the elbow. */
export function limb(c: G, p: readonly Pt[], w: readonly number[], col: string, seed: number, tex?: Tex, hi = 0.28): void {
  const s = spline(p, w);
  drawLimb(c, s.pts, s.ws, col, seed, { tex: tex === undefined ? skinTex(seed, 0.8) : tex, hi, knobs: false });
}
/** A closed smooth outline through points. */
export const smooth = (p: readonly Pt[]) => (q: G): void => {
  const n = p.length;
  const at = (i: number): Pt => p[((i % n) + n) % n] as Pt;
  q.moveTo(at(0)[0], at(0)[1]);
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    q.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]);
  }
  q.closePath();
};
export function boxOf(p: readonly Pt[]): [number, number, number, number] {
  const x = p.map((q) => q[0]);
  const y = p.map((q) => q[1]);
  return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)];
}
export function inside(c: G, path: (q: G) => void, fn: () => void): void {
  c.save(); c.beginPath(); path(c); c.clip(); fn(); c.restore();
}
/** A soft fold (dark) or ridge (light): many faint passes, because one visible step becomes a hard crease once relit. `rgb` "r,g,b". */
export function fold(c: G, p: readonly Pt[], w: number, a: number, rgb = "0,0,0"): void {
  const s = spline(p, p.map(() => 1)).pts;
  const n = Math.max(3, Math.ceil(a / 0.055));
  const step = 1 - Math.pow(1 - Math.min(0.95, a), 1 / n);
  for (let k = n; k > 0; k--) strokeP(c, (q) => { q.moveTo(s[0] as number, s[1] as number); for (let i = 2; i < s.length; i += 2) q.lineTo(s[i] as number, s[i + 1] as number); }, `rgba(${rgb},${step})`, (w * 1.25 * k) / n);
}
/** Skin over the line where two limb pieces meet (wrist, ankle), so it reads as one limb. */
export function seam(c: G, at: Pt, r: number, skin: string): void { fillP(c, (q) => E(q, at[0], at[1], r, r), skin); }
export function soft(c: G, x: number, y: number, rx: number, ry: number, rgb: string, a: number): void {
  c.save(); c.translate(x, y); c.scale(1, ry / rx);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(0.5, `rgba(${rgb},${a * 0.55})`); g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g; c.fillRect(-rx, -rx, 2 * rx, 2 * rx); c.restore();
}
/** One wet clump of hair: thick at the root, a thin tip, one shine along it. */
export function clump(c: G, p: readonly Pt[], w: number, col: string, shine: string, seed: number): void {
  const s = spline(p, p.map((_, i) => w * (i === 0 ? 0.8 : i === p.length - 1 ? 0.16 : 1 - (0.35 * i) / p.length)), 7);
  drawLimb(c, s.pts, s.ws, col, seed, { tex: null, hi: 0.2, knobs: false });
  const n = s.pts.length / 2;
  strokeP(c, (q) => { for (let i = 2; i < n * 0.8; i++) { const x = (s.pts[2 * i] as number) - w * 0.14; const y = s.pts[2 * i + 1] as number; if (i === 2) q.moveTo(x, y); else q.lineTo(x, y); } }, shine, Math.max(0.9 * px(), w * 0.16));
}
/** Cloth without woven lines (fine lines turn to stripes once relit): only soft dirt and wear. */
export function cloth(seed: number, stain: string, a = 1): (c: G, x0: number, y0: number, x1: number, y1: number) => void {
  return (c, x0, y0, x1, y1) => {
    const r = mulberry(seed);
    const w = x1 - x0, h = y1 - y0, m = Math.max(w, h);
    for (let i = 0; i < 9; i++) { const rr = m * (0.1 + r() * 0.2); soft(c, x0 + r() * w, y0 + r() * h, rr, rr * (0.6 + r() * 0.6), i % 3 === 0 ? stain : i % 3 === 1 ? "26,26,24" : "235,240,240", (i % 3 === 2 ? 0.1 : 0.2) * a); }
  };
}
/**
 * Wet hair as ONE mass that splits into points only at the ends (separate locks read as dreadlocks). `roots` run along the crown,
 * `tips` are where each strand ends. The strands inside are soft shines and grooves; `loose` thin hairs leave the mass.
 */
export function hairMass(c: G, roots: readonly Pt[], tips: readonly Pt[], col: string, shine: string, seed: number, split = 0.3, loose = 4): void {
  const r = mulberry(seed);
  const n = tips.length;
  const bend = tips.map(() => (r() - 0.5) * 0.07);
  const along = (i: number, t: number, off = 0): Pt => { const a = roots[i] as Pt, b = tips[i] as Pt; const dx = b[0] - a[0], dy = b[1] - a[1]; const q = (bend[i] as number) * Math.sin(t * Math.PI) + off; const l = Math.hypot(dx, dy) || 1; return [a[0] + dx * t - (dy / l) * q, a[1] + dy * t + (dx / l) * q]; };
  for (let i = 0; i < loose; i++) { const k = Math.floor(r() * n); const e = along(k, 1.12 + r() * 0.12, (r() - 0.5) * 0.06); limb(c, [along(k, 0.3), along(k, 0.75, (r() - 0.5) * 0.02), [e[0] + (r() - 0.5) * 0.05, e[1]]], [0.012, 0.01, 0.004], col, seed + 40 + i, null, 0.15); }
  const out: Pt[] = [roots[0] as Pt];
  for (let i = 0; i < n; i++) {
    if (i === 0) out.push(along(0, 0.5));
    out.push(tips[i] as Pt);
    if (i < n - 1) { const t = 1 - split * (0.3 + r() * r() * 1.6); out.push(mixP(along(i, t), along(i + 1, t), 0.35 + r() * 0.3)); }
    else out.push(along(i, 0.5));
  }
  for (let i = n - 1; i > 0; i--) out.push(roots[i] as Pt);
  const path = (q: G): void => { // straight-ish flanks, sharp points
    q.moveTo(out[0]![0], out[0]![1]);
    for (let i = 1; i < out.length; i++) { const a = out[i - 1]!, b = out[i]!; const m = mixP(a, b, 0.5); const d = 0.13 * Math.sin(seed + i * 1.7); q.quadraticCurveTo(m[0] - (b[1] - a[1]) * d, m[1] + (b[0] - a[0]) * d, b[0], b[1]); }
    q.closePath();
  };
  part(c, path, { base: col, lit: "radial", box: boxOf(out), hi: 0.24, lo: 0.3, rim: 0.25, inner: 0.25, line: 1 });
  inside(c, path, () => {
    for (let i = 0; i < n; i++) { const w = 0.012 + r() * 0.012; const o = (r() - 0.5) * 0.02; fold(c, [along(i, 0.05, o), along(i, 0.35, o), along(i, 0.7, o), along(i, 0.97)], w * 1.3, 0.3 + r() * 0.35, shine); if (i < n - 1) fold(c, [mixP(along(i, 0.1), along(i + 1, 0.1), 0.5), mixP(along(i, 0.5), along(i + 1, 0.5), 0.5), mixP(along(i, 0.9), along(i + 1, 0.9), 0.5)], 0.016, 0.42, "4,5,8"); }
  });
}
/** An open bony hand. `side` +1: the hand on the +x side (thumb inward). `len` finger length, `curl` 0 open – 1 clawed shut. */
export function claw(c: G, at: Pt, ang: number, s: number, skin: string, tip: string, seed: number, side: number, spread = 0.4, curl = 0.2, len = 1): void {
  c.save();
  c.translate(at[0], at[1]);
  c.rotate(ang - Math.PI / 2);
  c.scale(side, 1);
  for (let k = 0; k < 4; k++) {
    const a = (k - 1.5) * spread * 0.55 + 0.05;
    const L = s * len * [1.5, 1.8, 1.7, 1.3][k]! * (1 - curl * 0.45);
    const b: Pt = [(k - 1.5) * s * 0.4, s * 0.3];
    const m: Pt = [b[0] + Math.sin(a) * L * 0.5, b[1] + Math.cos(a) * L * 0.55];
    const e: Pt = [m[0] + Math.sin(a - curl * 0.9) * L * 0.5, m[1] + Math.cos(a - curl * 0.5) * L * 0.5 * (1 - curl * 0.8)];
    limb(c, [b, m, e], [s * 0.36, s * 0.32, s * 0.2], k % 2 ? skin : skin, seed + k, null, 0.25);
    limb(c, [mixP(m, e, 0.55), e], [s * 0.25, s * 0.16], tip, seed + 20 + k, null, 0.1);
  }
  limb(c, [[-s * 0.5, -s * 0.1], [-s * 0.95, s * 0.4], [-s * (0.95 - curl * 0.3), s * 1.0 * (1 - curl * 0.3)]], [s * 0.42, s * 0.34, s * 0.2], skin, seed + 9, null, 0.25);
  part(c, (q) => blobPath(q, 0, 0, s * 0.8, s * 0.72, seed, 0.1, 32), { base: skin, lit: "radial", box: [-s, -s, s, s], hi: 0.3, lo: 0.45, rim: 0.3, tex: skinTex(seed, 0.6), line: 0.9 });
  for (const k of [-1, 0, 1]) fold(c, [[k * s * 0.38, -s * 0.2], [k * s * 0.42, s * 0.4]], s * 0.16, 0.22);
  c.restore();
}
/** A bare foot from above (toes toward `ang`), or its dirty sole when it kicks back (`sole`). */
export function foot(c: G, at: Pt, ang: number, s: number, skin: string, seed: number, side: number, sole = false): void {
  c.save();
  c.translate(at[0], at[1]);
  c.rotate(ang - Math.PI / 2);
  c.scale(side, 1);
  for (let k = 0; k < 5; k++) part(c, (q) => E(q, (k - 1.9) * s * 0.21, s * (0.98 - Math.abs(k - 0.6) * 0.09), s * (k === 0 ? 0.16 : 0.11), s * (k === 0 ? 0.19 : 0.14)), { base: skin, lit: "radial", box: [-s, -s, s, s], hi: 0.2, lo: 0.3, rim: 0.2, line: 0.7 });
  const p: Pt[] = [[0, -s], [s * 0.33, -s * 0.75], [s * 0.3, 0], [s * 0.5, s * 0.6], [s * 0.1, s * 0.95], [-s * 0.42, s * 0.85], [-s * 0.38, s * 0.1], [-s * 0.33, -s * 0.75]];
  const path = smooth(p);
  part(c, path, { base: skin, lit: "radial", box: [-s * 0.5, -s, s * 0.5, s], hi: 0.3, lo: 0.45, rim: 0.3, tex: skinTex(seed, 0.8), line: 1 });
  inside(c, path, () => { if (sole) { soft(c, 0, s * 0.55, s * 0.5, s * 0.4, "38,32,26", 0.75); soft(c, 0, -s * 0.7, s * 0.4, s * 0.35, "38,32,26", 0.75); } else fold(c, [[0, -s * 0.5], [s * 0.05, s * 0.5]], s * 0.2, 0.18, "230,235,235"); });
  c.restore();
}
/** Spine and shoulder blades pushing through thin skin, from neck (y0) to loins (y1). */
export function bonyBack(c: G, x: number, y0: number, y1: number, w: number, sway = 0): void {
  for (const m of [-1, 1]) {
    const y = mix(y0, y1, 0.26);
    soft(c, x + m * w * 0.46, y, w * 0.3, Math.abs(y1 - y0) * 0.24, "225,232,235", 0.3);
    fold(c, [[x + m * w * 0.18, mix(y0, y1, 0.12)], [x + m * w * 0.26, mix(y0, y1, 0.38)], [x + m * w * 0.55, mix(y0, y1, 0.47)]], 0.02, 0.4);
    for (let i = 0; i < 3; i++) fold(c, [[x + m * 0.02, mix(y0, y1, 0.55 + i * 0.12)], [x + m * w * 0.4, mix(y0, y1, 0.53 + i * 0.12)], [x + m * w * 0.75, mix(y0, y1, 0.62 + i * 0.12)]], 0.011, 0.3);
  }
  fold(c, [[x - 0.011, y0], [x + sway - 0.011, (y0 + y1) / 2], [x - 0.011, y1]], 0.05, 0.5);
  const n = 7;
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; soft(c, x + sway * Math.sin(t * Math.PI), mix(y0, y1, t), 0.018, 0.013, "240,244,244", 0.85); }
}
export const rng = mulberry;
