/** The staged actions shared by both Chained versions: pure functions of t, in stage metres. */
import { clamp01, glowDot, ramp, type ActionDef, type G, type Pt, type Sprite } from "../lib";
import { cordPoints, drag, drawCord, heading, mix, onStage, soft, type CordPt, type CordStyle } from "./rope-kit";

/** One body of the pair. `stride`: metres per loop of its walk / its run. */
export interface Cast { walk: string; rage: string; run: string; dead: string; stride: number; runStride: number }
export interface Pair {
  cast: readonly [Cast, Cast];
  /** Where the line leaves this body, in its own drawing: x, y, height (m). */
  anchor(frame: string, k: number, look: number): CordPt;
  style(look: number): CordStyle;
  /** What hangs at the torn end when body `i` is the one left alive. */
  end?(g: G, x: number, y: number, ang: number, look: number, alive: 0 | 1): void;
  line(g: G, x0: number, y0: number, x1: number, y1: number, slack: number, look: number, trail?: Pt): void;
}
const LEN = 4;
const RUN = 4;
const PI = Math.PI;
/** Both bodies come from the left, so the spare line drags to the left. */
const BACK: Pt = [-1, 0];
type State = Sprite & { frame: string; k: number };
const tie = (p: Pair, s: State, look: number): CordPt => { const a = p.anchor(s.frame, s.k, look); const w = onStage(s, [a[0], a[1]]); return [w[0], w[1], a[2]]; };
const slackOf = (a: CordPt, b: CordPt): number => clamp01(1 - Math.hypot(a[0] - b[0], a[1] - b[1]) / LEN);
function hang(p: Pair, g: G, a: CordPt, b: CordPt, look: number): void {
  drawCord(g, cordPoints(a[0], a[1], b[0], b[1], slackOf(a, b), a[2], b[2], BACK), p.style(look));
}
/** Survivor's shot: a short pale streak and a flash. */
function shot(g: G, from: Sprite, to: Pt, t: number, times: readonly number[]): void {
  for (const s of times) {
    const u = (t - s) / 0.07;
    if (u < 0 || u > 1) continue;
    const m = onStage(from, [0, 0.8]);
    glowDot(g, m[0], m[1], 0.28, "255,226,170", 0.9 * (1 - u));
    g.save(); g.globalAlpha = 0.75 * (1 - u * 0.6); g.strokeStyle = "#fff3d6"; g.lineWidth = 0.025; g.lineCap = "round";
    g.beginPath(); g.moveTo(mix(m[0], to[0], 0.15), mix(m[1], to[1], 0.15)); g.lineTo(to[0], to[1]); g.stroke(); g.restore();
  }
}
function dust(g: G, x: number, y: number, t: number, t0: number, r = 0.5): void {
  const u = (t - t0) / 0.7;
  if (u < 0 || u > 1) return;
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.3; const d = r * (0.3 + 0.7 * Math.sqrt(u)); soft(g, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8, 0.16 + 0.22 * u, "150,146,136", 0.3 * (1 - u)); }
}

// ── the sweep ──
const HIT = 2.62, LET = 2.8;
/** `half`: how far to each side they go, so that the 4 m line is just tight; `fwd`: how far ahead of the bodies it is held. */
const sweepBody = (i: 0 | 1, half: number) => (t: number): Pt => {
  const s = i ? 1 : -1;
  const in2 = ramp(t, 3.0, 4.4);
  const u = Math.max(0, t - 3); // they slow down and turn in on him
  return [-2.4 + Math.min(t, 3) + (u - 0.2 * u * u) * 0.85, s * (0.98 + (half - 0.98) * ramp(t, 0.1, 2.0) - 0.95 * in2)];
};
const sweepMan = (t: number, half: number, fwd: number): Sprite => {
  const X = 0.5 + fwd, P0 = sweepBody(0, half)(Math.min(t, HIT));
  const u = clamp01((t - LET) / 0.3);
  const e = 1 - (1 - u) * (1 - u);
  const aim = Math.atan2(P0[1], P0[0] - X);
  return { frame: "ref:survivor", x: X + e, y: 0.06 * e, rot: aim - 0.55 * Math.sin(PI * clamp01((t - HIT) / 0.75)) };
};
const walker = (c: Cast, path: (t: number) => Pt, t: number, speed: number, off: number): State => {
  const q = path(t);
  return { frame: c.walk, x: q[0], y: q[1], rot: heading(path, t), k: off + (t * speed) / c.stride };
};
export function sweep(p: Pair, text: Pick<ActionDef, "id" | "name" | "goal" | "keys" | "parts">): ActionDef {
  const fit = (look: number): [number, number] => {
    const a = p.anchor(p.cast[0].walk, 0.25, look), b = p.anchor(p.cast[1].walk, 0.25, look);
    return [(LEN - 0.04 + Math.abs(a[0]) + Math.abs(b[0])) / 2, (a[1] + b[1]) / 2];
  };
  const two = (t: number, look: number): [State, State] => { const h = fit(look)[0]; return [walker(p.cast[0], sweepBody(0, h), t, 1.15, 0), walker(p.cast[1], sweepBody(1, h), t, 1.15, 0.37)]; };
  return {
    ...text, seconds: 4.6, view: [3.6, 2.9],
    under(g, t, look) {
      const [a, b] = two(t, look), M = (q: number): Sprite => sweepMan(q, ...fit(look));
      const A = tie(p, a, look), B = tie(p, b, look);
      const cx = (A[0] + B[0]) / 2;
      const bow = t < HIT ? 0 : t < LET ? Math.min(0, M(t).x - 0.28 - cx) : -0.2 * Math.cos((t - LET) * 24) * Math.exp(-(t - LET) * 5);
      const pts = cordPoints(A[0], A[1], B[0], B[1], slackOf(A, B), A[2], B[2], BACK);
      if (Math.abs(bow) > 0.004) for (const q of pts) { const d = Math.abs(q[1]) / 2; const w = Math.max(0, 1 - Math.sqrt(d * d + 0.01) + 0.1); q[0] += bow * w; }
      drawCord(g, pts, p.style(look));
      dust(g, M(LET).x - 0.1, 0, t, HIT, 0.45); dust(g, M(LET).x + 1, 0.05, t, LET + 0.2, 0.5);
    },
    stage: (t, look) => [...two(t, look), sweepMan(t, ...fit(look))],
    over(g, t, look) { shot(g, sweepMan(t, ...fit(look)), sweepBody(0, fit(look)[0])(t), t, [1.3, 1.6, 1.9, 2.2, 2.5]); },
  };
}

// ── one dies, the other goes berserk ──
const DIE = 0.9, TELL = 1.0, GO = 1.7;
export function berserk(p: Pair, die: 0 | 1, text: Pick<ActionDef, "id" | "name" | "goal" | "keys" | "parts">): ActionDef {
  const live = (1 - die) as 0 | 1;
  const walkP = (i: 0 | 1) => (t: number): Pt => [-2.6 + t * 1.0, (i ? 1 : -1) * 1.05];
  const from = walkP(live)(TELL);
  const man0: Pt = [2.9, 0.2];
  const dist = Math.hypot(man0[0] - from[0], man0[1] - from[1]) - 0.75;
  const END = GO + dist / RUN;
  const runP = (t: number): Pt => { const u = ((t - GO) * RUN) / (dist + 0.75); return [mix(from[0], man0[0], u), mix(from[1], man0[1], u) + 0.12 * Math.sin(u * PI) * (live ? 1 : -1)]; };
  const man = (t: number): Sprite => {
    const target = t < DIE + 0.25 ? walkP(die)(Math.min(t, DIE)) : t < GO ? from : runP(Math.min(t, END));
    const from0 = walkP(die)(DIE);
    const a0 = Math.atan2(from0[1] - man0[1], from0[0] - man0[0]), a1 = Math.atan2(from[1] - man0[1], from[0] - man0[0]);
    const wrap = (a: number): number => (a < 0 ? a + 2 * PI : a);
    const back = 0.35 * ramp(t, END, END + 0.3);
    const rot = t < DIE ? Math.atan2(target[1] - man0[1], target[0] - man0[0]) : t < GO ? mix(wrap(a0), wrap(a1), ramp(t, DIE + 0.1, DIE + 0.5)) : Math.atan2(target[1] - man0[1], target[0] - man0[0]);
    return { frame: "ref:survivor", x: man0[0] + back, y: man0[1], rot: rot };
  };
  const body = (i: 0 | 1, t: number): State => {
    const c = p.cast[i];
    if (i === die) {
      if (t < DIE) return walker(c, walkP(i), t, 1, 0.1);
      const q = walkP(i)(DIE); return { frame: c.dead, x: q[0] + 0.12 * ramp(t, DIE, DIE + 0.3), y: q[1], rot: 0, k: clamp01((t - DIE) / 0.5) };
    }
    if (t < TELL) return walker(c, walkP(i), t, 1, 0.45);
    const h1 = heading(runP, GO + 0.05);
    if (t < GO) return { frame: c.rage, x: from[0], y: from[1], rot: h1 * ramp(t, TELL + 0.3, GO), k: clamp01((t - TELL) / 0.5) };
    const u = Math.min(t, END), q = runP(u);
    return { frame: c.run, x: q[0], y: q[1], rot: heading(runP, u), k: ((t - GO) * RUN) / c.runStride };
  };
  const cut = 1.32; // the line tears off the dead one as the other rears up
  return {
    ...text, seconds: Math.round((END + 0.7) * 10) / 10, view: [3.9, 2.0],
    under(g, t, look) {
      const L = body(live, t), D = body(die, t);
      const A = tie(p, L, look), B = tie(p, D, look);
      if (t < cut) { hang(p, g, A, B, look); return; }
      const lead = (q: number): Pt => { const w = tie(p, body(live, q), look); return [w[0], w[1]]; };
      const A0 = tie(p, body(live, cut), look), B0 = tie(p, body(die, cut), look);
      const start = cordPoints(A0[0], A0[1], B0[0], B0[1], slackOf(A0, B0), A0[2], B0[2], BACK);
      const free = start.slice(0, Math.round(start.length * 0.93));
      const pts = drag(free, lead, cut, t, A[2]);
      drawCord(g, pts, p.style(look));
      const e = pts[pts.length - 1]!, f = pts[pts.length - 3]!;
      p.end?.(g, e[0], e[1], Math.atan2(e[1] - f[1], e[0] - f[0]), look, live);
    },
    stage: (t) => [body(die, t), body(live, t), man(t)],
    over(g, t) {
      shot(g, man(t), walkP(die)(t), t, [0.15, 0.4, 0.65, 0.86]);
      if (t > GO) shot(g, man(t), runP(Math.min(t, END)), t, [GO + 0.2, GO + 0.5, GO + 0.8]);
    },
  };
}

// ── both together ──
export function both(p: Pair, text: Pick<ActionDef, "id" | "name" | "goal" | "keys" | "parts">): ActionDef {
  const at = [1.3, 1.5] as const;
  const path = (i: 0 | 1) => (t: number): Pt => [-1.9 + t * 1.0, (i ? 1 : -1) * 0.95];
  const body = (i: 0 | 1, t: number): State => {
    const c = p.cast[i], d = at[i];
    if (t < d) return walker(c, path(i), t, 1, 0.1 + i * 0.4);
    const q = path(i)(d); return { frame: c.dead, x: q[0] + 0.1 * ramp(t, d, d + 0.3), y: q[1], rot: 0, k: clamp01((t - d) / 0.5) };
  };
  const man = (i: 0 | 1, t: number): Sprite => { const y = i ? 1.15 : -1.15; const b = path(i)(Math.min(t, at[i])); return { frame: "ref:survivor", x: 2.3, y, rot: Math.atan2(b[1] - y, b[0] - 2.3) }; };
  return {
    ...text, seconds: 3, view: [3.3, 2.0],
    under(g, t, look) { const a = tie(p, body(0, t), look), b = tie(p, body(1, t), look); p.line(g, a[0], a[1], b[0], b[1], slackOf(a, b), look, BACK); },
    stage: (t) => [body(0, t), body(1, t), man(0, t), man(1, t)],
    over(g, t) { for (const i of [0, 1] as const) shot(g, man(i, t), path(i)(t), t, [0.3 + i * 0.1, 0.65 + i * 0.1, 1.0 + i * 0.1, 1.24 + i * 0.2]); },
  };
}
export const TIMES = { HIT, LET, DIE, TELL, GO };
