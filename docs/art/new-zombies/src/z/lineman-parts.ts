/** The Lineman's own drawing parts: tight cable bundles, bare copper ends, the hard hat, the rubber gloves, the warning sign, wood and porcelain. */
import { artKit, clothTex, px, TAU, type G, type Pt } from "../lib";
import { armPts, claw, clipTo, fold, hx, L2, limb, poly, shape, soft, type ArmR } from "./lineman-kit";
const { mulberry, E, R, blobPath, fillP, strokeP, part, skinTex, drawLimb, lerp } = artKit;

export const RUBBER = "#33363d";
const COPPER = "#ad6c42";
export const ORANGE = "#bf5f22";

/** A path moved sideways by `off(t)`. */
export function beside(p: readonly Pt[], off: (t: number) => number): Pt[] {
  return p.map(([x, y], i) => {
    const a = p[Math.max(0, i - 1)] as Pt, b = p[Math.min(p.length - 1, i + 1)] as Pt;
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, o = off(i / (p.length - 1));
    return [x - (dy / l) * o, y + (dx / l) * o];
  });
}
export function strand(c: G, p: readonly Pt[], w: number, col = RUBBER): void {
  const q = poly(p);
  strokeP(c, q, "rgba(5,5,7,0.95)", w + 2 * px());
  strokeP(c, q, col, w);
  strokeP(c, q, "rgba(176,186,205,0.3)", w * 0.28);
}
/** Parallel strands pulled tight along one line, the middle ones on top. */
export function bundle(c: G, p: readonly Pt[], n: number, w: number, pitch: (t: number) => number = () => 1): Pt[][] {
  const s = Array.from({ length: n }, (_, i) => beside(p, (t) => (i - (n - 1) / 2) * w * 1.12 * pitch(t)));
  const m = (n - 1) / 2;
  s.map((q, i) => ({ q, d: Math.abs(i - m) })).sort((a, b) => b.d - a.d).forEach(({ q, d }) => strand(c, q, w, d > m - 0.6 ? "#2c2f35" : RUBBER));
  return s;
}
/** The burned trench the bundle lies in. */
export function trench(c: G, p: readonly Pt[], w: number): void {
  for (const [m, a] of [[0.13, 0.12], [0.08, 0.2], [0.045, 0.35]] as const) strokeP(c, poly(p), `rgba(22,12,8,${a})`, w + m);
  strokeP(c, poly(p), "#150d0a", w + 0.02);
}
/** Skin and burnt cloth that closed over one edge of the bundle. */
export function lip(c: G, p: readonly Pt[], side: number, off: number, skin: string, seed: number, t0 = 0, t1 = 1): void {
  const r = mulberry(seed);
  const n = 9;
  const at = (t: number, o: number): Pt => { const q = beside(p, () => side * o); return q[Math.round((t0 + (t1 - t0) * t) * (q.length - 1))] as Pt; };
  const a: Pt[] = [], b: Pt[] = [];
  for (let i = 0; i <= n; i++) { const t = i / n, e = Math.sin(Math.PI * Math.min(1, Math.max(0.04, t))) ** 0.5; a.push(at(t, off - (0.006 + r() * 0.016) * e)); b.push(at(t, off + (0.012 + r() * 0.012) * e)); }
  const q = shape([...a, ...b.reverse()]);
  part(c, q, { base: skin, lit: "radial", box: [-0.3, -0.3, 0.3, 0.2], hi: 0.12, lo: 0.2, rim: 0.3, inner: 0.3, tex: skinTex(seed, 0.4), line: 1 });
}
/** A band of scar that grew right across the bundle: the strands dive under it. */
export function bridge(c: G, p: Pt, ang: number, len: number, w: number, skin: string, seed: number): void {
  c.save(); c.translate(p[0], p[1]); c.rotate(ang);
  const h = len / 2;
  const q = shape([[-h, -w * 0.95], [-h * 0.45, -w * 0.78], [h * 0.35, -w * 0.7], [h, -w * 0.85], [h * 1.12, 0], [h, w * 0.9], [h * 0.4, w * 0.75], [-h * 0.4, w * 0.8], [-h, w], [-h * 1.12, 0]]);
  part(c, q, { base: skin, lit: "radial", box: [-h, -w, h, w], hi: 0.26, lo: 0.4, rim: 0.3, tex: skinTex(seed, 0.6), line: 1.1 });
  clipTo(c, q, () => { for (const y of [-0.28, 0.22]) strokeP(c, (g) => { g.moveTo(-h, y * w * 1.6); g.quadraticCurveTo(0, y * w * 0.6, h, y * w * 1.6); }, "rgba(105,38,30,0.5)", w * 0.14); });
  c.restore();
}
/** A spark: short, thin, broken. */
export function arc(c: G, a: Pt, b: Pt, seed: number, w = 0.01): void {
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
export function bareEnd(c: G, p: readonly Pt[], w: number, seed: number, k = 1): Pt {
  const e = p[p.length - 1] as Pt, b = p[Math.max(0, p.length - 4)] as Pt;
  const a = Math.atan2(e[1] - b[1], e[0] - b[0]);
  const t: Pt = [e[0] + Math.cos(a) * 0.035 * k, e[1] + Math.sin(a) * 0.035 * k];
  const r = mulberry(seed);
  for (let i = 0; i < 4; i++) { const d = a + (i - 1.5) * 0.36 + (r() - 0.5) * 0.12, l = (0.045 + r() * 0.02) * k; const q = poly([e, t, [t[0] + Math.cos(d) * l, t[1] + Math.sin(d) * l]]); strokeP(c, q, "rgba(20,9,5,0.9)", 0.008 * k + 1.6 * px()); strokeP(c, q, COPPER, 0.009 * k); }
  strokeP(c, poly([e, t]), COPPER, w * 0.62);
  return [t[0] + Math.cos(a) * 0.04 * k, t[1] + Math.sin(a) * 0.04 * k];
}
/** The current at a bare end; `v` 0–1. */
export function live(c: G, t: Pt, ang: number, v: number, seed: number, k = 1): void {
  if (v < 0.35) return;
  const r = (0.011 + 0.01 * v) * k;
  fillP(c, (q) => blobPath(q, t[0], t[1], r, r * 0.9, seed, 0.3, 16), "#66b8ff");
  fillP(c, (q) => E(q, t[0], t[1], r * 0.5, r * 0.5), "#eaf7ff");
  if (v > 0.55) for (const m of [-1, 1]) { const a = ang + m * (0.5 + (seed % 3) * 0.2); arc(c, t, [t[0] + Math.cos(a) * 0.075 * k * v, t[1] + Math.sin(a) * 0.075 * k * v], seed + 5 + m); }
}
/** Strands twisted into one trunk, tapering. */
export function trunk(c: G, p: readonly Pt[], w0: number, w1: number, seed: number, turns = 1.9, n = 6): void {
  const W = (t: number): number => lerp(w0, w1, t);
  const L = beside(p, (t) => W(t) / 2), Rr = beside(p, (t) => -W(t) / 2);
  const out = poly([...L, ...Rr.slice().reverse()], true);
  strokeP(c, out, "rgba(5,5,7,0.95)", 2.4 * px()); fillP(c, out, "#1d1e22");
  const N = p.length - 1;
  for (let i = 0; i < n; i++) {
    const ph = (t: number): number => (i / n) * TAU + t * turns * TAU + seed;
    const s = beside(p, (t) => Math.sin(ph(t)) * W(t) * 0.42);
    let run: number[] = [];
    const flush = (): void => {
      if (run.length > 1) for (const pass of [0, 1, 2]) for (let j = 1; j < run.length; j++) { const u = run[j] as number, q = poly([s[u - 1] as Pt, s[u] as Pt]), w = W(u / N) * 0.27; if (pass === 0) strokeP(c, q, "rgba(5,5,7,0.95)", w + 2 * px()); else if (pass === 1) strokeP(c, q, i % 3 ? RUBBER : "#3d414a", w); else strokeP(c, q, "rgba(176,186,205,0.28)", w * 0.28); }
      run = [];
    };
    for (let j = 0; j <= N; j++) { if (Math.cos(ph(j / N)) > -0.05) run.push(j); else flush(); }
    flush();
  }
}

/** The hard hat, seen from straight above: shell, front peak, raised centre ridge. `hurt` where the current left through it. */
export function hardHat(c: G, x: number, y: number, tilt: number, col: string, dirt: string, seed: number, burn: Pt | null, s = 1): void {
  c.save(); c.translate(x, y); c.rotate(tilt); c.scale(s, s);
  // the peak sticks out wide and flat in front; a narrow gutter runs round the rest
  const peak = shape([[0, 0.212], [0.05, 0.206], [0.09, 0.178], [0.112, 0.12], [0.118, 0.05], [0, 0.03], [-0.118, 0.05], [-0.112, 0.12], [-0.09, 0.178], [-0.05, 0.206]]);
  part(c, peak, { base: hx(col, -0.2), lit: "top", box: [-0.12, 0.03, 0.12, 0.212], hi: 0.22, lo: 0.3, rim: 0.45, line: 1.6 });
  const dome = shape([[0, 0.142], [0.07, 0.126], [0.114, 0.066], [0.126, -0.01], [0.112, -0.09], [0.064, -0.14], [0, -0.154], [-0.064, -0.14], [-0.112, -0.09], [-0.126, -0.01], [-0.114, 0.066], [-0.07, 0.126]]);
  part(c, dome, { base: col, lit: "radial", box: [-0.126, -0.154, 0.126, 0.142], hi: 0.45, lo: 0.34, rim: 0.45, line: 1.6 });
  clipTo(c, dome, () => {
    soft(c, -0.1, -0.02, 0.07, dirt, 0.35); soft(c, 0.04, -0.14, 0.09, dirt, 0.45);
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
export function rubberGlove(c: G, a: ArmR, seed: number, m: number, from: number, k = 1): void {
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
export function sleeve(c: G, a: ArmR, cut: number, ws: readonly number[], cloth: string, skin: string, stain: string, seed: number, m: number): void {
  if (cut < 1) limb(c, armPts(a), [(ws[0] as number) * 0.72, (ws[1] as number) * 0.72, 0.062], skin, seed, { tex: skinTex(seed, 1) });
  const p = armPts(a, cut);
  limb(c, p, ws, cloth, seed + 5, { tex: clothTex(seed + 5, stain), hi: 0.22 });
  const e: Pt = [p[2] as number, p[3] as number];
  fold(c, [e[0] + m * 0.05, e[1] - 0.03], e, [e[0] - m * 0.035, e[1] + 0.03], 0.013, 1.1);
  fold(c, L2(a.S, e, 0.3), L2(a.S, e, 0.55), [e[0] + m * 0.04, e[1] - 0.05], 0.012, 0.8);
  if (cut < 1) soft(c, p[4] as number, p[5] as number, 0.05, "24,14,9", 0.55);
}
/** The sign everyone knows: yellow triangle, black border, black lightning bolt. `s` = side (m), point toward +y. */
export function dangerSign(c: G, x: number, y: number, rot: number, s: number, seed: number, plate = false): void {
  c.save(); c.translate(x, y); c.rotate(rot); c.scale(s, s);
  const tri = (k: number) => (q: G): void => { const h = 0.577 * k, e = 0.16; const v: Pt[] = [[0, h], [-0.5 * k, -h / 2], [0.5 * k, -h / 2]]; for (let i = 0; i < 3; i++) { const a = v[i] as Pt, b = v[(i + 1) % 3] as Pt, d = v[(i + 2) % 3] as Pt; const p = L2(a, d, e), r2 = L2(a, b, e); if (i) q.lineTo(p[0], p[1]); else q.moveTo(p[0], p[1]); q.quadraticCurveTo(a[0], a[1], r2[0], r2[1]); } q.closePath(); };
  if (plate) fillP(c, tri(1.24), "rgba(0,0,0,0.35)");
  fillP(c, tri(1.16), "#0f0e0c");
  part(c, tri(0.92), { base: "#e2c024", lit: "top", box: [-0.5, -0.3, 0.5, 0.58], hi: 0.12, lo: 0.14, rim: 0, inner: 0, line: 0 });
  // the bolt: one fat zigzag
  fillP(c, poly([[0.09, 0.36], [-0.17, 0.02], [-0.035, 0.02], [-0.11, -0.235], [0.17, 0.115], [0.035, 0.115]], true), "#0f0e0c");
  void seed;
  c.restore();
}
/** The wooden crossarm: weathered, split, burned black at his right end. Lies along x, half length `h`. */
export function crossarm(c: G, h: number, d: number, seed: number): void {
  const r = mulberry(seed);
  const pts: Pt[] = [[h, -d / 2], [h + 0.006, -d * 0.1], [h - 0.012, 0.0], [h, d / 2], [0, d / 2 + 0.003], [-h + 0.05, d / 2], [-h + 0.012, d * 0.22], [-h + 0.036, d * 0.05], [-h, -d * 0.12], [-h + 0.04, -d * 0.3], [-h + 0.03, -d / 2], [0, -d / 2]];
  const q = poly(pts, true);
  part(c, q, { base: "#a8946f", lit: "top", box: [-h, -d / 2, h, d / 2], hi: 0.26, lo: 0.4, rim: 0.4, line: 1.7 });
  clipTo(c, q, () => {
    for (let i = 0; i < 7; i++) { const y = (-0.42 + i * 0.14) * d, a = (r() - 0.5) * 0.01; strokeP(c, (g) => { g.moveTo(-h, y); g.bezierCurveTo(-h * 0.3, y + a, h * 0.3, y - a, h, y + a); }, i % 2 ? "rgba(38,26,16,0.4)" : "rgba(225,210,180,0.14)", 0.005); }
    // one long split
    fillP(c, poly([[0.2, 0.006], [0.38, 0.014], [0.62, 0.004], [h, 0.012], [h, 0.0], [0.6, -0.006], [0.4, 0.004]], true), "#20160e");
    for (const [x, rr, a] of [[-h, 0.3, 0.95], [-h + 0.12, 0.2, 0.6], [-0.17, 0.09, 0.4], [0.17, 0.09, 0.4]] as const) soft(c, x, 0, rr, "17,12,10", a);
  });
}
/** A porcelain insulator standing on the beam, from above: rings, one shine. */
export function insulator(c: G, x: number, y: number, r: number, broken = false): void {
  soft(c, x, y - 0.006, r * 1.5, "0,0,0", 0.45);
  const p = (q: G): void => { if (broken) blobPath(q, x, y, r * 0.9, r * 0.82, 7, 0.35, 18); else E(q, x, y, r, r); };
  part(c, p, { base: "#c3c6bf", lit: "radial", box: [x - r, y - r, x + r, y + r], hi: 0.5, lo: 0.5, rim: 0.4, line: 1.5 });
  part(c, (q) => E(q, x, y, r * 0.64, r * 0.64), { base: "#d9dbd3", lit: "radial", box: [x - r, y - r, x + r, y + r], hi: 0.4, lo: 0.4, rim: 0.3, line: 1.1 });
  part(c, (q) => E(q, x, y, r * 0.26, r * 0.26), { base: "#5d5a54", lit: "radial", box: [x - r, y - r, x + r, y + r], hi: 0.3, lo: 0.4, line: 1 });
}
/** The electrical cabinet: a grey steel box, its door hanging open a hand's width on the broken side. Centre 0, w × l. */
export function cabinet(c: G, w: number, l: number, seed: number, sign: number): void {
  const x = w / 2, y = l / 2;
  // torn wall plugs, then the box, dark inside, then the door a little askew
  part(c, (q) => R(q, -x, -y, w, l, 0.012), { base: "#5e6467", lit: "top", box: [-x, -y, x, y], hi: 0.3, lo: 0.45, rim: 0.4, line: 1.8 });
  fillP(c, (q) => R(q, -x + 0.014, -y + 0.014, w - 0.028, l - 0.028, 0.008), "#0f1012");
  c.save(); c.translate(0.018, -0.006); c.rotate(-0.055);
  const door = (q: G): void => R(q, -x + 0.03, -y + 0.016, w - 0.036, l - 0.03, 0.014);
  part(c, door, { base: "#9aa1a3", lit: "top", box: [-x, -y, x, y], hi: 0.34, lo: 0.34, rim: 0.42, line: 1.6 });
  clipTo(c, door, () => {
    strokeP(c, (q) => R(q, -x + 0.046, -y + 0.032, w - 0.068, l - 0.062, 0.01), "rgba(20,22,24,0.28)", 0.007);
    soft(c, -x + 0.03, 0.05, 0.1, "20,14,10", 0.75); soft(c, x, -y, 0.12, "92,52,28", 0.4); soft(c, x * 0.7, y, 0.09, "92,52,28", 0.28);
  });
  part(c, (q) => R(q, x - 0.034, -0.03, 0.018, 0.06, 0.006), { base: "#3b3e41", lit: "top", box: [x - 0.034, -0.03, x - 0.016, 0.03], hi: 0.4, lo: 0.3, line: 1 });
  dangerSign(c, 0.004, -0.026, 0, sign, seed);
  c.restore();
}
