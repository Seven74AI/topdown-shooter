/** Shared by the two Chained zombies (rope.ts, dog.ts): the jointed human body, the cords, and the path helpers of their actions. */
import { artKit, clothTex, hand, layer, px, TAU, clamp01, type G, type Pt, type Sprite } from "../lib";
const { mulberry, shade, E, blobPath, fillP, strokeP, part, skinTex, drawLimb } = artKit;

export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const mixP = (a: Pt, b: Pt, t: number): Pt => [mix(a[0], b[0], t), mix(a[1], b[1], t)];
/** `shade` that gives hex back, so its result can be shaded again. */
export function hx(col: string, t: number): string {
  const m = shade(col, t).match(/\d+/g) as string[];
  return "#" + m.map((v) => Number(v).toString(16).padStart(2, "0")).join("");
}
/** Closed smooth curve through points. */
export const smooth = (pts: readonly Pt[]) => (q: G): void => {
  const n = pts.length;
  const p = (i: number): Pt => pts[((i % n) + n) % n] as Pt;
  q.moveTo(p(0)[0], p(0)[1]);
  for (let i = 0; i < n; i++) {
    const a = p(i - 1), b = p(i), d = p(i + 1), e = p(i + 2);
    q.bezierCurveTo(b[0] + (d[0] - a[0]) / 6, b[1] + (d[1] - a[1]) / 6, d[0] - (e[0] - b[0]) / 6, d[1] - (e[1] - b[1]) / 6, d[0], d[1]);
  }
  q.closePath();
};
export const box = (pts: readonly Pt[]): [number, number, number, number] => {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};
/** Draws `fn` clipped to a path. */
export function inside(c: G, path: (q: G) => void, fn: () => void): void {
  c.save(); c.beginPath(); path(c); c.clip(); fn(); c.restore();
}
/** Soft round patch (dirt, wet, shade): no hard edge, so the relight makes no crease. */
export function soft(c: G, x: number, y: number, r: number, rgb: string, a: number, sq = 1): void {
  c.save(); c.translate(x, y); c.scale(1, sq);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(0.55, `rgba(${rgb},${a * 0.6})`); g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g; c.fillRect(-r, -r, 2 * r, 2 * r); c.restore();
}
/** One cloth fold: a wide soft dark crease with a lighter lip. */
export function fold(c: G, a: Pt, m: Pt, b: Pt, w = 0.012, k = 1): void {
  const p = (d: number) => (q: G): void => { q.moveTo(a[0] + d, a[1] + d); q.quadraticCurveTo(m[0] + d, m[1] + d, b[0] + d, b[1] + d); };
  strokeP(c, p(0), `rgba(0,0,0,${0.13 * k})`, w * 2.2);
  strokeP(c, p(0), `rgba(0,0,0,${0.2 * k})`, w);
  strokeP(c, p(w * 0.9), `rgba(225,230,240,${0.07 * k})`, w);
}
/** An old wound: dark and dry, never bright (a bright red would glow). */
export function sore(c: G, x: number, y: number, s: number, seed: number, sq = 0.7): void {
  fillP(c, (q) => blobPath(q, x, y, s * 1.25, s * 1.25 * sq, seed, 0.3, 30), "rgba(70,34,28,0.5)");
  fillP(c, (q) => blobPath(q, x, y, s, s * sq, seed + 1, 0.35, 30), "#2c1110");
  fillP(c, (q) => blobPath(q, x, y, s * 0.55, s * 0.5 * sq, seed + 2, 0.35, 24), "#4b201b");
}
export function stain(c: G, x: number, y: number, s: number, seed: number, a = 0.6): void {
  soft(c, x, y, s * 1.5, "44,12,9", a * 0.7);
  fillP(c, (q) => blobPath(q, x, y, s, s * 0.8, seed, 0.45, 32), `rgba(40,11,9,${a * 0.75})`);
}

// ───────────────────────────── cords ─────────────────────────────

export type CordPt = [number, number, number]; // x, y, height above the street (m)
export interface CordStyle { kind: "hemp" | "braid" | "sheet" | "strap" | "tape" | "chain"; w: number; col: string }
/** Draws a cord along points, in metres (sprites and stage alike). Its shadow slides away from it as it rises: that is how height reads from above. */
export function drawCord(g: G, pts: readonly CordPt[], st: CordStyle, shadow = true): void {
  if (pts.length < 2) return;
  const line = (dx: number, dy: number, col: string, w: number, h = 0): void => {
    g.beginPath();
    pts.forEach((p, i) => { const x = p[0] + dx + h * p[2] * 0.06, y = p[1] + dy + h * p[2] * 0.075; if (i) g.lineTo(x, y); else g.moveTo(x, y); });
    g.strokeStyle = col; g.lineWidth = w; g.stroke();
  };
  g.save(); g.lineCap = "round"; g.lineJoin = "round";
  if (shadow) { line(0.012, 0.016, "rgba(0,0,0,0.2)", st.w * 2, 1); line(0.012, 0.016, "rgba(0,0,0,0.38)", st.w * 1.15, 1); }
  // resample by length for the marks
  const at: { x: number; y: number; a: number; s: number }[] = [];
  const step = st.kind === "chain" ? 0.052 : st.kind === "sheet" ? 0.04 : 0.036;
  let s = 0, next = 0;
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1] as CordPt, q = pts[i] as CordPt;
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const a = Math.atan2(q[1] - p[1], q[0] - p[0]);
    while (next <= s + l && l > 0) { const f = (next - s) / l; at.push({ x: mix(p[0], q[0], f), y: mix(p[1], q[1], f), a, s: next }); next += step; }
    s += l;
  }
  const dark = hx(st.col, -0.78);
  if (st.kind === "chain") {
    line(0, 0, "#101113", st.w * 0.72); line(0, 0, hx(st.col, -0.45), st.w * 0.36);
    at.forEach((m, i) => {
      g.save(); g.translate(m.x, m.y); g.rotate(m.a);
      const flat = i % 2 === 0;
      for (const [c, w] of [["#0d0e10", st.w * 0.46], [flat ? st.col : hx(st.col, -0.28), st.w * 0.26]] as const) {
        g.strokeStyle = c; g.lineWidth = w; g.beginPath();
        if (flat) g.ellipse(0, 0, step * 0.68, st.w * 0.4, 0, 0, TAU); else { g.moveTo(-step * 0.6, 0); g.lineTo(step * 0.6, 0); }
        g.stroke();
      }
      g.restore();
    });
  } else if (st.kind === "sheet") {
    // a strip of torn bed sheet: width breathes, twisted, knotted every half metre
    const wid = (x: number): number => st.w * (0.72 + 0.28 * Math.abs(Math.sin(x * 7.3 + 0.6)));
    const strip = (grow: number, col: string): void => {
      g.fillStyle = col; g.beginPath();
      at.forEach((m, i) => { const w = wid(m.s) / 2 + grow; const x = m.x - Math.sin(m.a) * w, y = m.y + Math.cos(m.a) * w; if (i) g.lineTo(x, y); else g.moveTo(x, y); });
      for (let i = at.length - 1; i >= 0; i--) { const m = at[i]!; const w = wid(m.s) / 2 + grow; g.lineTo(m.x + Math.sin(m.a) * w, m.y - Math.cos(m.a) * w); }
      g.closePath(); g.fill();
    };
    strip(0.009, dark); strip(0, st.col);
    at.forEach((m, i) => {
      g.save(); g.translate(m.x, m.y); g.rotate(m.a);
      const w = wid(m.s) / 2;
      if (i % 3 === 0) { g.strokeStyle = "rgba(40,34,30,0.4)"; g.lineWidth = 0.009; g.beginPath(); g.moveTo(-0.05, -w * 0.8); g.quadraticCurveTo(0, 0, 0.05, w * 0.7); g.stroke(); }
      if (i % 5 === 2) { g.fillStyle = "rgba(112,74,82,0.55)"; g.beginPath(); g.ellipse(0, w * 0.2, 0.013, 0.01, 0, 0, TAU); g.fill(); }
      g.restore();
    });
    at.forEach((m, i) => {
      if (i % 13 !== 6) return;
      g.save(); g.translate(m.x, m.y); g.rotate(m.a);
      for (const [r, c] of [[0.012, dark], [0, hx(st.col, 0.06)]] as const) {
        g.fillStyle = c; g.beginPath();
        g.moveTo(0, 0); g.lineTo(-0.05 - r, -st.w * 0.95 - r); g.lineTo(-0.085 - r, -st.w * 0.55); g.closePath();
        g.moveTo(0, 0); g.lineTo(0.05 + r, st.w * 0.95 + r); g.lineTo(0.09 + r, st.w * 0.5); g.closePath(); g.fill();
        g.beginPath(); g.ellipse(0, 0, st.w * 0.6 + r, st.w * 0.72 + r, 0.3, 0, TAU); g.fill();
      }
      g.strokeStyle = "rgba(40,34,30,0.5)"; g.lineWidth = 0.01; g.beginPath(); g.moveTo(-0.02, -st.w * 0.5); g.quadraticCurveTo(0.02, 0, -0.01, st.w * 0.5); g.stroke();
      g.restore();
    });
  } else {
    line(0, 0, dark, st.w + 0.014);
    line(0, 0, st.col, st.w);
    if (st.kind === "strap" || st.kind === "tape") {
      line(0, 0, st.kind === "tape" ? "rgba(20,22,24,0.55)" : "rgba(0,0,0,0.28)", st.w * 0.3);
      if (st.kind === "strap") at.forEach((m, i) => { if (i % 2) return; g.fillStyle = "rgba(205,185,150,0.4)"; g.beginPath(); g.arc(m.x, m.y, st.w * 0.13, 0, TAU); g.fill(); });
    } else {
      at.forEach((m, i) => {
        g.save(); g.translate(m.x, m.y); g.rotate(m.a);
        g.lineWidth = st.w * (st.kind === "hemp" ? 0.24 : 0.3);
        g.strokeStyle = st.kind === "hemp" ? "rgba(38,26,12,0.62)" : i % 2 ? "rgba(26,30,34,0.65)" : "rgba(235,238,240,0.35)";
        g.beginPath(); g.moveTo(-st.w * 0.42, -st.w * 0.42); g.lineTo(st.w * 0.42, st.w * 0.42); g.stroke();
        g.restore();
      });
      line(-st.w * 0.16, -st.w * 0.16, "rgba(240,235,220,0.2)", st.w * 0.28);
    }
  }
  g.restore();
}
/** Height the ends leave a body at (m): waist, or a hand hanging at the waist. */
const HOLD_H = 0.95;
/**
 * Points of a cord between two held ends. `slack` 0 = taut … 1: the share of the line the distance does not need. The drawn length is
 * right: the curve is widened until it measures distance / (1 − slack). Slack goes to the street first. `trail`: the way the
 * bodies came from (a unit vector): the spare line drags behind them in one belly; without it, it lies in loose curves.
 */
export function cordPoints(x0: number, y0: number, x1: number, y1: number, slack: number, h0 = HOLD_H, h1 = HOLD_H, trail?: Pt): CordPt[] {
  const sl = Math.min(0.9, Math.max(0, slack));
  const d = Math.hypot(x1 - x0, y1 - y0) || 1e-3;
  const L = d / (1 - sl);
  const ax = (x1 - x0) / d, ay = (y1 - y0) / d;
  const n = 90;
  const at = (u: number, A: number): Pt => {
    const e = Math.sin(Math.PI * u);
    let o: number, l: number, ox = -ay, oy = ax;
    if (trail) {
      // half an oval, a little lopsided
      o = A * e; l = 0.6 * ((d * (1 - Math.cos(Math.PI * u))) / 2 - d * u) + Math.min(A, 0.9) * e * e * (0.13 * Math.sin(u * TAU + 0.5) - 0.1);
      ox = trail[0]; oy = trail[1];
    } else {
      const w = Math.min(1, u / 0.18, (1 - u) / 0.18), q = w * w * (3 - 2 * w);
      o = A * q * (0.62 * Math.sin(u * 5.4 + 0.4) + 0.42 * Math.sin(u * 11.3 + 1.7) + 0.14 * Math.sin(u * 23 + 0.5));
      l = A * q * (0.3 * Math.sin(u * 14.2 + 2.2) + 0.16 * Math.sin(u * 8.1));
    }
    return [x0 + ax * (d * u + l) + ox * o, y0 + ay * (d * u + l) + oy * o];
  };
  const len = (A: number): number => { let s = 0, p = at(0, A); for (let i = 1; i <= n; i++) { const q = at(i / n, A); s += Math.hypot(q[0] - p[0], q[1] - p[1]); p = q; } return s; };
  let lo = 0, hi = L;
  for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2; if (len(m) < L) lo = m; else hi = m; }
  // it hangs: how far (m along the line) from a held end to where it touches the street
  const land = Math.min(L / 2, 0.3 + 1.6 * Math.exp(-sl * 14));
  const tight = clamp01(1 - sl / 0.06);
  const fall = (dist: number, h: number): number => { const q = Math.max(0, 1 - dist / land); return h * q * q; };
  const out: CordPt[] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, p = at(u, lo);
    const h = Math.max(fall(u * L, h0), fall((1 - u) * L, h1));
    out.push([p[0], p[1], Math.max(0, mix(h, mix(h0, h1, u) - (0.1 + 0.35 * (1 - tight)) * 4 * u * (1 - u), tight))]);
  }
  return out;
}
/** A cord dragged along the street: starts as `start` (first point = the moving end), follows `lead(t)` from t0 to t. Pure function of t. */
export function drag(start: readonly CordPt[], lead: (t: number) => Pt, t0: number, t: number, leadH: number): CordPt[] {
  // even links
  const total = start.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - start[i - 1]![0], p[1] - start[i - 1]![1]) : 0), 0);
  const N = 60, seg = total / N;
  const P: Pt[] = [[start[0]![0], start[0]![1]]];
  let acc = 0;
  for (let i = 1; i < start.length; i++) {
    const a = start[i - 1]!, b = start[i]!;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    while (P.length <= N && acc + l >= P.length * seg - 1e-9 && l > 0) { const f = (P.length * seg - acc) / l; P.push([mix(a[0], b[0], f), mix(a[1], b[1], f)]); }
    acc += l;
  }
  const steps = Math.max(0, Math.ceil((t - t0) * 60));
  for (let k = 1; k <= steps; k++) {
    P[0] = lead(Math.min(t, t0 + k / 60));
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1]!, b = P[i]!;
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l > seg) P[i] = [a[0] + ((b[0] - a[0]) * seg) / l, a[1] + ((b[1] - a[1]) * seg) / l];
    }
  }
  // the links cut corners: smooth for the eye
  return P.map((p, i) => {
    const a = P[Math.max(0, i - 1)]!, b = P[Math.min(P.length - 1, i + 1)]!;
    const q = Math.max(0, 1 - (i * seg) / 0.45);
    return [i ? (a[0] + 2 * p[0] + b[0]) / 4 : p[0], i ? (a[1] + 2 * p[1] + b[1]) / 4 : p[1], leadH * q * q] as CordPt;
  });
}
/** A drawing point (metres, body facing +y) of a placed sprite, on the stage. */
export function onStage(s: Sprite, p: Pt): Pt {
  const X = p[1], Y = -p[0], r = s.rot ?? 0;
  return [s.x + X * Math.cos(r) - Y * Math.sin(r), s.y + X * Math.sin(r) + Y * Math.cos(r)];
}
/** Heading of a path at t (it always faces where it goes). */
export const heading = (p: (t: number) => Pt, t: number, d = 0.03): number => { const a = p(t - d), b = p(t + d); return Math.atan2(b[1] - a[1], b[0] - a[0]); };

// ───────────────────────────── the human body ─────────────────────────────

type Two<T> = [T, T];
/** Joints, metres, facing +y. Index 0 = the −x side (its right hand), 1 = the +x side. */
export interface Rig {
  S: Pt; st: number; H: Pt; ht: number;
  foot: Two<Pt>; fa: Two<number>; knee: Two<Pt>;
  el: Two<Pt>; hand: Two<Pt>; ha: Two<number>; open: Two<number>;
  head: Pt; tilt: number; up: number;
}
export function mixRig(a: Rig, b: Rig, t: number): Rig {
  const go = (p: unknown, q: unknown): unknown => (typeof p === "number" ? mix(p, q as number, t) : (p as unknown[]).map((v, i) => go(v, (q as unknown[])[i])));
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(a) as (keyof Rig)[]) out[k] = go(a[k], b[k]);
  return out as unknown as Rig;
}
/** Back coordinates: x across (m), v along the back (0 = shoulder line, 1 = hips; outside 0–1, 0.2 m per unit). */
export type BackMap = (x: number, v: number) => Pt;
export function backMap(r: Rig): BackMap {
  return (x, v) => {
    const u = clamp01(v);
    const a = mix(r.st, r.ht, u);
    const o = v < 0 ? v * 0.2 : v > 1 ? (v - 1) * 0.2 : 0;
    const b: Pt = mixP(r.S, r.H, u);
    return [b[0] + x * Math.cos(a) + o * Math.sin(a), b[1] + x * Math.sin(a) - o * Math.cos(a)];
  };
}
export type Profile = readonly (readonly [number, number])[];
export const outlineOf = (M: BackMap, prof: Profile): Pt[] => [...prof.map(([v, w]) => M(w, v)), ...prof.slice().reverse().map(([v, w]) => M(-w, v))];

export interface Person {
  /** Shoulder half-width (m) and arm thickness ×. */
  w: number; arm: number;
  skin: string; cloth: string; stainRgb: string; seed: number;
  /** Back outline [v, half width]; the rope pinches it at v 0.8 when `pinch`. */
  prof: Profile;
  sleeve: { col: string; to: number; w: number } | null;
  leg: { col: string; w: number }; shoe: string;
  /** Coat tail or gown below the waist: length (m), half width. */
  tail?: { len: number; w: number; col: string; detail?(c: G, T: (x: number, u: number) => Pt): void };
  back(c: G, M: BackMap, r: Rig): void;
  /** Drawn on the bare or sleeved arm in its own frame (along 0–1 shoulder to wrist). */
  armDetail?(c: G, at: (u: number, o: number) => Pt, side: number): void;
  sleeveDetail?(c: G, at: (u: number, o: number) => Pt, side: number, w: (u: number) => number): void;
  head(c: G, h: HeadFrame): void;
}
export interface HeadFrame { s: number; up: number; seed: number; sway: number }

/** Two straight bones with a short round elbow at the joint (m = the control point of the full curve). */
const bez = (a: Pt, m: Pt, b: Pt, u: number): Pt => {
  const j: Pt = [m[0] / 2 + (a[0] + b[0]) / 4, m[1] / 2 + (a[1] + b[1]) / 4];
  const R = 0.16;
  if (u < 0.5 - R) return mixP(a, j, u * 2);
  if (u > 0.5 + R) return mixP(j, b, u * 2 - 1);
  const p = mixP(a, j, 1 - 2 * R), q = mixP(j, b, 2 * R);
  return bend(p, j, q, (u - 0.5 + R) / (2 * R));
};
const bend = (a: Pt, m: Pt, b: Pt, u: number): Pt => { const k = 1 - u; return [k * k * a[0] + 2 * k * u * m[0] + u * u * b[0], k * k * a[1] + 2 * k * u * m[1] + u * u * b[1]]; };
/** Control point so the curve passes through the joint. */
const ctl = (a: Pt, j: Pt, b: Pt): Pt => [2 * j[0] - (a[0] + b[0]) / 2, 2 * j[1] - (a[1] + b[1]) / 2];
export function tube(c: G, a: Pt, j: Pt, b: Pt, w0: number, w1: number, w2: number, col: string, seed: number, from: number, to: number, tex: ReturnType<typeof clothTex> | null): void {
  const m = ctl(a, j, b), pts: number[] = [], ws: number[] = [];
  const n = 14;
  for (let i = 0; i <= n; i++) {
    const u = mix(from, to, i / n), p = bez(a, m, b, u);
    pts.push(p[0], p[1]);
    ws.push(u < 0.5 ? mix(w0, w1, u * 2) : mix(w1, w2, u * 2 - 1));
  }
  drawLimb(c, pts, ws, col, seed, { tex, knobs: false, hi: 0.26 });
}
const along = (a: Pt, j: Pt, b: Pt) => (u: number, o: number): Pt => {
  const m = ctl(a, j, b), p = bez(a, m, b, u), q = bez(a, m, b, u + 0.02);
  const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
  return [p[0] - ((q[1] - p[1]) / l) * o, p[1] + ((q[0] - p[0]) / l) * o];
};

export function shoe(c: G, at: Pt, ang: number, col: string, seed: number, s = 1): void {
  c.save(); c.translate(at[0], at[1]); c.rotate(ang); c.scale(s, s);
  const p = smooth([[0, 0.1], [0.035, 0.075], [0.04, 0.02], [0.028, -0.05], [0, -0.075], [-0.028, -0.05], [-0.04, 0.02], [-0.035, 0.075]]);
  part(c, p, { base: col, lit: "radial", box: [-0.045, -0.08, 0.045, 0.1], hi: 0.4, lo: 0.5, rim: 0.3, line: 1.2 });
  strokeP(c, (q) => { q.moveTo(-0.026, 0.045); q.quadraticCurveTo(0, 0.06, 0.026, 0.045); }, "rgba(0,0,0,0.35)", 0.008);
  strokeP(c, (q) => { q.moveTo(-0.018, 0.02); q.lineTo(0.018, 0.024); q.moveTo(-0.018, 0); q.lineTo(0.018, 0.004); }, "rgba(200,200,190,0.28)", 0.006);
  c.restore();
}
export function legs(c: G, p: Person, r: Rig): void {
  const order = r.foot[0][1] < r.foot[1][1] ? [0, 1] : [1, 0];
  for (const i of order) {
    const s = i ? 1 : -1;
    const hip: Pt = [r.H[0] + s * 0.085 * Math.cos(r.ht), r.H[1] + s * 0.085 * Math.sin(r.ht)];
    const f = r.foot[i] as Pt, a = r.fa[i] as number;
    shoe(c, [f[0] - Math.sin(a) * 0.045, f[1] + Math.cos(a) * 0.045], a, p.shoe, p.seed + i, 1);
    tube(c, hip, r.knee[i] as Pt, f, p.leg.w * 1.25, p.leg.w, p.leg.w * 0.8, p.leg.col, p.seed + 60 + i, 0, 1, clothTex(p.seed + 60 + i, p.stainRgb));
    strokeP(c, (q) => { const k = mixP(r.knee[i] as Pt, f, 0.5); q.moveTo(k[0] - 0.03, k[1]); q.quadraticCurveTo(k[0], k[1] - 0.015, k[0] + 0.03, k[1] + 0.006); }, "rgba(0,0,0,0.25)", 0.01);
  }
}
export function tailOf(c: G, p: Person, r: Rig, sway: number): void {
  const t = p.tail;
  if (!t) return;
  const a = r.ht + sway;
  const o: Pt = mixP(r.S, r.H, 0.72);
  const wTop = (p.prof.find(([v]) => v >= 0.72) ?? [0, 0.17])[1];
  const T = (x: number, u: number): Pt => { const y = -u * (t.len + Math.hypot(r.H[0] - r.S[0], r.H[1] - r.S[1]) * 0.28); return [o[0] + x * Math.cos(a * u) - y * Math.sin(a), o[1] + x * Math.sin(a * u) + y * Math.cos(a)]; };
  const pts: Pt[] = [T(wTop, 0), T(mix(wTop, t.w, 0.75), 0.4), T(t.w, 0.85), T(t.w * 0.9, 1), T(t.w * 0.55, 0.97), T(t.w * 0.2, 1.04), T(-t.w * 0.15, 0.98), T(-t.w * 0.55, 1.05), T(-t.w * 0.9, 0.99), T(-t.w, 0.82), T(-mix(wTop, t.w, 0.75), 0.4), T(-wTop, 0)];
  const path = smooth(pts);
  part(c, path, { base: t.col, lit: "radial", box: box(pts), hi: 0.2, lo: 0.6, tex: clothTex(p.seed + 70, p.stainRgb), rim: 0.22 });
  inside(c, path, () => {
    t.detail?.(c, T);
    for (const k of [-0.72, -0.35, 0.1, 0.5, 0.8]) fold(c, T(wTop * k * 0.8, 0.05), T(t.w * k * 0.9, 0.5), T(t.w * k, 1.1), 0.014);
    const m = T(0, 1); soft(c, m[0], m[1], t.w * 1.1, "24,18,12", 0.45, 0.5); // street dirt on the hem
  });
}
export function arm(c: G, p: Person, r: Rig, i: 0 | 1): void {
  const s = i ? 1 : -1;
  const M = backMap(r);
  const sh = M(s * (p.w - 0.065), 0.06);
  const j = r.el[i], b = r.hand[i];
  const at = along(sh, j, b);
  const k = p.arm;
  tube(c, sh, j, b, 0.105 * k, 0.082 * k, 0.056 * k, p.skin, p.seed + 10 + i, 0, 0.97, skinTex(p.seed + 10 + i, 1.3));
  p.armDetail?.(c, at, s);
  if (p.sleeve) {
    const w = p.sleeve.w;
    tube(c, sh, j, b, 0.125 * w, 0.105 * w, 0.088 * w, p.sleeve.col, p.seed + 14 + i, 0, p.sleeve.to, clothTex(p.seed + 14 + i, p.stainRgb));
    const wAt = (u: number): number => (u < 0.5 ? mix(0.125 * w, 0.105 * w, u * 2) : mix(0.105 * w, 0.088 * w, u * 2 - 1)) / 2;
    if (p.sleeveDetail) p.sleeveDetail(c, at, s, wAt);
    else if (p.sleeve.to > 0.5) for (const u of [0.42, 0.5, 0.6]) fold(c, at(u, wAt(u) * 0.8), at(u + 0.03, 0), at(u - 0.01, -wAt(u) * 0.5), 0.008);
    const e = p.sleeve.to;
    strokeP(c, (q) => { const a0 = at(e - 0.03, wAt(e) * 0.85), a1 = at(e, 0), a2 = at(e - 0.03, -wAt(e) * 0.85); q.moveTo(a0[0], a0[1]); q.quadraticCurveTo(a1[0], a1[1], a2[0], a2[1]); }, "rgba(0,0,0,0.35)", 0.009); // the hem
  }
  const h = r.hand[i], ha = r.ha[i] as number;
  if ((r.open[i] as number) > 0.5) {
    c.save(); c.translate(h[0], h[1]);
    if (s < 0) c.scale(-1, 1); // thumbs point in
    hand(c, [0, 0.0], s < 0 ? Math.PI - ha : ha, 0.046 * k, p.skin, p.seed + 20 + i, 0.55, 0.28);
    c.restore();
  } else {
    c.save(); c.translate(h[0], h[1]);
    if (s < 0) c.scale(-1, 1);
    closedHand(c, [0, 0], s < 0 ? Math.PI - ha : ha, 0.047 * k, p.skin, p.seed + 22 + i);
    c.restore();
  }
}
/** A hand locked shut round a cord: four knuckles over it, the thumb folded across. */
export function closedHand(c: G, at: Pt, ang: number, s: number, skin: string, seed: number): void {
  c.save(); c.translate(at[0], at[1]); c.rotate(ang - Math.PI / 2);
  part(c, (q) => blobPath(q, 0, 0, s * 0.95, s * 0.95, seed, 0.06, 32), { base: skin, lit: "radial", box: [-s, -s, s, s], hi: 0.32, lo: 0.5, rim: 0.3, tex: skinTex(seed, 0.4), line: 1.1 });
  for (let k = 0; k < 4; k++) {
    const x = (k - 1.5) * s * 0.46;
    drawLimb(c, [x, s * 0.35, x, s * 0.95], [s * 0.44, s * 0.38], skin, seed + k, { tex: null, hi: 0.28, knobs: false });
  }
  drawLimb(c, [-s * 0.75, 0, -s * 0.35, s * 0.62, s * 0.2, s * 0.78], [s * 0.42, s * 0.36, s * 0.28], skin, seed + 7, { tex: null, hi: 0.28, knobs: false });
  c.restore();
}
/** The clothed back: shape, cloth, shoulder blades, then the person's own details. */
export function torso(c: G, p: Person, r: Rig, pinched: boolean): void {
  const M = backMap(r);
  const pts = outlineOf(M, p.prof);
  const path = smooth(pts);
  part(c, path, { base: p.cloth, lit: "radial", box: box(pts), hi: 0.32, lo: 0.55, tex: clothTex(p.seed + 40, p.stainRgb), rim: 0.28 });
  inside(c, path, () => {
    // the back falls away toward the hips: darker there, the shoulder blades catch the light
    const h = M(0, 1.15); soft(c, h[0], h[1], p.w * 1.1, "0,0,0", 0.4, 0.62);
    for (const s of [-1, 1]) {
      const b = M(s * p.w * 0.46, 0.22); soft(c, b[0], b[1], p.w * 0.38, "225,232,240", 0.13, 0.75);
      const u = M(s * p.w * 0.4, 0.52); soft(c, u[0], u[1], p.w * 0.36, "0,0,0", 0.24, 0.5);
    }
    p.back(c, M, r);
    if (pinched) for (const x of [-0.8, -0.45, -0.1, 0.3, 0.66]) { // cloth gathered by the tight rope: creases run into it
      fold(c, M(x * p.w * 0.75, 0.8), M(x * p.w * 0.85, 0.6), M(x * p.w * 1.02, 0.34), 0.012, 1.1);
    }
  });
  c.beginPath(); path(c); c.strokeStyle = "rgba(6,6,7,0.85)"; c.lineWidth = 1.4 * px(); c.stroke();
}
/** Skull, ears, nose; with `up` (0 looks ahead, 1 looks at the sky) the face rolls into view from the front: sockets, nose, open mouth. */
export function skull(c: G, h: HeadFrame, skin: string, o: { jaw?: number; beard?: string } = {}): void {
  const { s, up, seed } = h;
  for (const x of [-1, 1]) part(c, (q) => E(q, x * s * 0.9, -s * 0.05 - up * s * 0.25, s * 0.15, s * 0.25), { base: hx(skin, -0.08), lit: "radial", box: [-s, -s, s, s], hi: 0.2, lo: 0.4, line: 0.9 });
  const pts: Pt[] = [[0, s * (1.02 + up * 0.12)], [s * 0.4, s * (0.86 + up * 0.08)], [s * 0.78, s * 0.42], [s * 0.88, -s * 0.12], [s * 0.7, -s * 0.72], [0, -s * 1.02], [-s * 0.7, -s * 0.72], [-s * 0.88, -s * 0.12], [-s * 0.78, s * 0.42], [-s * 0.4, s * (0.86 + up * 0.08)]];
  if (up < 0.4) part(c, (q) => E(q, 0, s * 1.02, s * 0.14, s * 0.16), { base: skin, lit: "radial", box: [-s, -s, s, s * 1.2], hi: 0.25, lo: 0.4, line: 0.9 });
  const path = smooth(pts);
  part(c, path, { base: skin, lit: "radial", box: [-s, -s, s, s], hi: 0.34, lo: 0.5, rim: 0.3, tex: skinTex(seed, 1), line: 1.2 });
  inside(c, path, () => {
    if (o.beard) { fillP(c, (q) => blobPath(q, 0, s * mix(1.35, 0.85, up), s * 0.72, s * 0.62, seed + 3, 0.12, 32), o.beard); }
    const ey = s * mix(0.98, 0.12, up);
    if (up > 0.12) {
      for (const x of [-1, 1]) {
        soft(c, x * s * 0.36, ey, s * 0.32, "16,12,12", 0.85);
        fillP(c, (q) => E(q, x * s * 0.36, ey, s * 0.17, s * 0.13), "#191313");
        fillP(c, (q) => E(q, x * s * 0.36, ey, s * 0.09, s * 0.085), "#c9cdc0"); // dead, clouded eye
      }
      part(c, (q) => blobPath(q, 0, ey + s * 0.3, s * 0.13, s * 0.22, seed + 5, 0.05, 20), { base: skin, lit: "radial", box: [-s * 0.2, ey, s * 0.2, ey + s * 0.6], hi: 0.35, lo: 0.4, line: 0.7 });
      const my = ey + s * 0.72, jw = (o.jaw ?? 1) * mix(0.5, 1, up);
      fillP(c, (q) => blobPath(q, 0, my, s * 0.36, s * 0.27 * jw, seed + 6, 0.08, 28), "rgba(70,26,20,0.7)");
      fillP(c, (q) => blobPath(q, 0, my, s * 0.28, s * 0.21 * jw, seed + 6, 0.08, 28), "#140809");
      for (let i = -2; i <= 2; i++) fillP(c, (q) => E(q, i * s * 0.1, my - s * 0.14 * jw, s * 0.045, s * 0.05), "#a49b83");
    } else {
      soft(c, 0, s * 0.85, s * 0.5, "0,0,0", 0.25, 0.4); // brow shadow
    }
  });
}
/** Hair as clumps lying back from a parting; rolls back with the head. `front` = how far over the forehead (−1 … 1). */
export function hair(c: G, h: HeadFrame, col: string, o: { front?: number; w?: number; len?: number; clumps?: number } = {}): void {
  const { s, up, seed } = h;
  const top = s * mix(o.front ?? 0.5, (o.front ?? 0.5) - 1.05, up);
  const w = s * (o.w ?? 0.95), bot = -s * (1.02 + (o.len ?? 0.1));
  const r = mulberry(seed + 11);
  const pts: Pt[] = [];
  const n = 22;
  const cy = (top + bot) / 2, ry = (top - bot) / 2;
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU; const k = 1 + (i % 2 ? 0.07 : -0.05) + (r() - 0.5) * 0.08; pts.push([Math.cos(a) * w * k, cy + Math.sin(a) * ry * k]); }
  const path = smooth(pts);
  part(c, path, { base: col, lit: "radial", box: [-w, bot, w, top], hi: 0.3, lo: 0.5, rim: 0.2, line: 1 });
  inside(c, path, () => {
    const m = o.clumps ?? 15;
    for (let i = 0; i < m; i++) { // locks lying back from the forehead, crossing where they are matted
      const x = (((i * 0.618) % 1) - 0.5) * 1.9 * w, y0 = top - ry * (0.1 + r() * 1.1);
      const l = ry * (0.6 + r() * 0.6), d = x * 0.22 + (r() - 0.5) * s * 0.4;
      strokeP(c, (q) => { q.moveTo(x, y0); q.quadraticCurveTo(x + d * 0.2 + (r() - 0.5) * s * 0.2, y0 - l * 0.5, x + d, y0 - l); }, i % 3 === 0 ? "rgba(255,240,215,0.13)" : "rgba(0,0,0,0.3)", s * (0.08 + r() * 0.09));
    }
    soft(c, w * 0.2, cy - ry * 0.2, s * 0.45, "30,14,10", 0.45); // dried blood in the hair
  });
}
export function headAt(c: G, p: Person, r: Rig, s: number, sway: number): void {
  c.save(); c.translate(r.head[0], r.head[1]); c.rotate(r.tilt);
  p.head(c, { s, up: r.up, seed: p.seed + 80, sway });
  c.restore();
}
/** Neck: seen when the head stretches forward or falls to the side. */
export function neck(c: G, p: Person, r: Rig): void {
  const a = backMap(r)(0, -0.05);
  drawLimb(c, [a[0], a[1], r.head[0], r.head[1]], [0.14, 0.11], p.skin, p.seed + 33, { knobs: false });
}

// ───────────────────────────── human poses ─────────────────────────────

/** One foot: on the ground it slides back under the body, then swings forward. Returns y (−1 … 1) and lift. */
const step = (ph: number): [number, number] => { const p = ((ph % 1) + 1) % 1; return p < 0.6 ? [1 - (2 * p) / 0.6, 0] : [-Math.cos(((p - 0.6) / 0.4) * Math.PI), Math.sin(((p - 0.6) / 0.4) * Math.PI)]; };
/** Shambling. `h` = the side (−1 / +1) whose hand holds the line; `holdAt` where that hand is. */
export function walkRig(k: number, h: -1 | 1, w: number, holdAt: Pt, stride = 0.21): Rig {
  const sw = Math.sin(k * TAU);
  const f = (i: 0 | 1): Pt => { const [y] = step(k + (i ? 0.5 : 0)); return [(i ? 1 : -1) * 0.105, -0.13 + y * stride]; };
  const S: Pt = [sw * 0.014 + h * 0.008, 0.045 + Math.abs(sw) * 0.006];
  const H: Pt = [-sw * 0.01 + h * 0.022, -0.15]; // the line tugs the hips toward the partner
  const o = -h as -1 | 1;
  const reach: Pt = [o * 0.15 + sw * 0.01, 0.4 + o * sw * 0.065];
  const hold: Pt = [h * holdAt[0], holdAt[1] + h * sw * 0.02];
  const eR: Pt = [o * (w + 0.03), 0.2 + o * sw * 0.045];
  const eH: Pt = [h * (w + 0.055), Math.min(0.06, holdAt[1] - 0.06) + h * sw * 0.012];
  const pair = <T,>(hv: T, ov: T): Two<T> => (h < 0 ? [hv, ov] : [ov, hv]);
  const a = f(0), b = f(1);
  return {
    S, st: sw * 0.16 + h * 0.05, H, ht: -sw * 0.1 - h * 0.06, foot: [a, b], fa: [0.22, -0.1],
    knee: [[-0.115, (a[1] - 0.15) / 2 + 0.05], [0.115, (b[1] - 0.15) / 2 + 0.05]],
    el: pair(eH, eR), hand: pair(hold, reach), ha: pair(Math.atan2(hold[1] - eH[1], hold[0] - eH[0]), Math.PI / 2 + o * 0.12), open: pair(0, 1),
    head: [S[0] + sw * 0.012 + h * 0.012, S[1] + 0.1], tilt: sw * 0.09 - h * 0.12, up: 0.0,
  };
}
/** The tell: it feels the other one go, straightens up, arms torn wide, face to the sky. `keep`: the holding hand never opens. */
export function rageRig(h: -1 | 1, w: number, keep: boolean): Rig {
  const el: Two<Pt> = [[-(w + 0.14), 0.03], [w + 0.14, 0.03]];
  const hand: Two<Pt> = [[-(w + 0.3), 0.19], [w + 0.3, 0.19]];
  return {
    S: [0, 0.0], st: h * 0.1, H: [0, -0.1], ht: 0, foot: [[-0.17, 0.03], [0.17, -0.2]], fa: [0.35, -0.35], knee: [[-0.15, 0.0], [0.15, -0.12]],
    el, hand, ha: [Math.PI / 2 + 0.45, Math.PI / 2 - 0.45], open: keep ? (h < 0 ? [0, 1] : [1, 0]) : [1, 1],
    head: [0, 0.03], tilt: h * 0.12, up: 1,
  };
}
/** Berserk: thrown forward over its feet, both arms clawing in turn, face up at the target. `keep` as above. */
export function runRig(k: number, h: -1 | 1, w: number, keep: boolean): Rig {
  const sw = Math.sin(k * TAU);
  const f = (i: 0 | 1): Pt => { const [y] = step(k + (i ? 0.5 : 0)); return [(i ? 1 : -1) * 0.09, -0.15 + y * 0.33]; };
  const a = f(0), b = f(1);
  const arms = [-1, 1].map((s) => {
    const q = s * sw; // +1: this arm is thrown forward
    return keep && s === h ? { e: [s * (w + 0.1), -0.02 + q * 0.03] as Pt, m: [s * (w + 0.17), -0.18 + q * 0.05] as Pt, o: 0 } : { e: [s * (w + 0.05), 0.27 + q * 0.1] as Pt, m: [s * 0.16, 0.5 + q * 0.13] as Pt, o: 1 };
  });
  const e = arms.map((x) => x.e) as Two<Pt>, m = arms.map((x) => x.m) as Two<Pt>;
  return {
    S: [sw * 0.012, 0.13], st: sw * 0.24, H: [-sw * 0.014, -0.15], ht: -sw * 0.14, foot: [a, b], fa: [0.06, -0.06],
    knee: [[-0.1, (a[1] - 0.15) / 2 + 0.09], [0.1, (b[1] - 0.15) / 2 + 0.09]],
    el: e, hand: m, ha: [Math.atan2(m[0][1] - e[0][1], m[0][0] - e[0][0]), Math.atan2(m[1][1] - e[1][1], m[1][0] - e[1][0])], open: [arms[0]!.o, arms[1]!.o],
    head: [sw * 0.01, 0.275], tilt: -sw * 0.1, up: 0.42,
  };
}
/** Down on its front, one knee drawn up, the holding arm stretched toward the other body. */
export function deadRig(h: -1 | 1, w: number): Rig {
  const o = -h as -1 | 1;
  const pair = <T,>(hv: T, ov: T): Two<T> => (h < 0 ? [hv, ov] : [ov, hv]);
  return {
    S: [0, 0.26], st: h * 0.14, H: [o * 0.04, -0.13], ht: o * 0.1,
    foot: pair<Pt>([h * 0.13, -0.8], [o * 0.2, -0.5]), fa: pair(Math.PI + h * 0.5, o * 1.9), knee: pair<Pt>([h * 0.05, -0.47], [o * 0.33, -0.22]),
    el: pair<Pt>([h * (w + 0.12), 0.4], [o * (w + 0.1), 0.16]), hand: pair<Pt>([h * (w + 0.36), 0.5], [o * (w + 0.08), -0.06]), ha: pair(h > 0 ? 0.25 : Math.PI - 0.25, -Math.PI / 2 - o * 0.2), open: pair(1, 1),
    head: [h * 0.05, 0.435], tilt: -h * 0.75, up: 0.05,
  };
}
/** The street-dark pool under a dead body, growing with k. */
export function pool(c: G, x: number, y: number, r: number, k: number, seed: number): void {
  if (k <= 0) return;
  const q = 0.35 + 0.65 * k;
  layer(c, "blood", (g) => {
    fillP(g, (p) => blobPath(p, x, y, r * q, r * 0.8 * q, seed, 0.3, 48), "rgba(32,9,8,0.72)");
    fillP(g, (p) => blobPath(p, x + 0.02, y, r * 0.65 * q, r * 0.5 * q, seed + 1, 0.3, 40), "rgba(22,6,6,0.6)");
  });
}
