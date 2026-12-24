/**
 * The Stalker (Z6). Driving idea: a hospital patient who stands perfectly still when watched.
 * Somebody left the hospital bed as it was: thin gown open at the back, bare feet, hair still wet, grown over the face.
 * Two bodies in one: watched = a closed, upright, dead-straight figure; unwatched = a long, low, running one.
 */
import { artKit, clamp01, layer, TAU, type G, type Pt, type Sprite, type Zombie } from "../lib";
import { bonyBack, boxOf, claw, cloth, fold, foot, hairMass, inside, limb, mix, mixP, rng, seam, smooth, soft } from "./stalker-kit";
const { E, blobPath, fillP, strokeP, part, skinTex } = artKit;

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
  const leg = (m: number): Leg => {
    const f = m * s; // +1 = this foot in front
    const y = -0.2 + f * 0.36;
    return { kn: [m * (0.085 + 0.03 * Math.max(0, m * c)), -0.18 + f * 0.17], ft: [m * 0.09 + 0.02 * c, y], a: f > -0.15 ? Math.PI / 2 : -Math.PI / 2, sole: f <= -0.15 };
  };
  return {
    sy: 0.11, hip: -0.17, hem: -0.36 + 0.015 * Math.abs(c), hw: 0.17 + 0.02 * Math.abs(s), sw: 0.92, bend: 0.025 * s, tw: 0.1 * s,
    hx: 0.01, hy: 0.25, hr: -0.35, fl: 0.21, fs: 0.4, bl: 0.33, bs: 0.34, fx: 0.035 * c, ph, eye: 0,
    arm: [
      { el: [-0.27, -0.03 + 0.02 * s], wr: [-0.27 - 0.025 * c, -0.22 + 0.03 * s], a: -Math.PI / 2 - 0.25 - 0.2 * c, curl: 0.45, spread: 0.3 },
      { el: [0.265, 0.3 - 0.02 * s], wr: [0.17 + 0.01 * c, 0.48 - 0.03 * s], a: Math.PI / 2 + 0.16 + 0.06 * c, curl: 0.12, spread: 0.65 },
    ],
    leg: [leg(-1), leg(1)],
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
const DEAD: Sk = {
  sy: 0.17, hip: -0.16, hem: -0.42, hw: 0.29, sw: 1.04, bend: -0.05, tw: -0.12, hx: -0.02, hy: 0.35, hr: 0.9,
  fl: 0.3, fs: 1.5, bl: 0.26, bs: 1.25, fx: 0.05, ph: 0.6, eye: 0,
  arm: [{ el: [-0.37, 0.24], wr: [-0.42, 0.44], a: Math.PI / 2 + 0.3, curl: 0.3, spread: 0.5 }, { el: [0.34, 0.05], wr: [0.4, -0.13], a: -Math.PI / 2 + 0.3, curl: 0.55, spread: 0.3 }],
  leg: [{ kn: [-0.12, -0.42], ft: [-0.07, -0.6], a: -Math.PI / 2 - 0.3, sole: true }, { kn: [0.2, -0.36], ft: [0.13, -0.58], a: -Math.PI / 2 + 0.5, sole: true }],
};
const KNEES: Sk = {
  ...STILL, sy: 0.08, hip: -0.12, hem: -0.3, hw: 0.25, hy: 0.2, hr: 0.25, fl: 0.24, fs: 0.8, bl: 0.24, bs: 0.8, eye: 0,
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
function pose(id: string, k: number): Sk {
  if (id === "run") return run(k);
  if (id === "near") return NEAR;
  if (id === "strike") return k < 0.4 ? mixS(NEAR, RAISED, k / 0.4) : k <= 0.8 ? mixS(RAISED, HIT, (k - 0.4) / 0.4) : mixS(HIT, NEAR, ((k - 0.8) / 0.2) * 0.35);
  if (id === "death") return k < 0.4 ? mixS(STILL, KNEES, k / 0.4) : mixS(KNEES, DEAD, (k - 0.4) / 0.6);
  return STILL;
}

interface Look { W: number; skin: string; tip: string; cloth: string; stain: string; trim: string; hairLen: number; hair: string; shine: string; kind: "gown" | "surgery" | "sheet" }
const LOOKS: readonly Look[] = [
  { W: 0.195, skin: "#9aa5a3", tip: "#5b4a4c", cloth: "#c6d2d6", stain: "72,84,82", trim: "#5f8088", hairLen: 1, hair: "#20252d", shine: "92,108,126", kind: "gown" },
  { W: 0.235, skin: "#a39f90", tip: "#4d3d36", cloth: "#b2c4b3", stain: "80,72,48", trim: "#71857a", hairLen: 0.86, hair: "#26241f", shine: "104,98,84", kind: "surgery" },
  { W: 0.2, skin: "#8b97a2", tip: "#3a3a48", cloth: "#d0cec2", stain: "92,82,62", trim: "#8f8d80", hairLen: 1.3, hair: "#1f2329", shine: "88,102,126", kind: "sheet" },
];

/** The body's own frame: shoulders turn with `tw`, the back bends. */
function draw(c: G, look: number, id: string, k: number): void {
  const V = LOOKS[look] as Look;
  const s = pose(id, k);
  const seed = 2100 + look * 61;
  const W = V.W * s.sw;
  const kW = V.W / 0.195;
  const midY = (s.sy + s.hip) / 2;
  const fast = id === "run";
  const lie = id === "death" ? clamp01((k - 0.4) / 0.6) : 0;
  const SH = (m: number): Pt => [m * (W - 0.035), s.sy - 0.015 + m * s.tw * 0.2];
  const armX = (m: number, p: Pt): Pt => [p[0] + m * (V.W - 0.195), p[1]];

  // what drags behind, on the ground
  if (V.kind === "surgery") layer(c, "drip", (c) => {
    const w0 = armX(-1, s.arm[0].wr);
    const end: Pt = fast ? [-0.15 + s.fx * 1.6, -0.66] : lie > 0 ? mixP([-0.2, -0.36], [-0.3, -0.52], lie) : [-0.2, -0.36];
    const p: Pt[] = [[w0[0], w0[1] - 0.02], [mix(w0[0], end[0], 0.35) - 0.07, mix(w0[1], end[1], 0.4)], [end[0] + 0.05, mix(w0[1], end[1], 0.75)], end];
    limb(c, p, [0.02, 0.02, 0.02, 0.02], "#8f9ea0", seed + 1, null, 0.4);
    c.save(); c.translate(end[0], end[1] - 0.05); c.rotate(fast ? -s.fx * 5 : -0.5);
    const bag: Pt[] = [[-0.042, 0.06], [0.042, 0.06], [0.047, 0.0], [0.045, -0.075], [-0.045, -0.075], [-0.047, 0.0]];
    part(c, (q) => q.rect(-0.02, -0.105, 0.04, 0.04), { base: "#8d999b", lit: "top", box: [-0.02, -0.105, 0.02, -0.065], line: 0.9 });
    part(c, smooth(bag), { base: "#93a3a4", lit: "top", box: boxOf(bag), hi: 0.4, lo: 0.45, line: 1 });
    inside(c, smooth(bag), () => { soft(c, 0.005, 0.05, 0.05, 0.06, "70,26,24", 0.9); part(c, (q) => q.rect(-0.026, -0.05, 0.052, 0.045), { base: "#c3c2b2", lit: "top", box: [-0.026, -0.05, 0.026, -0.005], line: 0, rim: 0, inner: 0 }); for (const y of [-0.04, -0.028, -0.016]) fold(c, [[-0.018, y], [0.014, y]], 0.005, 0.7, "40,44,50"); });
    c.restore();
  });
  if (V.kind === "sheet") layer(c, "train", (c) => {
    const L = fast ? 0.33 : lie > 0 ? mix(0.13, 0.2, lie) : 0.13;
    const y = s.hem;
    const fx = s.fx * 1.4 + s.bend;
    const p: Pt[] = [[-s.hw * 0.85, y + 0.1], [s.hw * 0.85, y + 0.1], [s.hw * 0.95 + fx * 0.3, y - L * 0.35], [0.13 + fx, y - L * 0.8], [0.06 + fx * 1.4, y - L], [-0.03 + fx, y - L * 0.82], [-0.1 + fx, y - L * 0.95], [-s.hw * 0.9 + fx * 0.3, y - L * 0.3]];
    part(c, smooth(p), { base: "#b9b6a8", lit: "radial", box: boxOf(p), hi: 0.25, lo: 0.5, tex: cloth(seed + 5, V.stain), rim: 0.25 });
    inside(c, smooth(p), () => { for (const u of [-0.55, -0.15, 0.3, 0.7]) { fold(c, [[u * s.hw, y + 0.08], [u * s.hw * 0.8 + fx * 0.5, y - L * 0.5], [u * 0.12 + fx, y - L]], 0.034, 0.42); fold(c, [[u * s.hw + 0.03, y + 0.08], [u * s.hw * 0.8 + 0.028 + fx * 0.5, y - L * 0.5]], 0.018, 0.22, "240,244,240"); } soft(c, fx, y - L * 0.95, 0.2, 0.1, "46,40,32", 0.6); });
  });

  layer(c, "legs", (c) => {
    const o = [...s.leg.keys()].sort((a, b) => (s.leg[a] as Leg).ft[1] - (s.leg[b] as Leg).ft[1]);
    for (const i of o) {
      const l = s.leg[i] as Leg;
      const m = i ? 1 : -1;
      const g = kW * 0.5 + 0.5;
      foot(c, [l.ft[0] + Math.cos(l.a) * 0.045, l.ft[1] + Math.sin(l.a) * 0.045], l.a, 0.075 * g, V.skin, seed + 10 + i, l.a > 0 ? m : -m, l.sole);
      limb(c, [[m * 0.075, s.hip], l.kn, l.ft], [0.12 * g, 0.085 * g, 0.052 * g], V.skin, seed + 12 + i);
      seam(c, [l.ft[0], l.ft[1] + Math.sin(l.a) * 0.018], 0.021 * g, V.skin);
      if (V.kind === "sheet" && i === 0) { // the mortuary tag, tied to the big toe
        const a = l.a; const t: Pt = [l.ft[0] + Math.cos(a) * 0.13, l.ft[1] + Math.sin(a) * 0.13];
        c.save(); c.translate(t[0], t[1]); c.rotate(a + 0.5); part(c, (q) => q.rect(0, -0.02, 0.07, 0.04), { base: "#b59f76", lit: "top", box: [0, -0.02, 0.07, 0.02], line: 0.9 }); c.restore();
      }
    }
  });

  layer(c, "arms", (c) => {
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
  layer(c, "back", (c) => {
    const p = smooth(back);
    part(c, p, { base: V.skin, lit: "radial", box: boxOf(back), hi: 0.36, lo: 0.6, tex: skinTex(seed + 40, 1.3), rim: 0.3 });
    inside(c, p, () => {
      bonyBack(c, s.bend * 0.4, s.sy + 0.05, s.hip - 0.03, W, s.bend);
      if (V.kind !== "sheet") { // paper shorts from the ward
        const y = mix(s.hip, s.sy, 0.22); const sh: Pt[] = [[-W, y], [-W * 0.4, y - 0.012], [0, y - 0.004], [W * 0.4, y - 0.012], [W, y], [W, s.hem], [0.02, s.hem - 0.02], [-W, s.hem]];
        part(c, smooth(sh), { base: "#56666b", lit: "radial", box: boxOf(sh), hi: 0.25, lo: 0.4, rim: 0.2, line: 0.9, tex: cloth(seed + 44, "30,30,30") });
        fold(c, [[s.bend, y], [s.bend, s.hem]], 0.03, 0.4);
      }
      if (V.kind === "sheet") for (const m of [-1, 1]) soft(c, m * W * 0.55, midY - 0.03, W * 0.5, 0.1, "92,48,88", 0.5); // blood settled where it lay on the table
    });
  });

  if (V.kind !== "sheet") {
    const off = V.kind === "surgery"; // slipped off the +x shoulder
    layer(c, "gown", (c) => {
      for (const m of [-1, 1]) {
        const slip = off && m === 1;
        const g0 = fast ? 0.075 : 0.045;
        const q = (x: number, y: number): Pt => [m * x + s.bend * clamp01((s.sy - y) / (s.sy - s.hem)) * 1.4, y + (y > midY ? m * s.tw * 0.18 : 0)];
        const flap = fast ? 0.03 * Math.sin(k * TAU * 2 + m) : 0;
        const p: Pt[] = slip
          ? [q(0.05, midY + 0.02), q(W * 0.62, s.sy - 0.055), q(W + 0.012, s.sy - 0.03), q(W + 0.018, s.sy - 0.085), q(W * 0.95, mix(s.sy, s.hem, 0.5)), q(s.hw * 1.02 + flap, s.hem + 0.04), q(s.hw * 0.72, s.hem - 0.015), q(s.hw * 0.42, s.hem + 0.012), q(g0 + 0.035, s.hem - 0.004), q(g0 + 0.02, mix(s.sy, s.hem, 0.62))]
          : [q(0.022, s.sy + 0.052), q(0.09, s.sy + 0.072), q(W * 0.84, s.sy + 0.05), q(W + 0.014, s.sy - 0.0), q(W * 0.97, s.sy - 0.09), q(W * 0.9, mix(s.sy, s.hem, 0.6)), q(s.hw + flap, s.hem + 0.045), q(s.hw * 0.78, s.hem - 0.012), q(s.hw * 0.45, s.hem + 0.014), q(g0 + 0.03, s.hem - 0.006), q(g0 + 0.008, mix(s.sy, s.hem, 0.72)), q(0.034, mix(s.sy, s.hem, 0.38)), q(0.03, mix(s.sy, s.hem, 0.2)), q(0.012, s.sy - 0.0)];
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
            fold(c, [q(W * mix(0.45, u, 0.5), s.sy - 0.03), q(W * u + 0.01, midY - 0.03), q(s.hw * u + flap * u, s.hem)], w, a);
            fold(c, [q(W * mix(0.45, u, 0.5) - 0.022, s.sy - 0.05), q(W * u - 0.02, midY - 0.04), q(s.hw * u - 0.028 + flap * u, s.hem)], w * 0.6, 0.24, "240,248,248");
          }
          fold(c, [q(0.03, mix(s.sy, s.hem, 0.38)), q(W * 0.5, mix(s.sy, s.hem, 0.34)), q(W, mix(s.sy, s.hem, 0.44))], 0.024, 0.32); // pulled by the waist tie
          soft(c, m * s.hw * 0.6, s.hem, s.hw * 0.7, 0.07, "44,40,32", 0.6); // the hem is grey from the street
        });
        // bias trim along the open edge
        const e = slip ? [p[8], p[9], p[0]] : [p[9], p[10], p[11], p[12], p[13], p[0]];
        strokeP(c, (w) => { (e as Pt[]).forEach((z, i) => (i ? w.lineTo(z[0], z[1]) : w.moveTo(z[0], z[1]))); }, V.trim, 0.01);
      }
    });
    layer(c, "ties", (c) => {
      const y1 = mix(s.sy, s.hem, 0.38);
      const b = s.bend * 0.55;
      limb(c, [[-0.035 + b, y1], [b, y1 - 0.004], [0.035 + b, y1 + 0.002]], [0.012, 0.011, 0.012], V.trim, seed + 70, null);
      const sw = fast ? s.fx * 1.5 : 0;
      limb(c, [[b, y1], [b - 0.025 + sw, y1 - 0.06], [b - 0.01 + sw * 2, y1 - 0.12]], [0.011, 0.01, 0.008], V.trim, seed + 71, null);
      limb(c, [[b, y1], [b + 0.022 + sw, y1 - 0.045], [b + 0.035 + sw * 1.7, y1 - 0.09]], [0.011, 0.01, 0.008], V.trim, seed + 72, null);
    });
  } else {
    layer(c, "sheet", (c) => {
      const y = s.sy - 0.055;
      const b = s.bend;
      const p: Pt[] = [[-W * 0.9, y - 0.012], [-W * 0.4, y - 0.045], [W * 0.3, y - 0.035], [W * 0.8, y - 0.005], [W + 0.012, y - 0.02], [W * 0.98 + b * 0.5, midY - 0.05], [s.hw * 1.03 + b, s.hem + 0.05], [s.hw * 0.6 + b, s.hem - 0.012], [0.02 + b, s.hem + 0.012], [-s.hw * 0.55 + b, s.hem - 0.018], [-s.hw * 1.02 + b, s.hem + 0.045], [-W * 0.98 + b * 0.5, midY - 0.05], [-W - 0.012, y - 0.035]];
      const path = smooth(p);
      part(c, path, { base: V.cloth, lit: "radial", box: boxOf(p), hi: 0.32, lo: 0.52, tex: cloth(seed + 60, V.stain), rim: 0.3 });
      inside(c, path, () => {
        const kx = W * 0.62; const ky = y - 0.035; // every fold starts at the knot
        for (const [tx, ty, w] of [[-W, y - 0.045, 0.026], [-W * 0.95, midY - 0.07, 0.032], [-s.hw * 0.7, s.hem + 0.02, 0.036], [-s.hw * 0.12, s.hem, 0.036], [s.hw * 0.45, s.hem, 0.032], [s.hw * 0.95, s.hem + 0.04, 0.026]] as const) {
          const mx = mix(kx, tx, 0.5) + 0.02; const my = mix(ky, ty, 0.5) - 0.018;
          fold(c, [[kx, ky], [mx, my], [tx + b, ty]], w, 0.46);
          fold(c, [[kx - 0.01, ky + 0.02], [mx, my + 0.024], [tx + b, ty + 0.03]], w * 0.6, 0.24, "246,248,240");
        }
        soft(c, -W * 0.3, s.hem + 0.05, 0.1, 0.07, "88,62,40", 0.5);
        soft(c, 0, s.hem - 0.02, s.hw * 1.2, 0.06, "44,40,32", 0.55);
      });
      // the twisted knot it was tied with
      limb(c, [[W * 0.62, y - 0.03], [W * 0.78, y - 0.085], [W * 0.68 + s.fx, y - 0.15]], [0.034, 0.03, 0.02], "#b3b0a4", seed + 62, cloth(seed + 62, V.stain));
      limb(c, [[W * 0.62, y - 0.03], [W * 0.48, y - 0.07], [W * 0.42 + s.fx, y - 0.115]], [0.03, 0.026, 0.016], "#b3b0a4", seed + 63, cloth(seed + 63, V.stain));
      part(c, (q) => blobPath(q, W * 0.62, y - 0.03, 0.03, 0.026, seed + 64, 0.15, 24), { base: V.cloth, lit: "radial", box: [W * 0.62 - 0.03, y - 0.06, W * 0.62 + 0.03, y], hi: 0.35, line: 0.9 });
    });
  }

  // hair behind, over the back (over the gown: it hangs outside)
  const r = rng(seed + 80);
  const jit = Array.from({ length: 24 }, () => r() - 0.5);
  const half = V.kind === "surgery";
  const flow = (u: number, t: number): number => s.fx * t * t * 2.2 + 0.014 * Math.sin((s.ph + u * 0.9 + t * 0.7) * TAU) * t;
  layer(c, "hair behind", (c) => {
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
  layer(c, "head", (c) => {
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
  layer(c, "hair over face", (c) => {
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

// ───────────────────────────── the actions ─────────────────────────────
interface Beat { x: number; seen: boolean; face: number; pose: "run" | "still" | "near" | "strike" | "death"; k: number }
const PI = Math.PI;
/** Smooth turn of the survivor between two headings. */
const turn = (t: number, a: number, b: number, from: number, to: number): number => { const x = clamp01((t - a) / (b - a)); return mix(from, to, x * x * (3 - 2 * x)); };
/** Half-angle of the "facing" cone in the sketch. */
const HALF = 0.62;
const off = (f: number): number => { const d = Math.abs(((f - PI) % TAU + TAU + PI) % TAU - PI); return d; };
/** The rule itself, integrated: runs at 5 m/s from `x0` while the cone (heading `face(t)`) is not on it, stops `gap` before the survivor at `sx`. */
function rule(t: number, x0: number, sx: number, face: (t: number) => number, gap: number): { x: number; seen: boolean } {
  let x = x0;
  const dt = 0.02;
  for (let q = 0; q < t - 1e-9; q += dt) if (off(face(q)) > HALF) x = Math.min(sx - gap, x + 5 * Math.min(dt, t - q));
  return { x, seen: off(face(t)) <= HALF };
}
function cone(g: G, x: number, y: number, f: number, seen: boolean, L = 7): void {
  g.save(); g.translate(x, y); g.rotate(f);
  const q = g.createRadialGradient(0, 0, 0.4, 0, 0, L);
  const a = seen ? 0.3 : 0.16;
  q.addColorStop(0, `rgba(226,232,238,${a})`); q.addColorStop(1, "rgba(226,232,238,0)");
  g.fillStyle = q; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, L, -HALF, HALF); g.closePath(); g.fill();
  g.strokeStyle = `rgba(226,232,238,${seen ? 0.4 : 0.2})`; g.lineWidth = 0.03;
  g.beginPath(); g.moveTo(L * 0.8 * Math.cos(HALF), -L * 0.8 * Math.sin(HALF)); g.lineTo(0, 0); g.lineTo(L * 0.8 * Math.cos(HALF), L * 0.8 * Math.sin(HALF)); g.stroke();
  g.restore();
}
function shots(g: G, t: number, from: number, to: number, x: number, y: number, f: number, L: number): void {
  if (t < from || t > to) return;
  const p = ((t - from) % 0.2) / 0.2;
  if (p > 0.45) return;
  g.save(); g.translate(x, y); g.rotate(f); g.strokeStyle = `rgba(255,236,190,${0.8 - p})`; g.lineWidth = 0.05;
  g.beginPath(); g.moveTo(0.8, 0.12); g.lineTo(L, 0.05); g.stroke(); g.restore();
}
// A: the rule. Two looks away, two steps closer.
const SX = 2.9;
const faceA = (t: number): number => (t < 2.6 ? turn(t, 1.3, 1.6, PI, 0.35) + turn(t, 2.1, 2.4, 0, PI - 0.35) : t < 5 ? turn(t, 3.8, 4.1, PI, 5.5) - turn(t, 4.35, 4.65, 0, 5.5 - PI) : PI);
const beatA = (t: number): Beat => { const b = rule(t, -4.3, SX, faceA, 1.5); const d = SX - b.x; return { ...b, face: faceA(t), pose: b.seen ? (d < 3 ? "near" : "still") : "run", k: t * 2.6 }; };
// B: too late.
const faceB = (t: number): number => turn(t, 0.5, 0.8, PI, 0.5) + turn(t, 2.0, 2.25, 0, PI - 0.5);
const beatB = (t: number): Beat => { const b = rule(t, -2.2, 1.7, faceB, 0.98); const hit = 1.42; return t >= hit && t < hit + 0.6 ? { ...b, face: faceB(t), pose: "strike", k: (t - hit) / 0.6 } : { ...b, face: faceB(t), pose: b.seen ? (1.7 - b.x < 3 ? "near" : "still") : "run", k: t * 2.6 }; };
// C: one keeps it in sight and shoots, the other keeps the walkers off.
const DIE = 2.6;
const body = (b: Beat, y = 0): Sprite => ({ frame: b.pose, x: b.x, y, k: b.k });

export const zombie: Zombie = {
  id: "stalker",
  name: "Stalker",
  idea: "A hospital patient who stands perfectly still when watched.",
  sees: "A pale gown with a head of long black wet hair. Watched: a short, straight, closed figure. Not watched: a long low one, one arm already out.",
  does: "80 HP. Stands frozen while a player within 12 m faces it. The moment nobody does, it runs at 5 m/s and hits for 30. Bullets hurt it while it is frozen. One alive at a time, from wave 5.",
  radiusM: 0.35,
  extentM: 0.84,
  looks: [
    { code: "ST-A", name: "Room 9", note: "A young woman in a thin blue-grey gown, open down the back so the spine shows, tied once at the waist. Hospital wristband, a bruise where the needle was." },
    { code: "ST-B", name: "Post-op", note: "A big, bony man who left during his operation. Half his head is shaved, with a stapled cut; the hair that is left covers his face. Gown off one shoulder, dressings on both arms, the drip bag bumping along behind." },
    { code: "ST-C", name: "The one from downstairs", note: "From the hospital morgue. Bare blue-grey shoulders with purple marks where the blood settled, a white sheet knotted round the body and trailing behind, a tag on the toe, the longest hair." },
  ],
  poses: [
    { id: "run", label: "Run", when: "Nobody within 12 m faces it: 5 m/s. The legs and gown fly, the head does not move at all.", frames: 10, loop: true },
    { id: "still", label: "Frozen", when: "A player faces it, 3 to 12 m away. One picture, no breathing: upright, feet turned in, head cocked, one eye through the hair.", frames: 1 },
    { id: "near", label: "Frozen, close", when: "A player faces it from less than 3 m. Caught in mid-lunge, hands at your face. Also one picture.", frames: 1 },
    { id: "strike", label: "Strike", when: "Reaches a player nobody warned: arms open, then both hands close. 30 damage at frame 5 of 6.", frames: 6 },
    { id: "death", label: "Death", when: "At 0 HP. Falls straight down like dropped washing, the hair spreads on the street.", frames: 6 },
  ],
  elements: {
    drip: "ST-B only. He pulled the stand over but not the needle: the bag follows him. On the ground, so under everything; joined to the left arm's dressing.",
    train: "ST-C only. The end of the sheet he was covered with, dragging on the street behind, so under the legs' owner and dirty at the tip.",
    legs: "Bare, because patients have no shoes. Under the gown: only what sticks out of the hem shows. Dirty soles when a foot kicks back. ST-C has the morgue tag on the toe.",
    arms: "Thin and bony, longer than they should be, hands open. Under the sleeves. Straight down when watched; one out and one dragged when not. Dressings and wristband sit on the forearm because that is where a hospital puts them.",
    back: "The bare back: shoulder blades, ribs and spine under thin skin. Under the cloth, seen where the gown is open (or above the sheet).",
    gown: "A hospital gown opens at the back, and from above the back is what we see. Two halves over the skin; folds hang from the shoulders and spread to a hem dirty from the street.",
    ties: "What holds the two halves together: one bow at the waist, across the gap, so on top of the gown. Its ends fly when it runs.",
    sheet: "ST-C only. Wound round the body under the arms and knotted at one side; every fold starts at that knot. Over the back and the legs.",
    "hair behind": "Wet and heavy: hangs over the gown when still, streams along the back when running. Over the cloth, because it is outside it.",
    head: "Bowed and cocked to one side. Under the hair, so only an ear, the nose and one eye show. The eye shows only when it is watched.",
    "hair over face": "The tell. Falls forward from the crown over the whole face, so it is the top layer. The gap over one eye opens only when it stands still.",
  },
  actions: [
    {
      id: "rule", name: "It moves when you look away",
      goal: "Look at it and it is a statue; look away for half a second and it is three metres closer.",
      seconds: 6.4, view: [5, 2.3],
      keys: [[0.8, "Watched at 7 m: a statue"], [1.95, "Back turned: it runs"], [3.2, "Watched again: much closer"], [4.35, "Turned away again"], [5.6, "Caught at 1.5 m, hands up"]],
      parts: [
        ["Body", "Upright and closed when seen, low and long when not. No frame in between: it snaps, so you never see it change."],
        ["Head", "Keeps the same angle all the time, running or not. That is what looks wrong."],
        ["Hair, gown, ties", "Stream when it runs. Hang dead straight the moment it is seen: no settling."],
        ["Eye", "Shows only when it stands still."],
        ["Survivor's cone", "Sketch of what counts as facing it. Bright when the Stalker is in it."],
        ["Sound (game)", "Bare feet slapping when it runs; silence the moment you turn. Not drawn, but half of the effect."],
      ],
      stage: (t) => [body(beatA(t)), { frame: "ref:survivor", x: SX, y: 0, rot: faceA(t) }, { frame: "ref:walker", x: 4.75 - t * 0.12, y: 1.2, rot: PI + 0.5, k: t }, { frame: "ref:walker", x: 4.6 - t * 0.1, y: -1.4, rot: PI - 0.5, k: t + 0.4 }],
      under: (g, t) => { const b = beatA(t); cone(g, SX, 0, b.face, b.seen); },
      over: (g, t) => { shots(g, t, 1.6, 2.1, SX, 0, 0.35, 1.9); shots(g, t, 4.1, 4.35, SX, 0, 5.5, 1.9); },
    },
    {
      id: "strike", name: "Strike",
      goal: "You looked away for one second too long: it is on you and it hurts (30).",
      seconds: 2.6, view: [3.2, 1.7],
      keys: [[0.4, "Watched at 4 m"], [1.1, "Back turned: running"], [1.66, "Arms open"], [1.93, "Both hands close: 30"], [2.4, "He turns: frozen in his face"]],
      parts: [
        ["Arms", "Open wide first (0.25 s, the only warning), then both close together."],
        ["Hair", "Thrown forward by the stop, on the same moment as the hit."],
        ["Legs", "Stop. All the weight goes into the hands."],
        ["After", "If you face it, it freezes again in the lunge. You can shoot it there."],
      ],
      stage: (t) => { const b = beatB(t); const h = t > 1.9 ? 0.22 * Math.min(1, (t - 1.9) / 0.12) : 0; return [{ frame: "ref:survivor", x: 1.7 + h, y: 0, rot: faceB(t) }, body(b)]; },
      under: (g, t) => { const b = beatB(t); cone(g, 1.7, 0, b.face, b.seen, 5); },
      over: (g, t) => { const p = (t - 1.9) / 0.25; if (p > 0 && p < 1) for (let i = 0; i < 9; i++) { const a = -0.9 + i * 0.22; g.fillStyle = `rgba(120,16,12,${0.8 * (1 - p)})`; g.beginPath(); g.arc(1.4 + Math.cos(a) * (0.1 + p * (0.5 + (i % 3) * 0.2)), Math.sin(a) * (0.1 + p * 0.6), 0.04 + 0.015 * (i % 3), 0, TAU); g.fill(); } },
    },
    {
      id: "beat", name: "How you beat it",
      goal: "One player keeps it in sight and shoots, the other keeps the walkers off.",
      seconds: 4.4, view: [4.4, 2.2],
      keys: [[0.6, "One watches and shoots it"], [1.8, "The other keeps the walkers off"], [DIE + 0.25, "0 HP: the knees go"], [4.1, "Dead: the hair spreads"]],
      parts: [
        ["Watcher", "Never turns. Aiming at it is facing it, so it cannot move while you shoot it."],
        ["Stalker", "Does not react to the bullets. Then everything lets go at once."],
        ["Gown and hair", "Fall last and spread flat."],
      ],
      stage: (t) => [
        t < DIE ? { frame: "still", x: -2.4, y: 0 } : { frame: "death", x: -2.4, y: 0, k: clamp01((t - DIE) / 0.8) },
        { frame: "ref:survivor", x: 2.2, y: 0.35, rot: PI + 0.076 }, { frame: "ref:survivor", x: 3.1, y: -0.65, rot: -0.75 + turn(t, 2.2, 2.5, 0, 1.15) },
        ...(t < 2.1 ? [{ frame: "ref:walker", x: 4.6 - t * 0.3, y: -1.9 + t * 0.2, rot: 2.5, k: t }] : []), { frame: "ref:walker", x: 5.7 - t * 0.35, y: 0.55 - t * 0.1, rot: PI + 0.35, k: t + 0.3 },
      ],
      under: (g, t) => cone(g, 2.2, 0.35, PI + 0.076, t < DIE + 0.8, 6),
      over: (g, t) => { shots(g, t, 0.3, DIE, 2.2, 0.35, PI + 0.076, 4.4); shots(g, t, 0.9, 2.1, 3.1, -0.65, -0.75, 1.7); shots(g, t, 2.7, 4.2, 3.1, -0.65, 0.4, 1.7); },
    },
  ],
  notes: [
    "At 5 m/s it is a little faster than a player (4.5), so you cannot outrun it. That is why turning round has to work every time.",
    "The game must decide what 'faces it' means. The cone in the drawings is about 70 degrees wide; that number is only a sketch.",
    "It must swap from running to frozen in one frame. Any blending would show it moving.",
    "Alone, a player who has walkers on both sides will be hit. Worth a playtest with one player.",
  ],
  draw,
};
