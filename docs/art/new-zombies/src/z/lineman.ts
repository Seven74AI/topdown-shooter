/**
 * The Lineman. Driving idea: electrocuted at work, the live cable burned into him.
 * Everything follows from the cable: it is the silhouette (black loops standing off a PALE body), the burns run along it, the skin has grown
 * over it where it sank in, and the only light on him is the current showing where its rubber is broken. One charge runs along the cable, one
 * beat per step.
 */
import { artKit, clothTex, layer, make, outline, px, ramp, ring, TAU, type G, type Pt, type Sprite, type Zombie } from "../lib";
import { drawFloodlightFL1, drawPropInFrame } from "../../../../../apps/client/src/render/city/propArt";
import { armPts, backPts, boxOf, claw, clipTo, fold, hx, L2, leg, lerpRig, limb, poly, ragged, sample, shape, soft, walkRig, type ArmR, type Rig } from "./lineman-kit";
const { mulberry, E, R, blobPath, fillP, strokeP, part, skinTex, polyTex, drawLimb, rivet } = artKit;

const RUBBER = "#2d2f35";
const CW = 0.042;

/** A stretch of heavy cable: dark edge, rubber, a dull shine. */
function cable(c: G, p: readonly Pt[], w = CW): void {
  const q = poly(p);
  strokeP(c, q, "rgba(5,5,7,0.95)", w + 2.6 * px());
  strokeP(c, q, RUBBER, w);
  strokeP(c, q, "rgba(150,160,178,0.28)", w * 0.3);
}
/** The burn the cable left in what it lies on. */
function burn(c: G, p: readonly Pt[], w = CW, k = 1): void {
  for (const [m, a] of [[4.6, 0.1], [3.2, 0.16], [2, 0.3]] as const) strokeP(c, poly(p), `rgba(34,19,11,${a * k})`, w * m);
}
/** A place where the rubber is broken and the current shows. `v` 0–1 how much charge is there now. */
function gap(c: G, [x, y]: Pt, r: number, v: number, seed: number): void {
  fillP(c, (q) => blobPath(q, x, y, r * 1.5, r * 1.3, seed, 0.3, 24), "#17120f");
  if (v < 0.4) { fillP(c, (q) => blobPath(q, x, y, r * 0.85, r * 0.65, seed + 1, 0.3, 20), v < 0.15 ? "#5d3a28" : "#4c6a80"); return; }
  fillP(c, (q) => blobPath(q, x, y, r * (0.7 + v * 0.55), r * (0.6 + v * 0.5), seed + 1, 0.35, 20), "#66b8ff");
  fillP(c, (q) => blobPath(q, x, y, r * 0.5 * v, r * 0.42 * v, seed + 2, 0.3, 16), "#eaf7ff");
}
/** A spark jumping from a to b: thin, broken, tapering, with one fork. */
function arc(c: G, a: Pt, b: Pt, seed: number, w = 0.012, fork = true): void {
  const r = mulberry(seed);
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
  const n = Math.max(3, Math.round(l / 0.022));
  const p: Pt[] = [a];
  for (let i = 1; i < n; i++) { const o = (r() - 0.5) * 0.05, u = (i + (r() - 0.5) * 0.5) / n; p.push([a[0] + dx * u - (dy / l) * o, a[1] + dy * u + (dx / l) * o]); }
  p.push(b);
  for (let i = 0; i < n; i++) strokeP(c, poly([p[i] as Pt, p[i + 1] as Pt]), "#5fb2ff", w * (1.25 - (0.85 * i) / n));
  strokeP(c, poly(p.slice(0, Math.ceil(n * 0.6) + 1)), "#eaf7ff", w * 0.4);
  if (fork && n > 2) { const q = p[Math.floor(n / 2)] as Pt, m = r() < 0.5 ? 1 : -1, ca = Math.cos(m * 0.8), sa = Math.sin(m * 0.8), f = 0.45; arc(c, q, [q[0] + (dx * ca - dy * sa) * f, q[1] + (dx * sa + dy * ca) * f], seed + 1, w * 0.6, false); }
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
/** Skin that closed over the cable: the cable dives under it here. */
function scarLip(c: G, x: number, y: number, a: number, s: number, skin: string, seed: number): void {
  c.save(); c.translate(x, y); c.rotate(a);
  fillP(c, (q) => blobPath(q, 0, 0, s * 1.35, s * 1.05, seed, 0.2, 32), "rgba(52,24,17,0.55)");
  part(c, (q) => blobPath(q, 0, 0, s, s * 0.72, seed, 0.18, 36), { base: skin, lit: "radial", box: [-s, -s, s, s], hi: 0.3, lo: 0.45, rim: 0.25, tex: skinTex(seed, 0.8), line: 1 });
  strokeP(c, (q) => { q.moveTo(-s * 0.7, 0); q.quadraticCurveTo(0, s * 0.22, s * 0.7, -s * 0.05); }, "rgba(110,36,28,0.7)", s * 0.2);
  c.restore();
}

interface Look {
  skin: string; cloth: string; stain: string; trousers: string; boots: string;
  w: number; wb: number; f: number; b: number; amp: number; drag: number; swing: number;
  arms: [ArmR, ArmR]; head: Pt;
}
const A2 = Math.PI / 2;
const LOOKS: readonly Look[] = [
  { skin: "#8b8471", cloth: "#a08a66", stain: "70,45,25", trousers: "#5b5648", boots: "#5a4330", w: 0.255, wb: 0.165, f: 0.1, b: -0.23, amp: 0.2, drag: 0.2, swing: 0.05, head: [0, 0.125],
    arms: [{ S: [0.195, 0.03], E: [0.275, 0.17], W: [0.2, 0.34], a: A2 + 0.25 }, { S: [-0.195, 0.02], E: [-0.3, 0.11], W: [-0.27, 0.27], a: A2 - 0.1 }] },
  { skin: "#94877a", cloth: "#8f918c", stain: "70,50,40", trousers: "#494339", boots: "#37302a", w: 0.285, wb: 0.2, f: 0.1, b: -0.235, amp: 0.17, drag: 0.1, swing: 0.035, head: [0.015, 0.13],
    arms: [{ S: [0.22, 0.03], E: [0.315, 0.12], W: [0.275, 0.27], a: A2 + 0.2 }, { S: [-0.215, 0.03], E: [-0.265, 0.18], W: [-0.17, 0.335], a: A2 - 0.05 }] },
  { skin: "#7f8272", cloth: "#7f8055", stain: "50,40,20", trousers: "#565a5c", boots: "#33372f", w: 0.235, wb: 0.17, f: 0.095, b: -0.24, amp: 0.2, drag: 0.6, swing: 0.045, head: [-0.01, 0.13],
    arms: [{ S: [0.175, 0.03], E: [0.24, 0.18], W: [0.16, 0.35], a: A2 + 0.2 }, { S: [-0.175, 0.03], E: [-0.215, 0.18], W: [-0.115, 0.32], a: A2 - 0.35 }] },
];
/** Fallen on his face, knees folded to one side. m = which side the legs fall to. */
const fallen = (V: Look, m: number): Rig => ({
  w: V.w * 0.98, wb: V.wb * 1.02, f: 0.2, b: -0.26, rot: m * 0.16, x: 0, y: 0.04, head: [m * 0.035, 0.265], tilt: m * 0.7,
  arms: [{ S: [V.w - 0.06, 0.12], E: [V.w + 0.13, 0.17], W: [V.w + 0.13, 0.35], a: A2 + 0.2 }, { S: [-V.w + 0.06, 0.11], E: [-V.w - 0.13, 0.02], W: [-V.w - 0.17, -0.16], a: -A2 - 0.25 }],
  legs: [{ H: [0.09, -0.2], K: [0.17 + (m > 0 ? 0.08 : 0), -0.4], F: [m > 0 ? 0.08 : 0.2, -0.55], a: Math.PI + (m > 0 ? 1.0 : -0.15) }, { H: [-0.09, -0.2], K: [-0.17 - (m < 0 ? 0.08 : 0), -0.4], F: [m < 0 ? -0.08 : -0.2, -0.55], a: Math.PI + (m < 0 ? -1.0 : 0.15) }],
});

interface Now { rig: Rig; k: number; pose: string; v: (s: number) => number; sway: number; live: number; e: number }
function now(V: Look, look: number, pose: string, k: number): Now {
  const base = { w: V.w, wb: V.wb, f: V.f, b: V.b, amp: V.amp, drag: V.drag, arms: V.arms, swing: V.swing, head: V.head };
  if (pose === "death") {
    const t = k * 2;
    const e = ramp(t, 0, 0.6);
    // the charge runs out of him: the breaks go dark one after the other, the last one at 2 s
    return { rig: lerpRig(walkRig(0.25, base), fallen(V, look === 1 ? -1 : 1), e), k, pose, e, sway: 0.4 * (1 - e), live: 1 - e, v: (s) => (t < 0.3 ? 1 : t < 0.6 + 1.35 * s ? 0.8 : 0) };
  }
  if (pose === "strike") {
    const e = k < 0.3 ? -ramp(k, 0, 0.28) * 0.6 : -0.6 + 1.6 * ramp(k, 0.3, 0.68);
    const g = walkRig(0.12, base);
    const out: [ArmR, ArmR] = [{ S: [V.w - 0.07, 0.05], E: [0.2, 0.24], W: [0.1, 0.4], a: A2 + 0.15 }, { S: [-V.w + 0.07, 0.05], E: [-0.2 - (look === 1 ? 0.04 : 0), 0.22 - (look === 1 ? 0.04 : 0)], W: [-0.1, 0.38 - (look === 1 ? 0.07 : 0)], a: A2 - 0.15 }];
    const r = lerpRig(g, { ...g, rot: 0, y: 0.05, arms: out, head: [V.head[0], V.head[1] + 0.02], tilt: 0 }, e);
    return { rig: r, k, pose, e: 0, sway: 0.3, live: Math.max(0.3, e), v: (s) => Math.max(0.3, Math.min(1, e + 0.3 + 0.2 * Math.cos(s * 9))) };
  }
  const drain = pose === "drain";
  const wide = drain ? 0.05 : 0;
  const arms: [ArmR, ArmR] = [{ ...V.arms[0], E: [V.arms[0].E[0] + wide, V.arms[0].E[1] - wide * 0.4], W: [V.arms[0].W[0] + wide * 1.6, V.arms[0].W[1]], a: V.arms[0].a - wide * 5 }, { ...V.arms[1], E: [V.arms[1].E[0] - wide, V.arms[1].E[1] - wide * 0.4], W: [V.arms[1].W[0] - wide * 1.6, V.arms[1].W[1]], a: V.arms[1].a + wide * 5 }];
  // one charge runs from the first break to the loose end, once per step (two steps per loop)
  const beat = (s: number): number => { const x = Math.cos((k * 2 - s) * TAU); return x > 0 ? x : 0; };
  return { rig: walkRig(k, { ...base, arms }), k, pose, e: 0, sway: Math.sin(k * TAU), live: drain ? 1 : 0, v: (s) => (drain ? 0.75 + 0.25 * beat(s) : 0.2 + 0.8 * beat(s)) };
}

// ───────────── the cable's course on each man ─────────────
interface Course { under: Pt[][]; over: Pt[][]; gaps: { p: Pt; s: number; r: number }[]; sparks: [Pt, Pt, number][]; tips: Pt[] }
function course(look: number, n: Now): Course {
  const g = n.rig;
  const w = n.sway * 0.035;
  const L = n.live * (1 - n.e);
  const e = n.e;
  const under: Pt[][] = [], over: Pt[][] = [];
  const gaps: Course["gaps"] = [], sparks: Course["sparks"] = [], tips: Pt[] = [];
  if (look === 0) {
    // four turns carried over his left shoulder, down to the right hip: they stand off him at both ends
    const spring = [0.0, 0.075, 0.03];
    for (let i = 0; i < 3; i++) {
      const o = (i - 1) * CW * 1.35;
      const N: Pt = [0.74 * o, -0.67 * o];
      const x = spring[i] as number;
      const dy = g.f - 0.1;
      const by = g.b + 0.23;
      const pts: Pt[] = [[0.125 + N[0], 0.095 + N[1] + dy], [-0.005 + N[0], -0.055 + N[1] * 1.1 + (dy + by) / 2], [-0.145 + N[0], -0.185 + N[1] + by], [-0.27 + N[0] - x * 0.8, -0.27 + N[1] * 0.8 - x + by], [-0.345 - x + w, -0.17 + N[1] * 2 + by], [-0.15, 0.06], [0.13, 0.2 + dy], [0.285 + x + w * 0.5, 0.225 + N[1] * 2 + x * 0.5 + dy], [0.27 + N[0] + x * 0.4, 0.165 + N[1] * 1.4 + x * 0.4 + dy]];
      const s = sample(pts, true);
      under.push(s);
      const m = s.length - 1;
      over.push([...s.slice(m - 14, m), ...s.slice(0, 40)]);
      if (i === 1) gaps.push({ p: s[88] as Pt, s: 0.12, r: 0.026 }, { p: s[45] as Pt, s: 0.7, r: 0.026 });
      if (i === 2) gaps.push({ p: s[18] as Pt, s: 0.4, r: 0.027 }, { p: s[56] as Pt, s: 0.85, r: 0.024 });
    }
    // the loose end drags from the hip; it lifts and points ahead when he is feeding
    const t0: Pt = [-0.27, -0.27 - 0.03 * e];
    const tail = sample([t0, [-0.24 + w, -0.38], [-0.3 - w * 2 - L * 0.1, -0.47 + L * 0.1], [-0.4 - w * 2 - L * 0.12, -0.5 + L * 0.2]]);
    under.push(tail);
    tips.push(tail[tail.length - 1] as Pt);
    sparks.push([gaps[0]!.p, [gaps[0]!.p[0] + 0.06, gaps[0]!.p[1] + 0.1], 0.12], [gaps[1]!.p, [gaps[1]!.p[0] - 0.1, gaps[1]!.p[1] + 0.06], 0.7], [gaps[2]!.p, [gaps[2]!.p[0] + 0.12, gaps[2]!.p[1] - 0.03], 0.4]);
  } else if (look === 1) {
    // it went in at his right hand: wound tight up the arm, over the shoulder, across the back, out at the left hip
    const a = g.arms[1];
    const back = sample([[a.S[0] - 0.03, a.S[1] - 0.02], [a.S[0] + 0.05, a.S[1] + 0.045], [-0.09, g.f - 0.06], [0.02, g.f - 0.13], [0.13, g.b + 0.12], [0.2, g.b + 0.055], [0.285, g.b + 0.02]]);
    const back2 = sample([[a.S[0] - 0.05, a.S[1] - 0.05], [a.S[0] + 0.04, a.S[1] - 0.005], [-0.09, g.f - 0.115], [0.0, g.f - 0.185], [0.1, g.b + 0.085], [0.175, g.b + 0.012], [0.25, g.b - 0.04]]);
    const tail = sample([[0.24, g.b + 0.03], [0.33, g.b - 0.0], [0.37 + w, g.b - 0.1 + L * 0.05], [0.29 + w * 2 + L * 0.12, g.b - 0.2 + L * 0.1], [0.36 + w * 2.4 + L * 0.08, g.b - 0.28 + L * 0.2]]);
    const tail2 = sample([[0.2, g.b], [0.26, g.b - 0.06], [0.25, g.b - 0.13], [0.15 + w, g.b - 0.15], [0.1, g.b - 0.06], [0.13, g.b + 0.03]]);
    under.push(tail2, tail);
    over.push(back2, back);
    tips.push(tail[tail.length - 1] as Pt);
    gaps.push({ p: back[20] as Pt, s: 0.45, r: 0.026 }, { p: back2[46] as Pt, s: 0.65, r: 0.026 }, { p: tail[22] as Pt, s: 0.85, r: 0.022 });
    sparks.push([back[20] as Pt, [(back[20] as Pt)[0] - 0.02, (back[20] as Pt)[1] - 0.12], 0.45], [back2[46] as Pt, [(back2[46] as Pt)[0] - 0.1, (back2[46] as Pt)[1] - 0.05], 0.65]);
  } else {
    // the drum he carried burst: loops sprang off it on both sides
    const cy = (g.f + g.b) / 2 - 0.02;
    const loop = (pts: Pt[]): void => { under.push(sample(pts, true)); };
    loop([[0.1, cy + 0.1], [0.27 + w, cy + 0.12], [0.39 + w, cy - 0.01], [0.33 + w, cy - 0.15], [0.12, cy - 0.12]]);
    loop([[0.1, cy + 0.04], [0.28, cy + 0.03 + w], [0.32 + w, cy - 0.13], [0.21, cy - 0.24], [0.05, cy - 0.15]]);
    loop([[-0.1, cy + 0.1], [-0.26 + w, cy + 0.08], [-0.355 + w, cy - 0.06], [-0.27 + w, cy - 0.2], [-0.1, cy - 0.13]]);
    const tail = sample([[-0.08, cy - 0.17], [-0.12, cy - 0.27], [-0.03 + w, cy - 0.36 + L * 0.06], [-0.1 + w * 2 - L * 0.16, cy - 0.43 + L * 0.08]]);
    under.push(tail);
    tips.push(tail[tail.length - 1] as Pt);
    gaps.push({ p: (under[0] as Pt[])[26] as Pt, s: 0.2, r: 0.025 }, { p: (under[2] as Pt[])[27] as Pt, s: 0.6, r: 0.025 }, { p: [0.03, cy - 0.215], s: 0.8, r: 0.025 });
    sparks.push([gaps[0]!.p, [gaps[0]!.p[0] + 0.08, gaps[0]!.p[1] + 0.09], 0.2], [gaps[1]!.p, [gaps[1]!.p[0] - 0.08, gaps[1]!.p[1] - 0.08], 0.6], [[0.06, cy + 0.0], [0.15, cy + 0.12], 0.4]);
  }
  return { under, over, gaps, sparks, tips };
}
/** The turns wound round LM-B's arm, and the live end he holds. */
function armTurns(a: ArmR): { turns: Pt[][]; end: Pt[]; at: (t: number) => Pt } {
  const u = Math.hypot(a.E[0] - a.S[0], a.E[1] - a.S[1]), v = Math.hypot(a.W[0] - a.E[0], a.W[1] - a.E[1]);
  const at = (t: number): Pt => { const d = t * (u + v); return d < u ? L2(a.S, a.E, d / u) : L2(a.E, a.W, (d - u) / v); };
  const turns: Pt[][] = [];
  for (let i = 0; i < 8; i++) {
    const t = 0.97 - i * 0.118;
    const p = at(t), q = at(Math.min(1, t + 0.05)), o = at(Math.max(0, t - 0.05));
    const dx = q[0] - o[0], dy = q[1] - o[1], l = Math.hypot(dx, dy) || 1;
    const d: Pt = [dx / l, dy / l], r = 0.058 + (i % 3) * 0.006 + i * 0.0015;
    turns.push(sample([[p[0] - d[1] * r - d[0] * 0.02, p[1] + d[0] * r - d[1] * 0.02], [p[0] + d[0] * 0.012, p[1] + d[1] * 0.012], [p[0] + d[1] * r + d[0] * 0.012, p[1] - d[0] * r + d[1] * 0.012]]));
  }
  const c = Math.cos(a.a), s = Math.sin(a.a);
  const h: Pt = [a.W[0] + c * 0.05, a.W[1] + s * 0.05];
  return { turns, at, end: sample([a.W, h, [h[0] + c * 0.08 + s * 0.02, h[1] + s * 0.08 - c * 0.02], [h[0] + c * 0.135 + s * 0.065, h[1] + s * 0.135 - c * 0.065]]) };
}

function torso(c: G, look: number, V: Look, g: Rig, crs: Course, seed: number): void {
  const pts = backPts(g, look === 1 ? 0.015 : 0);
  const p = shape(pts);
  part(c, p, { base: V.cloth, lit: "radial", box: [-g.w, g.b, g.w, g.f], hi: 0.3, lo: 0.5, tex: clothTex(seed, V.stain), rim: 0.24 });
  clipTo(c, p, () => {
    const { w, f, b } = g;
    // shoulder blades pushed up by the reaching arms, the groove of the spine between them
    for (const m of [1, -1]) { soft(c, m * w * 0.47, f - 0.1, 0.1, "235,232,215", 0.14, 1.1); soft(c, m * w * 0.86, f - 0.07, 0.07, "235,232,215", 0.1); }
    soft(c, 0, f - 0.16, 0.055, "0,0,0", 0.26, 2.4);
    // folds: from each armpit toward the spine, and slack cloth above the belt
    for (const m of [1, -1]) {
      fold(c, [m * w * 0.97, f - 0.13], [m * w * 0.6, f - 0.17], [m * w * 0.22, f - 0.14], 0.015);
      fold(c, [m * w * 0.95, f - 0.17], [m * w * 0.6, f - 0.235], [m * w * 0.3, f - 0.26], 0.013, 0.9);
      fold(c, [m * w * 0.7, b + 0.02], [m * w * 0.6, b + 0.07], [m * w * 0.42, b + 0.1], 0.012, 0.8);
    }
    if (look === 0) {
      // canvas work jacket: yoke seam, centre pleat, the climbing belt with its pole strap ring
      strokeP(c, (q) => { q.moveTo(-w, f - 0.1); q.quadraticCurveTo(0, f - 0.055, w, f - 0.1); }, "rgba(40,28,14,0.42)", 0.008);
      part(c, (q) => R(q, -0.3, b + 0.022, 0.6, 0.052, 0.01), { base: "#5b3f28", lit: "top", box: [-0.3, b + 0.02, 0.3, b + 0.075], hi: 0.3, lo: 0.35, rim: 0.3, line: 1.1 });
      for (const x of [0.12, 0.055]) part(c, (q) => R(q, x - 0.014, b + 0.012, 0.028, 0.07, 0.006), { base: "#3c2a1c", lit: "top", box: [x - 0.014, b + 0.01, x + 0.014, b + 0.08], hi: 0.3, lo: 0.3, line: 0.9 });
    } else if (look === 1) {
      // sweat-dark work shirt under braces, stretched over a heavy back
      soft(c, 0, f - 0.13, 0.13, "40,38,34", 0.32, 1.3);
      for (const m of [1, -1]) { const s = (q: G): void => { q.moveTo(m * 0.115, f + 0.03); q.quadraticCurveTo(m * 0.13, f - 0.1, m * 0.025, b + 0.07); q.lineTo(m * 0.06, b - 0.02); }; strokeP(c, s, "rgba(10,8,6,0.8)", 0.036 + 2 * px()); strokeP(c, s, "#6d4a32", 0.036); }
      part(c, (q) => blobPath(q, 0, b + 0.066, 0.034, 0.028, 77, 0.05, 20), { base: "#54371f", lit: "radial", box: [-0.03, b + 0.04, 0.03, b + 0.09], hi: 0.3, lo: 0.3, line: 1 });
      part(c, (q) => R(q, -0.3, b - 0.02, 0.6, 0.045, 0.01), { base: "#3a332a", lit: "top", box: [-0.3, b - 0.02, 0.3, b + 0.025], hi: 0.22, lo: 0.3, line: 1 });
    } else {
      // rain slicker: welded seams, a wet split hem, the straps of the drum
      strokeP(c, (q) => { q.moveTo(-w, f - 0.12); q.quadraticCurveTo(0, f - 0.08, w, f - 0.12); }, "rgba(25,25,8,0.4)", 0.008);
      for (const m of [1, -1]) { const s = (q: G): void => { q.moveTo(m * 0.13, f + 0.02); q.quadraticCurveTo(m * 0.15, f - 0.06, m * 0.09, f - 0.12); }; strokeP(c, s, "rgba(8,8,6,0.85)", 0.034 + 2 * px()); strokeP(c, s, "#4c3b2a", 0.034); }
    }
    for (const o of crs.over) burn(c, o);
    if (look === 2) soft(c, 0, (f + b) / 2 - 0.02, 0.26, "30,17,10", 0.62);
  });
  outline(c, p);
}

function arms(c: G, look: number, V: Look, g: Rig, seed: number): void {
  ([1, 0] as const).forEach((i) => {
    const a = g.arms[i], m = i ? -1 : 1;
    limb(c, armPts(a), look === 1 ? [0.13, 0.108, 0.078] : [0.1, 0.086, 0.064], i && look === 1 ? "#59483c" : V.skin, seed + i, { tex: skinTex(seed + i, 1.3) });
    if (look !== 1 || i === 0) { const mid = L2(a.E, a.W, 0.25); fern(c, mid, Math.atan2(a.E[1] - a.W[1], a.E[0] - a.W[0]) + Math.PI, 0.13, seed + 40 + i); }
    const cut = look === 0 ? 0.8 : look === 1 ? 0.4 : i ? 0.92 : 0.66;
    limb(c, armPts(a, cut), look === 1 ? [0.155, 0.145, 0.135] : look === 0 ? [0.13, 0.112, 0.096] : [0.125, 0.118, 0.125], V.cloth, seed + 5 + i, { tex: clothTex(seed + 5 + i, V.stain), hi: 0.22 });
    const ap = armPts(a, cut);
    const cu: Pt = [ap[4] as number, ap[5] as number], ce: Pt = [ap[2] as number, ap[3] as number];
    // creases in the elbow, a scorched cuff
    const d = Math.atan2(cu[1] - ce[1], cu[0] - ce[0]);
    fold(c, [ce[0] + m * 0.045, ce[1] - 0.02], ce, [ce[0] - m * 0.03, ce[1] + 0.03], 0.012, 1.1);
    fold(c, L2(a.S, ce, 0.35), L2(a.S, ce, 0.6), [ce[0] + m * 0.04, ce[1] - 0.05], 0.011, 0.8);
    c.save(); c.translate(cu[0], cu[1]); c.rotate(d);
    const cw = look === 1 ? 0.062 : 0.046;
    if (look === 1) part(c, (q) => R(q, -0.03, -cw - 0.012, 0.05, 2 * cw + 0.024, 0.016), { base: hx(V.cloth, 0.08), lit: "top", box: [-0.03, -cw, 0.02, cw], hi: 0.25, lo: 0.35, line: 1 }); // rolled sleeve
    else soft(c, 0.01, 0, 0.055, "28,16,10", 0.7);
    c.restore();
    const h: Pt = [a.W[0] + Math.cos(a.a) * 0.028, a.W[1] + Math.sin(a.a) * 0.028];
    if (look === 0) {
      // the thick leather gauntlets of his trade; the right one burst when the current left through it
      if (i === 0) {
        claw(c, h, a.a, 0.05, "#8a6238", seed + 20, m, 0.45, 0.3, null);
        drawLimb(c, [...L2(a.E, a.W, 0.55), ...L2(a.E, a.W, 0.8), ...h], [0.115, 0.1, 0.075], "#8a6238", seed + 22, { tex: clothTex(seed + 22, "60,35,20"), hi: 0.3, knobs: false });
      } else {
        claw(c, h, a.a, 0.047, "#4b382e", seed + 21, m, 0.75, 0.55);
        drawLimb(c, [...L2(a.E, a.W, 0.5), ...L2(a.E, a.W, 0.75), ...L2(a.E, a.W, 0.95)], [0.115, 0.108, 0.112], "#75532f", seed + 23, { tex: clothTex(seed + 23, "30,15,10"), hi: 0.25, knobs: false });
        soft(c, a.W[0], a.W[1], 0.06, "20,12,8", 0.7);
      }
    } else claw(c, h, a.a, look === 1 ? 0.052 : 0.042, look === 1 && i ? "#4a392f" : V.skin, seed + 20 + i, m, i ? 0.35 : 0.6, look === 1 && i ? 0.7 : 0.35);
  });
}

function headgear(c: G, look: number, V: Look, g: Rig, seed: number): void {
  const [x, y] = g.head;
  if (look === 1) {
    // bald, scalp scarred like a struck tree, dark goggles pushed up on his forehead
    c.save(); c.translate(x, y); c.rotate(g.tilt);
    const H = [-0.11, -0.12, 0.11, 0.12] as const;
    for (const m of [1, -1]) part(c, (q) => E(q, m * 0.1, -0.005, 0.018, 0.028), { base: "#80705f", lit: "radial", box: H, hi: 0.2, lo: 0.3, line: 0.9 });
    part(c, (q) => E(q, 0, 0.108, 0.02, 0.02), { base: V.skin, lit: "radial", box: H, hi: 0.2, lo: 0.3, line: 0.9 });
    const skull = shape([[0, 0.112], [0.06, 0.095], [0.094, 0.03], [0.096, -0.04], [0.062, -0.1], [0, -0.12], [-0.062, -0.1], [-0.096, -0.04], [-0.094, 0.03], [-0.06, 0.095]]);
    part(c, skull, { base: V.skin, lit: "radial", box: H, hi: 0.42, lo: 0.5, rim: 0.32, tex: skinTex(seed, 1) });
    clipTo(c, skull, () => { soft(c, -0.07, -0.08, 0.1, "60,26,18", 0.6); fern(c, [-0.075, -0.09], 0.9, 0.19, seed + 3); fern(c, [-0.02, -0.11], 1.35, 0.14, seed + 4); for (const y0 of [-0.095, -0.075]) fold(c, [-0.05, y0], [0, y0 - 0.012], [0.05, y0], 0.009, 1); });
    strokeP(c, (q) => q.arc(0, 0.0, 0.1, 0.25, Math.PI - 0.25), "#2a2622", 0.02);
    for (const m of [1, -1]) part(c, (q) => E(q, m * 0.042, 0.088, 0.036, 0.025, -m * 0.25), { base: "#4b5257", lit: "radial", box: [m * 0.042 - 0.036, 0.06, m * 0.042 + 0.036, 0.115], hi: 0.55, lo: 0.4, rim: 0.4, line: 1.4 });
    c.restore();
    return;
  }
  c.save(); c.translate(x, y); c.rotate(g.tilt);
  if (look === 0) {
    // wide-brimmed line hat, the dome split where the arc came out of his skull
    part(c, (q) => blobPath(q, 0, 0.012, 0.152, 0.168, 5, 0.025, 48), { base: "#85837a", lit: "radial", box: [-0.155, -0.16, 0.155, 0.18], hi: 0.3, lo: 0.5, rim: 0.35 });
    const dome = (q: G): void => blobPath(q, 0, 0.0, 0.108, 0.125, 6, 0.02, 48);
    part(c, dome, { base: "#a9a69a", lit: "radial", box: [-0.11, -0.125, 0.11, 0.125], hi: 0.5, lo: 0.45, rim: 0.4 });
    clipTo(c, dome, () => {
      strokeP(c, (q) => { q.moveTo(0.012, -0.12); q.quadraticCurveTo(0.02, 0, 0.012, 0.12); }, "rgba(0,0,0,0.2)", 0.03);
      strokeP(c, (q) => { q.moveTo(0.008, -0.12); q.quadraticCurveTo(0.016, 0, 0.008, 0.12); }, "rgba(250,248,238,0.3)", 0.018);
      soft(c, 0.06, 0.05, 0.07, "60,45,28", 0.3);
      soft(c, -0.04, -0.035, 0.085, "22,13,9", 0.85);
      fillP(c, poly(ragged(14, 31, (t, j) => { const a = t * TAU; const r = 0.03 + j * 0.013; return [-0.04 + Math.cos(a) * r * 1.35, -0.035 + Math.sin(a) * r]; }), true), "#1c100d");
      fillP(c, (q) => blobPath(q, -0.04, -0.035, 0.024, 0.017, 32, 0.3, 20), "#5e2a22");
      for (const [dx, dy] of [[0.07, 0.07], [-0.03, 0.09], [0.075, -0.045]] as const) strokeP(c, poly([[-0.04, -0.035], [-0.04 + dx * 0.55 + 0.008, -0.035 + dy * 0.5], [-0.04 + dx, -0.035 + dy]]), "rgba(15,9,7,0.75)", 0.006);
    });
  } else {
    // the hood is up and shrunk onto the skull; only the jaw and nose stick out
    part(c, (q) => blobPath(q, 0.005, 0.085, 0.066, 0.05, 9, 0.04, 28), { base: V.skin, lit: "radial", box: [-0.066, 0.04, 0.07, 0.135], hi: 0.3, lo: 0.4, tex: skinTex(seed, 0.6) });
    part(c, (q) => E(q, 0.007, 0.13, 0.015, 0.017), { base: V.skin, lit: "radial", box: [-0.02, 0.11, 0.03, 0.15], hi: 0.25, lo: 0.3, line: 0.8 });
    const hood = shape([[0.004, 0.092], [0.066, 0.088], [0.108, 0.035], [0.118, -0.03], [0.092, -0.098], [0.03, -0.128], [-0.035, -0.13], [-0.095, -0.095], [-0.116, -0.025], [-0.106, 0.035], [-0.062, 0.088]]);
    part(c, hood, { base: hx(V.cloth, 0.05), lit: "radial", box: [-0.118, -0.13, 0.118, 0.092], hi: 0.4, lo: 0.5, rim: 0.32, tex: clothTex(seed, "40,30,14") });
    clipTo(c, hood, () => {
      // the stiff peak, and folds dragged down to the left where the plastic shrank
      strokeP(c, (q) => { q.moveTo(-0.12, 0.03); q.quadraticCurveTo(0, 0.075, 0.12, 0.03); }, "rgba(18,18,6,0.4)", 0.01);
      strokeP(c, (q) => { q.moveTo(-0.12, 0.045); q.quadraticCurveTo(0, 0.09, 0.12, 0.045); }, "rgba(240,238,200,0.2)", 0.012);
      fold(c, [-0.09, 0.02], [-0.02, -0.02], [0.06, -0.07], 0.014, 1);
      fold(c, [-0.11, -0.03], [-0.04, -0.06], [0.04, -0.1], 0.012, 0.9);
      fold(c, [0.1, 0.02], [0.07, -0.02], [0.065, -0.06], 0.012, 0.8);
      fillP(c, (q) => blobPath(q, 0.062, -0.078, 0.026, 0.02, 12, 0.4, 24), "#2a1510");
      soft(c, 0.05, -0.07, 0.07, "25,14,8", 0.65);
    });
  }
  c.restore();
}

/** LM-C's cable drum, seen on its face: a wooden plate, a steel hub, the cable packed round it. */
function drum(c: G, g: Rig, n: Now, seed: number): void {
  const cy = (g.f + g.b) / 2 - 0.02;
  c.save(); c.translate(0, cy); c.rotate(0.12);
  for (const r of [0.205, 0.17]) cable(c, sample(Array.from({ length: 12 }, (_, i): Pt => { const a = (i / 12) * TAU; const q = r * (1 + 0.035 * Math.sin(a * 3 + r * 40)); return [Math.cos(a) * q, Math.sin(a) * q]; }), true, 6), 0.04);
  const face = (q: G): void => { q.arc(0, 0, 0.142, 0.95, 0.42 + TAU); q.lineTo(0.05, 0.05); q.closePath(); };
  part(c, face, { base: "#8d7450", lit: "radial", box: [-0.142, -0.142, 0.142, 0.142], hi: 0.3, lo: 0.42, rim: 0.35, tex: clothTex(seed, "40,24,12"), line: 1.6 });
  clipTo(c, face, () => {
    for (const x of [-0.085, -0.03, 0.028, 0.084]) strokeP(c, (q) => { q.moveTo(x, -0.15); q.lineTo(x + 0.004, 0.15); }, "rgba(22,13,6,0.5)", 0.007);
    soft(c, 0.07, 0.07, 0.12, "20,11,7", 0.8);
    soft(c, -0.02, -0.13, 0.07, "20,11,7", 0.5);
  });
  part(c, (q) => E(q, 0, 0, 0.046, 0.046), { base: "#74787c", lit: "radial", box: [-0.046, -0.046, 0.046, 0.046], hi: 0.5, lo: 0.45, rim: 0.4, line: 1.3 });
  for (let i = 0; i < 4; i++) { const a = i * (TAU / 4) + 0.5; rivet(c, Math.cos(a) * 0.09, Math.sin(a) * 0.09, 0.011, "#6d6f70"); }
  gap(c, [0, 0], 0.024, n.v(0.35), 91);
  c.restore();
}

function draw(c: G, look: number, pose: string, k: number): void {
  const V = LOOKS[look % LOOKS.length] as Look;
  const seed = 2100 + look * 97;
  const n = now(V, look, pose, k);
  const g = n.rig;
  const fr = Math.round(k * 9.999);
  layer(c, "legs", (c) => { for (const i of [1, 0] as const) leg(c, g.legs[i], V.trousers, V.boots, seed + 60 + i, look === 1 ? 0.13 : 0.112); });
  c.save();
  c.translate(g.x, g.y); c.rotate(g.rot);
  const crs = course(look, n);
  layer(c, "cable, far side", (c) => { for (const u of crs.under) cable(c, u); });
  layer(c, "arms", (c) => arms(c, look, V, g, seed));
  const wrap = look === 1 ? armTurns(g.arms[1]) : null;
  if (wrap) layer(c, "cable on the arm", (c) => {
    cable(c, wrap.end);
    for (const t of wrap.turns.slice().reverse()) cable(c, t, 0.044);
    claw(c, [g.arms[1].W[0] + Math.cos(g.arms[1].a) * 0.05, g.arms[1].W[1] + Math.sin(g.arms[1].a) * 0.05], g.arms[1].a, 0.05, "#4a392f", seed + 21, -1, 0.15, 1.1);
  });
  layer(c, "torso", (c) => torso(c, look, V, g, crs, seed));
  layer(c, "cable, on the back", (c) => { for (const o of crs.over) cable(c, o); if (look === 2) drum(c, g, n, seed + 8); });
  layer(c, "grown-over skin", (c) => {
    if (look === 0) { scarLip(c, -0.075, (g.f + g.b) / 2 - 0.065, 0.75, 0.062, "#83705d", 3); scarLip(c, 0.1, g.f - 0.045, 0.6, 0.045, "#83705d", 4); }
    if (look === 1) { scarLip(c, 0.07, (g.f + g.b) / 2 - 0.045, -1.0, 0.06, "#8b7466", 5); scarLip(c, -0.15, g.f - 0.045, 0.4, 0.05, "#8b7466", 6); }
    if (look === 2) scarLip(c, 0.15, (g.f + g.b) / 2 + 0.07, -0.7, 0.045, "#776f5e", 7);
  });
  layer(c, "head", (c) => headgear(c, look, V, g, seed + 30));
  layer(c, "sparks", (c) => {
    for (const [i, q] of crs.gaps.entries()) gap(c, q.p, q.r, n.v(q.s), 400 + i);
    for (const [i, t] of crs.tips.entries()) { const v = n.v(1); gap(c, t, 0.026, v, 420 + i); if (v > 0.6) for (let j = 0; j < 3; j++) { const a = -1.2 + j * 1.9 + fr * 1.3; arc(c, t, [t[0] + Math.cos(a) * 0.075, t[1] + Math.sin(a) * 0.075], 500 + fr * 7 + j); } }
    if (wrap) {
      const t = wrap.end[wrap.end.length - 1] as Pt;
      const v = pose === "death" ? n.v(0.95) : Math.max(0.6, n.v(0));
      gap(c, t, 0.034, v, 430);
      if (v > 0.5) for (let j = 0; j < 4; j++) { const a = g.arms[1].a - 0.9 + j * 0.65 + (fr % 3) * 0.2; const l = 0.05 + 0.05 * v; arc(c, t, [t[0] + Math.cos(a) * l, t[1] + Math.sin(a) * l], 600 + fr * 7 + j); }
      gap(c, wrap.at(0.62), 0.022, n.v(0.15), 431); gap(c, wrap.at(0.28), 0.022, n.v(0.3), 432);
    }
    for (const [i, [a, b, s]] of crs.sparks.entries()) if (n.v(s) > 0.72) arc(c, a, b, 700 + fr * 11 + i, 0.012);
    if (pose === "strike" && k > 0.55) { const h = (i: 0 | 1): Pt => { const q = g.arms[i]; return [q.W[0] + Math.cos(q.a) * 0.09, q.W[1] + Math.sin(q.a) * 0.09]; }; arc(c, h(0), h(1), 800 + fr, 0.016); arc(c, h(0), h(1), 830 + fr, 0.011); }
  });
  c.restore();
}

// ───────────── the actions ─────────────
const REACH = 4;
const TUR: Pt = [0.6, -1.55];
const FLO: Pt = [2.1, 1.35];
/** The game's turret, sketched with its own colours: plate, head, barrel. `on` 0–1, `aim` radians. */
function turret(g: G, [x, y]: Pt, aim: number, on: number, flash: number): void {
  g.save(); g.translate(x, y);
  g.fillStyle = "rgba(0,0,0,0.35)"; g.fillRect(-0.44, -0.42, 1, 1);
  g.fillStyle = "#4e3b28"; g.fillRect(-0.5, -0.5, 1, 1);
  g.strokeStyle = "rgba(15,10,6,0.7)"; g.lineWidth = 0.025; for (const q of [-0.25, 0, 0.25]) { g.beginPath(); g.moveTo(-0.5, q); g.lineTo(0.5, q); g.stroke(); }
  g.fillStyle = "#3b444d"; g.fillRect(-0.38, -0.38, 0.76, 0.76); g.strokeStyle = "#1b2025"; g.lineWidth = 0.05; g.strokeRect(-0.38, -0.38, 0.76, 0.76);
  g.rotate(aim);
  g.fillStyle = "rgba(0,0,0,0.4)"; g.fillRect(0.04, -0.01, 0.66, 0.14);
  g.fillStyle = "#23282e"; g.fillRect(0, -0.07, 0.66, 0.14);
  g.beginPath(); g.arc(0, 0, 0.27, 0, TAU); g.fillStyle = "#65717c"; g.fill(); g.strokeStyle = "#15181c"; g.stroke();
  g.beginPath(); g.arc(-0.1, 0, 0.06, 0, TAU); g.fillStyle = on > 0.5 ? "#e8e2cf" : "#1d2125"; g.fill();
  if (flash > 0) { g.globalCompositeOperation = "lighter"; const q = g.createRadialGradient(0.76, 0, 0, 0.76, 0, 0.28); q.addColorStop(0, `rgba(255,226,160,${flash})`); q.addColorStop(1, "rgba(255,160,60,0)"); g.fillStyle = q; g.fillRect(0.4, -0.4, 0.8, 0.8); }
  g.restore();
}
let floodPic: HTMLCanvasElement | null = null;
/** A floodlight's beam and its game drawing; `on` 0–1. */
function flood(g: G, [x, y]: Pt, on: number): void {
  if (on > 0.02) {
    g.save(); g.translate(x, y); g.globalCompositeOperation = "lighter";
    const q = g.createRadialGradient(0, 0, 0.1, 0, 0, 5);
    q.addColorStop(0, `rgba(255,232,185,${0.42 * on})`); q.addColorStop(0.5, `rgba(255,226,170,${0.13 * on})`); q.addColorStop(1, "rgba(255,226,170,0)");
    g.fillStyle = q; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 5, Math.PI - 0.35, Math.PI + 0.75); g.closePath(); g.fill();
    g.restore();
  }
  if (!floodPic) { floodPic = make(260, 260); drawPropInFrame(floodPic.getContext("2d")!, 0, 0, 260, 260, 200, drawFloodlightFL1); }
  g.save(); g.translate(x, y); g.rotate(A2 + 0.2);
  g.drawImage(floodPic, -0.65, -0.65, 1.3, 1.3);
  if (on < 0.98) { g.fillStyle = `rgba(24,26,30,${0.88 * (1 - on)})`; g.fillRect(-0.18, 0.05, 0.36, 0.075); }
  g.restore();
}
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** A stutter that ends dark: a machine losing its power between t0 and t0 + 0.35 s. */
const dying = (t: number, t0: number): number => (t < t0 ? 1 : t < t0 + 0.35 ? [0.25, 0.8, 0.1, 0.55, 0][Math.floor((t - t0) / 0.07)] ?? 0 : 0);
const waking = (t: number, t1: number): number => (t < t1 ? 0 : t < t1 + 0.28 ? [0.5, 0.1, 0.75, 0.3][Math.floor((t - t1) / 0.07)] ?? 1 : 1);
/** One spark crawling along the ground from the machine to him: where the power goes. */
function leash(g: G, from: Pt, to: Pt, a: number, seed: number): void {
  if (a <= 0) return;
  const r = mulberry(seed);
  g.save(); g.globalCompositeOperation = "lighter"; g.globalAlpha = a; g.lineJoin = "round";
  const p: Pt[] = Array.from({ length: 13 }, (_, i): Pt => { const t = i / 12; const o = i % 12 ? 0.22 : 0; return [mix(from[0], to[0], t) + (r() - 0.5) * o, mix(from[1], to[1], t) + (r() - 0.5) * o]; });
  for (const [w, col] of [[0.14, "rgba(70,150,255,0.18)"], [0.04, "rgba(110,185,255,0.75)"], [0.014, "rgba(235,247,255,0.9)"]] as const) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); poly(p)(g); g.stroke(); }
  g.restore();
}
const SPD = 1.3;
const X0 = -4.4;
/** Time at which he comes within 4 m of a machine. */
const reachT = (m: Pt): number => (m[0] - Math.sqrt(REACH * REACH - m[1] * m[1]) - X0) / SPD;
const T_T = reachT(TUR), T_F = reachT(FLO);
const STOP = 3.4;
const xAt = (t: number): number => X0 + SPD * Math.min(t, STOP);
const walkK = (t: number): number => (t * SPD) / 1.1;
const aimAt = (from: Pt, to: Pt): number => Math.atan2(to[1] - from[1], to[0] - from[0]);

const bullets = (g: G, from: Pt, to: Pt, t: number, t0: number, n: number, gapS: number): void => {
  for (let i = 0; i < n; i++) {
    const u = (t - t0 - i * gapS) / 0.12;
    if (u < 0 || u > 1) continue;
    const p = L2(from, to, u), q = L2(from, to, Math.max(0, u - 0.25));
    g.strokeStyle = "rgba(255,225,160,0.95)"; g.lineWidth = 0.035; g.beginPath(); g.moveTo(...q); g.lineTo(...p); g.stroke();
  }
};
const KILL = 3.6;

export const zombie: Zombie = {
  id: "lineman", name: "Lineman",
  idea: "Electrocuted at work: the live cable burned into him, and it still wants power.",
  sees: "A pale man in thick black loops of cable, with blue-white sparks running along them.",
  does: "60 HP. Turrets and floodlights within 4 m of him switch off. They come back 2 s after he dies. Wave 7+, at most 2 alive.",
  radiusM: 0.35, extentM: 0.75,
  looks: [
    { code: "LM-A", name: "The climber", note: "Tan canvas jacket, climbing belt, wide-brim line hat with the top blown open. He carried a coil over his shoulder; it burned through the jacket and his back has grown over it. One leather gauntlet burst." },
    { code: "LM-B", name: "The splicer", note: "A heavy bald man in a grey work shirt and braces, goggles pushed up. He was holding the cable when it went live: it wound itself up his right arm like a club, and he still holds the burning end out in front of him." },
    { code: "LM-C", name: "The storm crew kid", note: "Thin, olive rain slicker, hood shrunk onto his skull, one leg dragging. The cable drum on his back burst: loops sprang out on both sides and the drum melted onto him." },
  ],
  poses: [
    { id: "walk", label: "Walk", when: "Moving, nothing to switch off nearby. One charge runs along the cable with each step.", frames: 10, loop: true },
    { id: "drain", label: "Feeding", when: "Moving with a turret or floodlight within 4 m: every break lit, arms pushed out, the loose end lifts.", frames: 10, loop: true },
    { id: "strike", label: "Strike", when: "Hitting a player or a barricade: pulls back, then both hands meet and a spark jumps between them.", frames: 5 },
    { id: "death", label: "Death", when: "Falls in 0.6 s, then the breaks go dark one by one. The last goes out at 2 s: the machines come back at that moment.", frames: 10 },
  ],
  elements: {
    legs: "Work trousers and boots. Under everything: he stands on them and stoops over them.",
    "cable, far side": "The part of each loop that passes in front of or beside him, and the loose end on the ground. Under the arms and the body, so the loops go round him instead of lying on him.",
    arms: "They reach for the next power source. Bare skin has lightning scars, because that is where the current ran. Under the shoulders.",
    "cable on the arm": "LM-B only: the cable went in at this hand, so it is wound over the sleeve and skin and under the shoulder. The fingers close over it: they cramped shut.",
    torso: "A pale work jacket, so the black loops read from far away. The brown burns follow the cable exactly: it made them.",
    "cable, on the back": "The same loops where they cross over him (LM-C: the drum). On top of the cloth they burned through.",
    "grown-over skin": "Swollen skin that closed over the cable. It covers the cable: this is why it can't come off.",
    head: "The highest part of a stooping man, so it covers the collar and the cable.",
    sparks: "The only light on him. It shows only where the rubber is broken, and jumps from there. On top, because light is not covered.",
  },
  actions: [
    {
      id: "blackout", name: "He walks in and the base goes dark", seconds: 8.2, view: [4.2, 2.4],
      goal: "\"Our turret just died, and it is HIM\": the power visibly runs from the machine into the cable.",
      keys: [[0.6, "far: both still work"], [T_T + 0.12, "4 m: turret dies"], [T_F + 0.12, "4 m: light dies"], [3.0, "feeding in the dark"], [KILL + 0.3, "shot: he drops"], [KILL + 1.4, "charge runs out"], [KILL + 2.4, "2 s: both back on"]],
      parts: [
        ["Pose", "Walks; at 4 m the arms push out and the loose end lifts toward the power. Falls forward when killed."],
        ["Cable light", "Far: one charge per step. Feeding: all breaks lit. Dead: they go out one by one over exactly 2 s."],
        ["Turret", "Stutters for 0.35 s, the barrel sinks, the lamp on it goes black. Snaps back at 2 s."],
        ["Floodlight", "Flickers, then its beam is gone: the street is darker. Comes back with a flicker."],
        ["Spark on the ground", "One flash from the machine to him at the moment it dies, and back when he is spent. It says who did it."],
        ["Players", "Kill him first, by hand: the guns that would do it are off."],
      ],
      stage(t, look) {
        const x = xAt(t);
        const P1: Pt = [2.9, -0.35], P2: Pt = [3.1, 0.55];
        const s: Sprite[] = [
          { frame: "ref:walker", x: x - 1.1 + (look ? 0.1 : 0), y: 1.25, rot: -0.05, k: walkK(t) + 0.4 },
          { frame: "ref:survivor", x: P1[0], y: P1[1], rot: aimAt(P1, [x, 0]) },
          { frame: "ref:survivor", x: P2[0], y: P2[1], rot: aimAt(P2, [x, 0]) },
        ];
        if (t < KILL) s.push({ frame: t < T_T ? "walk" : "drain", x, y: 0, k: walkK(t), glow: t < T_T ? 0.9 : 1 });
        else s.push({ frame: "death", x, y: 0, k: Math.min(1, (t - KILL) / 2), glow: Math.max(0, 1 - (t - KILL) / 2.1) });
        return s;
      },
      under(g, t) {
        const back = KILL + 2;
        const on = (t0: number): number => (t < back ? dying(t, t0) : waking(t, back));
        const x = xAt(t);
        flood(g, FLO, on(T_F));
        const o = on(T_T);
        const tgt: Pt = t < back ? [Math.min(x, xAt(T_T)), 0] : [x - 1.1, 1.25];
        const shoot = o > 0.9 && (t < T_T || t > back + 0.6);
        turret(g, TUR, aimAt(TUR, tgt) + (t < T_T || t > back ? 0 : 0.35 * ramp(t, T_T, T_T + 0.5)) + (t > back ? 0.35 * (1 - ramp(t, back, back + 0.3)) : 0), o, shoot && (t * 5) % 1 < 0.35 ? 1 : 0);
        if (shoot) bullets(g, TUR, tgt, (t * 5) % 1 / 5, 0, 1, 1);
        if (t > T_T && t < KILL) ring(g, x, 0, REACH, "#8fb7d8", 0.22, 0.03);
      },
      over(g, t) {
        const x = xAt(t);
        const back = KILL + 2;
        for (const [m, t0] of [[TUR, T_T], [FLO, T_F]] as const) {
          leash(g, m, [x + 0.15, 0], t > t0 && t < t0 + 0.35 ? 1 - (t - t0) / 0.45 : 0, 50 + Math.floor(t * 14));
          leash(g, [x + 0.1, 0], m, t > back - 0.12 && t < back + 0.15 ? 0.7 : 0, 90 + Math.floor(t * 14));
        }
        bullets(g, [2.4, -0.3], [x + 0.2, 0], t, KILL - 0.85, 5, 0.19);
        bullets(g, [2.6, 0.5], [x + 0.2, 0.05], t, KILL - 0.75, 5, 0.17);
      },
    },
    {
      id: "strike", name: "He reaches you", seconds: 2.2, view: [1.7, 0.95],
      goal: "An ordinary zombie hit, but it is electric: the spark between his hands is the hit.",
      keys: [[0.2, "walks in"], [1.0, "pulls back"], [1.25, "hands meet: hit"], [1.9, "walks on"]],
      parts: [["Arms", "Pull back 0.2 s, then clap together at your chest."], ["Cable light", "Dims as he pulls back, everything lights on the hit, together with the spark."], ["Legs", "Planted during the hit."]],
      stage: (t) => { const x = -1.1 + Math.min(t, 0.85) * 1.3; return [{ frame: "ref:survivor", x: 0.86, y: 0, rot: Math.PI }, t > 0.85 && t < 1.6 ? { frame: "strike", x, y: 0, k: (t - 0.85) / 0.45 } : { frame: "walk", x, y: 0, k: walkK(Math.min(t, 0.85)) + Math.max(0, t - 1.6) }]; },
    },
  ],
  notes: [
    "The 4 m ring in the action is only there to show the distance. In the game the flash on the ground should be enough.",
    "\"Feeding\" needs the game to tell the picture that a machine is in reach. Without that he only uses the walk.",
    "The 2 s of his death light are the countdown: if the return time changes, the death has to change with it.",
    "The sparks are blue-white like the pilot flames in the game, not the flat blue of player one.",
  ],
  draw,
};
