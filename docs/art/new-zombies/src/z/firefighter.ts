/**
 * The Firefighter. Driving idea: he died inside the fire: the coat survived, he didn't.
 * The coat is whole, long and dark, and its bands still shine; everything it did not cover is burned black. The heat cracked his air tank and it
 * has leaked ever since: that cold white breath is the only thing about him that moves by itself, and it is what kills the flames.
 * Nothing on him glows: he is the one zombie that takes light away.
 */
import { artKit, clothTex, layer, outline, px, ramp, TAU, type G, type Pt, type Sprite, type Zombie } from "../lib";
import { armPts, backPts, claw, clipTo, fold, hx, L2, leg, lerpRig, limb, poly, ragged, sample, shape, soft, walkRig, type ArmR, type Rig } from "./lineman-kit";
const { mulberry, E, R, blobPath, fillP, strokeP, part, skinTex, polyTex } = artKit;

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
function now(V: Look, look: number, pose: string, k: number): Now {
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

function draw(c: G, look: number, pose: string, k: number): void {
  const V = LOOKS[look % LOOKS.length] as Look;
  const seed = 3300 + look * 83;
  const n = now(V, look, pose, k);
  const g = n.rig;
  layer(c, "legs", (c) => { for (const i of [1, 0] as const) leg(c, g.legs[i], V.trousers, "#3a3834", seed + 60 + i, 0.128, V.stain); });
  c.save();
  c.translate(g.x, g.y); c.rotate(g.rot);
  layer(c, "coat tail", (c) => tail(c, look, V, n, seed + 40));
  layer(c, "arms", (c) => arms(c, look, V, n, seed));
  layer(c, "coat", (c) => torso(c, look, V, n, seed + 10));
  let leaks: Leak[] = [];
  layer(c, "air tank", (c) => { leaks = tank(c, look, g, n, seed + 20); });
  layer(c, "breath", (c) => breath(c, leaks, n));
  layer(c, "helmet", (c) => helmet(c, look, g, n, seed + 30));
  c.restore();
}

// ───────────── the actions ─────────────
const GUN: Pt = [3.35, 0.1];
const RIFLE: Pt = [3.2, -0.85];
const SPD = 1.2, X0 = -3.9, HIT = 0.8, BLOW = 1.5, DIE = 4.1, AGAIN = 5.0;
const xAt = (t: number): number => X0 + SPD * Math.min(t, DIE);
const walkK = (t: number): number => (t * SPD) / 1.15;
const FIRES: readonly (readonly [number, number, number])[] = [[-1.7, 0.95, 0.5], [-0.35, -1.0, 0.55], [0.95, 0.95, 0.5]];
/** How far the cold has rolled out (m): to its full 3 m in 0.8 s, gone 0.8 s after he falls. */
const cold = (t: number): number => (t < BLOW ? 0 : 3 * ramp(t, BLOW, BLOW + 0.8));
const coldA = (t: number): number => ramp(t, BLOW, BLOW + 0.3) * (1 - ramp(t, DIE, DIE + 0.8));
const h1 = (n: number): number => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
function puff(g: G, x: number, y: number, r: number, rgb: string, a: number, add = false): void {
  if (a <= 0.004) return;
  g.save(); if (add) g.globalCompositeOperation = "lighter";
  const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${rgb},${a})`); q.addColorStop(0.5, `rgba(${rgb},${a * 0.5})`); q.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); g.restore();
}
/** A patch of burning ground seen from above; `lv` 1 burning – 0 out (then a black mark and a thread of smoke). */
function fire(g: G, x: number, y: number, r: number, lv: number, t: number, sd: number): void {
  puff(g, x, y, r * 1.1, "8,7,7", 0.75);
  if (lv > 0.02) {
    puff(g, x, y, r * 2.6, "255,120,30", 0.3 * lv, true);
    for (let i = 0; i < 16; i++) { const u = (t * 1.5 + h1(i + sd)) % 1; const a = i * 2.4, d = r * 0.75 * Math.sqrt(h1(i * 3 + sd)); const s = r * (0.42 - 0.26 * u) * (0.4 + 0.6 * lv); puff(g, x + Math.cos(a) * d - u * 0.06, y + Math.sin(a) * d - u * 0.16, s, u < 0.35 ? "255,214,120" : "255,112,24", 0.75 * lv * (1 - u), true); }
  } else for (let i = 0; i < 4; i++) { const u = (t * 0.5 + i / 4) % 1; puff(g, x + Math.sin(u * 5 + i) * 0.08, y - u * 0.45, 0.1 + u * 0.18, "120,122,124", 0.2 * (1 - u)); }
}
/** The flamethrower's jet: 6 m long, 20° wide. Past `cut` metres the cold turns it to smoke. */
function jet(g: G, on: number, t: number, cut: number, half: 0 | 1): void {
  if (on <= 0) return;
  const ang = Math.atan2(-GUN[1], -GUN[0] - 1);
  const mx = GUN[0] - 0.75;
  for (let i = half; i < 90; i += 2) {
    const u = (t * 2.2 + i / 90 + h1(i) * 0.02) % 1;
    const d = u * 5.6;
    if (d > on * 6) continue;
    const o = (h1(i * 7) - 0.5) * 2 * Math.tan((10 * Math.PI) / 180) * d;
    const x = mx + Math.cos(ang) * d - Math.sin(ang) * o, y = GUN[1] + Math.sin(ang) * d + Math.cos(ang) * o;
    const r = 0.09 + d * 0.075;
    if (d > cut) { const f = Math.max(0, 1 - (d - cut) / 1.1); puff(g, x, y, r * 1.1, "96,98,102", 0.26 * f); continue; }
    puff(g, x, y, r * 2.2, "255,110,24", 0.1, true);
    puff(g, x, y, r, u < 0.3 ? "255,226,150" : u < 0.65 ? "255,150,44" : "240,84,18", 0.62 * (1 - u * 0.55), true);
  }
}
/** The cold breath rolling out along the ground. */
function mist(g: G, x: number, t: number, r: number, a: number): void {
  if (a <= 0.01) return;
  for (let i = 0; i < 64; i++) { const q = i * 2.39996, d = Math.max(0, r - 0.35) * Math.sqrt((i + 0.5) / 64); const w = t * 0.35 + i; const s = 0.55 + 0.4 * h1(i); puff(g, x + Math.cos(q) * d + Math.sin(w) * 0.1, Math.sin(q) * d + Math.cos(w * 1.3) * 0.1, s, "196,206,212", (0.05 + 0.05 * (d / 3)) * a); }
}
const shots = (g: G, from: Pt, to: Pt, t: number, t0: number, n: number, gap: number): void => {
  for (let i = 0; i < n; i++) { const u = (t - t0 - i * gap) / 0.1; if (u < 0 || u > 1) continue; const p = L2(from, to, u), q = L2(from, to, Math.max(0, u - 0.3)); g.strokeStyle = "rgba(255,225,160,0.95)"; g.lineWidth = 0.035; g.beginPath(); g.moveTo(...q); g.lineTo(...p); g.stroke(); }
};
/** The distance from the nozzle at which the jet dies. */
const cutAt = (t: number): number => (t < BLOW || t > DIE + 0.6 ? 99 : Math.max(0.12, GUN[0] - 0.75 - (xAt(t) + cold(t))));
const jetOn = (t: number): number => (t < HIT ? 0 : t < 3 ? ramp(t, HIT, HIT + 0.3) : t < AGAIN ? 0 : ramp(t, AGAIN, AGAIN + 0.3));
const lvl = (i: number, t: number): number => { const f = FIRES[i]!; let v = 1; if (t >= BLOW) for (let q = BLOW; q <= Math.min(t, DIE + 0.4); q += 0.05) if (Math.hypot(f[0] - xAt(q), f[1]) < cold(q)) { v = 1 - ramp(t, q, q + 0.35); break; } return v; };

export const zombie: Zombie = {
  id: "firefighter", name: "Firefighter",
  idea: "He died inside the fire: the coat survived, he didn't.",
  sees: "A long dark coat with shining bands, a helmet, and a tank on his back leaking white breath.",
  does: "70 HP. Fire does nothing to him, and flames within 3 m of him go out: burning ground, burning zombies, your flamethrower. Bullets work. Wave 6+, at most 2 alive.",
  radiusM: 0.35, extentM: 0.8,
  looks: [
    { code: "FF-A", name: "The captain", note: "Old school: long heavy coat, red leather helmet with the brim down his neck and a brass front piece. One big steel bottle straight on his spine, split on one side." },
    { code: "FF-B", name: "The rescue man", note: "Tall, blue-black coat burst into two tails. Closed mirror helmet, half burned black, visor melted over the face. Twin bottles that leak from between, to both sides." },
    { code: "FF-C", name: "The rookie", note: "A small body in a brown coat far too big: sleeves hang over the hands, the hem spreads like a bell. The plastic helmet sagged and dripped like wax on one side. The bottle hangs askew and its loose hose whips about." },
  ],
  poses: [
    { id: "walk", label: "Walk", when: "Moving with no fire near. The same walk inside fire: he never flinches.", frames: 10, loop: true },
    { id: "smother", label: "Smothering", when: "Moving with flames within 3 m: the tank blows hard, the coat swells, the bands catch the firelight.", frames: 10, loop: true },
    { id: "strike", label: "Strike", when: "Hitting a player or a barricade: a heavy backhand with his right arm.", frames: 5 },
    { id: "death", label: "Death", when: "Shot dead: falls on his face in 0.6 s, the tank gives its last breath and stops.", frames: 9 },
  ],
  elements: {
    legs: "Fire trousers and boots. Lowest; mostly hidden by the coat, only the toes and heels come out with each step.",
    "coat tail": "The part of the coat that hangs behind him. It survived the fire, so it is whole and long: this is his outline. Over the legs, under the arms.",
    arms: "Thick sleeves with two bands. The hands stick out of the coat, so they burned: black, split, bone at the fingertips. Under the shoulders.",
    coat: "The back and shoulders, with the wide band. Where it did burn through you see charcoal, never pink skin.",
    "air tank": "Strapped over the coat, so on top of it. The heat split it: frost round the crack, because the air comes out cold.",
    breath: "Comes out of the crack and falls over the tank and the coat. This is what kills the flames. Under the helmet, because it sinks.",
    helmet: "The highest part of a stooping man. It took the worst heat from above, so it is scorched, mirrored black or melted.",
  },
  actions: [
    {
      id: "fire", name: "He walks through your fire", seconds: 7, view: [4.2, 2.2],
      goal: "\"Fire doesn't hurt HIM, and now it doesn't work at all\": first he ignores it, then he takes it away. Bullets bring it back.",
      keys: [[0.6, "fires burn"], [1.35, "in the jet: no flinch"], [1.95, "the tank blows"], [2.75, "3 m: all fire dead"], [3.75, "bullets instead"], [4.6, "down, breath stops"], [5.7, "fire works again"]],
      parts: [
        ["Pose", "The same steady walk in and out of the fire. That he does not react IS the message. Then the arms push out as the tank blows."],
        ["Breath", "A thin leak while he walks; blows hard near flames; stops 0.5 s after he falls."],
        ["Cold mist", "Rolls out along the ground to 3 m in 0.8 s and moves with him. Its edge is where fire ends."],
        ["Bands", "Light up in the firelight, go dull again when the last flame is out."],
        ["Flames", "Go out one by one as the mist reaches them: shrink, then a thread of smoke. The jet turns to smoke at the edge of the mist."],
        ["Walker beside him", "Was burning too; the mist puts him out. Standing near the Firefighter protects the others."],
        ["Players", "Change to bullets. When he is dead the flamethrower works again."],
      ],
      stage(t) {
        const x = xAt(t);
        const s: Sprite[] = [
          { frame: "ref:walker", x: Math.min(-0.55, X0 - 0.95 + 1.0 * t), y: 0.55, rot: 0, k: walkK(t) + 0.3 },
          { frame: "ref:survivor", x: GUN[0], y: GUN[1], rot: Math.atan2(-GUN[1], -GUN[0] - 1) },
          { frame: "ref:survivor", x: RIFLE[0], y: RIFLE[1], rot: Math.atan2(-RIFLE[1], x - RIFLE[0]) },
        ];
        s.push(t < DIE ? { frame: t > BLOW && t < 3.2 ? "smother" : "walk", x, y: 0, k: walkK(t) } : { frame: "death", x, y: 0, k: Math.min(1, (t - DIE) / 1.2) });
        return s;
      },
      under(g, t) {
        FIRES.forEach((f, i) => fire(g, f[0], f[1], f[2], lvl(i, t), t, i * 31));
        mist(g, xAt(t), t, cold(t), coldA(t));
        jet(g, jetOn(t), t, cutAt(t), 0);
      },
      over(g, t) {
        jet(g, jetOn(t), t, cutAt(t), 1);
        // the walker beside him burns until the cold gets there, and again when the jet comes back
        const wx = Math.min(-0.55, X0 - 0.95 + t), b = Math.max(ramp(t, HIT + 0.35, HIT + 0.55) * (1 - ramp(t, BLOW + 0.35, BLOW + 0.65)), ramp(t, AGAIN + 0.35, AGAIN + 0.6));
        if (b > 0.02) for (let i = 0; i < 10; i++) { const u = (t * 1.8 + i / 10) % 1; puff(g, wx + (h1(i) - 0.6) * 0.4, 0.55 + (h1(i + 9) - 0.5) * 0.4 - u * 0.14, 0.15 - 0.07 * u, u < 0.35 ? "255,210,120" : "255,110,26", 0.6 * b * (1 - u), true); }
        const x = xAt(t);
        shots(g, [2.5, -0.7], [x + 0.15, 0], t, 3.05, 7, 0.15);
      },
    },
    {
      id: "strike", name: "He reaches you", seconds: 2.4, view: [1.7, 0.95],
      goal: "Slow and heavy: you see the arm go out before it comes across.",
      keys: [[0.2, "walks in"], [1.05, "arm winds out"], [1.35, "backhand: hit"], [2.0, "walks on"]],
      parts: [["Right arm", "Swings out wide for 0.2 s, then sweeps across his front."], ["Shoulders and coat", "Turn with the arm; the coat tail swings after them."], ["Breath", "Keeps leaking, no change: it has nothing to do with the hit."]],
      stage: (t) => { const x = -1.1 + Math.min(t, 0.88) * 1.25; return [{ frame: "ref:survivor", x: 0.74, y: 0, rot: Math.PI }, t > 0.88 && t < 1.7 ? { frame: "strike", x, y: 0, k: Math.min(1, (t - 0.88) / 0.5) } : { frame: "walk", x, y: 0, k: walkK(Math.min(t, 0.88)) + Math.max(0, t - 1.7) }]; },
    },
  ],
  notes: [
    "Real air would feed a fire. In the game it is read as cold: frost round the crack, mist low on the ground.",
    "The mist must stay thin and grey: a bright white cloud would look like a pick-up, and it must not hide players or other zombies.",
    "\"Smothering\" needs the game to tell the picture that a flame is within 3 m.",
    "The mist, the dying flames and the smoke are sketches here; they would be game effects.",
  ],
  draw,
};
