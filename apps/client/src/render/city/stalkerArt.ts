/**
 * Story 15.4: the Stalker's two looks (designer 2026-12-24: ST-A "Room 9", ST-B "Post-op"), and its legs and shorter back
 * (designer 2026-12-25: 35 D; the picked drawing is `docs/art/epic-15-choices-2/src/stalkerNew.ts`). Metres, facing +y;
 * `drawStalker` takes the game's convention: `r` px, facing +x.
 *
 * Driving idea: a hospital patient who stands perfectly still when watched, and is upon you when nobody looks: it runs upright, one
 * arm out. Frozen is one picture: nothing in it moves. Its body keeps one size in every pose until it falls.
 *
 * The blow comes in two pictures that lie on each other: the legs (`legs`: they follow its real steps, whichever foot is down as the
 * blow starts) and all the rest over them (`blow`). Layers, bottom to top: the drip bag on the ground; the leg behind, the leg ahead;
 * arms; back and shorts; gown (the thigh that is ahead lifts it); hair; head.
 */
import { artKit } from "./bruteArt";
import { BLOW_S, HELD_S, LET_GO_S, RUN_HZ, runLegs, type LegPose } from "./stalkerGait";
import { TAU, el, frame, type G, type Pt } from "./newZombieKit";
import { bonyBack, boxOf, claw, cloth, fold, hairMass, inside, limb, mix, mixP, rng, seam, smooth, soft } from "./stalkerKit";
const { E, blobPath, fillP, strokeP, part, skinTex } = artKit;
const clamp01 = (t: number): number => Math.min(1, Math.max(0, t));

/** `k`: run and legs, how far through a loop (the right foot lands at 0); blow, 1 = the hit, then on to `BLOW_END` = it runs again; death, 0 to 1. */
export type StalkerPose = "run" | "still" | "near" | "blow" | "legs" | "death";


interface Arm { el: Pt; wr: Pt; a: number; curl: number; spread: number }
interface Leg { kn: Pt; ft: Pt; a: number; sole: boolean }
/** One pose, in metres. Everything is a number, so two poses can be mixed. `m` +1 = the +x side. */
interface Sk {
  /** shoulder line, hips, hem: y; hem half-width; shoulder half-width factor. */
  sy: number; hip: number; hem: number; hw: number; sw: number;
  /** sideways bend of the back, twist of the shoulders. */
  bend: number; tw: number;
  hx: number; hy: number; hr: number;
  /** hair: length in front, spread in front, length behind, spread behind, sideways flow, wave phase. */
  fl: number; fs: number; bl: number; bs: number; fx: number; ph: number;
  /** how far the hair parts over the face: 0 closed, 1 one eye showing. */
  eye: number;
  arm: [Arm, Arm]; leg: [Leg, Leg];
}

const STILL: Sk = {
  sy: 0.03, hip: -0.08, hem: -0.23, hw: 0.2, sw: 1, bend: 0, tw: 0, hx: 0.018, hy: 0.09, hr: -0.42,
  fl: 0.27, fs: 0.36, bl: 0.2, bs: 0.5, fx: 0, ph: 0.1, eye: 1,
  arm: [{ el: [-0.222, -0.035], wr: [-0.238, -0.12], a: -Math.PI / 2 - 0.12, curl: 0.08, spread: 0.5 }, { el: [0.222, -0.035], wr: [0.238, -0.12], a: -Math.PI / 2 + 0.12, curl: 0.08, spread: 0.5 }],
  leg: [{ kn: [-0.09, 0], ft: [-0.115, 0.12], a: Math.PI / 2 - 0.35, sole: false }, { kn: [0.09, 0], ft: [0.115, 0.12], a: Math.PI / 2 + 0.35, sole: false }],
};
/** Watched within ~3 m: caught in the middle of the lunge, hands already up at your face. */
const NEAR: Sk = {
  sy: 0.1, hip: -0.13, hem: -0.31, hw: 0.2, sw: 0.96, bend: 0.02, tw: 0.06, hx: 0.01, hy: 0.215, hr: -0.5,
  fl: 0.19, fs: 0.5, bl: 0.34, bs: 0.5, fx: -0.02, ph: 0.35, eye: 1,
  arm: [{ el: [-0.27, 0.27], wr: [-0.14, 0.44], a: Math.PI / 2 - 0.1, curl: 0.25, spread: 0.75 }, { el: [0.29, 0.25], wr: [0.17, 0.46], a: Math.PI / 2 + 0.12, curl: 0.25, spread: 0.75 }],
  leg: [{ kn: [-0.09, -0.2], ft: [-0.1, -0.47], a: -Math.PI / 2, sole: true }, { kn: [0.12, 0.02], ft: [0.15, 0.1], a: Math.PI / 2, sole: false }],
};
/** Unwatched: bent far forward, one arm out at you, one dragged behind, the head not moving at all. */
function run(ph: number): Sk {
  const s = Math.sin(ph * TAU);
  const c = Math.cos(ph * TAU);
  return {
    sy: 0.11, hip: -0.17, hem: -0.36 + 0.015 * Math.abs(c), hw: 0.17 + 0.02 * Math.abs(s), sw: 0.92, bend: 0.025 * s, tw: 0.1 * s,
    hx: 0.01, hy: 0.25, hr: -0.35, fl: 0.21, fs: 0.4, bl: 0.33, bs: 0.34, fx: 0.035 * c, ph, eye: 0,
    arm: [
      { el: [-0.27, -0.03 + 0.02 * s], wr: [-0.27 - 0.025 * c, -0.22 + 0.03 * s], a: -Math.PI / 2 - 0.25 - 0.2 * c, curl: 0.45, spread: 0.3 },
      { el: [0.265, 0.3 - 0.02 * s], wr: [0.17 + 0.01 * c, 0.48 - 0.03 * s], a: Math.PI / 2 + 0.16 + 0.06 * c, curl: 0.12, spread: 0.65 },
    ],
    leg: STILL.leg, // (its real legs: `runLegs`)
  };
}
const RAISED: Sk = {
  ...NEAR, leg: [NEAR.leg[0], { kn: [0.12, -0.02], ft: [0.14, 0.05], a: Math.PI / 2, sole: false }], sy: 0.08, hy: 0.17, hr: -0.15, fl: 0.16, fs: 0.8, bl: 0.36, bs: 0.8, eye: 0,
  arm: [{ el: [-0.36, 0.13], wr: [-0.34, 0.32], a: Math.PI / 2 - 0.35, curl: 0.1, spread: 0.9 }, { el: [0.36, 0.13], wr: [0.34, 0.32], a: Math.PI / 2 + 0.35, curl: 0.1, spread: 0.9 }],
};
const HIT: Sk = {
  ...NEAR, sy: 0.15, hip: -0.12, hem: -0.34, hy: 0.32, hr: 0.1, fl: 0.24, fs: 0.95, bl: 0.24, bs: 0.95, eye: 0,
  arm: [{ el: [-0.25, 0.34], wr: [-0.08, 0.53], a: Math.PI / 2 - 0.3, curl: 0.75, spread: 0.45 }, { el: [0.25, 0.34], wr: [0.09, 0.55], a: Math.PI / 2 + 0.3, curl: 0.75, spread: 0.45 }],
};
/** It lies: the gown is hardly longer than on the running one (0.37 m), its legs come out from under it. */
const DEAD: Sk = {
  sy: 0.17, hip: -0.035, hem: -0.196, hw: 0.29, sw: 1.04, bend: -0.05, tw: -0.12, hx: -0.02, hy: 0.35, hr: 0.9,
  fl: 0.3, fs: 1.5, bl: 0.26, bs: 1.25, fx: 0.05, ph: 0.6, eye: 0,
  arm: [{ el: [-0.37, 0.24], wr: [-0.42, 0.44], a: Math.PI / 2 + 0.3, curl: 0.3, spread: 0.5 }, { el: [0.34, 0.05], wr: [0.4, -0.13], a: -Math.PI / 2 + 0.3, curl: 0.55, spread: 0.3 }],
  leg: [{ kn: [-0.12, -0.26], ft: [-0.07, -0.44], a: -Math.PI / 2 - 0.3, sole: true }, { kn: [0.2, -0.2], ft: [0.13, -0.42], a: -Math.PI / 2 + 0.5, sole: true }],
};
const KNEES: Sk = {
  ...STILL, sy: 0.08, hip: -0.12, hem: -0.205, hw: 0.25, hy: 0.2, hr: 0.25, fl: 0.24, fs: 0.8, bl: 0.24, bs: 0.8, eye: 0,
  arm: [{ el: [-0.3, 0.08], wr: [-0.33, 0.24], a: Math.PI / 2, curl: 0.4, spread: 0.4 }, { el: [0.3, 0.0], wr: [0.36, 0.08], a: 0.9, curl: 0.4, spread: 0.4 }],
  leg: [{ kn: [-0.11, -0.12], ft: [-0.12, -0.36], a: -Math.PI / 2, sole: true }, { kn: [0.12, -0.12], ft: [0.13, -0.38], a: -Math.PI / 2, sole: true }],
};
function mixS(a: Sk, b: Sk, t: number): Sk {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const o = { ...a };
  for (const k of ["sy", "hip", "hem", "hw", "sw", "bend", "tw", "hx", "hy", "hr", "fl", "fs", "bl", "bs", "fx", "ph", "eye"] as const) o[k] = mix(a[k], b[k], t);
  o.arm = [0, 1].map((i) => { const p = a.arm[i] as Arm, q = b.arm[i] as Arm; return { el: mixP(p.el, q.el, t), wr: mixP(p.wr, q.wr, t), a: mix(p.a, q.a, t), curl: mix(p.curl, q.curl, t), spread: mix(p.spread, q.spread, t) }; }) as [Arm, Arm];
  o.leg = [0, 1].map((i) => { const p = a.leg[i] as Leg, q = b.leg[i] as Leg; return { kn: mixP(p.kn, q.kn, t), ft: mixP(p.ft, q.ft, t), a: t < 0.5 ? p.a : q.a, sole: t < 0.5 ? p.sole : q.sole }; }) as [Leg, Leg];
  return o;
}
/** The arms open wide and close on you, `k` 0 to 0.8 (the hit). */
const reach = (k: number): Sk => (k < 0.4 ? mixS(NEAR, RAISED, k / 0.4) : mixS(RAISED, HIT, (k - 0.4) / 0.4));

interface Look { W: number; skin: string; tip: string; cloth: string; stain: string; trim: string; hairLen: number; hair: string; shine: string; kind: "gown" | "surgery" }
const LOOKS: readonly Look[] = [
  { W: 0.195, skin: "#9aa5a3", tip: "#5b4a4c", cloth: "#c6d2d6", stain: "72,84,82", trim: "#5f8088", hairLen: 1, hair: "#20252d", shine: "92,108,126", kind: "gown" },
  { W: 0.235, skin: "#a39f90", tip: "#4d3d36", cloth: "#b2c4b3", stain: "80,72,48", trim: "#71857a", hairLen: 0.86, hair: "#26241f", shine: "104,98,84", kind: "surgery" },
];

/** A colour, darker: the light does not reach far down under the body. */
const shade = (hex: string, f: number): string => "#" + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * f).toString(16).padStart(2, "0")).join("");
/** One leg from above: foot, shin, thigh, and the leg of the paper shorts. What is nearer the ground is darker and a little smaller. */
function leg(c: G, l: LegPose, m: number, g: number, V: Look, seed: number): void {
  const P = (v: readonly number[]): Pt => [v[0]!, v[1]!];
  const [h, k, a] = [P(l.hip), P(l.knee), P(l.ankle)];
  const near = (z: number): number => clamp01(z / 0.62);
  const big = (z: number): number => g * (0.84 + 0.26 * near(z)), lit = (z: number): string => shade(V.skin, 0.74 + 0.26 * near(z));
  // the foot: its length seen from above follows its pitch; past straight down the sole is up and the toes point back
  const cos = Math.cos(l.pitch), sole = cos < 0, len = Math.max(0.42, Math.abs(cos)), S = 0.125 * big(l.ankle[2]);
  const bent = sole ? Math.atan2(a[0] - k[0], -(a[1] - k[1])) * 0.6 : -l.toes;
  c.save(); c.translate(a[0], a[1]); c.rotate(bent); c.scale(1, (sole ? -1 : 1) * len); bareFoot(c, S, lit(l.ankle[2]), seed, m, sole); c.restore();
  // the shin: thin at the ankle, the calf full and on the outer side; the thigh: fullest near the hip
  const sl = Math.hypot(k[0] - a[0], k[1] - a[1]), hollow = clamp01(sl / 0.25), n: Pt = [((a[1] - k[1]) / (sl || 1)) * -0.012 * m, ((a[0] - k[0]) / (sl || 1)) * 0.012 * m];
  const at = (t: number, o = 0): Pt => { const q = mixP(k, a, t); return [q[0] + n[0] * o * hollow, q[1] + n[1] * o * hollow]; };
  const gk = big(l.knee[2]), ga = big(l.ankle[2]);
  limb(c, [k, at(0.3, 1.6), at(0.68, 0.6), a], [0.094 * gk, 0.118 * gk, 0.078 * ga, 0.056 * ga], lit((l.knee[2] + l.ankle[2] * 2) / 3), seed + 1);
  seam(c, a, 0.024 * ga, lit(l.ankle[2]));
  const behind = sole || l.ankle[1] < l.knee[1]; // seen from behind: calf and heel cord; from ahead: the shin's edge
  if (sl > 0.12) { fold(c, behind ? [at(0.12), at(0.32, 0.4), at(0.5)] : [at(0.2), at(0.8)], 0.022, behind ? 0.3 : 0.24, behind ? "44,38,40" : "236,242,242"); if (behind) fold(c, [at(0.62), at(0.97)], 0.016, 0.4, "228,234,230"); }
  if (l.ankle[2] < 0.24) soft(c, mixP(k, a, 0.9)[0], mixP(k, a, 0.9)[1], 0.07, 0.09, "14,16,20", 0.34);
  const t = (u: number): Pt => mixP(h, k, u);
  limb(c, [h, t(0.4), t(0.8), k], [0.16 * g, 0.15 * g, 0.118 * gk, 0.102 * gk], lit(l.knee[2] + 0.12), seed + 2);
  if (l.fwd > 0) { // bent: the kneecap on top
    soft(c, k[0], k[1], 0.04 * gk, 0.038 * gk, "236,240,236", 0.5 * clamp01(l.fwd * 2)); fold(c, [[k[0] - 0.034 * gk, k[1] + 0.03], [k[0], k[1] + 0.044], [k[0] + 0.034 * gk, k[1] + 0.03]], 0.014, 0.4 * clamp01(l.fwd * 2));
  } else fold(c, [[k[0] - 0.036 * gk, k[1] + 0.004], [k[0] + 0.036 * gk, k[1] + 0.004]], 0.018, 0.36, "46,34,36"); // the hollow of the knee
  limb(c, [h, t(0.22), t(0.44)], [0.172 * g, 0.172 * g, 0.162 * g], "#56666b", seed + 3, cloth(seed + 3, "30,30,30"), 0.22);
}
/** A bare foot from the ankle on, toes toward +y: heel, arch, ball, five toes; or its dirty sole. */
function bareFoot(c: G, s: number, skin: string, seed: number, side: number, sole: boolean): void {
  c.save(); c.scale(side, 1); c.translate(0, s * 0.62);
  for (let k = 0; k < 5; k++) { const x = (k - 1.75) * s * 0.215; part(c, (q) => E(q, x, s * (1.02 - Math.pow(k * 0.25, 1.6) * 0.34), s * (k === 0 ? 0.15 : 0.105), s * (k === 0 ? 0.22 : 0.17)), { base: skin, lit: "radial", box: [-s, -s, s, s], hi: 0.2, lo: 0.3, rim: 0.2, line: 0.6 }); }
  const p: Pt[] = [[0, -s * 1.02], [s * 0.3, -s * 0.8], [s * 0.3, -s * 0.2], [s * 0.42, s * 0.5], [s * 0.36, s * 0.78], [-s * 0.1, s * 0.96], [-s * 0.42, s * 0.86], [-s * 0.4, s * 0.45], [-s * 0.24, -s * 0.05], [-s * 0.3, -s * 0.75]];
  const path = smooth(p);
  part(c, path, { base: skin, lit: "radial", box: [-s * 0.5, -s, s * 0.5, s], hi: 0.3, lo: 0.45, rim: 0.3, tex: skinTex(seed, 0.8), line: 1 });
  inside(c, path, () => {
    if (sole) { soft(c, 0, s * 0.6, s * 0.46, s * 0.34, "44,37,31", 0.72); soft(c, 0, -s * 0.72, s * 0.36, s * 0.32, "44,37,31", 0.72); }
    else { fold(c, [[s * 0.02, -s * 0.4], [-s * 0.05, s * 0.6]], s * 0.2, 0.2, "232,238,238"); }
  });
  c.restore();
}

/** The body's own frame: shoulders turn with `tw`, the back bends. */
interface Move {
  s: Sk;
  /** 1 it runs, 0 it stands: the gown opens, the drip bag swings behind. */
  fast: number;
  legs: readonly [LegPose, LegPose];
  /** Its legs run: the shoulders turn against them, the back leans over the foot that is down, a thigh lifts the gown. */
  steps: boolean;
  /** Where the drip bag is while it isn't dragged. */
  bag: Pt;
  /** What of it is drawn. */
  part?: "legs" | "body";
}
function body(c: G, look: number, { s: s0, fast, legs, steps, bag: rest, part: only }: Move): void {
  const V = LOOKS[look] as Look;
  const s = { ...s0 };
  // how far ahead each thigh is (-1 to 1); the shoulders turn against the hips, the back leans over the foot that is down
  const th = steps ? ([legs[0].fwd, legs[1].fwd] as const) : ([0, 0] as const);
  if (steps) {
    s.tw = -0.09 * (th[1] - th[0]);
    s.bend = 0.03 * (legs[1].down ? 1 : legs[0].down ? -1 : 0);
  }
  const seed = 2100 + look * 61;
  const W = V.W * s.sw;
  const kW = V.W / 0.195;
  const midY = (s.sy + s.hip) / 2;
  const SH = (m: number): Pt => [m * (W - 0.035), s.sy - 0.015 + m * s.tw * 0.2];
  const armX = (m: number, p: Pt): Pt => [p[0] + m * (V.W - 0.195), p[1]];

  // what drags behind, on the ground
  if (only !== "legs" && V.kind === "surgery") el(c, "drip", (c) => {
    const w0 = armX(-1, s.arm[0].wr);
    const end: Pt = mixP(rest, [-0.15 + s.fx * 1.6, -0.66], fast);
    const p: Pt[] = [[w0[0], w0[1] - 0.02], [mix(w0[0], end[0], 0.35) - 0.07, mix(w0[1], end[1], 0.4)], [end[0] + 0.05, mix(w0[1], end[1], 0.75)], end];
    limb(c, p, [0.02, 0.02, 0.02, 0.02], "#8f9ea0", seed + 1, null, 0.4);
    c.save(); c.translate(end[0], end[1] - 0.05); c.rotate(mix(-0.5, -s.fx * 5, fast));
    const bag: Pt[] = [[-0.042, 0.06], [0.042, 0.06], [0.047, 0.0], [0.045, -0.075], [-0.045, -0.075], [-0.047, 0.0]];
    part(c, (q) => q.rect(-0.02, -0.105, 0.04, 0.04), { base: "#8d999b", lit: "top", box: [-0.02, -0.105, 0.02, -0.065], line: 0.9 });
    part(c, smooth(bag), { base: "#93a3a4", lit: "top", box: boxOf(bag), hi: 0.4, lo: 0.45, line: 1 });
    inside(c, smooth(bag), () => { soft(c, 0.005, 0.05, 0.05, 0.06, "70,26,24", 0.9); part(c, (q) => q.rect(-0.026, -0.05, 0.052, 0.045), { base: "#c3c2b2", lit: "top", box: [-0.026, -0.05, 0.026, -0.005], line: 0, rim: 0, inner: 0 }); for (const y of [-0.04, -0.028, -0.016]) fold(c, [[-0.018, y], [0.014, y]], 0.005, 0.7, "40,44,50"); });
    c.restore();
  });

  if (only !== "body") el(c, "legs", (c) => {
    const g = kW * 0.5 + 0.5;
    const order = [0, 1].sort((a, b) => legs[a]!.fwd - legs[b]!.fwd);
    for (const i of order) leg(c, legs[i]!, i ? 1 : -1, g, V, seed + 10 + i * 5);
    // the gown's own shade falls on the legs that come out from under it
    c.save(); c.globalCompositeOperation = "source-atop"; for (const m of [-1, 1]) soft(c, m * 0.09, s.hem - 0.02, 0.17, 0.12, "10,12,16", 0.32); c.restore();
  });

  if (only === "legs") return;
  el(c, "arms", (c) => {
    for (const i of [0, 1]) {
      const m = i ? 1 : -1;
      const a = s.arm[i] as Arm;
      const el = armX(m, a.el);
      const wr = armX(m, a.wr);
      const g = V.kind === "surgery" ? 1.12 : 1;
      claw(c, [wr[0] + Math.cos(a.a) * 0.035, wr[1] + Math.sin(a.a) * 0.035], a.a, 0.044 * g, V.skin, V.tip, seed + 30 + i * 40, m, a.spread, a.curl, 1.1);
      limb(c, [SH(m), el, wr], [0.095 * g, 0.066 * g, 0.045 * g], V.skin, seed + 20 + i);
      seam(c, [wr[0] + Math.cos(a.a) * 0.014, wr[1] + Math.sin(a.a) * 0.014], 0.018 * g, V.skin);
      soft(c, el[0], el[1], 0.022, 0.02, "232,238,238", 0.35);
      if (V.kind === "gown" && i === 1) { // hospital wristband
        const b = mixP(el, wr, 0.86); const an = Math.atan2(wr[1] - el[1], wr[0] - el[0]);
        c.save(); c.translate(b[0], b[1]); c.rotate(an); part(c, (q) => q.rect(-0.013, -0.031, 0.026, 0.062), { base: "#7fa3a5", lit: "top", box: [-0.013, -0.031, 0.013, 0.031], hi: 0.4, line: 0.9 }); c.restore();
      }
      if (V.kind === "gown" && i === 0) { const b = mixP(el, wr, 0.45); soft(c, b[0], b[1], 0.03, 0.045, "70,34,62", 0.75); } // the bruise where the needle was
      if (V.kind === "surgery") { // dressings, soaked at the needle
        const q0 = mixP(el, wr, 0.3); const q1 = mixP(el, wr, 0.92);
        limb(c, [q0, mixP(q0, q1, 0.5), q1], [0.082, 0.074, 0.066], "#b0aa98", seed + 26 + i, cloth(seed + 26 + i, "70,20,15"), 0.25);
        const b = mixP(q0, q1, 0.55); soft(c, b[0], b[1], 0.035, 0.04, "74,16,12", i ? 0.35 : 0.9);
      }
    }
  });

  // the bare body: seen through the open gown, or above the sheet
  const back: Pt[] = [[0.0, s.sy + 0.075], [0.1, s.sy + 0.055], [W * 0.86, s.sy + 0.035 + s.tw * 0.15], [W, s.sy - 0.03 + s.tw * 0.18], [W * 0.88, mix(s.sy, s.hip, 0.5)], [W * 0.72 + s.bend, s.hip], [0.08 + s.bend, s.hem + 0.06], [-0.08 + s.bend, s.hem + 0.06], [-W * 0.72 + s.bend, s.hip], [-W * 0.88, mix(s.sy, s.hip, 0.5)], [-W, s.sy - 0.03 - s.tw * 0.18], [-W * 0.86, s.sy + 0.035 - s.tw * 0.15], [-0.1, s.sy + 0.055]];
  el(c, "back", (c) => {
    const p = smooth(back);
    part(c, p, { base: V.skin, lit: "radial", box: boxOf(back), hi: 0.36, lo: 0.6, tex: skinTex(seed + 40, 1.3), rim: 0.3 });
    inside(c, p, () => {
      bonyBack(c, s.bend * 0.4, s.sy + 0.05, s.hip - 0.03, W, s.bend);
      { // paper shorts from the ward
        const y = mix(s.hip, s.sy, 0.22); const sh: Pt[] = [[-W, y], [-W * 0.4, y - 0.012], [0, y - 0.004], [W * 0.4, y - 0.012], [W, y], [W, s.hem], [0.02, s.hem - 0.02], [-W, s.hem]];
        part(c, smooth(sh), { base: "#56666b", lit: "radial", box: boxOf(sh), hi: 0.25, lo: 0.4, rim: 0.2, line: 0.9, tex: cloth(seed + 44, "30,30,30") });
        fold(c, [[s.bend, y], [s.bend, s.hem]], 0.03, 0.4);
      }
    });
  });

  const off = V.kind === "surgery"; // slipped off the +x shoulder
  el(c, "gown", (c) => {
    for (const m of [-1, 1]) {
      const slip = off && m === 1;
      const g0 = mix(0.045, 0.075, fast);
      const q = (x: number, y: number): Pt => [m * x + s.bend * clamp01((s.sy - y) / (s.sy - s.hem)) * 1.4, y + (y > midY ? m * s.tw * 0.18 : 0)];
      const f = th[m > 0 ? 1 : 0];
      const up = Math.max(0, f);
      // the thigh that goes ahead takes the hem with it and pushes the side out; the one that goes back stretches it
      const hem = s.hem + 0.05 * up;
      const flap = 0.012 * up;
      const p: Pt[] = slip
        ? [q(0.05, midY + 0.02), q(W * 0.62, s.sy - 0.055), q(W + 0.012, s.sy - 0.03), q(W + 0.018, s.sy - 0.085), q(W * 0.95, mix(s.sy, hem, 0.5)), q(s.hw * 1.02 + flap, hem + 0.04), q(s.hw * 0.72, hem - 0.015), q(s.hw * 0.42, hem + 0.012), q(g0 + 0.035, hem - 0.004), q(g0 + 0.02, mix(s.sy, hem, 0.62))]
        : [q(0.022, s.sy + 0.052), q(0.09, s.sy + 0.072), q(W * 0.84, s.sy + 0.05), q(W + 0.014, s.sy - 0.0), q(W * 0.97, s.sy - 0.09), q(W * 0.9, mix(s.sy, hem, 0.6)), q(s.hw + flap, hem + 0.045), q(s.hw * 0.78, hem - 0.012), q(s.hw * 0.45, hem + 0.014), q(g0 + 0.03, hem - 0.006), q(g0 + 0.008, mix(s.sy, hem, 0.72)), q(0.034, mix(s.sy, hem, 0.38)), q(0.03, mix(s.sy, hem, 0.2)), q(0.012, s.sy - 0.0)];
      if (!slip) { // the wide short sleeve, open like a bell over the thin arm
        const a = s.arm[m > 0 ? 1 : 0]; const S = SH(m); const e = mixP(S, armX(m, a.el), 0.78);
        limb(c, [[S[0] - m * 0.02, S[1]], mixP(S, e, 0.6), e], [0.125, 0.128, 0.122], V.cloth, seed + 50 + m, cloth(seed + 50 + m, V.stain), 0.24);
        const d = Math.atan2(e[1] - S[1], e[0] - S[0]);
        strokeP(c, (w) => { w.moveTo(e[0] + Math.sin(d) * 0.056 + Math.cos(d) * 0.024, e[1] - Math.cos(d) * 0.056 + Math.sin(d) * 0.024); w.quadraticCurveTo(e[0] + Math.cos(d) * 0.075, e[1] + Math.sin(d) * 0.075, e[0] - Math.sin(d) * 0.056 + Math.cos(d) * 0.024, e[1] + Math.cos(d) * 0.056 + Math.sin(d) * 0.024); }, V.trim, 0.011);
      }
      const path = smooth(p);
      part(c, path, { base: V.cloth, lit: "radial", box: boxOf(p), hi: 0.3, lo: 0.5, tex: cloth(seed + 60 + m, V.stain), rim: 0.3 });
      inside(c, path, () => {
        // folds hang from the shoulder blade and the tie, and open toward the hem
        for (const [u, w, a] of [[0.35, 0.03, 0.4], [0.62, 0.036, 0.46], [0.88, 0.03, 0.4]] as const) {
          fold(c, [q(W * mix(0.45, u, 0.5), s.sy - 0.03), q(W * u + 0.01, midY - 0.03), q(s.hw * u + flap * u, hem)], w, a);
          fold(c, [q(W * mix(0.45, u, 0.5) - 0.022, s.sy - 0.05), q(W * u - 0.02, midY - 0.04), q(s.hw * u - 0.028 + flap * u, hem)], w * 0.6, 0.24, "240,248,248");
        }
        fold(c, [q(0.03, mix(s.sy, s.hem, 0.38)), q(W * 0.5, mix(s.sy, s.hem, 0.34)), q(W, mix(s.sy, s.hem, 0.44))], 0.024, 0.32); // pulled by the waist tie
        soft(c, m * s.hw * 0.6, hem, s.hw * 0.7, 0.07, "44,40,32", 0.6); // the hem is grey from the street
        if (up > 0.05) { // the thigh under the cloth: a soft ridge from the hip toward the knee, its shade on the inner side
          const L = legs[m > 0 ? 1 : 0]!; const h: Pt = [m * 0.09, L.hip[1] - 0.06]; const e: Pt = [m * 0.12, Math.min(L.knee[1], s.sy - 0.05)];
          fold(c, [h, mixP(h, e, 0.5), e], 0.085, 0.42 * up, "240,248,248"); fold(c, [[h[0] - m * 0.05, h[1]], [e[0] - m * 0.06, e[1]]], 0.045, 0.42 * up);
        }
      });
      // bias trim along the open edge
      const e = slip ? [p[8], p[9], p[0]] : [p[9], p[10], p[11], p[12], p[13], p[0]];
      strokeP(c, (w) => { (e as Pt[]).forEach((z, i) => (i ? w.lineTo(z[0], z[1]) : w.moveTo(z[0], z[1]))); }, V.trim, 0.01);
    }
  });
  el(c, "ties", (c) => {
    const y1 = mix(s.sy, s.hem, 0.38);
    const b = s.bend * 0.55;
    limb(c, [[-0.035 + b, y1], [b, y1 - 0.004], [0.035 + b, y1 + 0.002]], [0.012, 0.011, 0.012], V.trim, seed + 70, null);
    const sw = fast * s.fx * 1.5;
    limb(c, [[b, y1], [b - 0.025 + sw, y1 - 0.06], [b - 0.01 + sw * 2, y1 - 0.12]], [0.011, 0.01, 0.008], V.trim, seed + 71, null);
    limb(c, [[b, y1], [b + 0.022 + sw, y1 - 0.045], [b + 0.035 + sw * 1.7, y1 - 0.09]], [0.011, 0.01, 0.008], V.trim, seed + 72, null);
  });

  // hair behind, over the back (over the gown: it hangs outside)
  const r = rng(seed + 80);
  const jit = Array.from({ length: 24 }, () => r() - 0.5);
  const half = V.kind === "surgery";
  const flow = (u: number, t: number): number => s.fx * t * t * 2.2 + 0.014 * Math.sin((s.ph + u * 0.9 + t * 0.7) * TAU) * t;
  el(c, "hair behind", (c) => {
    const n = half ? 6 : 9;
    const L = s.bl * V.hairLen;
    const roots: Pt[] = []; const tips: Pt[] = [];
    for (let i = 0; i < n; i++) {
      const u = half ? -1 + (i / (n - 1)) * 1.1 : (i / (n - 1)) * 2 - 1;
      const a = u * s.bs;
      const l = L * (0.86 - 0.24 * Math.abs(u) + 0.42 * (jit[i] as number));
      const x0 = s.hx + u * 0.088; const y0 = s.hy - 0.03;
      roots.push([x0, y0]);
      tips.push([x0 * 0.9 + Math.sin(a) * l + flow(u, 1), y0 - Math.cos(a) * l]);
    }
    hairMass(c, roots, tips, V.hair, V.shine, seed + 82, 0.32 + 0.3 * Math.max(0, s.bs - 0.6));
  });

  c.save();
  c.translate(s.hx, s.hy);
  c.rotate(s.hr);
  const R = V.kind === "surgery" ? 0.112 : 0.104;
  el(c, "head", (c) => {
    for (const m of [-1, 1]) part(c, (q) => E(q, m * R * 0.95, -0.004, 0.017, 0.028), { base: V.skin, lit: "radial", box: [-R, -R, R, R], hi: 0.25, lo: 0.4, line: 0.9 });
    part(c, (q) => E(q, 0, R * 1.12, R * 0.17, R * 0.2), { base: V.skin, lit: "radial", box: [-0.03, R, 0.03, R * 1.3], hi: 0.3, lo: 0.4, line: 0.9 });
    part(c, (q) => blobPath(q, 0, 0.006, R * 0.9, R * 1.12, seed + 90, 0.03, 48), { base: V.skin, lit: "radial", box: [-R, -R, R, R * 1.1], hi: 0.35, lo: 0.5, tex: skinTex(seed + 90, 1.2) });
    if (s.eye > 0.5) { // the one thing that is not still: an eye on you, through the hair
      const ex = half ? 0.05 : 0.036; const ey = R * 0.8;
      soft(c, ex, ey, 0.045, 0.036, "14,8,10", 0.95);
      part(c, (q) => E(q, ex, ey, 0.0145, 0.0095, -0.2), { base: "#c4c1ae", lit: "radial", box: [ex - 0.015, ey - 0.01, ex + 0.015, ey + 0.01], hi: 0.1, lo: 0.2, rim: 0, inner: 0, line: 0.6 });
      fillP(c, (q) => E(q, ex, ey + 0.002, 0.006, 0.0075), "#15100f");
    }
    if (half) { // shaved for surgery: stubble, and the stapled flap
      soft(c, 0.05, -0.02, 0.07, 0.09, "40,38,34", 0.5);
      const cut: Pt[] = [[0.028, 0.07], [0.082, 0.045], [0.088, -0.03], [0.038, -0.075]];
      fold(c, cut, 0.02, 0.5, "96,30,28");
      limb(c, cut, [0.007, 0.009, 0.009, 0.006], "#4a1512", seed + 92, null, 0.1);
      for (let i = 0; i < 6; i++) { const t = i / 5; const x = 0.03 + 0.06 * Math.sin(t * Math.PI) + 0.008 * t; const y = mix(0.068, -0.072, t); const d = (t - 0.5) * 2.4; strokeP(c, (q) => { q.moveTo(x - Math.cos(d) * 0.013, y + Math.sin(d) * 0.013); q.lineTo(x + Math.cos(d) * 0.013, y - Math.sin(d) * 0.013); }, "#aeb4b8", 0.0055); }
    }
  });
  el(c, "hair over face", (c) => {
    const cap = (q: G): void => { if (half) blobPath(q, -0.04, -0.008, 0.072, R * 1.1, seed + 93, 0.06, 40); else blobPath(q, 0, -0.012, R * 1.02, R * 1.08, seed + 93, 0.05, 48); };
    const wide = s.fs > 1; // fallen: more and thinner points
    const n = wide ? 14 : half ? 6 : 9;
    const roots: Pt[] = []; const tips: Pt[] = [];
    const mass = (): void => { if (roots.length > 1) hairMass(c, roots, tips, V.hair, V.shine, seed + 95 + roots.length, 0.26 + 0.42 * Math.max(0, s.fs - 0.6), wide ? 6 : 2); roots.length = 0; tips.length = 0; };
    for (let i = 0; i < n; i++) {
      const u = half ? -1 + (i / (n - 1)) * 1.1 : (i / (n - 1)) * 2 - 1;
      if (s.eye > 0.5 && !half && i === 6) { mass(); continue; } // the gap the eye looks through
      const a = u * s.fs * (s.eye > 0.5 && i > 6 ? 0.35 : 1);
      const l = s.fl * Math.sqrt(V.hairLen) * (1 - 0.25 * Math.abs(u) + 0.36 * (jit[i + 9] as number) * (wide ? 1.6 : 1));
      const x0 = u * 0.078 - (half ? 0.012 : 0);
      roots.push([x0, 0.02 + 0.03 * (1 - u * u)]);
      tips.push([x0 * 0.8 + Math.sin(a) * l + 0.012 * Math.sin((u * 2 + s.ph) * 5), 0.06 + Math.cos(a) * l * 0.95]);
    }
    mass();
    part(c, cap, { base: V.hair, lit: "radial", box: [-R, -R, R, R], hi: 0.3, lo: 0.4, rim: 0, inner: 0.15, line: 0 });
    // the wet crown: strands run from the parting
    inside(c, cap, () => { for (let i = 0; i < 9; i++) { const u = i / 8 - 0.5; fold(c, [[0.012 + u * 0.03 - (half ? 0.03 : 0), -0.05 + Math.abs(u) * 0.03], [u * 0.17 - (half ? 0.03 : 0), 0.0], [u * 0.24 - (half ? 0.03 : 0), 0.09]], 0.012, 0.24, i % 2 ? "110,128,148" : "0,0,0"); } });
  });
  c.restore();
}

/** Upright (designer 2026-12-25, 35 D): back, gown and hair are seen shorter, the head is nearer the shoulders. `STILL` always was. */
function upright(o: Sk): Sk {
  const short = (y: number, k: number): number => o.sy + (y - o.sy) * (1 - k);
  return { ...o, hip: short(o.hip, 0.45), hem: short(o.hem, 0.38), hy: short(o.hy, 0.45), bl: o.bl * 0.7, hw: o.hw + 0.02 };
}
/** Its body `t` s into the blow (under 0: it runs), `ph` of the way through the arms' swing. */
function upper(ph: number, t: number): { s: Sk; fast: number } {
  const ease = (x: number): number => { const u = clamp01(x); return u * u * (3 - 2 * u); };
  const e = ease(t / 0.14) * (1 - ease((t - BLOW_S - HELD_S) / (LET_GO_S - HELD_S)));
  return { s: upright(mixS(run(ph), reach((0.8 * clamp01(t / BLOW_S))), e)), fast: 1 - e };
}
/** The arms swing a quarter of a loop behind the feet. */
const SWING = 0.25;
/** Where its hips are (m ahead of its middle), `k` of the way through the blow: the legs hang there. */
export const stalkerHips = (k: number): number => upper(SWING, k * BLOW_S).s.hip;
const RUN_HIPS = stalkerHips(0);

/** Legs that don't run: each as its pose has it, flat on the drawing. */
function posed(s: Sk): readonly [LegPose, LegPose] {
  const one = (i: 0 | 1): LegPose => {
    const l = s.leg[i], m = i ? 1 : -1;
    return { hip: [m * 0.075, s.hip, 0.7], knee: [l.kn[0], l.kn[1], 0.55], ankle: [l.ft[0], l.ft[1], 0.4], pitch: l.sole ? 2.6 : 0.3, fwd: Math.max(-1, Math.min(1, (l.kn[1] - s.hip) / 0.36)), toes: l.sole ? 0 : Math.PI / 2 - l.a, down: false };
  };
  return [one(0), one(1)];
}
const REST: Pt = [-0.2, -0.36];
function moveOf(pose: StalkerPose, k: number): Move {
  if (pose === "run") return { ...upper(k + SWING, 0), legs: runLegs(k, RUN_HIPS), steps: true, bag: REST };
  if (pose === "legs") return { ...upper(SWING, 0), legs: runLegs(k, RUN_HIPS), steps: true, bag: REST, part: "legs" };
  if (pose === "blow") {
    const loop = (k - 1) * BLOW_S * RUN_HZ; // the hands close as a foot lands
    const u = upper(loop + SWING, k * BLOW_S);
    return { ...u, legs: runLegs(loop, u.s.hip), steps: true, bag: [-0.2, -0.42], part: "body" };
  }
  if (pose === "death") {
    const lie = clamp01((k - 0.4) / 0.6);
    const s = k < 0.4 ? mixS(STILL, KNEES, k / 0.4) : mixS(KNEES, DEAD, lie);
    return { s, fast: 0, legs: posed(s), steps: false, bag: mixP(REST, [-0.3, -0.52], lie) };
  }
  if (pose === "near") return { s: NEAR_UP, fast: 0, legs: NEAR_LEGS, steps: false, bag: REST };
  return { s: STILL, fast: 0, legs: posed(STILL), steps: false, bag: REST };
}
const NEAR_UP = upright(NEAR);
/** Caught in a step: its left foot pushes, its right knee is ahead. */
const NEAR_LEGS = runLegs(0.76, NEAR_UP.hip);

/** Look `look` (0 = ST-A) `k` of the way through `pose`: `r` px = the 0.35 m radius, facing +x. */
export function drawStalker(c: G, r: number, look: number, pose: StalkerPose, k: number): void {
  frame(c, r, 0.35, () => body(c, look, moveOf(pose, k)));
}
