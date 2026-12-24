/** Anatomy and small things shared by the Looter and the Riot zombie: a normal-size body from straight above, in metres, facing +y (+x = its left). */
import { artKit, clothTex, outline, px, TAU, type G, type Pt } from "../lib";
const { mulberry, E, blobPath, fillP, strokeP, part, skinTex, drawLimb } = artKit;

export type Path = (c: G) => void;
/** Like the kit's shade(), but gives a hex back, so it can be shaded again. */
export function tone(h: string, t: number): string {
  const n = parseInt(h.slice(1), 16);
  const f = t < 0 ? 0 : 255;
  const m = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (f - v) * Math.abs(t)));
  return "#" + m.map((v) => v.toString(16).padStart(2, "0")).join("");
}
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const ease = (t: number): number => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };
export const span = (t: number, a: number, b: number): number => ease((t - a) / (b - a));

/** Closed smooth curve through points. */
export const smooth = (p: readonly Pt[]): Path => (q) => {
  const n = p.length;
  const at = (i: number): Pt => p[((i % n) + n) % n] as Pt;
  q.moveTo(at(0)[0], at(0)[1]);
  for (let i = 0; i < n; i++) {
    const a = at(i - 1), b = at(i), d = at(i + 1), e = at(i + 2);
    q.bezierCurveTo(b[0] + (d[0] - a[0]) / 6, b[1] + (d[1] - a[1]) / 6, d[0] - (e[0] - b[0]) / 6, d[1] - (e[1] - b[1]) / 6, d[0], d[1]);
  }
  q.closePath();
};
/** Mirrors a right half (from the front centre to the back centre). */
export const sym = (front: number, r: readonly Pt[], back: number): Pt[] => [[0, front], ...r, [0, back], ...r.slice().reverse().map(([x, y]) => [-x, y] as Pt)];
/** A soft patch: the only way dirt, dents and muscles are drawn (hard specks crease under the relight). */
export function soft(c: G, x: number, y: number, rx: number, ry: number, rgb: string, a: number, rot = 0): void {
  c.save();
  c.translate(x, y); c.rotate(rot); c.scale(rx, ry);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(0.55, `rgba(${rgb},${a * 0.55})`); g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g; c.fillRect(-1, -1, 2, 2);
  c.restore();
}
/** A soft cloth fold: a wide faint trough and a narrower one. */
export function fold(c: G, x0: number, y0: number, xc: number, yc: number, x1: number, y1: number, w = 0.022, a = 0.2): void {
  const p: Path = (q) => { q.moveTo(x0, y0); q.quadraticCurveTo(xc, yc, x1, y1); };
  strokeP(c, p, `rgba(0,0,0,${a * 0.5})`, w);
  strokeP(c, p, `rgba(0,0,0,${a * 0.7})`, w * 0.45);
}
export const clipped = (c: G, path: Path, fn: () => void): void => { c.save(); c.beginPath(); path(c); c.clip(); fn(); c.restore(); };

export interface Trunk { w: number; f: number; b: number; wb: number; seed: number }
/** Back from above: neck, trapezius, round shoulders, ribs, waist, hips. */
export function trunkPath(T: Trunk): Path {
  const { w, f, b, wb } = T;
  const L = f - b;
  return smooth(sym(f + 0.022, [[0.075, f + 0.016], [0.15, f + 0.004], [w - 0.035, f - 0.022], [w, f - 0.08], [w - 0.03, f - 0.15], [Math.min(w, wb) - 0.012, f - L * 0.62], [wb, b + 0.06], [wb * 0.66, b + 0.004]], b - 0.008));
}
/** The trunk in cloth, with shoulder blades, spine and the pull of the arms; `detail` draws clipped inside it. */
export function trunk(c: G, T: Trunk, base: string, tex: Parameters<typeof part>[2]["tex"], detail: () => void, pull = 0): void {
  const p = trunkPath(T);
  const { w, f, b } = T;
  part(c, p, { base, lit: "radial", box: [-w, b, w, f + 0.02], hi: 0.3, lo: 0.55, tex, rim: 0.26 });
  clipped(c, p, () => {
    for (const s of [-1, 1]) {
      soft(c, s * 0.115, f - 0.075, 0.085, 0.06, "255,245,230", 0.16, s * 0.35);
      soft(c, s * 0.12, f - 0.16, 0.09, 0.035, "0,0,0", 0.3, s * 0.3);
      soft(c, s * (w - 0.03), f - 0.07, 0.05, 0.07, "255,245,230", 0.1);
    }
    soft(c, 0, f - 0.11, 0.032, 0.13, "0,0,0", 0.3);
    soft(c, 0, b + 0.02, 0.14, 0.05, "0,0,0", 0.25);
    detail();
    for (const s of [-1, 1]) {
      fold(c, s * (w - 0.02), f - 0.12, s * 0.13, f - 0.17 + pull * s * 0.012, s * 0.04, f - 0.22, 0.02, 0.2);
      fold(c, s * (w - 0.05), b + 0.09, s * 0.1, b + 0.09, s * 0.035, b + 0.045, 0.018, 0.17);
    }
  });
  outline(c, p);
}
/** A shoe from above, heel at `at`, pointing `ang` (π/2 = forward). */
export function shoe(c: G, at: Pt, ang: number, col: string, seed: number, s = 1): void {
  c.save();
  c.translate(at[0], at[1]); c.rotate(ang - Math.PI / 2); c.scale(s, s);
  const p = smooth([[0, -0.055], [0.036, -0.04], [0.036, 0.04], [0.05, 0.12], [0.03, 0.175], [-0.02, 0.18], [-0.046, 0.12], [-0.034, 0.04], [-0.036, -0.04]]);
  part(c, p, { base: tone(col, -0.45), lit: "top", box: [-0.05, -0.06, 0.05, 0.18], hi: 0.2, lo: 0.4, line: 1.1 });
  c.save(); c.translate(0, 0.004); c.scale(0.8, 0.9);
  part(c, p, { base: col, lit: "radial", box: [-0.05, -0.06, 0.05, 0.18], hi: 0.32, lo: 0.5, tex: skinTex(seed, 0), line: 0 });
  c.restore();
  for (const y of [0.055, 0.08, 0.105]) strokeP(c, (q) => { q.moveTo(-0.018, y); q.lineTo(0.02, y + 0.004); }, "rgba(10,10,12,0.5)", 0.008);
  c.restore();
}
export interface LegCol { pants: string; shoe: string; stain: string; seed: number }
/** Hip → knee → ankle and the shoe. */
export function leg(c: G, hip: Pt, knee: Pt, ank: Pt, toe: number, L: LegCol, s = 1): void {
  // a trailing foot stands on its toes: the heel shows behind the trouser leg
  shoe(c, [ank[0] - Math.cos(toe) * 0.045, ank[1] - Math.sin(toe) * 0.045], toe, L.shoe, L.seed + 3, s);
  drawLimb(c, [...hip, ...knee, ...ank], [0.15, 0.115, 0.088], L.pants, L.seed, { tex: clothTex(L.seed, L.stain), hi: 0.24, knobs: false });
  soft(c, knee[0], knee[1], 0.05, 0.05, "230,225,210", 0.13);
}
/** Walking legs: `ph` 0–1, feet ± `stride` around the hips. */
export function walkLegs(c: G, ph: number, stride: number, hipY: number, L: LegCol, spread = 0.1): void {
  for (const s of [-1, 1]) {
    const p = Math.sin(ph * TAU) * s;
    const swing = Math.max(0, Math.cos(ph * TAU) * s); // the leg travelling forward is lifted, knee bent
    const y = hipY + p * stride - 0.04;
    leg(c, [s * 0.085, hipY], [s * (spread + 0.018), mix(hipY, y, 0.5) + 0.03 + swing * 0.05], [s * spread, y], Math.PI / 2 - s * 0.12, { ...L, seed: L.seed + s * 5 }, 1 + swing * 0.07);
  }
}
/** Sleeved arm: shoulder → elbow → wrist. `cuff` 0–1: how far down the forearm the sleeve goes (1 = to the wrist). */
export function arm(c: G, S: Pt, El: Pt, W: Pt, o: { skin: string; cloth: string; stain: string; seed: number; cuff: number; roll?: boolean; tex?: Parameters<typeof part>[2]["tex"]; w?: number }): void {
  const k = o.w ?? 1;
  // the elbow is a round bend, not a corner
  const b0: Pt = [mix(El[0], S[0], 0.25), mix(El[1], S[1], 0.25)], b1: Pt = [mix(El[0], W[0], 0.25), mix(El[1], W[1], 0.25)];
  const m: Pt = [(b0[0] + b1[0] + 2 * El[0]) / 4, (b0[1] + b1[1] + 2 * El[1]) / 4];
  if (o.cuff < 0.98) drawLimb(c, [...S, ...b0, ...m, ...b1, ...W], [0.095 * k, 0.088 * k, 0.086 * k, 0.082 * k, 0.058 * k], o.skin, o.seed, { tex: skinTex(o.seed, 1.4), knobs: false });
  const T: Pt = [mix(El[0], W[0], o.cuff), mix(El[1], W[1], o.cuff)];
  const half: Pt = [mix(S[0], El[0], 0.6), mix(S[1], El[1], 0.6)];
  const pts = o.cuff > 0 ? [...S, ...b0, ...m, ...b1, ...T] : [...S, mix(S[0], El[0], 0.3), mix(S[1], El[1], 0.3), ...half];
  drawLimb(c, pts, o.cuff > 0 ? [0.13 * k, 0.116 * k, 0.112 * k, 0.106 * k, 0.086 * k] : [0.13 * k, 0.12 * k, 0.112 * k], o.cloth, o.seed + 1, { tex: o.tex === undefined ? clothTex(o.seed + 1, o.stain) : o.tex, hi: 0.24, knobs: false });
  if (o.cuff > 0) {
    const n: Pt = [W[1] - El[1], -(W[0] - El[0])];
    const l = Math.hypot(n[0], n[1]) || 1;
    for (const [t, a] of [[-0.12, 0.2], [0.1, 0.24], [0.3, 0.16]] as const) {
      const x = mix(El[0], T[0], Math.max(0, t)) + (t < 0 ? (S[0] - El[0]) * -t : 0);
      const y = mix(El[1], T[1], Math.max(0, t)) + (t < 0 ? (S[1] - El[1]) * -t : 0);
      fold(c, x + (n[0] / l) * 0.036 * k, y + (n[1] / l) * 0.036 * k, x, y, x - (n[0] / l) * 0.03 * k, y - (n[1] / l) * 0.03 * k, 0.014, a);
    }
    if (o.roll) drawLimb(c, [T[0] + (n[0] / l) * 0.034 * k, T[1] + (n[1] / l) * 0.034 * k, T[0] - (n[0] / l) * 0.034 * k, T[1] - (n[1] / l) * 0.034 * k], [0.034, 0.034], tone(o.cloth, 0.12), o.seed + 2, { tex: null, knobs: false });
  }
}
/** Skull with ears and nose; `top` draws hair or a mask, clipped to nothing. */
export function skull(c: G, x: number, y: number, s: number, skin: string, seed: number, tilt: number, top: (c: G, s: number) => void, ears = true): void {
  c.save();
  c.translate(x, y); c.rotate(tilt);
  if (ears) for (const k of [-1, 1]) part(c, (q) => E(q, k * s * 0.9, -s * 0.03, s * 0.15, s * 0.24), { base: tone(skin, -0.06), lit: "radial", box: [-s, -s, s, s], hi: 0.2, lo: 0.4, line: 0.9 });
  part(c, (q) => E(q, 0, s * 0.98, s * 0.17, s * 0.15), { base: skin, lit: "radial", box: [-s, -s, s, s * 1.2], hi: 0.2, lo: 0.4, line: 0.9 });
  part(c, (q) => blobPath(q, 0, 0, s * 0.85, s, seed, 0.04, 48), { base: skin, lit: "radial", box: [-s, -s, s, s], hi: 0.34, lo: 0.5, rim: 0.3, tex: skinTex(seed, 1), line: 1.2 });
  soft(c, 0, s * 0.62, s * 0.6, s * 0.16, "0,0,0", 0.3); // the brow
  top(c, s);
  c.restore();
}
/** Hair as combed strands inside a shape; `flow(x, y)` gives the direction of growth. */
export function hair(c: G, shape: Path, s: number, col: string, seed: number, flow: (x: number, y: number) => Pt, n = 90): void {
  const r = mulberry(seed);
  clipped(c, shape, () => {
    fillP(c, (q) => q.rect(-2 * s, -2 * s, 4 * s, 4 * s), col);
    for (let i = 0; i < n; i++) {
      const x = (r() * 2 - 1) * s, y = (r() * 2 - 1) * s * 1.1;
      const [dx, dy] = flow(x / s, y / s);
      const l = s * (0.3 + r() * 0.25);
      strokeP(c, (q) => { q.moveTo(x, y); q.quadraticCurveTo(x + dx * l * 0.5 + (r() - 0.5) * s * 0.08, y + dy * l * 0.5, x + dx * l, y + dy * l); }, r() < 0.45 ? tone(col, 0.22) : "rgba(0,0,0,0.3)", 0.004 + r() * 0.006);
    }
  });
  strokeP(c, shape, "rgba(8,7,7,0.55)", 0.9 * px());
}
/** Blood: a soft soaked edge and a dark centre. */
export function soaked(c: G, x: number, y: number, s: number, seed: number, a = 0.75): void {
  soft(c, x, y, s * 1.5, s * 1.3, "60,12,10", a);
  fillP(c, (q) => blobPath(q, x, y, s * 0.72, s * 0.6, seed, 0.4, 28), `rgba(58,9,7,${a})`);
  soft(c, x, y, s * 0.5, s * 0.4, "20,3,3", a);
}
/** A banknote, real size (0.156 × 0.066 m), pale; `curl` bends it, `fade` its alpha. */
export function note(c: G, x: number, y: number, rot: number, curl = 0, a = 1, s = 1): void {
  if (a <= 0.02) return;
  c.save();
  c.globalAlpha *= a;
  c.translate(x, y); c.rotate(rot); c.scale(s, s);
  const w = 0.08, h = 0.036, k = curl * 0.022;
  const p: Path = (q) => { q.moveTo(-w, -h + k); q.quadraticCurveTo(0, -h - k, w, -h + k); q.lineTo(w, h + k); q.quadraticCurveTo(0, h - k, -w, h + k); q.closePath(); };
  part(c, p, { base: "#c9c9b4", lit: "top", box: [-w, -h, w, h], hi: 0.3, lo: 0.2, rim: 0.2, inner: 0.15, line: 0.8 });
  strokeP(c, (q) => { q.moveTo(-w * 0.8, -h * 0.62 + k * 0.6); q.quadraticCurveTo(0, -h * 0.62 - k, w * 0.8, -h * 0.62 + k * 0.6); q.lineTo(w * 0.8, h * 0.62 + k * 0.6); q.quadraticCurveTo(0, h * 0.62 - k, -w * 0.8, h * 0.62 + k * 0.6); q.closePath(); }, "rgba(92,100,82,0.6)", 0.006);
  fillP(c, (q) => E(q, 0, -k * 0.5, 0.02, 0.021), "rgba(98,106,88,0.75)");
  c.restore();
}

/** A hand holding on: broad palm, four thick bent fingers dug in, the thumb across. `at` = wrist, pointing `ang`; `side` = where the thumb is. */
export function grip(c: G, at: Pt, ang: number, side: number, skin: string, seed: number, s = 1, curl = 0.7): void {
  c.save();
  c.translate(at[0], at[1]); c.rotate(ang - Math.PI / 2); c.scale(side * s, s);
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.0225, l = [0.055, 0.066, 0.063, 0.048][i]! * (1.15 - curl * 0.4);
    drawLimb(c, [x * 0.9, 0.055, x * 1.18, 0.055 + l * 0.6, x * 1.12, 0.055 + l], [0.027, 0.026, 0.021], tone(skin, -0.04), seed + i, { tex: null, hi: 0.3, knobs: false });
    soft(c, x * 1.14, 0.055 + l, 0.011, 0.009, "35,25,18", 0.7);
  }
  drawLimb(c, [0.03, 0.02, 0.06, 0.05, 0.045, 0.082], [0.034, 0.028, 0.021], skin, seed + 7, { tex: null, hi: 0.3, knobs: false });
  part(c, smooth([[0, -0.012], [0.03, 0.0], [0.043, 0.04], [0.038, 0.074], [0, 0.082], [-0.04, 0.074], [-0.044, 0.035], [-0.03, 0.0]]), { base: skin, lit: "radial", box: [-0.045, -0.01, 0.045, 0.08], hi: 0.32, lo: 0.42, rim: 0.3, tex: skinTex(seed, 0.4), line: 1 });
  for (let i = 0; i < 4; i++) soft(c, (i - 1.5) * 0.021, 0.067, 0.011, 0.012, "240,235,220", 0.22);
  c.restore();
}
