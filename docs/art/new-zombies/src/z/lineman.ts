/**
 * The Lineman. Driving idea: an electrician, electrocuted at work; the live cable is now part of the body.
 * Recognition comes first (designer: "we don't really understand what they are"): each look says "electricity" with one big thing seen from
 * above that everyone knows (orange rubber gloves and a hard hat, a cable for an arm, a power pole, the yellow lightning sign), and at most two more.
 * The only light is the current at bare copper ends. One charge, one beat per step.
 */
import { artKit, clothTex, glowDot, layer, make, outline, ramp, ring, TAU, type G, type Pt, type Sprite, type Zombie } from "../lib";
import { drawFloodlightFL1, drawPropInFrame } from "../../../../../apps/client/src/render/city/propArt";
import { clipTo, fold, hx, L2, leg, lerpRig, poly, ragged, sample, shape, soft, walkRig, claw, type ArmR, type Rig } from "./lineman-kit";
import { arc, bareEnd, bridge, bundle, cabinet, crossarm, hardHat, insulator, lip, live, ORANGE, rubberGlove, sleeve, strand, trench, trunk } from "./lineman-parts";
const { mulberry, E, strokeP, part, skinTex, lerp } = artKit;
const A2 = Math.PI / 2;

interface Look {
  skin: string; cloth: string; stain: string; trousers: string; boots: string; hat: string; dirt: string; burn: Pt;
  w: number; wb: number; f: number; b: number; amp: number; drag: number; swing: number; arms: [ArmR, ArmR]; head: Pt;
}
const LOOKS: readonly Look[] = [
  // LM-D lean, upright, dark blue overalls
  { skin: "#8b8471", cloth: "#3a4d70", stain: "18,18,20", trousers: "#33435f", boots: "#4a3626", hat: "#e9e5d8", dirt: "70,52,34", burn: [0.05, -0.05], w: 0.245, wb: 0.155, f: 0.1, b: -0.25, amp: 0.21, drag: 0.15, swing: 0.055, head: [0, 0.125],
    arms: [{ S: [0.185, 0.03], E: [0.285, 0.15], W: [0.225, 0.33], a: A2 + 0.2 }, { S: [-0.185, 0.02], E: [-0.265, 0.17], W: [-0.18, 0.35], a: A2 - 0.2 }] },
  // LM-E heavy, bare-armed, pale work shirt
  { skin: "#94836f", cloth: "#96907f", stain: "60,46,34", trousers: "#4d4a40", boots: "#37302a", hat: "#e9e5d8", dirt: "58,42,28", burn: [-0.055, -0.045], w: 0.285, wb: 0.2, f: 0.1, b: -0.25, amp: 0.18, drag: 0.1, swing: 0.04, head: [0.035, 0.125],
    arms: [{ S: [0.22, 0.03], E: [0.32, 0.14], W: [0.275, 0.31], a: A2 + 0.2 }, { S: [-0.215, 0.03], E: [-0.36, 0.16], W: [-0.36, 0.5], a: A2 }] },
  // LM-F old, bent low under the beam, brown canvas
  { skin: "#857c6c", cloth: "#3f5548", stain: "40,26,16", trousers: "#3b4038", boots: "#3b2f25", hat: "#d9a92e", dirt: "64,48,30", burn: [0.075, -0.07], w: 0.265, wb: 0.185, f: 0.09, b: -0.23, amp: 0.16, drag: 0.55, swing: 0.03, head: [0, 0.175],
    arms: [{ S: [0.2, 0.03], E: [0.27, 0.17], W: [0.18, 0.31], a: A2 + 0.3 }, { S: [-0.2, 0.03], E: [-0.265, 0.19], W: [-0.2, 0.36], a: A2 - 0.1 }] },
  // LM-G small, grey-green overalls, the box is as wide as the back
  { skin: "#90897a", cloth: "#5d6152", stain: "30,26,18", trousers: "#4e5145", boots: "#352e28", hat: "#e9e5d8", dirt: "70,56,38", burn: [-0.05, 0.04], w: 0.225, wb: 0.16, f: 0.1, b: -0.23, amp: 0.2, drag: 0.35, swing: 0.045, head: [0.0, 0.16],
    arms: [{ S: [0.17, 0.03], E: [0.275, 0.13], W: [0.25, 0.31], a: A2 + 0.1 }, { S: [-0.17, 0.03], E: [-0.255, 0.17], W: [-0.17, 0.34], a: A2 - 0.25 }] },
];
/** The cable arm's line, shoulder to wrist end, for each moment (LM-E). */
const TR = {
  walk: [[-0.19, 0.02], [-0.335, 0.11], [-0.41, 0.3], [-0.36, 0.52]],
  drain: [[-0.19, 0.02], [-0.33, 0.14], [-0.4, 0.35], [-0.34, 0.56]],
  wind: [[-0.19, 0.01], [-0.37, 0.02], [-0.53, 0.12], [-0.6, 0.3]],
  hit: [[-0.18, 0.03], [-0.27, 0.2], [-0.27, 0.42], [-0.17, 0.58]],
  dead: [[-0.2, 0.1], [-0.35, 0.16], [-0.47, 0.29], [-0.46, 0.46]],
} as const satisfies Record<string, readonly Pt[]>;
const trMix = (a: readonly Pt[], b: readonly Pt[], t: number): Pt[] => a.map((p, i) => L2(p, b[i] as Pt, t));

const fallen = (V: Look, look: number): Rig => {
  const m = look === 1 ? -1 : 1;
  const flat = look === 2; // the beam holds the shoulders level
  return {
    w: V.w, wb: V.wb * 1.05, f: 0.18, b: -0.25, rot: flat ? 0.12 : m * 0.16, x: 0, y: 0.03, head: [m * 0.035, look === 2 ? 0.28 : 0.255], tilt: m * 0.6,
    arms: [{ S: [V.w - 0.06, 0.11], E: [V.w + 0.12, 0.17], W: [V.w + 0.12, 0.35], a: A2 + 0.2 }, { S: [-V.w + 0.06, 0.1], E: [-V.w - 0.12, 0.02], W: [-V.w - 0.15, -0.15], a: -A2 - 0.25 }],
    legs: [{ H: [0.085, -0.2], K: [0.16 + (m > 0 ? 0.08 : 0), -0.4], F: [m > 0 ? 0.08 : 0.19, -0.55], a: Math.PI + (m > 0 ? 1.0 : -0.15) }, { H: [-0.085, -0.2], K: [-0.16 - (m < 0 ? 0.08 : 0), -0.4], F: [m < 0 ? -0.08 : -0.19, -0.55], a: Math.PI + (m < 0 ? -1.0 : 0.15) }],
  };
};

/** `v(s)`: the charge at place s (0 near the body – 1 the far end). `up` 0–1: feeding, the loose ends lift. `e` 0–1: fallen. */
interface Now { rig: Rig; tr: Pt[]; v: (s: number) => number; sway: number; up: number; e: number }
function now(V: Look, look: number, pose: string, k: number): Now {
  const base = { w: V.w, wb: V.wb, f: V.f, b: V.b, amp: V.amp, drag: V.drag, arms: V.arms, swing: V.swing, head: V.head };
  if (pose === "death") {
    const t = k * 2, e = ramp(t, 0, 0.6);
    // the charge runs out: the ends go dark one after the other, the last one at 2 s
    return { rig: lerpRig(walkRig(0.25, base), fallen(V, look), e), tr: trMix(TR.drain, TR.dead, e), sway: 0.4 * (1 - e), up: 1 - e, e, v: (s) => (t < 0.3 ? 1 : t < 0.6 + 1.35 * s ? 0.8 : 0) };
  }
  if (pose === "strike") {
    const wd = ramp(k, 0, 0.28), ht = ramp(k, 0.3, 0.68);
    const g = walkRig(0.12, base);
    const both: [ArmR, ArmR] = [{ S: [V.w - 0.07, 0.05], E: [0.21, 0.24], W: [0.11, 0.4], a: A2 + 0.15 }, { S: [-V.w + 0.07, 0.05], E: [-0.21, 0.24], W: [-0.11, 0.39], a: A2 - 0.15 }];
    const back: [ArmR, ArmR] = [{ ...g.arms[0], E: [g.arms[0].E[0] + 0.03, g.arms[0].E[1] - 0.05], W: [g.arms[0].W[0] + 0.06, g.arms[0].W[1] - 0.08] }, { ...g.arms[1], E: [g.arms[1].E[0] - 0.03, g.arms[1].E[1] - 0.05], W: [g.arms[1].W[0] - 0.06, g.arms[1].W[1] - 0.08] }];
    // LM-E swings the cable arm, LM-F swings the end of the beam: both turn the whole body. D and G grab with both hands
    const turn = look === 1 ? [0.38, -0.3] : look === 2 ? [-0.45, 0.95] : [0, 0];
    const wind: Rig = { ...g, rot: turn[0] as number, y: -0.02, arms: look === 2 ? g.arms : back };
    const hit: Rig = { ...g, rot: turn[1] as number, y: 0.05, arms: look === 1 ? [{ S: g.arms[0].S, E: [0.33, 0.08], W: [0.33, 0.22], a: A2 }, g.arms[1]] : look === 2 ? g.arms : both, tilt: 0 };
    const rig = ht > 0 ? lerpRig(wind, hit, ht) : lerpRig(g, wind, wd);
    return { rig, tr: ht > 0 ? trMix(TR.wind, TR.hit, ht) : trMix(TR.walk, TR.wind, wd), sway: 0.3 - ht * 0.8, up: look === 2 ? 0 : ht, e: 0, v: () => (ht > 0 ? 0.4 + 0.6 * ht : 0.4 * (1 - wd)) };
  }
  const drain = pose === "drain", d = drain ? 1 : 0;
  const s = Math.sin(k * TAU);
  const g = walkRig(k, base);
  g.arms = [{ ...g.arms[0], E: [g.arms[0].E[0] + 0.03 * d, g.arms[0].E[1]], W: [g.arms[0].W[0] + 0.06 * d, g.arms[0].W[1] + 0.01 * d], a: g.arms[0].a - 0.2 * d }, { ...g.arms[1], E: [g.arms[1].E[0] - 0.03 * d, g.arms[1].E[1]], W: [g.arms[1].W[0] - 0.06 * d, g.arms[1].W[1] + 0.01 * d], a: g.arms[1].a + 0.2 * d }];
  // one charge runs from the body to the loose ends with every step
  const beat = (q: number): number => { const x = Math.cos((k * 2 - q + 0.5) * TAU); return x > 0 ? x : 0; };
  const tr = trMix(TR.walk, TR.drain, d).map((p, i): Pt => [p[0], p[1] + (s * 0.035 * i) / 3]);
  return { rig: g, tr, sway: s, up: d, e: 0, v: (q) => (drain ? 0.75 + 0.25 * beat(q) : 0.25 + 0.75 * beat(q)) };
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

function draw(c: G, look: number, pose: string, k: number): void {
  const V = LOOKS[look % LOOKS.length] as Look;
  const seed = 5100 + look * 97;
  const n = now(V, look, pose, k);
  const g = n.rig;
  const fr = Math.round(k * 9.999);
  const ends: { p: Pt; a: number; s: number; k: number }[] = [];
  const sway = (t: number): number => -n.sway * 0.04 * t; // what hangs lags behind the step
  const end = (c: G, p: readonly Pt[], w: number, s: number, sd: number, kk = 1): void => { const t = bareEnd(c, p, w, sd, kk); const q = p[p.length - 4] as Pt; ends.push({ p: t, a: Math.atan2(t[1] - q[1], t[0] - q[0]), s, k: kk }); };
  layer(c, "legs", (c) => { for (const i of [1, 0] as const) leg(c, g.legs[i], V.trousers, V.boots, seed + 60 + i, [0.112, 0.132, 0.125, 0.108][look] as number); });
  c.save();
  c.translate(g.x, g.y); c.rotate(g.rot);
  const cy = (g.f + g.b) / 2;

  // ───── what hangs from the body ─────
  const spineLine: Pt[] = sample([[0.165, g.f + 0.02], [0.135, g.f - 0.045], [0.03, cy - 0.005], [-0.075, g.b + 0.07], [-0.135, g.b - 0.012]]);
  if (look === 0) layer(c, "cable, trailing", (c) => {
    const q: Pt = [-0.165 + sway(0.6), g.b - 0.18];
    const u = n.up;
    const run = sample([[-0.105, g.b + 0.035], [-0.15, g.b - 0.04], q]);
    ([[-0.13 - 0.08 * u, -0.2 + 0.05 * u], [-0.015 - 0.015 * u, -0.25 + 0.02 * u], [0.09 + 0.07 * u, -0.21 + 0.05 * u]] as const).forEach(([dx, dy], i) => {
      const p = sample([run[8] as Pt, q, [q[0] + dx * 0.4 + sway(0.8), q[1] + dy * 0.55], [q[0] + dx + sway(1.5), q[1] + dy]]);
      strand(c, p, 0.03); end(c, p, 0.03, [0.55, 0.95, 0.75][i] as number, seed + i);
    });
    bundle(c, run, 4, 0.03, (t) => 1 - 0.35 * t);
  });
  if (look === 2) layer(c, "cable, trailing", (c) => {
    // the snapped lines: straight down from the beam, then dragged along the road
    const y = g.f - 0.035;
    ([[0.67, 0.42, 0.95], [0.42, 0.31, 0.6], [-0.67, 0.3, 0.8], [-0.42, 0.43, 0.7]] as const).forEach(([x, l, s], i) => {
      const o = x > 0 ? 1 : -1;
      const p = sample([[x, y], [x + o * 0.004, y - l * 0.4], [x + sway(0.5) + o * 0.03 * n.up, y - l * 0.75], [x + sway(1) + o * 0.075 * n.up, y - l]]);
      strand(c, p, 0.026); end(c, p, 0.026, s, seed + i);
    });
  });

  // ───── arms ─────
  layer(c, "arms", (c) => {
    for (const i of [1, 0] as const) {
      const a = g.arms[i], m = i ? -1 : 1;
      if (look === 0) { sleeve(c, a, 1, [0.13, 0.116, 0.1], V.cloth, V.skin, V.stain, seed + i, m); rubberGlove(c, a, seed + 20 + i, m, 0.08); }
      else if (look === 1) { if (i) continue; sleeve(c, a, 0.36, [0.15, 0.138, 0.13], V.cloth, V.skin, V.stain, seed + i, m); rubberGlove(c, a, seed + 20, m, 0.1, 1.04); }
      else {
        sleeve(c, a, look === 2 ? 0.86 : 0.6, look === 2 ? [0.135, 0.125, 0.116] : [0.122, 0.112, 0.106], V.cloth, V.skin, V.stain, seed + i, m);
        claw(c, [a.W[0] + Math.cos(a.a) * 0.028, a.W[1] + Math.sin(a.a) * 0.028], a.a, look === 2 ? 0.05 : 0.043, i ? hx(V.skin, -0.25) : V.skin, seed + 20 + i, m, 0.55, 0.45);
      }
    }
  });
  if (look === 1) layer(c, "cable arm", (c) => {
    const p = sample(n.tr);
    const e = p[p.length - 1] as Pt, q = p[p.length - 7] as Pt, a = Math.atan2(e[1] - q[1], e[0] - q[0]);
    const sp = 1 + 0.35 * n.up;
    ([[-0.62, 0.15], [-0.2, 0.2], [0.2, 0.19], [0.62, 0.14]] as const).forEach(([d, l], i) => {
      const o = (i - 1.5) * 0.02, s0: Pt = [e[0] - Math.sin(a) * o - Math.cos(a) * 0.05, e[1] + Math.cos(a) * o - Math.sin(a) * 0.05];
      const f = sample([s0, [e[0] - Math.sin(a) * o * 1.6 + Math.cos(a) * 0.02, e[1] + Math.cos(a) * o * 1.6 + Math.sin(a) * 0.02], [e[0] + Math.cos(a + d * sp) * l * 0.62, e[1] + Math.sin(a + d * sp) * l * 0.62], [e[0] + Math.cos(a + d * sp * 0.75) * l, e[1] + Math.sin(a + d * sp * 0.75) * l]]);
      strand(c, f, 0.03); end(c, f, 0.03, [0.6, 0.95, 0.75, 0.85][i] as number, seed + i, 0.9);
    });
    trunk(c, p, 0.142, 0.078, 0.4);
    // what is left of the other glove: a torn orange cuff round the place where the arm was
    const m = p[13] as Pt, m0 = p[9] as Pt, d = Math.atan2(m[1] - m0[1], m[0] - m0[0]);
    c.save(); c.translate(m[0], m[1]); c.rotate(d);
    const cuff = shape([[-0.05, -0.082], [0.03, -0.09], [0.062, -0.07], [0.036, -0.045], [0.07, -0.015], [0.04, 0.012], [0.075, 0.05], [0.035, 0.088], [-0.05, 0.082], [-0.042, 0]]);
    part(c, cuff, { base: ORANGE, lit: "top", box: [-0.05, -0.09, 0.075, 0.09], hi: 0.3, lo: 0.4, rim: 0.36, tex: clothTex(seed, "60,20,8"), line: 1.4 });
    clipTo(c, cuff, () => soft(c, 0.06, 0, 0.06, "20,11,7", 0.8));
    c.restore();
  });

  // ───── body ─────
  layer(c, "body", (c) => {
    hips(c, V, g, seed + 2);
    body(c, V, g, seed + 10, () => {
      const { w, f, b } = g;
      if (look === 0) { trench(c, spineLine, 0.12); for (const m of [1]) strokeP(c, (q) => { q.moveTo(-m * 0.11, f + 0.03); q.quadraticCurveTo(-m * 0.12, f - 0.08, -m * 0.15, b); }, "rgba(0,0,0,0.25)", 0.007); }
      if (look === 1) {
        // the shirt is burned off that shoulder: raw skin, the roots of the cable run under it to the spine
        const hole = ragged(18, seed + 4, (t, j) => { const a = t * TAU; return [-0.205 + Math.cos(a) * (0.165 + j * 0.018), f - 0.075 + Math.sin(a) * (0.125 + j * 0.016)]; });
        strokeP(c, poly(hole, true), "rgba(20,11,7,0.6)", 0.05);
        part(c, poly(hole, true), { base: hx(V.skin, -0.12), lit: "radial", box: [-0.37, f - 0.2, -0.04, f + 0.05], hi: 0.22, lo: 0.4, rim: 0, inner: 0.4, tex: skinTex(seed, 1), line: 1.2 });
        clipTo(c, poly(hole, true), () => { soft(c, -0.25, f - 0.05, 0.13, "80,24,18", 0.55); for (const [x, y, k] of [[-0.075, f - 0.02, 0.026], [-0.05, f - 0.1, 0.02], [-0.155, f - 0.18, 0.017]] as const) { const q = sample([[-0.25, f - 0.055], [lerp(-0.25, x, 0.45), lerp(f - 0.055, y, 0.3)], [x, y]]); strokeP(c, poly(q), "rgba(40,14,10,0.35)", k * 1.7); strokeP(c, poly(q), "rgba(30,22,20,0.55)", k * 0.7); } });
      }
      if (look === 2) { soft(c, 0, f - 0.05, 0.2, "0,0,0", 0.35, 0.5); strokeP(c, (q) => { q.moveTo(-w, f - 0.17); q.quadraticCurveTo(0, f - 0.14, w, f - 0.17); }, "rgba(20,12,6,0.4)", 0.008); }
      if (look === 3) soft(c, 0, cy, 0.24, "0,0,0", 0.5, 1.1);
    });
  });

  // ───── what is fused into it ─────
  if (look === 0) {
    layer(c, "cable, in the back", (c) => { c.save(); bundle(c, spineLine, 4, 0.03); c.restore(); });
    layer(c, "skin over the cable", (c) => {
      lip(c, spineLine, 1, 0.074, "#7d6b5b", seed + 6, 0.16, 0.9); lip(c, spineLine, -1, 0.074, "#7d6b5b", seed + 7, 0.2, 0.92);
      bridge(c, spineLine[29] as Pt, 2.35, 0.17, 0.03, "#877463", seed + 8);
    });
  }
  if (look === 1) layer(c, "skin over the cable", (c) => {
    // the shoulder closed round the trunk like a collar
    const q = shape([[-0.2, g.f + 0.012], [-0.262, g.f - 0.005], [-0.292, g.f - 0.06], [-0.268, g.f - 0.13], [-0.215, g.f - 0.155], [-0.222, g.f - 0.12], [-0.206, g.f - 0.085], [-0.222, g.f - 0.05], [-0.196, g.f - 0.02]]);
    part(c, q, { base: "#8a6d5b", lit: "radial", box: [-0.3, g.f - 0.16, -0.19, g.f], hi: 0.3, lo: 0.4, rim: 0.3, tex: skinTex(seed, 0.6), line: 1.1 });
  });
  if (look === 2) {
    const y = g.f - 0.035;
    layer(c, "crossarm", (c) => {
      c.save(); c.translate(0, y);
      crossarm(c, 0.75, 0.108, seed);
      // the lines still run from the insulators, tight along the beam, to the shoulders
      for (const m of [1, -1]) strand(c, [[m * 0.67, -0.03], [m * 0.16, -0.03]], 0.024);
      for (const x of [0.67, 0.42, -0.42, -0.67]) insulator(c, x, 0.004, 0.068, x === -0.67);
      c.restore();
    });
    layer(c, "cable, in the back", (c) => {
      // the lines lashed the beam to both shoulders: three tight turns each, burned in
      for (const m of [1, -1]) { const l: Pt[] = sample([[m * 0.15, y + 0.066], [m * 0.158, y], [m * 0.17, y - 0.1]]); trench(c, l, 0.05); bundle(c, l, 3, 0.026); }
    });
    layer(c, "skin over the cable", (c) => { for (const m of [1, -1]) { lip(c, sample([[m * 0.118, y - 0.078], [m * 0.17, y - 0.108], [m * 0.222, y - 0.08]]), -m, 0.0, "#7f6e5e", seed + 5 + m); } });
  }
  if (look === 3) {
    layer(c, "cable, in the back", (c) => {
      // three cables come out of the box, tight over the shoulders, into the arms
      const go = (i: 0 | 1, x0: number, d: number, s: number): void => {
        const a = g.arms[i], m = i ? -1 : 1;
        const t = L2(a.E, a.W, 0.12);
        strand(c, sample([[m * x0, cy + 0.1], [m * (x0 + 0.055), cy + 0.11 + d], [a.S[0] + m * (0.045 + d), a.S[1] + 0.03 - d], [t[0] + m * (0.01 + d), t[1] - d * 0.5]]), 0.032);
        void s;
      };
      go(0, 0.13, 0.0, 0.5); go(1, 0.13, 0.018, 0.6); go(1, 0.13, -0.018, 0.7);
    });
    layer(c, "skin over the cable", (c) => { for (const i of [0, 1] as const) { const a = g.arms[i], t = L2(a.E, a.W, 0.14); bridge(c, t, Math.atan2(a.W[1] - a.E[1], a.W[0] - a.E[0]) + A2, 0.1, 0.034, hx(V.skin, -0.12), seed + 7 + i); } });
    layer(c, "fuse box", (c) => {
      c.save(); c.translate(0.0, cy - 0.045); c.rotate(-0.07);
      soft(c, 0.01, -0.01, 0.26, "0,0,0", 0.4, 1);
      cabinet(c, 0.34, 0.37, seed, 0.235);
      c.restore();
      const p = (x: number, y: number): Pt => [x * Math.cos(-0.07) - y * Math.sin(-0.07), cy - 0.045 + x * Math.sin(-0.07) + y * Math.cos(-0.07)];
      ends.push({ p: p(-0.158, 0.1), a: Math.PI - 0.5, s: 0.55, k: 1 }, { p: p(-0.158, -0.11), a: Math.PI + 0.5, s: 0.95, k: 1 });
    });
  }

  layer(c, "hard hat", (c) => { const [x, y] = g.head; face(c, V, x, y, g.tilt, seed); hardHat(c, x, y, g.tilt, V.hat, V.dirt, seed + 30, V.burn, 0.98); });
  layer(c, "sparks", (c) => {
    ends.forEach((e, i) => live(c, e.p, e.a, n.v(e.s), 400 + fr * 7 + i * 3, e.k));
    // both hands close on you: one spark between them (D and G)
    if (pose === "strike" && k > 0.6 && (look === 0 || look === 3)) { const h = (i: 0 | 1): Pt => { const q = g.arms[i]; return [q.W[0] + Math.cos(q.a) * 0.1, q.W[1] + Math.sin(q.a) * 0.1]; }; arc(c, h(0), h(1), 800 + fr, 0.013); }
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
/** One spark crawling along the ground from the machine to the zombie: where the power goes. */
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
/** Time at which it comes within 4 m of a machine. */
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
  idea: "An electrician, electrocuted at work: the live cable is now part of the body, and it still wants power.",
  sees: "A hard hat and something electric: orange rubber gloves and cables, a cable for an arm, a power pole, or the yellow lightning sign.",
  does: "60 HP. Turrets and floodlights within 4 m switch off. They come back 2 s after it dies. Wave 7+, at most 2 alive.",
  radiusM: 0.35, extentM: 0.95,
  looks: [
    { code: "LM-D", name: "The electrician", note: "Lean, dark blue overalls, pale hard hat, orange rubber gloves to the elbow. One tight bundle of cable lies across the back, sunk into it, and drags behind with three bare ends." },
    { code: "LM-E", name: "The cable arm", note: "Heavy, pale work shirt, hard hat, one orange glove. The other arm is gone: a thick twisted cable grows out of the shoulder and ends in four live copper fingers. A torn orange cuff shows an arm was there." },
    { code: "LM-F", name: "The power pole", note: "Old and bent, dark green jacket, yellow hard hat. Came down with the pole: its wooden crossarm is lashed over the shoulders, with insulators on it and the snapped lines hanging from it." },
    { code: "LM-G", name: "The fuse box", note: "Small, grey-green overalls, hard hat. An electrical cabinet torn off the wall is stuck on the back, with the big yellow lightning sign on its door. Three cables run from it into the arms." },
  ],
  poses: [
    { id: "walk", label: "Walk", when: "Moving, nothing to switch off nearby. The bare ends spark in turn, with the steps.", frames: 10, loop: true },
    { id: "drain", label: "Feeding", when: "Moving with a turret or floodlight within 4 m: every bare end is live, the arms push out, the loose ends lift and spread.", frames: 10, loop: true },
    { id: "strike", label: "Strike", when: "Hitting a player or a barricade: a pull back, then the hit. D and G grab with both hands, E swings the cable arm, F swings the end of the beam.", frames: 5 },
    { id: "death", label: "Death", when: "Falls in 0.6 s, then the bare ends go dark one by one. The last goes out at 2 s: the machines come back at that moment.", frames: 10 },
  ],
  elements: {
    legs: "Work trousers and boots. Under everything.",
    "cable, trailing": "LM-D: the end of the bundle, dragged along the road. LM-F: the snapped lines, hanging from the beam. Under the arms and the body, because they hang down.",
    arms: "They reach for the next power source. The rubber gloves (D, E) protected the hands, so they are still whole and orange. Under the shoulders.",
    "cable arm": "LM-E: the cable took the place of the arm. Twisted strands, thick at the shoulder, four bare copper ends like fingers. The orange cuff of the lost glove sits on it.",
    body: "Overalls or a work jacket in a plain colour, so the one electric thing on it stands out. Scorched only where the cable touches it.",
    "cable, in the back": "Tight, parallel strands. LM-D: from shoulder to hip, in a burned trench. LM-F: three turns that lash the beam to each shoulder. LM-G: from the box, over the shoulders, into the arms.",
    "skin over the cable": "Skin that closed over the edges. It covers the cable, so you see that it can't come off.",
    crossarm: "LM-F: the wooden arm of a power pole, 1.5 m wide, one end burned, with four insulators. Lies on the shoulders, behind the head.",
    "fuse box": "LM-G: the cabinet lies on the back. The lightning sign faces up, so you always read it. Its door is broken open on one side: the sparks come from there.",
    "hard hat": "Highest, because the body stoops. White (yellow on LM-F), with a peak and a middle ridge: it says \"worker\" at once. A black hole where the current went out.",
    sparks: "The only light. Only at bare copper ends (LM-G: at the broken side of the door).",
  },
  actions: [
    {
      id: "blackout", name: "It walks in and the base goes dark", seconds: 8.2, view: [4.2, 2.4],
      goal: "\"Our turret just died, and THAT did it\": the power visibly runs from the machine into the electrician.",
      keys: [[0.6, "far: both still work"], [T_T + 0.12, "4 m: turret dies"], [T_F + 0.12, "4 m: light dies"], [3.0, "feeding in the dark"], [KILL + 0.3, "shot: down"], [KILL + 1.4, "charge runs out"], [KILL + 2.4, "2 s: both back on"]],
      parts: [
        ["Pose", "Walks; at 4 m the arms push out and the loose ends lift. Falls forward when killed."],
        ["Cable light", "Far: the bare ends spark in turn. Feeding: all of them. Dead: they go out one by one over exactly 2 s."],
        ["Turret", "Stutters for 0.35 s, the barrel sinks, the lamp on it goes black. Snaps back at 2 s."],
        ["Floodlight", "Flickers, then its beam is gone: the street is darker. Comes back with a flicker."],
        ["Spark on the ground", "One flash from the machine to the zombie at the moment it dies, and back at the end. It says who did it."],
        ["Players", "Shoot it first, by hand: the turret that would do it is off."],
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
      id: "strike", name: "It reaches you", seconds: 2.2, view: [1.7, 0.95],
      goal: "An ordinary zombie hit, but electric: the spark on you is the hit. Each look hits with what it has: both hands (D, G), the cable arm (E), the end of the beam (F).",
      keys: [[0.2, "walks in"], [1.0, "pulls back"], [1.25, "hit, with a spark"], [1.9, "walks on"]],
      parts: [["Arms, cable arm or beam", "Pulls back 0.2 s, then comes across at your chest."], ["Bare ends", "Go dim in the pull back; all light on the hit, together with the spark on you."], ["Legs", "Planted during the hit."]],
      stage: (t) => { const x = -1.1 + Math.min(t, 0.85) * 1.3; return [{ frame: "ref:survivor", x: 0.86, y: 0, rot: Math.PI }, t > 0.85 && t < 1.6 ? { frame: "strike", x, y: 0, k: (t - 0.85) / 0.45 } : { frame: "walk", x, y: 0, k: walkK(Math.min(t, 0.85)) + Math.max(0, t - 1.6) }]; },
      over(g, t, look) {
        const u = (t - 1.2) / 0.24; if (u < 0 || u > 1) return;
        const p: Pt = ([[0.52, 0], [0.58, 0.02], [0.62, -0.38], [0.52, 0]] as const)[look] as Pt, q = Math.floor(t * 20);
        glowDot(g, p[0], p[1], 0.32, "90,165,255", 0.55 * (1 - u));
        g.save(); g.globalAlpha = 1 - u * 0.5; for (let i = 0; i < 4; i++) { const w = i * 1.7 + q; arc(g, p, [p[0] + Math.cos(w) * 0.15, p[1] + Math.sin(w) * 0.15], 40 + q + i, 0.016); } g.restore();
      },
    },
  ],
  notes: [
    "LM-F is 1.5 m wide but the body you hit stays 0.7 m wide (0.35 m radius): beside a wall or in a door the beam ends go into the wall. It needs a wide street, or a shorter beam.",
    "LM-D and LM-E: the gloves are orange, close to player two's orange. The black cable, the hat and the sparks keep them apart, but look at it in play.",
    "Three of them wear a white hard hat. White is also the colour of people and pick-ups; it is dirty and has a burn hole for that reason.",
    "The yellow sign (LM-G) is a real warning colour, close to the amber of events you can use. It is a small picture on a body, not a glow.",
    "\"Feeding\" needs the game to tell the picture that a machine is in reach. Without that only the walk shows.",
    "The 2 s of the death light are the countdown: if the return time changes, the death has to change with it.",
  ],
  draw,
};
