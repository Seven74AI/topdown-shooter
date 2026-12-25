/**
 * Story 15.5: the Firefighter's three looks (designer 2026-12-24: FF-A the captain, FF-B the rescue man, FF-C the rookie), walking,
 * smothering, striking and falling, ported unchanged from the picked page (`docs/art/new-zombies/src/z/firefighter.ts`; metres,
 * facing +y; `drawFirefighter` takes the game's convention: `r` px, facing +x).
 *
 * Driving idea: he died inside the fire: the coat survived, he didn't. The coat is whole, long and dark, and its bands still shine;
 * everything it did not cover is burned black. The heat cracked his air tank and it has leaked ever since: that cold breath is what
 * kills the flames. Nothing on him glows: he is the one zombie that takes light away.
 */
import { ramp } from "../animSample";
import { outline } from "./bodyKit";
import { artKit } from "./bruteArt";
import { armPts, backPts, claw, clipTo, fold, hx, L2, leg, lerpRig, limb, poly, ragged, sample, shape, soft, walkRig, type ArmR, type Rig } from "./linemanKit";
import { TAU, el, frame, px, type G, type Pt } from "./newZombieKit";
const { mulberry, E, R, blobPath, fillP, strokeP, part, skinTex, polyTex, clothTex } = artKit;

export type FirefighterPose = "walk" | "smother" | "strike" | "death";


const CHAR = "#46382f";
const BONE = "#b3a78d";
const A2 = Math.PI / 2;

/** A reflective band sewn on the coat: dull yellow edges, silver middle, sooty in places. `shine`: it catches firelight. */
function band(c: G, p: readonly Pt[], w: number, shine: number, seed: number): void {
  const q = poly(p);
  strokeP(c, q, "rgba(7,7,6,0.9)", w + 2 * px(), "butt");
  strokeP(c, q, "#8c8440", w, "butt");
  strokeP(c, q, shine > 0.5 ? "#e4e2d2" : "#bdbeb2", w * 0.62, "butt");
  const r = mulberry(seed);
  for (let i = 0; i < 2; i++) { const o = p[Math.floor(r() * p.length)] as Pt; soft(c, o[0], o[1], w * 1.5, "24,20,17", 0.75); }
}
/** Burned flesh: raw splits in black skin. Dark, so it never looks like it glows. */
function splits(c: G, x: number, y: number, s: number, seed: number, n = 4): void {
  const r = mulberry(seed);
  for (let i = 0; i < n; i++) {
    let a = r() * TAU; let p: Pt = [x + (r() - 0.5) * s, y + (r() - 0.5) * s]; const pts: Pt[] = [p];
    for (let j = 0; j < 3; j++) { a += (r() - 0.5) * 1.6; p = [p[0] + Math.cos(a) * s * 0.35, p[1] + Math.sin(a) * s * 0.35]; pts.push(p); }
    strokeP(c, poly(pts), "rgba(118,44,32,0.8)", 0.009); strokeP(c, poly(pts), "rgba(30,8,6,0.8)", 0.0035);
  }
}

interface Look {
  coat: string; stain: string; trousers: string; w: number; wb: number; f: number; b: number; hem: number; hw: number;
  amp: number; drag: number; swing: number; arms: [ArmR, ArmR]; head: Pt;
}
const LOOKS: readonly Look[] = [
  { coat: "#443d34", stain: "18,14,11", trousers: "#38332c", w: 0.29, wb: 0.215, f: 0.105, b: -0.24, hem: -0.37, hw: 0.25, amp: 0.27, drag: 0.15, swing: 0.045, head: [0, 0.135],
    arms: [{ S: [0.225, 0.03], E: [0.32, 0.15], W: [0.27, 0.32], a: A2 + 0.15 }, { S: [-0.225, 0.03], E: [-0.3, 0.17], W: [-0.215, 0.32], a: A2 - 0.25 }] },
  { coat: "#393c42", stain: "14,13,14", trousers: "#33353a", w: 0.295, wb: 0.18, f: 0.105, b: -0.25, hem: -0.42, hw: 0.215, amp: 0.29, drag: 0.05, swing: 0.055, head: [0.005, 0.14],
    arms: [{ S: [0.225, 0.03], E: [0.285, 0.19], W: [0.2, 0.36], a: A2 + 0.2 }, { S: [-0.225, 0.02], E: [-0.335, 0.08], W: [-0.35, 0.23], a: A2 + 0.05 }] },
  { coat: "#4d4130", stain: "20,14,9", trousers: "#443a2c", w: 0.255, wb: 0.225, f: 0.095, b: -0.22, hem: -0.36, hw: 0.31, amp: 0.25, drag: 0.5, swing: 0.04, head: [-0.012, 0.12],
    arms: [{ S: [0.195, 0.02], E: [0.29, 0.13], W: [0.255, 0.27], a: A2 + 0.1 }, { S: [-0.195, 0.02], E: [-0.265, 0.15], W: [-0.2, 0.29], a: A2 - 0.2 }] },
];
const fallen = (V: Look, m: number): Rig => ({
  w: V.w, wb: V.wb * 1.05, f: 0.21, b: -0.23, rot: m * -0.14, x: 0, y: 0.03, head: [m * 0.03, 0.27], tilt: m * -0.55,
  arms: [{ S: [V.w - 0.07, 0.12], E: [V.w + 0.11, 0.2], W: [V.w + 0.05, 0.38], a: A2 + 0.35 }, { S: [-V.w + 0.07, 0.11], E: [-V.w - 0.12, 0.0], W: [-V.w - 0.1, -0.18], a: -A2 + 0.1 }],
  legs: [{ H: [0.09, -0.2], K: [0.12, -0.4], F: [0.15, -0.555], a: Math.PI - 0.35 }, { H: [-0.09, -0.2], K: [-0.13, -0.38], F: [-0.12, -0.535], a: Math.PI + 0.6 }],
});
/** What the moment looks like: `br` how hard the tank blows, `ph` where its puffs are, `lie` 0–1 on the ground. */
interface Now { rig: Rig; k: number; br: number; ph: number; lie: number; sway: number; shine: number }
function now(V: Look, look: number, pose: FirefighterPose, k: number): Now {
  const base = { w: V.w, wb: V.wb, f: V.f, b: V.b, amp: V.amp, drag: V.drag, arms: V.arms, swing: V.swing, head: V.head };
  if (pose === "death") {
    const e = ramp(k, 0, 0.5);
    return { rig: lerpRig(walkRig(0.3, base), fallen(V, look === 1 ? -1 : 1), e), k, br: k < 0.5 ? 0.9 : 0.9 * (1 - ramp(k, 0.5, 0.95)), ph: k * 3, lie: e, sway: 0.5 * (1 - e), shine: 0 };
  }
  if (pose === "strike") {
    // a heavy backhand: the right arm winds out wide, then sweeps across the front
    const g = walkRig(0.6, base);
    const wind: Rig = { ...g, rot: -0.2, arms: [g.arms[0], { S: [-V.w + 0.065, 0.0], E: [-V.w - 0.1, 0.02], W: [-V.w - 0.16, 0.17], a: A2 + 0.6 }] };
    const hit: Rig = { ...g, rot: 0.26, y: 0.04, arms: [{ S: g.arms[0].S, E: [V.w + 0.06, 0.05], W: [V.w + 0.03, 0.19], a: A2 }, { S: [-V.w + 0.08, 0.05], E: [-0.19, 0.25], W: [0.0, 0.36], a: 0.55 }], tilt: 0.1 };
    const rig = k < 0.3 ? lerpRig(g, wind, ramp(k, 0, 0.28)) : lerpRig(wind, hit, ramp(k, 0.3, 0.7));
    return { rig, k, br: 0.35, ph: k, lie: 0, sway: k < 0.3 ? -0.6 : 0.8, shine: 0 };
  }
  const sm = pose === "smother";
  const g = walkRig(k, base);
  if (sm) { g.w *= 1.03; g.arms = [{ ...g.arms[0], E: [g.arms[0].E[0] + 0.035, g.arms[0].E[1] - 0.03], W: [g.arms[0].W[0] + 0.05, g.arms[0].W[1] - 0.05] }, { ...g.arms[1], E: [g.arms[1].E[0] - 0.035, g.arms[1].E[1] - 0.03], W: [g.arms[1].W[0] - 0.05, g.arms[1].W[1] - 0.05] }]; g.tilt *= 0.4; }
  return { rig: g, k, br: sm ? 1 : 0.4, ph: k, lie: 0, sway: Math.sin(k * TAU), shine: sm ? 1 : 0 };
}

/** The skirt of the coat: it hangs from the belt, swings against the step, and the heel kicks it out. */
function tail(c: G, look: number, V: Look, n: Now, seed: number): void {
  const g = n.rig;
  const hem = V.hem - n.lie * 0.07 - (n.shine ? 0.012 : 0);
  const hw = V.hw * (1 + n.lie * 0.08) * (n.shine ? 1.05 : 1);
  const s = n.sway * 0.03;
  const one = (x0: number, x1: number, dy: number, ox: number, sd: number): void => {
    const top = g.b + 0.12, m = (x0 + x1) / 2;
    const L: Pt = [x0 * hw + ox, hem + 0.03 + dy], Q: Pt = [x1 * hw + ox, hem + 0.03 - dy * 0.4];
    const pts: Pt[] = [[x0 * g.wb * 0.96, top], [x0 * (g.wb + hw) * 0.5 + ox * 0.4 - (x0 < 0 ? 0.012 : 0), (top + hem) / 2], L, [m * hw + (L[0] - m * hw - ox) * 0.5 + ox, hem - 0.004 + dy * 0.5], [m * hw + ox, hem - 0.012 - Math.abs(s) * 0.3], [m * hw + (Q[0] - m * hw - ox) * 0.5 + ox, hem - 0.004], Q, [x1 * (g.wb + hw) * 0.5 + ox * 0.4 + (x1 > 0 ? 0.012 : 0), (top + hem) / 2], [x1 * g.wb * 0.96, top]];
    const p = shape(pts);
    part(c, p, { base: hx(V.coat, -0.08), lit: "radial", box: [Math.min(L[0], x0 * hw), hem - 0.02, Math.max(Q[0], x1 * hw), top], hi: 0.24, lo: 0.42, rim: 0.26, tex: clothTex(sd, V.stain) });
    clipTo(c, p, () => {
      const N = x1 - x0 > 1.5 ? 5 : 3;
      for (let i = 0; i < N; i++) { const u = x0 + ((x1 - x0) * (i + 0.7)) / (N + 0.4); fold(c, [u * g.wb * 0.8, top], [u * (g.wb + hw) * 0.48 + ox * 0.3, (top + hem) / 2], [u * hw + ox, hem - 0.02], 0.018, 1.25); }
      band(c, sample([[L[0] - 0.02, L[1] + 0.045], [m * hw + ox, hem + 0.032], [Q[0] + 0.02, Q[1] + 0.045]]), 0.044, n.shine, sd + 3);
    });
    outline(c, p);
  };
  if (look === 1) { one(-1, 0.02, -s * 0.7, -0.028 - s, seed); one(0.06, 1, s * 0.7, 0.028 - s, seed + 9); } // the vent burst open: two tails
  else one(-1, 1, s * 0.6, -s, seed);
}

function arms(c: G, look: number, V: Look, n: Now, seed: number): void {
  for (const i of [1, 0] as const) {
    const a = n.rig.arms[i], m = i ? -1 : 1;
    const h: Pt = [a.W[0] + Math.cos(a.a) * 0.03, a.W[1] + Math.sin(a.a) * 0.03];
    // the hands are the first thing the coat did not save
    const glove = look === 1 && i === 0;
    if (glove) claw(c, h, a.a, 0.05, "#575248", seed + 20, m, 0.35, 0.55, null);
    else {
      claw(c, h, a.a, look === 2 ? 0.04 : 0.047, CHAR, seed + 20 + i, m, 0.65, 0.6, BONE);
      clipTo(c, (q) => E(q, h[0], h[1], 0.038, 0.034), () => splits(c, h[0], h[1], 0.045, seed + 24 + i, 3));
    }
    const cut = look === 2 ? 1 : look === 1 && !i ? 0.93 : 0.88;
    if (cut < 1) limb(c, armPts(a), [0.09, 0.08, 0.062], CHAR, seed + i, { tex: skinTex(seed + i, 0.6) });
    const ws = look === 2 ? [0.14, 0.142, 0.158] : [0.145, 0.13, 0.118];
    const ap = armPts(a, cut);
    limb(c, ap, ws, V.coat, seed + 5 + i, { tex: clothTex(seed + 5 + i, V.stain), hi: 0.24 });
    const W: Pt = [ap[4] as number, ap[5] as number], el: Pt = [ap[2] as number, ap[3] as number], S: Pt = [ap[0] as number, ap[1] as number];
    fold(c, [el[0] + m * 0.055, el[1] - 0.03], el, [el[0] - m * 0.04, el[1] + 0.035], 0.015, 1.2);
    fold(c, [el[0] + m * 0.05, el[1] + 0.02], [el[0], el[1] + 0.03], [el[0] - m * 0.03, el[1] + 0.07], 0.012, 1);
    const ring = (p: Pt, q: Pt, t: number, w: number, bw: number, sd: number): void => {
      const o = L2(p, q, t), d = Math.atan2(q[1] - p[1], q[0] - p[0]), u: Pt = [-Math.sin(d), Math.cos(d)], f: Pt = [Math.cos(d) * 0.012, Math.sin(d) * 0.012];
      band(c, sample([[o[0] + u[0] * w, o[1] + u[1] * w], [o[0] + f[0], o[1] + f[1]], [o[0] - u[0] * w, o[1] - u[1] * w]]), bw, n.shine, sd);
    };
    ring(el, W, look === 2 ? 0.72 : 0.74, look === 2 ? 0.072 : 0.056, 0.036, seed + 30 + i);
    if (look !== 2) ring(S, el, 0.72, 0.062, 0.034, seed + 33 + i);
    // the cuff: scorched where the fire stopped
    soft(c, W[0], W[1], 0.05, "14,10,8", 0.65);
  }
}

function torso(c: G, look: number, V: Look, n: Now, seed: number): void {
  const g = n.rig;
  const p = shape(backPts(g, look === 2 ? 0.02 : 0.006));
  part(c, p, { base: V.coat, lit: "radial", box: [-g.w, g.b, g.w, g.f], hi: 0.32, lo: 0.5, tex: clothTex(seed, V.stain), rim: 0.26 });
  clipTo(c, p, () => {
    const { w, f, b } = g;
    for (const m of [1, -1]) {
      soft(c, m * w * 0.78, f - 0.08, 0.1, "228,224,210", 0.13);
      fold(c, [m * w * 0.98, f - 0.13], [m * w * 0.66, f - 0.16], [m * w * 0.36, f - 0.13], 0.017, 1.1);
      fold(c, [m * w * 0.95, f - 0.24], [m * w * 0.7, f - 0.27], [m * w * 0.4, f - 0.25], 0.014);
      fold(c, [m * w * 0.6, b], [m * w * 0.58, b + 0.05], [m * w * 0.45, b + 0.09], 0.014);
    }
    // the shoulder yoke, one heavy seam, and the band across the back that the tank presses on
    strokeP(c, sample([[-w, f - 0.085], [0, f - 0.05], [w, f - 0.085]]).reduce<(q: G) => void>((_, __, i, arr) => (i ? _ : poly(arr)), () => undefined), "rgba(0,0,0,0.4)", 0.009);
    band(c, sample([[-w - 0.02, f - 0.2], [-w * 0.4, f - 0.175], [w * 0.4, f - 0.175], [w + 0.02, f - 0.2]]), 0.046, n.shine, seed + 4);
    soft(c, -w * 0.7, f - 0.02, 0.09, "12,9,8", 0.6); soft(c, w * 0.5, b + 0.05, 0.1, "12,9,8", 0.5);
    if (look !== 0) {
      // where the outer cloth burned through: the man inside is charcoal
      const [hx0, hy0, s] = look === 1 ? [0.2, f - 0.075, 0.062] : [-0.165, b + 0.07, 0.058];
      const hole = ragged(16, seed + 6, (t, j) => { const a = t * TAU, r = s * (1 + j * 0.2); return [hx0 + Math.cos(a) * r, hy0 + Math.sin(a) * r * 0.75]; });
      strokeP(c, poly(hole, true), "rgba(15,10,7,0.6)", 0.03);
      part(c, poly(hole, true), { base: CHAR, lit: "radial", box: [hx0 - s, hy0 - s, hx0 + s, hy0 + s], hi: 0.16, lo: 0.5, rim: 0, inner: 0.6, tex: skinTex(seed, 0.4), line: 1.2 });
      clipTo(c, poly(hole, true), () => splits(c, hx0, hy0, s * 1.2, seed + 7, 5));
    }
  });
  outline(c, p);
}

/** One bottle lying along +y, neck and valve at the bottom (−y), centred at 0. */
function bottle(c: G, w: number, l: number, col: string, seed: number): void {
  const h = l / 2;
  part(c, (q) => R(q, -0.018, -h - 0.05, 0.036, 0.06, 0.008), { base: "#8a7a4c", lit: "top", box: [-0.018, -h - 0.05, 0.018, -h], hi: 0.4, lo: 0.35, line: 1 });
  const p = (q: G): void => R(q, -w / 2, -h, w, l, w * 0.48);
  part(c, p, { base: col, lit: "top", box: [-w / 2, -h, w / 2, h], hi: 0.4, lo: 0.5, rim: 0.42, line: 1.5 });
  clipTo(c, p, () => {
    for (const [x, a] of [[-w * 0.36, 0.34], [w * 0.38, 0.3]] as const) strokeP(c, (q) => { q.moveTo(x, -h); q.lineTo(x, h); }, `rgba(0,0,0,${a * 0.7})`, w * 0.24);
    strokeP(c, (q) => { q.moveTo(w * 0.1, -h + w * 0.4); q.lineTo(w * 0.1, h - w * 0.45); }, "rgba(255,255,250,0.24)", w * 0.14);
    soft(c, 0, h, w * 0.95, "14,11,10", 0.75, 0.8); soft(c, -w * 0.3, h * 0.2, w * 0.6, "14,11,10", 0.45);
    void seed;
  });
}
/** The crack: black metal lips with frost round them. */
function crack(c: G, x: number, y: number, a: number, s: number, seed: number): void {
  c.save(); c.translate(x, y); c.rotate(a);
  soft(c, 0, 0, s * 2.1, "226,234,238", 0.6, 0.8);
  fillP(c, poly(ragged(12, seed, (t, j) => { const q = t * TAU; return [Math.cos(q) * s * (1 + j * 0.25), Math.sin(q) * s * 0.32 * (1 + j * 0.5)]; }), true), "#0e0d0e");
  c.restore();
}
interface Leak { p: Pt; a: number }
/** The air set on his back. Returns where it leaks (torso coordinates). */
function tank(c: G | null, look: number, g: Rig, n: Now, seed: number): Leak[] {
  const cy = (g.f + g.b) / 2;
  const at = (x: number, y: number, r: number, fn: (c: G) => void): void => { if (!c) return; c.save(); c.translate(x, y); c.rotate(r); fn(c); c.restore(); };
  const strap = (p: readonly Pt[], w = 0.036): void => { if (!c) return; strokeP(c, poly(sample(p)), "rgba(5,5,5,0.9)", w + 2 * px()); strokeP(c, poly(sample(p)), "#5b5140", w); };
  if (look === 0) {
    // one big steel bottle, straight on the spine
    strap([[0.12, g.f + 0.02], [0.125, g.f - 0.08], [0.08, cy]]); strap([[-0.12, g.f + 0.02], [-0.125, g.f - 0.08], [-0.08, cy]]);
    strap([[-g.wb - 0.02, g.b + 0.06], [0, g.b + 0.035], [g.wb + 0.02, g.b + 0.06]], 0.04);
    at(0, cy - 0.03, 0.03, (c) => {
      bottle(c, 0.165, 0.33, "#9a9c9b", seed);
      for (const y of [0.075, -0.075]) { strokeP(c, poly([[-0.088, y], [0.088, y]]), "rgba(6,6,6,0.9)", 0.026 + 2 * px(), "butt"); strokeP(c, poly([[-0.085, y], [0.085, y]]), "#4d463a", 0.026, "butt"); }
      crack(c, 0.045, -0.02, 1.1, 0.045, seed + 1);
    });
    return [{ p: [0.055, cy - 0.055], a: -0.5 }, { p: [0.0, cy - 0.23], a: -A2 - 0.4 }];
  }
  if (look === 1) {
    // twin bottles in a frame; the bridge between them split
    strap([[0.14, g.f + 0.02], [0.15, g.f - 0.08], [0.09, cy]], 0.032); strap([[-0.14, g.f + 0.02], [-0.15, g.f - 0.08], [-0.09, cy]], 0.032);
    if (c) part(c, (q) => R(q, -0.125, cy - 0.17, 0.25, 0.27, 0.03), { base: "#2f3133", lit: "top", box: [-0.125, cy - 0.17, 0.125, cy + 0.1], hi: 0.3, lo: 0.4, tex: polyTex(seed) });
    for (const m of [1, -1]) at(m * 0.066, cy - 0.03 + (m > 0 ? 0 : 0.012), m * 0.03, (c) => bottle(c, 0.108, 0.3, m > 0 ? "#a59b78" : "#968c6c", seed + m));
    if (c) { strokeP(c, poly([[-0.125, cy + 0.03], [0.125, cy + 0.03]]), "rgba(6,6,6,0.9)", 0.024 + 2 * px(), "butt"); strokeP(c, poly([[-0.122, cy + 0.03], [0.122, cy + 0.03]]), "#555a5e", 0.024, "butt"); part(c, (q) => R(q, -0.075, cy - 0.215, 0.15, 0.03, 0.01), { base: "#7d8083", lit: "top", box: [-0.075, cy - 0.215, 0.075, cy - 0.185], hi: 0.5, lo: 0.4, line: 1.2 }); crack(c, 0, cy - 0.105, A2, 0.05, seed + 2); }
    return [{ p: [0.02, cy - 0.1], a: -0.35 }, { p: [-0.02, cy - 0.11], a: Math.PI + 0.35 }];
  }
  // one strap burned through: the bottle hangs askew and its hose whips loose
  strap([[0.115, g.f + 0.02], [0.1, g.f - 0.07], [-0.02, cy + 0.02], [-0.16, g.b + 0.06], [-g.w - 0.01, g.b + 0.09]], 0.038);
  const hose = sample([[0.115, cy - 0.12], [0.2, cy - 0.16], [0.235, cy - 0.26 + n.br * 0.03], [0.17 - n.sway * 0.03, cy - 0.33 + n.br * 0.04], [0.23 - n.sway * 0.06, cy - 0.41 + n.br * 0.09]]);
  if (c) { strokeP(c, poly(hose), "rgba(5,5,6,0.95)", 0.03 + 2.4 * px()); strokeP(c, poly(hose), "#6a6353", 0.03); const e = hose[hose.length - 1] as Pt; fillP(c, (q) => E(q, e[0], e[1], 0.021, 0.021), "#a08c52"); fillP(c, (q) => E(q, e[0], e[1], 0.01, 0.01), "#15120e"); }
  at(0.035, cy - 0.02, 0.62, (c) => { bottle(c, 0.15, 0.31, "#a8926a", seed); strokeP(c, poly([[-0.078, -0.05], [0.078, -0.05]]), "rgba(6,6,6,0.9)", 0.028 + 2 * px(), "butt"); strokeP(c, poly([[-0.076, -0.05], [0.076, -0.05]]), "#4d4234", 0.028, "butt"); crack(c, -0.03, 0.045, 0.9, 0.036, seed + 3); });
  return [{ p: hose[hose.length - 1] as Pt, a: -0.75 }, { p: [-0.02, cy + 0.0], a: Math.PI - 0.5 }];
}
/** The cold breath: puffs that leave the crack, grow, slow down and thin out. One stream, moving with the step. */
function breath(c: G, leaks: readonly Leak[], n: Now): void {
  if (n.br < 0.03) return;
  const N = 9;
  leaks.forEach((l, j) => {
    for (let i = 0; i < N; i++) {
      const u = (((n.ph + i / N) % 1) + 1) % 1;
      const d = (0.02 + 0.3 * (1 - (1 - u) * (1 - u))) * (0.6 + 0.45 * n.br);
      const a = l.a + Math.sin(i * 2.4 + j) * 0.32 * (0.3 + u);
      const s = 0.03 + 0.085 * u;
      soft(c, l.p[0] + Math.cos(a) * d, l.p[1] + Math.sin(a) * d - 0.03 * u, s * (0.8 + 0.35 * n.br), "222,230,234", (0.2 + 0.42 * n.br) * (1 - u) * Math.min(1, u * 8 + 0.4));
    }
  });
}

function helmet(c: G, look: number, g: Rig, n: Now, seed: number): void {
  c.save(); c.translate(g.head[0], g.head[1]); c.rotate(g.tilt);
  // the face pushes out below the brim: charcoal, lips gone, teeth
  const jaw = (y: number): void => {
    part(c, (q) => blobPath(q, 0, y, 0.062, 0.05, seed, 0.08, 28), { base: CHAR, lit: "radial", box: [-0.065, y - 0.05, 0.065, y + 0.05], hi: 0.3, lo: 0.45, tex: skinTex(seed, 0.4) });
    clipTo(c, (q) => blobPath(q, 0, y, 0.058, 0.046, seed, 0.08, 28), () => splits(c, 0, y + 0.02, 0.05, seed + 1, 3));
    strokeP(c, sample([[-0.026, y + 0.034], [0, y + 0.045], [0.026, y + 0.034]]).reduce<(q: G) => void>((a, _, i, arr) => (i ? a : poly(arr)), () => undefined), "#a59a80", 0.013);
  };
  if (look === 0) {
    // the old leather helmet: long brim down the neck, eight ribs, a crest, the brass front piece
    jaw(0.118);
    const brim = shape([[0, 0.142], [0.066, 0.13], [0.112, 0.075], [0.124, 0.0], [0.118, -0.08], [0.088, -0.165], [0.04, -0.215], [0, -0.225], [-0.04, -0.215], [-0.088, -0.165], [-0.118, -0.08], [-0.124, 0.0], [-0.112, 0.075], [-0.066, 0.13]]);
    part(c, brim, { base: "#6e2b23", lit: "radial", box: [-0.124, -0.225, 0.124, 0.142], hi: 0.32, lo: 0.5, rim: 0.36, line: 1.5 });
    clipTo(c, brim, () => { soft(c, -0.07, -0.16, 0.1, "15,10,9", 0.8); soft(c, 0.1, 0.03, 0.07, "15,10,9", 0.5); });
    const dome = (q: G): void => blobPath(q, 0, 0.0, 0.092, 0.11, seed + 3, 0.02, 40);
    part(c, dome, { base: "#8a372b", lit: "radial", box: [-0.092, -0.11, 0.092, 0.11], hi: 0.46, lo: 0.5, rim: 0.36 });
    clipTo(c, dome, () => { for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.39; strokeP(c, (q) => { q.moveTo(Math.cos(a) * 0.02, Math.sin(a) * 0.02); q.lineTo(Math.cos(a) * 0.12, Math.sin(a) * 0.12); }, "rgba(20,6,4,0.42)", 0.009); } soft(c, -0.05, -0.06, 0.075, "15,10,9", 0.7); });
    part(c, shape([[0, 0.1], [0.012, 0.06], [0.012, -0.07], [0, -0.1], [-0.012, -0.07], [-0.012, 0.06]]), { base: "#a4442f", lit: "top", box: [-0.012, -0.1, 0.012, 0.1], hi: 0.4, lo: 0.4, line: 1 });
    part(c, shape([[-0.036, 0.082], [0.036, 0.082], [0.044, 0.125], [0, 0.148], [-0.044, 0.125]]), { base: "#b09a5c", lit: "top", box: [-0.044, 0.08, 0.044, 0.148], hi: 0.45, lo: 0.4, line: 1.2 });
    fillP(c, (q) => E(q, 0, 0.113, 0.014, 0.012), "rgba(50,34,14,0.7)");
  } else if (look === 1) {
    // the closed European helmet: mirror shell, half of it burned black, visor melted down over the face, neck curtain
    part(c, shape([[-0.095, -0.06], [0.095, -0.06], [0.118, -0.145], [0.06, -0.175], [0, -0.18], [-0.06, -0.175], [-0.118, -0.145]]), { base: "#4c4a45", lit: "top", box: [-0.118, -0.18, 0.118, -0.05], hi: 0.3, lo: 0.45, tex: clothTex(seed, "15,12,10") });
    const vis = shape([[-0.1, 0.03], [-0.085, 0.105], [-0.03, 0.142], [0.03, 0.142], [0.085, 0.105], [0.1, 0.03], [0, 0.06]]);
    part(c, vis, { base: "#3a3126", lit: "top", box: [-0.1, 0.03, 0.1, 0.142], hi: 0.5, lo: 0.35, rim: 0.5, line: 1.4 });
    fillP(c, (q) => blobPath(q, 0.035, 0.108, 0.026, 0.017, 7, 0.4, 20), "#120d0b");
    const dome = shape([[0, 0.1], [0.07, 0.085], [0.112, 0.025], [0.116, -0.045], [0.08, -0.11], [0, -0.135], [-0.08, -0.11], [-0.116, -0.045], [-0.112, 0.025], [-0.07, 0.085]]);
    part(c, dome, { base: "#c9ccca", lit: "radial", box: [-0.116, -0.135, 0.116, 0.1], hi: 0.55, lo: 0.6, rim: 0.4, line: 1.5 });
    clipTo(c, dome, () => {
      soft(c, 0.115, -0.05, 0.12, "20,17,16", 0.95); soft(c, 0.09, 0.07, 0.075, "20,17,16", 0.85); soft(c, 0.05, -0.12, 0.07, "60,42,24", 0.6);
      strokeP(c, (q) => { q.moveTo(-0.012, 0.11); q.quadraticCurveTo(-0.02, -0.02, -0.012, -0.14); }, "rgba(0,0,0,0.4)", 0.012);
      strokeP(c, (q) => { q.moveTo(-0.075, 0.05); q.quadraticCurveTo(-0.09, -0.03, -0.055, -0.09); }, "rgba(255,255,255,0.5)", 0.014);
      strokeP(c, (q) => { q.moveTo(-0.11, 0.06); q.quadraticCurveTo(0, 0.1, 0.11, 0.06); }, "rgba(0,0,0,0.4)", 0.01);
    });
  } else {
    // a plastic helmet that sagged and dripped like wax on his right side
    jaw(0.108);
    const run = shape([[0, 0.132], [0.072, 0.122], [0.122, 0.07], [0.138, 0.0], [0.126, -0.08], [0.08, -0.14], [0.015, -0.16], [-0.03, -0.158], [-0.05, -0.19], [-0.074, -0.188], [-0.082, -0.142], [-0.104, -0.13], [-0.128, -0.158], [-0.152, -0.14], [-0.143, -0.09], [-0.15, -0.055], [-0.176, -0.045], [-0.178, -0.015], [-0.147, 0.005], [-0.122, 0.07], [-0.072, 0.122]]);
    part(c, run, { base: "#8d8672", lit: "radial", box: [-0.178, -0.19, 0.138, 0.132], hi: 0.34, lo: 0.5, rim: 0.42, line: 1.5 });
    clipTo(c, run, () => { soft(c, 0.11, -0.07, 0.09, "18,14,10", 0.75); soft(c, -0.12, -0.12, 0.09, "40,26,14", 0.5); });
    // the dome sagged toward the same side; one long split burned through it, no hole
    const dome = shape([[0.012, 0.094], [0.07, 0.074], [0.1, 0.01], [0.088, -0.066], [0.03, -0.112], [-0.045, -0.115], [-0.096, -0.078], [-0.098, -0.01], [-0.06, 0.068]]);
    part(c, dome, { base: "#b5ad97", lit: "radial", box: [-0.098, -0.115, 0.1, 0.094], hi: 0.46, lo: 0.5, rim: 0.36, line: 1.2 });
    clipTo(c, dome, () => {
      soft(c, 0.06, -0.04, 0.085, "18,14,10", 0.85);
      fold(c, [0.0, 0.05], [-0.05, -0.01], [-0.06, -0.12], 0.014, 1.2); fold(c, [-0.03, 0.06], [-0.085, 0.01], [-0.11, -0.05], 0.013, 1.1);
      const split = shape([[0.05, 0.05], [0.062, 0.02], [0.056, -0.02], [0.07, -0.07], [0.044, -0.045], [0.034, -0.005], [0.04, 0.025]]);
      part(c, split, { base: CHAR, lit: "top", box: [0.03, -0.07, 0.07, 0.05], hi: 0.1, lo: 0.4, rim: 0, inner: 0.5, line: 1.3 });
    });
    void n;
  }
  c.restore();
}

function body(c: G, look: number, pose: FirefighterPose, k: number): void {
  const V = LOOKS[look % LOOKS.length] as Look;
  const seed = 3300 + look * 83;
  const n = now(V, look, pose, k);
  const g = n.rig;
  el(c, "legs", (c) => { for (const i of [1, 0] as const) leg(c, g.legs[i], V.trousers, "#3a3834", seed + 60 + i, 0.128, V.stain); });
  c.save();
  c.translate(g.x, g.y); c.rotate(g.rot);
  el(c, "coat tail", (c) => tail(c, look, V, n, seed + 40));
  el(c, "arms", (c) => arms(c, look, V, n, seed));
  el(c, "coat", (c) => torso(c, look, V, n, seed + 10));
  let leaks: Leak[] = [];
  el(c, "air tank", (c) => { leaks = tank(c, look, g, n, seed + 20); });
  el(c, "breath", (c) => breath(c, leaks, n));
  el(c, "helmet", (c) => helmet(c, look, g, n, seed + 30));
  c.restore();
}

/** Look `look` (0 = FF-A) `k` (0 to 1) of the way through `pose`: `r` px = the 0.35 m radius, facing +x. */
export function drawFirefighter(c: G, r: number, look: number, pose: FirefighterPose, k: number): void {
  frame(c, r, 0.35, () => body(c, look, pose, k));
}
