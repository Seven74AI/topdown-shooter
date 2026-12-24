/**
 * The Screamer (story 14.3). Driving idea: the scream tore its own throat open.
 * The head fell back when the throat tore and never came up again, so from above you look straight down into the face
 * and the open mouth. Everything else is what a scream does to a thin body: ribs pushed out, arms thrown back.
 */
import { artKit, clamp01, layer, px, ramp, ring, TAU, type G, type Pt, type Sprite, type Zombie } from "../lib";
import { boxOf, claw, cloth, fold, foot, hairMass, inside, limb, mix, mixP, rng, seam, smooth, soft } from "./stalker-kit";
const { E, blobPath, fillP, strokeP, part, skinTex } = artKit;

interface Arm { el: Pt; wr: Pt; a: number; curl: number; spread: number }
interface Leg { ft: Pt; a: number }
interface Sk {
  /** jaw 0 (hangs) – 1 (torn right open); chest swell 0–1; raw red in the throat 0–1. */
  jaw: number; swell: number; raw: number;
  /** head centre, turn; how far the whole body arches back. */
  hx: number; hy: number; hr: number; arch: number; tw: number;
  hair: number;
  arm: [Arm, Arm]; leg: [Leg, Leg];
}
const H = Math.PI / 2;
function walk(ph: number): Sk {
  const s = Math.sin(ph * TAU);
  const c = Math.cos(ph * TAU);
  return {
    jaw: 0.3 + 0.08 * c, swell: 0.1, raw: 0, hx: 0.02 * s, hy: -0.092 + 0.008 * Math.abs(c), hr: 0.13 * s + 0.06, arch: 0, tw: 0.09 * s, hair: 0,
    arm: [
      { el: [-0.265, -0.06 - 0.05 * s], wr: [-0.285, -0.2 - 0.075 * s], a: -H - 0.12 + 0.12 * c, curl: 0.4, spread: 0.3 },
      { el: [0.265, -0.06 + 0.05 * s], wr: [0.285, -0.2 + 0.075 * s], a: -H + 0.12 + 0.12 * c, curl: 0.4, spread: 0.3 },
    ],
    leg: [{ ft: [-0.085, 0.07 - 0.2 * s], a: H + 0.12 }, { ft: [0.085, 0.07 + 0.2 * s], a: H - 0.12 }],
  };
}
const STAND: Sk = {
  jaw: 0.3, swell: 0.1, raw: 0, hx: 0, hy: -0.092, hr: 0.06, arch: 0, tw: 0, hair: 0,
  arm: [{ el: [-0.265, -0.06], wr: [-0.285, -0.2], a: 3 * H - 0.12, /* +360°: the hand turns outward on its way up */ curl: 0.4, spread: 0.3 }, { el: [0.265, -0.06], wr: [0.285, -0.2], a: -H + 0.12, curl: 0.4, spread: 0.3 }],
  leg: [{ ft: [-0.12, 0.1], a: H + 0.25 }, { ft: [0.12, 0.1], a: H - 0.25 }],
};
/** The breath in: chest pumped up, elbows dragged back, hands clawed at nothing. */
const FULL: Sk = {
  jaw: 0.72, swell: 1, raw: 0.75, hx: 0, hy: -0.125, hr: 0, arch: 0.7, tw: 0, hair: 0.4,
  arm: [{ el: [-0.34, -0.1], wr: [-0.44, 0.04], a: H + 0.7, curl: 0.75, spread: 0.7 }, { el: [0.34, -0.1], wr: [0.44, 0.04], a: H - 0.7, curl: 0.75, spread: 0.7 }],
  leg: [{ ft: [-0.15, 0.15], a: H + 0.35 }, { ft: [0.15, 0.15], a: H - 0.35 }],
};
/** The scream: everything it breathed in goes out; arms flung wide and back. */
const OUT: Sk = {
  jaw: 1, swell: 0.55, raw: 1, hx: 0, hy: -0.14, hr: 0, arch: 1, tw: 0, hair: 1,
  arm: [{ el: [-0.37, -0.07], wr: [-0.52, -0.2], a: H + 2.15, curl: 0, spread: 1 }, { el: [0.37, -0.07], wr: [0.52, -0.2], a: H - 2.15, curl: 0, spread: 1 }],
  leg: [{ ft: [-0.17, 0.15], a: H + 0.4 }, { ft: [0.17, 0.15], a: H - 0.4 }],
};
/** Shot before it could scream: hands go to the throat, the air leaves through the hole. */
const CHOKE: Sk = {
  jaw: 0.5, swell: 0, raw: 0.15, hx: 0.03, hy: -0.07, hr: 0.35, arch: 0, tw: 0.08, hair: 0.3,
  arm: [{ el: [-0.3, 0.06], wr: [-0.1, 0.19], a: -0.25, curl: 0.6, spread: 0.4 }, { el: [0.31, 0.04], wr: [0.13, 0.2], a: Math.PI + 0.25, curl: 0.6, spread: 0.4 }],
  leg: [{ ft: [-0.12, 0.16], a: H + 0.3 }, { ft: [0.13, 0.02], a: H - 0.4 }],
};
/** On its back, mouth still open. */
const DEAD: Sk = {
  jaw: 0.6, swell: 0, raw: 0, hx: 0.02, hy: -0.225, hr: 0.42, arch: 0, tw: -0.1, hair: 1.6,
  arm: [{ el: [-0.33, -0.05], wr: [-0.42, 0.12], a: H + 0.2, curl: 0.55, spread: 0.4 }, { el: [0.32, -0.2], wr: [0.45, -0.33], a: -H + 0.6, curl: 0.5, spread: 0.4 }],
  leg: [{ ft: [-0.17, 0.57], a: H + 0.5 }, { ft: [0.1, 0.59], a: H - 0.7 }],
};
const KEYS = ["jaw", "swell", "raw", "hx", "hy", "hr", "arch", "tw", "hair"] as const;
function mixS(a: Sk, b: Sk, t: number): Sk {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const o = { ...a };
  for (const k of KEYS) o[k] = mix(a[k], b[k], t);
  o.arm = [0, 1].map((i) => { const p = a.arm[i] as Arm, q = b.arm[i] as Arm; return { el: mixP(p.el, q.el, t), wr: mixP(p.wr, q.wr, t), a: mix(p.a, q.a, t), curl: mix(p.curl, q.curl, t), spread: mix(p.spread, q.spread, t) }; }) as [Arm, Arm];
  o.leg = [0, 1].map((i) => { const p = a.leg[i] as Leg, q = b.leg[i] as Leg; return { ft: mixP(p.ft, q.ft, t), a: mix(p.a, q.a, t) }; }) as [Leg, Leg];
  return o;
}
function pose(id: string, k: number): Sk {
  if (id === "walk") return walk(k);
  if (id === "warn") { const s = mixS(STAND, FULL, k); return { ...s, hr: s.hr + 0.05 * Math.sin(k * 25) }; }
  if (id === "scream") { const q = Math.sin(k * TAU); const s = mixS(OUT, FULL, 0.1 + 0.1 * q); return { ...s, raw: 1, hx: 0.008 * Math.sin(k * TAU + 1), hr: 0.09 * q, tw: 0.04 * Math.cos(k * TAU) }; }
  if (id === "choke") return k < 0.35 ? mixS(FULL, CHOKE, k / 0.35) : mixS(CHOKE, DEAD, (k - 0.35) / 0.65);
  if (id === "death") return k < 0.35 ? mixS(STAND, { ...CHOKE, jaw: 0.3, arm: STAND.arm }, k / 0.35) : mixS({ ...CHOKE, jaw: 0.3, arm: STAND.arm }, DEAD, (k - 0.35) / 0.65);
  return STAND;
}

interface Look { W: number; skin: string; pale: string; tip: string; hair: string; shine: string; kind: "singer" | "referee" | "prophet"; hs: number }
const LOOKS: readonly Look[] = [
  { W: 0.18, skin: "#b0a294", pale: "#b9ac9e", tip: "#5a1f22", hair: "#523626", shine: "124,84,54", kind: "singer", hs: 1.08 },
  { W: 0.215, skin: "#a59a82", pale: "#b0a68f", tip: "#4a3d30", hair: "#33291f", shine: "96,80,62", kind: "referee", hs: 1.13 },
  { W: 0.19, skin: "#a89c93", pale: "#b4aa9f", tip: "#54463c", hair: "#8d8b84", shine: "190,190,182", kind: "prophet", hs: 1.1 },
];

function draw(c: G, look: number, id: string, k: number): void {
  const V = LOOKS[look] as Look;
  const s = pose(id, k);
  const seed = 5200 + look * 71;
  const W = V.W * (1 + 0.06 * s.swell);
  const lie = id === "choke" || id === "death" ? clamp01((k - 0.35) / 0.65) : 0;
  const sy = -0.035 - 0.025 * s.arch - 0.12 * lie; // shoulder line
  const front = 0.172 + 0.035 * s.swell - 0.02 * lie; // where the chest ends in front
  const SH = (m: number): Pt => [m * (W - 0.03), sy + m * s.tw * 0.25];
  const armX = (m: number, p: Pt): Pt => [p[0] + m * (V.W - 0.18), p[1]];
  const dark = V.kind === "singer" ? "#46303a" : V.kind === "referee" ? "#24282d" : "#5a5145";
  const leg = V.kind === "singer" ? V.skin : V.kind === "referee" ? "#2b3036" : "#4a4640";

  layer(c, "legs", (c) => {
    for (const i of [0, 1]) {
      const m = i ? 1 : -1; const l = s.leg[i] as Leg;
      const hip: Pt = [m * 0.075, 0.0 + 0.05 * lie];
      if (V.kind === "singer") { foot(c, l.ft, l.a, 0.07, V.skin, seed + i, m); limb(c, [hip, mixP(hip, l.ft, 0.6), [l.ft[0], l.ft[1] - 0.045]], [0.1, 0.075, 0.046], leg, seed + 4 + i); seam(c, [l.ft[0], l.ft[1] - 0.03], 0.018, V.skin); }
      else {
        c.save(); c.translate(l.ft[0], l.ft[1]); c.rotate(l.a - H); // shoe
        const sh: Pt[] = [[0, -0.09], [0.036, -0.06], [0.036, 0.01], [0.043, 0.065], [0, 0.1], [-0.043, 0.065], [-0.036, 0.01], [-0.036, -0.06]];
        part(c, smooth(sh), { base: V.kind === "referee" ? "#33373c" : "#574332", lit: "radial", box: boxOf(sh), hi: 0.3, lo: 0.45, line: 1 });
        for (const y of [0.0, 0.02, 0.04]) fold(c, [[-0.02, y], [0.02, y]], 0.007, 0.4, V.kind === "referee" ? "220,224,226" : "20,14,10");
        c.restore();
        limb(c, [hip, mixP(hip, l.ft, 0.55), [l.ft[0], l.ft[1] - 0.05]], [0.13, 0.105, 0.08], leg, seed + 4 + i, cloth(seed + 4 + i, "50,30,22"));
      }
    }
  });

  if (V.kind === "singer") layer(c, "skirt", (c) => { // evening dress: the skirt falls from the hips, slit by walking
    const f = front + 0.05 + 0.2 * lie; const sw = s.tw * 0.35;
    const p: Pt[] = [[-W * 0.8, -0.05], [-0.17 + sw, -0.17 + 0.2 * lie], [-0.06 + sw * 1.5, -0.215 + 0.25 * lie], [0.07 + sw * 1.5, -0.2 + 0.25 * lie], [0.18 + sw, -0.15 + 0.2 * lie], [W * 0.95, 0.0], [0.165 - sw, f - 0.07], [0.12 - sw, f - 0.012], [0.05 - sw, f + 0.004], [-0.02 - sw, f - 0.006], [-0.1 - sw, f + 0.002], [-0.16 - sw, f - 0.05]];
    part(c, smooth(p), { base: dark, lit: "radial", box: boxOf(p), hi: 0.35, lo: 0.5, tex: cloth(seed + 9, "30,8,12"), rim: 0.35 });
    inside(c, smooth(p), () => { for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + 0.2; fold(c, [[Math.cos(a) * 0.1, Math.sin(a) * 0.08], [Math.cos(a + 0.1) * 0.22, Math.sin(a + 0.1) * 0.22]], 0.03, 0.3, i % 2 ? "0,0,0" : "170,130,140"); } });
  });
  if (V.kind === "prophet") layer(c, "coat", (c) => { // the long coat hangs open: its skirts swing behind and beside him
    const sw = s.tw * 0.4; const o = 0.03 * s.arch;
    const p: Pt[] = [[-W * 0.7, sy + 0.05], [-W - 0.02, sy - 0.02], [-W - 0.05 - o, sy - 0.12], [-0.235 - o + sw, -0.27 - 0.09 * lie], [-0.2 - o + sw, -0.305 - 0.09 * lie], [-0.1 + sw * 1.5, -0.315 - 0.09 * lie], [-0.012 + sw * 1.5, -0.325 - 0.09 * lie], [0.0 + sw * 1.4, -0.23 - 0.09 * lie], [0.018 + sw * 1.5, -0.32 - 0.09 * lie], [0.11 + sw * 1.5, -0.33 - 0.09 * lie], [0.215 + o + sw, -0.3 - 0.09 * lie], [0.24 + o + sw, -0.26 - 0.09 * lie], [W + 0.05 + o, sy - 0.12], [W + 0.02, sy - 0.02], [W * 0.7, sy + 0.05]];
    part(c, smooth(p), { base: dark, lit: "radial", box: boxOf(p), hi: 0.3, lo: 0.5, tex: cloth(seed + 9, "24,18,12"), rim: 0.3 });
    inside(c, smooth(p), () => { for (const u of [-0.8, -0.4, 0.05, 0.45, 0.85]) fold(c, [[u * W * 0.8, sy - 0.02], [u * (W + 0.02) + sw, -0.18], [u * 0.2 + sw * 1.5, -0.32]], 0.034, 0.36, "0,0,0"); });
  });

  layer(c, "arms", (c) => {
    for (const i of [0, 1]) {
      const m = i ? 1 : -1; const a = s.arm[i] as Arm;
      const el = armX(m, a.el); const wr = armX(m, a.wr);
      claw(c, [wr[0] + Math.cos(a.a) * 0.034, wr[1] + Math.sin(a.a) * 0.034], a.a, 0.042, V.skin, V.tip, seed + 20 + i * 40, m, a.spread, a.curl, 1.05);
      limb(c, [SH(m), el, wr], [0.085, 0.06, 0.042], V.skin, seed + 30 + i);
      seam(c, [wr[0] + Math.cos(a.a) * 0.013, wr[1] + Math.sin(a.a) * 0.013], 0.017, V.skin);
      if (V.kind === "referee") { // short striped sleeve
        const S = SH(m); const e = mixP(S, el, 0.72);
        limb(c, [S, mixP(S, e, 0.5), e], [0.11, 0.108, 0.1], "#c3c4bc", seed + 40 + i, cloth(seed + 40 + i, "70,30,22"));
        const d = Math.atan2(e[1] - S[1], e[0] - S[0]);
        for (const t of [0.52, 0.92]) { const p = mixP(S, e, t); const n: Pt = [-Math.sin(d) * 0.045, Math.cos(d) * 0.045]; strokeP(c, (q) => { q.moveTo(p[0] - n[0], p[1] - n[1]); q.lineTo(p[0] + n[0], p[1] + n[1]); }, "#26292d", 0.022, "butt"); }
      }
      if (V.kind === "prophet") { // coat sleeve, ripped off below the elbow
        const S = SH(m); const e = mixP(el, wr, 0.3);
        limb(c, [S, el, e], [0.125, 0.112, 0.1], dark, seed + 40 + i, cloth(seed + 40 + i, "24,18,12"), 0.24);
        fold(c, [mixP(S, el, 0.5), el], 0.03, 0.35);
      }
      if (V.kind === "singer" && i === 1) { const b = mixP(el, wr, 0.82); const an = Math.atan2(wr[1] - el[1], wr[0] - el[0]); c.save(); c.translate(b[0], b[1]); c.rotate(an); part(c, (q) => q.rect(-0.008, -0.027, 0.016, 0.054), { base: "#a08c50", lit: "top", box: [-0.01, -0.03, 0.01, 0.03], hi: 0.5, line: 0.8 }); c.restore(); }
    }
  });

  // hair falls back and down behind the shoulders: under the trunk's front, over the coat
  if (V.kind !== "prophet") layer(c, "hair", (c) => {
    const r = rng(seed + 50); const n = V.kind === "singer" ? 11 : 9;
    const L = V.kind === "singer" ? 0.2 : 0.085; const fan = V.kind === "singer" ? 0.42 + 0.5 * s.hair : 0.95;
    const cs = Math.cos(s.hr), sn = Math.sin(s.hr);
    const roots: Pt[] = [], tips: Pt[] = [];
    for (let i = 0; i < n; i++) {
      const u = (i / (n - 1)) * 2 - 1; const a = u * fan;
      const l = L * (1 + 0.3 * s.hair) * (0.9 - 0.25 * Math.abs(u) + 0.7 * (r() - 0.5));
      const R: Pt = [u * 0.095, -0.06 - 0.03 * (1 - u * u)];
      const T: Pt = [R[0] + Math.sin(a) * l, -0.115 - Math.cos(a) * l];
      const w = (p: Pt): Pt => [s.hx + p[0] * cs - p[1] * sn, s.hy + p[0] * sn + p[1] * cs];
      roots.push(w(R)); tips.push(w([T[0] - s.tw * 0.25, T[1]]));
    }
    hairMass(c, roots, tips, V.hair, V.shine, seed + 51, 0.5, V.kind === "singer" ? 5 : 2);
  });

  // the trunk, chest pushed up at the sky: we see its front
  const tp: Pt[] = [[0, front], [0.075, front - 0.008], [W * 0.78, front - 0.05], [W * 0.95, front - 0.12], [W + 0.004, sy + 0.02 + s.tw * 0.25], [W * 0.88, sy - 0.05 + s.tw * 0.25], [W * 0.45, sy - 0.085], [0, sy - 0.09], [-W * 0.45, sy - 0.085], [-W * 0.88, sy - 0.05 - s.tw * 0.25], [-W - 0.004, sy + 0.02 - s.tw * 0.25], [-W * 0.95, front - 0.12], [-W * 0.78, front - 0.05], [-0.075, front - 0.008]];
  const trunk = smooth(tp);
  const ribs = (a: number): void => { // the breath pushes the ribs out through the skin
    for (const m of [-1, 1]) for (let i = 0; i < 4; i++) { const y = front - 0.025 - i * 0.034; fold(c, [[m * 0.03, y + 0.012], [m * W * 0.5, y + 0.004], [m * W * 0.9, y - 0.03]], 0.014, a * (0.5 + 0.35 * s.swell)); fold(c, [[m * 0.035, y + 0.026], [m * W * 0.5, y + 0.019]], 0.011, a * 0.4 * (0.5 + s.swell), "245,238,225"); }
    fold(c, [[0, front - 0.01], [0, sy + 0.05]], 0.02, a * 0.4);
  };
  layer(c, "trunk", (c) => {
    part(c, trunk, { base: V.kind === "referee" ? "#c6c7bf" : V.skin, lit: "radial", box: boxOf(tp), hi: 0.38, lo: 0.5, rim: 0.3, tex: V.kind === "referee" ? cloth(seed + 60, "70,30,22") : skinTex(seed + 60, 1.2) });
    inside(c, trunk, () => {
      if (V.kind === "referee") {
        for (let i = -4; i <= 4; i++) { const x = i * 0.056; strokeP(c, (q) => { q.moveTo(x * 1.05, front + 0.02); q.quadraticCurveTo(x * (1.12 + 0.1 * s.swell), 0.05, x * 0.9, sy - 0.1); }, "#24272b", 0.026, "butt"); }
        ribs(0.4);
      } else ribs(1);
      if (V.kind === "singer") { // the bodice, split by the breath
        for (const m of [-1, 1]) {
          const b: Pt[] = [[m * 0.016, front + 0.01], [m * 0.036, front - 0.05], [m * 0.09, front - 0.115], [m * W * 0.84, front - 0.13], [m * (W + 0.02), front - 0.1], [m * W, front - 0.03], [m * 0.09, front + 0.03]];
          part(c, smooth(b), { base: dark, lit: "radial", box: boxOf(b), hi: 0.4, lo: 0.4, rim: 0.3, tex: cloth(seed + 62, "30,8,12"), line: 1 });
          limb(c, [[m * W * 0.8, front - 0.12], [m * W * 0.78, sy + 0.02], [m * W * 0.66, sy - 0.07]], [0.018, 0.016, 0.016], dark, seed + 63, null);
        }
        for (const y of [0.03, 0.065]) strokeP(c, (q) => { q.moveTo(-0.035, front - y); q.lineTo(0.035, front - y + 0.012); }, "#1c1218", 0.007);
      }
      if (V.kind === "prophet") for (const m of [-1, 1]) { // coat fronts, open on bare ribs
        const b: Pt[] = [[m * 0.115, front + 0.03], [m * 0.1, front - 0.06], [m * 0.115, sy + 0.03], [m * 0.075, sy - 0.05], [m * (W + 0.02), sy - 0.08], [m * (W + 0.03), front - 0.05]];
        part(c, smooth(b), { base: dark, lit: "radial", box: boxOf(b), hi: 0.3, lo: 0.4, rim: 0.3, tex: cloth(seed + 62, "24,18,12"), line: 1 });
        fold(c, [[m * 0.135, front], [m * 0.13, front - 0.08], [m * 0.14, sy]], 0.02, 0.3, "210,195,170");
      }
      // blood that ran down from the throat
      soft(c, 0, front - 0.03, 0.075, 0.08, "62,8,7", 0.85);
      for (const [x, l, w] of [[-0.035, 0.05, 0.016], [0.006, 0.07, 0.02], [0.042, 0.035, 0.014]] as const) fold(c, [[x, front - 0.06], [x * 1.2, front - 0.06 + l * 0.6], [x * 1.25, front - 0.03 + l]], w, 0.75, "58,7,6");
    });
    if (V.kind === "prophet") { // THE END, hung on a string round the neck
      c.save(); c.translate(0.0, front + 0.045); c.rotate(s.tw * 0.5 - 0.06);
      const b: Pt[] = [[-0.125, -0.045], [0.12, -0.05], [0.13, 0.05], [0.04, 0.055], [-0.02, 0.048], [-0.128, 0.056]];
      const pb = (q: G): void => { b.forEach((z, i) => (i ? q.lineTo(z[0], z[1]) : q.moveTo(z[0], z[1]))); q.closePath(); };
      part(c, pb, { base: "#9c7f55", lit: "top", box: boxOf(b), hi: 0.3, lo: 0.35, line: 1.1, tex: cloth(seed + 64, "60,30,16") });
      c.save(); c.scale(0.001, 0.001); c.fillStyle = "rgba(28,20,16,0.9)"; c.font = "800 62px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("THE END", 0, 10); c.restore();
      inside(c, pb, () => soft(c, 0.02, -0.045, 0.07, 0.05, "66,10,8", 0.85));
      c.restore();
    }
  });
  if (V.kind === "referee") layer(c, "whistle", (c) => { // blown until the end: cord round the neck, whistle on the chest
    const w: Pt = [0.095 + 0.03 * s.tw * 5, front - 0.03];
    for (const m of [-1, 1]) limb(c, [[m * 0.085, sy + 0.0], [m * 0.08, 0.05], w], [0.012, 0.012, 0.01], "#8a7a3a", seed + 65, null, 0.3);
    part(c, (q) => { E(q, w[0], w[1] + 0.012, 0.021, 0.021); }, { base: "#8e9296", lit: "radial", box: [w[0] - 0.02, w[1] - 0.01, w[0] + 0.02, w[1] + 0.03], hi: 0.6, lo: 0.5, line: 0.9 });
    part(c, (q) => q.rect(w[0] - 0.042, w[1] + 0.012, 0.036, 0.018), { base: "#8e9296", lit: "top", box: [w[0] - 0.04, w[1] + 0.01, w[0], w[1] + 0.03], hi: 0.6, lo: 0.5, line: 0.9 });
  });

  // ── the head, thrown back: chin forward, crown behind. Face up. ──
  const J = s.jaw; const Z = V.hs;
  c.save();
  c.translate(s.hx, s.hy); c.rotate(s.hr); c.scale(Z, Z);
  const chin = 0.135 + 0.06 * J; const mw = 0.05 + 0.02 * J; // mouth half-width
  const top = 0.045 - 0.012 * J;
  layer(c, "throat", (c) => { // stretched neck, torn from the chin down
    const n0 = Math.max(chin + 0.02, (front - s.hy) / Z - 0.035);
    const p: Pt[] = [[-0.062, 0.03], [-0.052, 0.1], [-0.06, n0], [0, n0 + 0.03], [0.06, n0], [0.052, 0.1], [0.062, 0.03]];
    part(c, smooth(p), { base: V.skin, lit: "radial", box: boxOf(p), hi: 0.25, lo: 0.5, tex: skinTex(seed + 70, 1), line: 1 });
    for (const m of [-1, 1]) fold(c, [[m * 0.045, 0.08], [m * 0.035, n0]], 0.016, 0.4, "240,232,220"); // the cords of the neck
    const g: Pt[] = [[0, 0.07], [0.04, 0.1], [0.043, n0 - 0.05], [0.026, n0 - 0.012], [0.008, n0 + 0.012], [-0.014, n0 - 0.008], [-0.036, n0 - 0.04], [-0.043, 0.1]];
    part(c, smooth(g), { base: "#6a1a16", lit: "radial", box: boxOf(g), hi: 0.2, lo: 0.4, rim: 0, inner: 0.3, line: 1.1 });
    inside(c, smooth(g), () => { soft(c, 0, (chin + n0) / 2, 0.028, 0.06, "20,2,2", 0.95); });
  });
  layer(c, "head", (c) => {
    for (const m of [-1, 1]) part(c, (q) => E(q, m * 0.103, -0.02, 0.016, 0.03, m * 0.2), { base: V.skin, lit: "radial", box: [-0.12, -0.05, 0.12, 0.02], hi: 0.25, lo: 0.4, line: 0.9 });
    const p: Pt[] = [[0, -0.135], [0.062, -0.12], [0.098, -0.065], [0.1, -0.005], [0.09 + 0.004 * J, 0.055], [0.066 + 0.014 * J, chin - 0.035], [0.035, chin], [0, chin + 0.006], [-0.035, chin], [-0.066 - 0.014 * J, chin - 0.035], [-0.09 - 0.004 * J, 0.055], [-0.1, -0.005], [-0.098, -0.065], [-0.062, -0.12]];
    const hp = smooth(p);
    part(c, hp, { base: V.pale, lit: "radial", box: boxOf(p), hi: 0.32, lo: 0.42, rim: 0.3, tex: skinTex(seed + 71, 1) });
    inside(c, hp, () => {
      for (const m of [-1, 1]) { // hollow temples and cheeks, stretched by the jaw
        soft(c, m * 0.092, -0.05, 0.034, 0.055, "46,30,38", 0.6);
        soft(c, m * 0.078, 0.055, 0.03, 0.055, "44,20,26", 0.75);
        soft(c, m * 0.056, 0.012, 0.03, 0.018, "250,240,225", 0.4);
      }
      if (V.kind !== "prophet") { const h: Pt[] = [[-0.11, -0.15], [0.11, -0.15], [0.115, -0.04], [0.088, -0.06], [0.06, -0.095], [0.01, -0.1], [-0.05, -0.098], [-0.088, -0.06], [-0.115, -0.04]]; part(c, smooth(h), { base: V.hair, lit: "radial", box: boxOf(h), hi: 0.25, lo: 0.3, rim: 0, inner: 0.1, line: 0 }); for (let i = 0; i < 7; i++) { const u = i / 6 - 0.5; fold(c, [[u * 0.19, -0.075 - 0.03 * (1 - 4 * u * u)], [u * 0.2, -0.15]], 0.014, 0.4, i % 2 ? V.shine : "6,4,3"); } }
      else { soft(c, 0.045, -0.095, 0.035, 0.025, "74,20,16", 0.7); for (const y of [-0.055, -0.07]) fold(c, [[-0.05, y - 0.006], [0, y], [0.05, y - 0.006]], 0.008, 0.3); }
    });
  });
  layer(c, "eyes", (c) => { // rolled up white: it does not need to see
    for (const m of [-1, 1]) {
      soft(c, m * 0.044, -0.017, 0.041, 0.033, "26,10,14", 1);
      soft(c, m * 0.05, 0.004, 0.026, 0.012, "84,30,44", 0.6);
      part(c, (q) => E(q, m * 0.044, -0.018, 0.0165, 0.0088 + 0.0035 * J, m * -0.2), { base: "#a9a490", lit: "radial", box: [m * 0.044 - 0.02, -0.03, m * 0.044 + 0.02, -0.005], hi: 0.1, lo: 0.35, rim: 0, inner: 0, line: 0.8 });
      soft(c, m * 0.044, -0.025, 0.011, 0.006, "70,60,54", 0.8); // only the edge of the iris is left
      fold(c, [[m * 0.074, -0.036], [m * 0.046, -0.047 - 0.006 * J], [m * 0.018, -0.036]], 0.013, 0.6, V.kind === "prophet" ? "120,118,110" : "40,28,20");
    }
    fold(c, [[-0.011, -0.03], [-0.012, 0.01], [-0.017, top - 0.016]], 0.009, 0.4);
    soft(c, 0, 0.0, 0.009, 0.03, "255,246,232", 0.5);
    for (const m of [-1, 1]) fillP(c, (q) => E(q, m * 0.0085, top - 0.018, 0.0058, 0.0052), "#2a1412"); // nostrils: we look up its nose
  });
  if (V.kind === "prophet") layer(c, "beard", (c) => {
    const r = rng(seed + 80); const roots: Pt[] = [], tips: Pt[] = []; const n = 9;
    for (let i = 0; i < n; i++) { const u = (i / (n - 1)) * 2 - 1; roots.push([u * (0.082 + 0.01 * J), 0.05 + (1 - u * u) * (chin - 0.055)]); tips.push([u * 0.12 + 0.02 * (r() - 0.5) - s.tw * 0.2, chin + 0.03 + 0.04 * (1 - Math.abs(u)) + 0.045 * (r() - 0.5) - 0.05 * Math.abs(u)]); }
    // two halves: the throat tore between them
    hairMass(c, roots.slice(0, 5).map(([x, y]) => [x - 0.008, y] as Pt), tips.slice(0, 5).map(([x, y]) => [x - 0.026, y] as Pt), V.hair, V.shine, seed + 81, 0.35, 2);
    hairMass(c, roots.slice(4).map(([x, y]) => [x + 0.008, y] as Pt), tips.slice(4).map(([x, y]) => [x + 0.026, y] as Pt), V.hair, V.shine, seed + 82, 0.35, 2);
    soft(c, 0, chin + 0.03, 0.07, 0.07, "78,12,10", 0.75);
  });
  layer(c, "mouth", (c) => {
    const p: Pt[] = [[0, top], [mw * 0.62, top + 0.005], [mw * 1.04, top + 0.022], [mw * 0.86, top + 0.05], [mw * 0.84, chin - 0.03], [mw * 0.5, chin - 0.012 + 0.01 * J], [0, chin - 0.008 + 0.012 * J], [-mw * 0.5, chin - 0.012 + 0.01 * J], [-mw * 0.8, chin - 0.032], [-mw * 0.88, top + 0.046], [-mw * 1.08, top + 0.016], [-mw * 0.62, top + 0.005]];
    const mp = smooth(p);
    // the torn corners
    for (const m of [-1, 1]) fold(c, [[m * mw * 0.9, top + 0.035], [m * (mw + 0.012 + 0.012 * J), top + 0.024], [m * (mw + 0.018 + 0.016 * J), top + 0.004]], 0.017, 0.9, "84,14,12");
    part(c, mp, { base: "#5a1512", lit: "radial", box: boxOf(p), hi: 0, lo: 0.3, rim: 0, inner: 0.2, line: 1.4 }); // raw lips
    c.save(); c.translate(0, (top + chin) / 2); c.scale(0.84, 0.88); c.translate(0, -(top + chin) / 2);
    fillP(c, mp, "#070304");
    c.restore();
    const cy = (top + chin) / 2 + 0.008;
    // the raw throat deep inside: dark when it walks, red when it fills with air
    if (s.raw > 0.02) { const q = s.raw; const rx = mw * 0.5 * (0.6 + 0.4 * q), ry = (chin - top) * 0.3 * (0.5 + 0.5 * q); soft(c, 0, cy, rx * 1.7, ry * 1.6, "150,16,12", 0.9 * q); fillP(c, (z) => blobPath(z, 0, cy, rx, ry, seed + 90, 0.12, 30), `rgba(232,34,24,${clamp01(q * 1.2)})`); soft(c, 0, cy + ry * 0.15, rx * 0.6, ry * 0.7, "60,4,4", 0.75); }
    // teeth: upper row against the nose, lower row on the chin
    for (const [y, n, h, d] of [[top + 0.005, 6, 0.012, 1], [chin - 0.013 + 0.006 * J, 6, 0.01, -1]] as const) for (let i = 0; i < n; i++) {
      if (d < 0 && i === 1 + (look % 3)) continue; // one is gone
      const u = ((i + 0.5) / n) * 2 - 1; const x = u * mw * 0.72; const w = (mw * 1.36) / n; const hh = h * (0.7 + 0.6 * (((i * 7 + look * 3) % 5) / 4)); const sl = (((i * 5 + look) % 3) - 1) * w * 0.14;
      part(c, (q) => { const yy = y + d * u * u * 0.012; q.moveTo(x - w * 0.42, yy); q.lineTo(x + w * 0.42, yy); q.lineTo(x + w * 0.3 + sl, yy + d * hh); q.lineTo(x - w * 0.22 + sl, yy + d * hh * 0.86); q.closePath(); }, { base: "#a8976f", lit: "top", box: [x - w, y - h, x + w, y + h], hi: 0.2, lo: 0.2, rim: 0, inner: 0, line: 0.6 });
    }
  });
  c.restore();
  void blobPath; void px;
}

// ───────────────────────────── the actions ─────────────────────────────
const PI = Math.PI;
/** Sprite heading so it faces (tx, ty). */
const to = (x: number, y: number, tx: number, ty: number): number => Math.atan2(ty - y, tx - x);
const WARN = 1.5, YELL = 1.1;
/** Walkers in the scene: start, seen from the middle of the stage. */
const HORDE: readonly Pt[] = [[-4.7, -2.2], [-3.4, 2.0], [-0.8, -2.2], [-4.9, 1.4], [-0.3, 2.0], [-2.6, -2.4]];
/** Walks at 1.2 m/s towards the survivor; from `t0` (never, if null) + the wave's delay it runs at 4 m/s. */
function horde(t: number, tx: number, ty: number, sx: number, sy: number, t0: number | null): (Sprite & { fast: boolean })[] {
  return HORDE.map(([x0, y0], i) => {
    const gx = tx - [1.0, 1.15, 0.45, 1.75, 0.5, 1.7][i]!, gy = ty + [-0.35, 0.45, -1.0, 0.9, 1.05, -0.95][i]!; // each takes its own place round the survivor
    const L = Math.hypot(gx - x0, gy - y0); const ux = (gx - x0) / L, uy = (gy - y0) / L;
    const hear = t0 === null ? Infinity : t0 + Math.hypot(x0 - sx, y0 - sy) / 14;
    const d = Math.min(L, 1.2 * Math.min(t, hear) + 4 * Math.max(0, t - hear));
    const fast = t > hear;
    return { frame: fast ? "ref:runner" : "ref:walker", x: x0 + ux * d, y: y0 + uy * d, rot: d < L ? to(x0, y0, gx, gy) : to(gx, gy, tx, ty), k: (fast ? t * 2.2 : t * 0.9) + i * 0.17, fast };
  });
}
/** The warning drawn on the ground: a red ring that fills in 1.5 s while air is pulled into the mouth. */
function warning(g: G, x: number, y: number, k: number): void {
  ring(g, x, y, 1.05, "#e0382c", 0.45, 0.035);
  g.save(); g.strokeStyle = "rgba(232,60,44,0.95)"; g.lineWidth = 0.07; g.lineCap = "round";
  g.beginPath(); g.arc(x, y, 1.05, -PI / 2, -PI / 2 + TAU * k); g.stroke();
  g.strokeStyle = "rgba(200,205,210,1)"; g.lineWidth = 0.025;
  for (let i = 0; i < 12; i++) { const p = (k * 3 + i * 0.37) % 1; const a = (i / 12) * TAU + 0.2; const r = 1.0 - p * 0.75; g.globalAlpha = 0.5 * Math.sin(p * PI) * (0.4 + 0.6 * k); g.beginPath(); g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.lineTo(x + Math.cos(a) * (r + 0.16), y + Math.sin(a) * (r + 0.16)); g.stroke(); }
  g.restore();
}
/** The scream itself: rings leaving at 14 m/s, fading out at 15 m. */
function waves(g: G, x: number, y: number, t: number): void {
  for (let i = 0; i < 6; i++) { const q = t - i * 0.17; const r = q * 14; if (q < 0 || r > 15) continue; g.save(); g.globalAlpha = 0.6 * (1 - r / 15); g.strokeStyle = i ? "#c9483c" : "#ff5a46"; g.lineWidth = i ? 0.05 : 0.11; g.beginPath(); g.arc(x, y, 0.3 + r, 0, TAU); g.stroke(); g.restore(); }
}
function shot(g: G, x: number, y: number, tx: number, ty: number, a: number): void { const f = to(x, y, tx, ty); g.save(); g.globalAlpha = a; g.strokeStyle = "rgb(255,236,190)"; g.lineWidth = 0.05; g.beginPath(); g.moveTo(x + Math.cos(f) * 0.85, y + Math.sin(f) * 0.85); g.lineTo(tx, ty); g.stroke(); g.restore(); }
const P0: Pt = [3.4, 0.2]; // the survivor
const scPos = (t: number): Pt => [-2.6 + 1.2 * t, 0];
const T0 = 1.0; // it stops and starts the breath
const S0 = scPos(T0);
const KILL = T0 + 0.9;

export const zombie: Zombie = {
  id: "screamer",
  name: "Screamer",
  idea: "The scream tore its own throat open.",
  sees: "A face looking straight up at you with a black open mouth. The only zombie whose face you see from above. Thin, arms dragged behind.",
  does: "40 HP. It stops for 1.5 s and breathes in: that is the warning. Then it screams, and every zombie within 15 m runs at Runner speed (4 m/s) for 5 s. Kill it during the breath and there is no scream.",
  radiusM: 0.35,
  extentM: 0.78,
  looks: [
    { code: "SC-A", name: "The singer", note: "She was on stage. Plum evening dress split down the front by the breath, bare feet, long red-brown hair hanging down behind her, a gold bracelet." },
    { code: "SC-B", name: "The referee", note: "Black and white striped shirt, black shorts and shoes, the whistle still round his neck. The stripes make him the easiest to find in a crowd." },
    { code: "SC-C", name: "The street prophet", note: "A bald old man in a long coat over bare ribs, a grey beard torn in two and soaked, and a cardboard sign round his neck: THE END." },
  ],
  poses: [
    { id: "walk", label: "Walk", when: "Moving. The head has no support left and lolls with every step; the arms drag behind.", frames: 10, loop: true },
    { id: "warn", label: "Breath in (warning)", when: "The 1.5 s before the scream. Chest and ribs fill, elbows pull back, the mouth tears wider, the throat turns red.", frames: 8 },
    { id: "scream", label: "Scream", when: "The scream, about 1 s. Arms flung wide, the whole body shakes.", frames: 6, loop: true },
    { id: "choke", label: "Stopped", when: "Killed during the breath: hands to the throat, the red goes out first, then it falls on its back. No scream.", frames: 7 },
    { id: "death", label: "Death", when: "Killed at any other time.", frames: 6 },
  ],
  elements: {
    legs: "Thin, short from above because it stands upright. Lowest layer: only the feet step out from under the body.",
    skirt: "SC-A only. The dress falls from the hips over the legs and opens as she walks.",
    coat: "SC-C only. The back of the open coat, hanging behind him, so under the arms and the body.",
    arms: "Useless in a scream, so they are dragged behind, then thrown wide. They start under the shoulders, so under the trunk.",
    hair: "Hangs straight down from a head that is upside down, so it falls behind the back: under the trunk and the head.",
    trunk: "We see its front, because it is bent back: ribs, collar and the blood that ran out of the throat. The breath makes it grow. SC-C's sign lies on top of the chest.",
    whistle: "SC-B only. On its cord round the neck, lying on the shirt, so over the trunk and under the head.",
    throat: "The driving idea. The neck is stretched over the chest and split from chin to collarbone. Over the trunk, under the jaw.",
    head: "Fallen back and face up: chin in front, crown behind. The highest part of the body, so over everything else.",
    eyes: "Rolled up and pale. It does not look at anybody: it only calls.",
    beard: "SC-C only. Grows on the jaw, so over the throat; torn into two halves by the same split.",
    mouth: "The tell, and the biggest dark spot on the body. Too wide because the corners tore. On top of the face. The red inside is the only glow, and it means 'about to scream'.",
  },
  actions: [
    {
      id: "scream", name: "The scream",
      goal: "It stopped and it is breathing in: kill it NOW, or everything around you starts to run.",
      seconds: 5.2, view: [5.2, 2.7],
      keys: [[0.5, "Walks in with the others"], [T0 + 0.5, "Stops: breath in, ring fills"], [T0 + 1.42, "Full: red throat, arms back"], [T0 + WARN + 0.2, "Scream: the ring leaves"], [T0 + WARN + 0.9, "All zombies now run"]],
      parts: [
        ["Legs", "Stop dead. In a moving crowd, the one that stands still is the first sign."],
        ["Chest and arms", "Fill and pull back slowly for the whole 1.5 s, so you can read how much time is left."],
        ["Mouth and throat", "Open wider with the breath. The red inside grows and never blinks. Full red = now."],
        ["Release", "Arms, jaw, glow and the first ring all go in the same moment."],
        ["Ring on the ground", "Sketch of the warning: fills in 1.5 s. Then rings run out to 15 m."],
        ["Other zombies", "Each one starts to run when the ring passes it, for 5 s. (Shown with the Runner's body as a stand-in.)"],
      ],
      stage: (t) => {
        const e = T0 + WARN; const p = scPos(Math.min(t, T0)); const later = Math.max(0, t - e - YELL);
        const me: Sprite = t < T0 ? { frame: "walk", x: p[0], y: 0, k: t * 0.9 } : t < e ? { frame: "warn", x: p[0], y: 0, k: (t - T0) / WARN, glow: 1 } : t < e + YELL ? { frame: "scream", x: p[0], y: 0, k: (t - e) * 5 } : { frame: "walk", x: p[0] + later * 1.2, y: 0, k: later * 0.9 };
        return [...horde(t, P0[0], P0[1], S0[0], 0, e), me, { frame: "ref:survivor", x: P0[0], y: P0[1], rot: to(P0[0], P0[1], S0[0], 0) }];
      },
      under: (g, t) => { const e = T0 + WARN; if (t >= T0 && t < e) warning(g, S0[0], 0, (t - T0) / WARN); if (t >= e) waves(g, S0[0], 0, t - e); },
    },
    {
      id: "stop", name: "Stopped in time",
      goal: "You shot it during the breath: the scream never comes and nobody runs.",
      seconds: 4.2, view: [5.2, 2.7],
      keys: [[0.5, "Walks in"], [T0 + 0.6, "Breath in: shoot!"], [KILL + 0.15, "Hit at 0.9 s: red goes out"], [KILL + 0.55, "Falls back, no sound"], [4.0, "The others still walk"]],
      parts: [
        ["Throat glow", "Goes out first, in 0.1 s. That is how you know it worked."],
        ["Hands", "To the throat, too late."],
        ["Ring on the ground", "Breaks and fades where it stopped. It never leaves the body."],
        ["Other zombies", "Do not change speed."],
      ],
      stage: (t) => {
        const p = scPos(Math.min(t, T0));
        const me: Sprite = t < T0 ? { frame: "walk", x: p[0], y: 0, k: t * 0.9 } : t < KILL ? { frame: "warn", x: p[0], y: 0, k: (t - T0) / WARN } : { frame: "choke", x: p[0] - 0.12 * ramp(t, KILL, KILL + 0.8), y: 0, k: clamp01((t - KILL) / 0.85), glow: 1 - clamp01((t - KILL) / 0.1) };
        const h = horde(t, P0[0], P0[1], S0[0], 0, null);
        const s: Sprite = { frame: "ref:survivor", x: P0[0], y: P0[1], rot: to(P0[0], P0[1], S0[0], 0) };
        return t < KILL ? [...h, me, s] : [me, ...h, s];
      },
      under: (g, t) => { if (t >= T0 && t < KILL) warning(g, S0[0], 0, (t - T0) / WARN); else if (t >= KILL && t < KILL + 0.4) { const a = 1 - (t - KILL) / 0.4; g.save(); g.globalAlpha = a; g.strokeStyle = "#8d8f92"; g.lineWidth = 0.05; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(S0[0], 0, 1.05 + (1 - a) * 0.12, -PI / 2 + i * 0.75, -PI / 2 + i * 0.75 + 0.45 * a); g.stroke(); } g.restore(); } },
      over: (g, t) => { for (const q of [KILL - 0.5, KILL - 0.28, KILL]) { const a = 1 - (t - q) / 0.09; if (a > 0 && a <= 1) shot(g, P0[0], P0[1], S0[0] + 0.15, 0, a); } const p = (t - KILL) / 0.3; if (p > 0 && p < 1) { g.fillStyle = `rgba(110,14,12,${0.8 * (1 - p)})`; for (let i = 0; i < 8; i++) { const a = PI - 0.9 + i * 0.25; g.beginPath(); g.arc(S0[0] + Math.cos(a) * p * (0.4 + 0.1 * (i % 3)), Math.sin(a) * p * 0.6, 0.035 + 0.01 * (i % 3), 0, TAU); g.fill(); } } },
    },
  ],
  notes: [
    "What it does when a player is right next to it is not decided. No attack is drawn: today it only screams.",
    "How often it can scream is not decided either. After a scream it walks again.",
    "The 'run for 5 s' effect needs a sign on the other zombies (a faster walk loop at least). In the drawings the Runner stands in for it.",
    "SC-B reads fastest at game size because of the stripes. SC-C wears the most (coat, beard, sign), so he looks the least thin.",
    "THE END is only readable when he comes towards you, as a sign on a chest would be.",
  ],
  draw,
};
