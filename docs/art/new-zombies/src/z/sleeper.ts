/**
 * The Sleeper. Driving idea (accepted): it died face down in the rain and the street began to cover it.
 * One system on the body: water and what water carries. Clothes soaked dark and flat, silt washed against one flank, leaves and
 * paper pasted on the side that faced the sky (its back). The side that faced the road (face, hands, knees) is caked with grey mud.
 * So when it stands up it is the same person: the litter is still on its back, the mud is on its front and hands.
 */
import { artKit, clamp01, head, layer, outline, ramp, ring, TAU, type G, type Pt, type Sprite, type Zombie } from "../lib";
import { backPath, backPt, bareFoot, blend, bones, claw, clipTo, drawTube, fold, hairCap, headSide, keyed, leaf, onBack, paper, shoe, shotLine, smooth, soft, tone, tube, type Build } from "./grabber-kit";
const { blobPath, fillP, strokeP, part, E } = artKit;

interface Sk { s: Pt; h: Pt; hd: Pt; ht: number; el: [Pt, Pt]; wr: [Pt, Pt]; ha: [number, number]; curl: [number, number]; knee: [Pt, Pt]; foot: [Pt, Pt]; fa: [number, number]; sole: number; hem: Pt; hw: number; side: number }
const SIDES = [-1, 1] as const;
const UP = Math.PI / 2;
const SILT = "96,88,74", MUD = "104,96,82";

interface Look { b: Build; skin: string; top: string; legs: string; shoe: string; sole: string; hair: string; face: 1 | -1; arm: number; leg: number; hs: number; tw: 0 | 1 }
const LOOKS: readonly Look[] = [
  { b: { sh: 0.235, wa: 0.185, hi: 0.19 }, skin: "#8f9484", top: "#5b5042", legs: "#3e4046", shoe: "#33302d", sole: "#6b5f50", hair: "#5c5a56", face: 1, arm: 1.1, leg: 1, hs: 0.056, tw: 1 },
  { b: { sh: 0.195, wa: 0.145, hi: 0.17 }, skin: "#a39e8e", top: "#74736a", legs: "#46505a", shoe: "#8a857a", sole: "#a19c90", hair: "#513c2e", face: -1, arm: 0.95, leg: 0.95, hs: 0.049, tw: 0 },
  { b: { sh: 0.265, wa: 0.25, hi: 0.24 }, skin: "#9d9484", top: "#5d4240", legs: "#87857b", shoe: "#5d4a38", sole: "#7c7264", hair: "#8b8880", face: 1, arm: 1.2, leg: 1.15, hs: 0.06, tw: 1 },
];

// ───────────── poses ─────────────
const LIE: readonly Sk[] = [
  // the overcoat: one arm still stretched for the kerb, one knee drawn up, the coat spread on the road
  { s: [0, 0.44], h: [0.02, -0.05], hd: [-0.01, 0.64], ht: 0.1, el: [[-0.36, 0.24], [0.33, 0.62]], wr: [[-0.34, -0.03], [0.31, 0.86]], ha: [-UP - 0.1, UP + 0.12], curl: [0.55, 0.35], knee: [[-0.29, -0.36], [0.13, -0.47]], foot: [[-0.2, -0.73], [0.17, -0.82]], fa: [-UP + 0.35, -UP + 0.3], sole: 1, hem: [0.0, -0.52], hw: 0.33, side: 1 },
  // the student: fell across her own arm, the other flung out sideways, feet crossed
  { s: [0.03, 0.4], h: [-0.02, -0.06], hd: [0.05, 0.59], ht: -0.2, el: [[-0.36, 0.5], [0.3, 0.27]], wr: [[-0.6, 0.6], [0.2, 0.5]], ha: [Math.PI - 0.35, UP + 0.5], curl: [0.35, 0.6], knee: [[-0.12, -0.45], [0.14, -0.43]], foot: [[-0.0, -0.79], [-0.02, -0.83]], fa: [-UP - 0.6, -UP + 0.55], sole: 1, hem: [0, -0.2], hw: 0.2, side: 1 },
  // the neighbour in his bathrobe: heavy, both arms up, one slipper lost
  { s: [0, 0.42], h: [0, -0.07], hd: [0.02, 0.62], ht: 0.25, el: [[-0.44, 0.52], [0.42, 0.44]], wr: [[-0.42, 0.79], [0.56, 0.68]], ha: [UP - 0.1, UP - 0.55], curl: [0.5, 0.3], knee: [[-0.19, -0.45], [0.25, -0.42]], foot: [[-0.24, -0.8], [0.2, -0.79]], fa: [-UP - 0.4, -UP + 0.2], sole: 1, hem: [0.03, -0.5], hw: 0.37, side: 1 },
];
function walk(k: number, w: number): Sk {
  const sw = Math.sin(k * TAU);
  return {
    s: [sw * 0.016, 0.06], h: [-sw * 0.02, -0.18], hd: [sw * 0.022, 0.18], ht: sw * 0.12 + 0.1,
    el: [[-w - 0.06, 0.2 - sw * 0.05], [w + 0.05, 0.17 + sw * 0.05]], wr: [[-w + 0.03, 0.4 - sw * 0.08], [w - 0.02, 0.36 + sw * 0.08]], ha: [UP - 0.1, UP + 0.2], curl: [0.3, 0.45],
    knee: [[-0.12, 0.0 + sw * 0.08], [0.12, 0.0 - sw * 0.08]], foot: [[-0.13, -0.16 + sw * 0.17], [0.13, -0.16 - sw * 0.17]], fa: [UP + 0.12, UP - 0.2], sole: 0,
    hem: [-sw * 0.05, -0.325], hw: w * 0.74, side: 0,
  };
}
/** How far the hand is thrown in each of the 10 lying frames. */
const JERK = [0, 0, 1, 0.85, 0.15, 0.6, 0.1, 0, 0, 0];
function lie(look: number, k: number): Sk {
  const L = LOOKS[look]!, K = blend(LIE[look]!, LIE[look]!, 0), i = L.tw;
  // one hard snap of hand and forearm about the elbow, a weaker one after it, then dead still
  const p = JERK[Math.min(9, Math.floor(k * 10 + 1e-6))]!, e = K.el[i], w = K.wr[i], th = -0.6 * p, dx = w[0] - e[0], dy = w[1] - e[1];
  K.wr[i] = [e[0] + dx * Math.cos(th) - dy * Math.sin(th), e[1] + dx * Math.sin(th) + dy * Math.cos(th)];
  K.ha[i] += th * 1.25; K.curl[i] = Math.max(0, K.curl[i] - 0.35 * p);
  return K;
}
function rise(look: number, k: number): Sk {
  const a = LIE[look]!, w = LOOKS[look]!.b.sh;
  const push: Sk = { ...a, s: [0, 0.37], h: [0, -0.08], hd: [0.02, 0.54], ht: 0.35, el: [[-w - 0.17, 0.27], [w + 0.17, 0.27]], wr: [[-w - 0.06, 0.45], [w + 0.06, 0.45]], ha: [UP + 0.2, UP - 0.2], curl: [0.1, 0.1], knee: [[-0.17, -0.38], [0.17, -0.38]], foot: [[-0.15, -0.73], [0.14, -0.74]], hem: [a.hem[0], a.hem[1] + 0.03], side: 0 };
  const fours: Sk = { ...push, s: [0, 0.27], h: [0.01, -0.14], hd: [0.0, 0.44], ht: -0.15, el: [[-w - 0.1, 0.3], [w + 0.1, 0.3]], wr: [[-w - 0.02, 0.47], [w + 0.02, 0.47]], knee: [[-0.16, -0.12], [0.17, -0.16]], foot: [[-0.16, -0.5], [0.17, -0.55]], hem: [0.02, -0.46], hw: w + 0.07 };
  const crouch: Sk = { ...walk(0, w), s: [0.01, 0.15], h: [0, -0.16], hd: [0.03, 0.29], ht: 0.25, el: [[-w - 0.12, 0.12], [w + 0.1, 0.17]], wr: [[-w - 0.07, 0.34], [w + 0.05, 0.41]], knee: [[-0.17, 0.1], [0.14, -0.05]], foot: [[-0.17, -0.06], [0.14, -0.38]], hem: [0.02, -0.42], hw: w + 0.05, sole: 0 };
  return keyed([[0, a], [0.28, push], [0.55, fours], [0.8, crouch], [1, walk(0, w)]], k);
}
function strike(look: number, k: number): Sk {
  const w = LOOKS[look]!.b.sh, a = walk(0, w);
  const up: Sk = { ...a, s: [0, 0.02], hd: [0, 0.13], el: [[-w - 0.12, 0.14], [w + 0.12, 0.14]], wr: [[-w - 0.08, 0.34], [w + 0.08, 0.34]], ha: [UP, UP], curl: [0.05, 0.05] };
  const hit: Sk = { ...a, s: [0, 0.12], hd: [0, 0.26], el: [[-w - 0.01, 0.32], [w + 0.01, 0.32]], wr: [[-0.13, 0.55], [0.12, 0.57]], ha: [UP - 0.25, UP + 0.25], curl: [0.55, 0.55] };
  return keyed([[0, a], [0.45, up], [1, hit]], k);
}
/** It falls the way it was found. */
const fall = (look: number, k: number): Sk => { const w = LOOKS[look]!.b.sh; return keyed([[0, walk(0, w)], [0.45, { ...rise(look, 0.8), ht: -0.4 }], [1, LIE[look]!]], k); };

// ───────────── drawing ─────────────
function legsOf(c: G, look: number, L: Look, K: Sk): void {
  SIDES.forEach((m, i) => {
    const hip = backPt(K.s, K.h, m * L.b.hi * 0.52, -0.46), kn = K.knee[i]!, ft = K.foot[i]!, up = K.sole > 0.5;
    const foot = (): void => {
      if (look === 2 && i === 0) bareFoot(c, ft, K.fa[i]!, 0.23, L.skin, m);
      else shoe(c, ft, K.fa[i]!, [0.24, 0.215, 0.235][look]!, L.shoe, L.sole, K.sole, m);
    };
    if (!up) foot();
    const ws = [0.17, 0.155, 0.13, 0.13, look === 1 ? 0.095 : 0.125].map((w) => w * L.leg);
    drawTube(c, tube([hip, kn, ft], ws), L.legs, {
      weave: 40 + i, folds: [0.3, 0.44, 0.53, 0.62, 0.86],
      marks: [[0.5, 0, 0.1, "20,20,20", 0.4], [0.7, -0.3 * m, 0.11, SILT, 0.55], [0.95, 0, 0.09, SILT, 0.6], [0.25, 0.4, 0.05, "190,205,225", 0.18]],
      more: (q, t) => { if (look === 2) for (const v of [-0.6, -0.15, 0.3, 0.75]) strokeP(q, (g) => { for (let u = 0; u <= 1; u += 0.1) { const p = t.at(u, v); if (u) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); } }, "rgba(58,52,58,0.5)", 0.011); },
    });
    if (up) foot();
  });
  onBack(c, K.s, K.h, () => part(c, (q) => blobPath(q, 0, -0.44, L.b.hi * 1.0, 0.13, 4, 0.04, 40), { base: L.legs, lit: "radial", box: [-L.b.hi, -0.58, L.b.hi, -0.3], hi: 0.24, lo: 0.45, line: 1.2, tex: (q) => {
    strokeP(q, (g) => { g.moveTo(0, -0.36); g.lineTo(0, -0.6); }, "rgba(0,0,0,0.45)", 0.016);
    if (look === 1) for (const m of SIDES) strokeP(q, (g) => { g.moveTo(m * 0.05, -0.4); g.lineTo(m * 0.05, -0.49); g.lineTo(m * 0.09, -0.51); g.lineTo(m * 0.13, -0.49); g.lineTo(m * 0.13, -0.4); }, "rgba(0,0,0,0.35)", 0.009);
  } }));
}
/** The soaked skirt of the coat or bathrobe: it lies wherever the water left it. */
function skirt(c: G, look: number, L: Look, K: Sk): void {
  const a = backPt(K.s, K.h, -L.b.wa * 0.97, -0.34), b = backPt(K.s, K.h, L.b.wa * 0.97, -0.34), [hx, hy] = K.hem, w = K.hw;
  const at = (x: number, y: number): Pt => { const l: Pt = [a[0] + (hx - w - a[0]) * y, a[1] + (hy - a[1]) * y], r: Pt = [b[0] + (hx + w - b[0]) * y, b[1] + (hy - b[1]) * y], f = (x + 1) / 2; return [l[0] + (r[0] - l[0]) * f, l[1] + (r[1] - l[1]) * f]; };
  const p = smooth([a, at(-1.04, 0.45), at(-1.0, 0.92), at(-0.62, 1.04), at(-0.22, 0.97), at(-0.05, 1.06), [at(0.02, 0.62)[0], at(0.02, 0.62)[1]], at(0.1, 1.0), at(0.45, 1.05), at(0.9, 0.96), at(1.05, 0.5), b, at(0, -0.12)]);
  part(c, p, { base: tone(L.top, -0.06), lit: "radial", box: [hx - w, hy, hx + w, a[1]], hi: 0.26, lo: 0.46, rim: 0.3, line: 1.2, tex: (q) => {
    for (const x of [-0.75, -0.42, 0.35, 0.68]) fold(q, at(x * 0.8, 0.02), at(x * 1.0, 0.5), at(x * 1.08, 1), 0.016, 0.42);
    soft(q, at(0.7, 0.8)[0], at(0.7, 0.8)[1], 0.15, SILT, 0.6); soft(q, at(-0.6, 1)[0], at(-0.6, 1)[1], 0.12, SILT, 0.5); soft(q, at(-0.4, 0.4)[0], at(-0.4, 0.4)[1], 0.09, "190,205,225", 0.14);
    if (look === 0) strokeP(q, (g) => { const u = at(0.0, 0), v = at(0.02, 0.62); g.moveTo(u[0], u[1]); g.lineTo(v[0], v[1]); }, "rgba(0,0,0,0.35)", 0.01);
  } });
  // the belt holds it at the waist, over the seam
  onBack(c, K.s, K.h, () => {
    const w = L.b.wa * (look ? 1.02 : 0.98), h = look ? 0.03 : 0.02, y = -0.335;
    part(c, (q) => { q.moveTo(-w, y + h); q.quadraticCurveTo(0, y + h + 0.02, w, y + h); q.lineTo(w, y - h); q.quadraticCurveTo(0, y - h + 0.02, -w, y - h); q.closePath(); }, { base: tone(L.top, look ? -0.35 : -0.18), lit: "top", box: [-w, y - h, w, y + h + 0.02], hi: 0.25, lo: 0.3, rim: 0.25, line: 1 });
    if (!look) for (const x of [-1, 1]) fillP(c, (q) => E(q, x * w * 0.5, y + 0.012, 0.012, 0.012), "#2a2622");
  });
}
function arms(c: G, look: number, L: Look, K: Sk): void {
  SIDES.forEach((m, i) => {
    const S = backPt(K.s, K.h, m * (L.b.sh - 0.045), -0.035), t = tube([S, K.el[i]!, K.wr[i]!], [0.13, 0.12, 0.105, 0.1, 0.092].map((w) => w * L.arm));
    claw(c, K.wr[i]!, K.ha[i]!, L.hs, L.skin, m, { spread: 0.55, curl: K.curl[i]!, long: 1.1, dirt: MUD });
    drawTube(c, t, L.top, { weave: 50 + i, folds: [0.3, 0.42, 0.5, 0.58, 0.8], marks: [[0.5, 0, 0.08, "18,18,18", 0.4], [0.9, 0, 0.09, MUD, 0.6], [0.2, -0.4, 0.05, "190,205,225", 0.18], [0.65, 0.5 * m, 0.07, SILT, 0.5]], more: (q) => { const a = t.at(0.965, -1.2), b = t.at(0.965, 1.2); strokeP(q, (g) => { g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); }, "rgba(0,0,0,0.4)", look === 1 ? 0.03 : 0.014); } });
  });
}
const neck = (c: G, L: Look, K: Sk): void => drawTube(c, tube([backPt(K.s, K.h, 0, 0), K.hd], [0.13, 0.115]), L.skin, { marks: [[0.5, 0, 0.08, "60,52,60", 0.5]] });
function back(c: G, look: number, L: Look, K: Sk): void {
  const b = L.b, path = backPath(b);
  onBack(c, K.s, K.h, () => {
    part(c, path, { base: L.top, lit: "radial", box: [-b.sh, -0.52, b.sh, 0.07], hi: 0.3, lo: 0.5, rim: 0.32, line: 1.2, tex: (q) => { for (let i = 0; i < 10; i++) soft(q, Math.sin(i * 2.4) * b.sh * 0.8, 0.02 - i * 0.055, 0.085, i % 2 ? "14,14,14" : "190,205,225", i % 2 ? 0.26 : 0.09); } });
    clipTo(c, path, () => {
      bones(c, b, look === 2 ? 0.7 : 1.2); // soaked cloth clings
      if (look === 0) strokeP(c, (q) => { q.moveTo(0, 0.04); q.lineTo(0, -0.52); }, "rgba(0,0,0,0.32)", 0.01); // the coat's centre seam
      for (const m of SIDES) for (const [y, d] of [[-0.09, -0.1], [-0.19, -0.2]] as const) fold(c, [m * (b.sh - 0.005), y], [m * b.sh * 0.6, y - 0.045], [m * b.sh * 0.15, d - 0.09], 0.016, 0.34);
      fold(c, [-b.wa, -0.27], [0, -0.315], [b.wa * 0.7, -0.25], 0.016, 0.32); fold(c, [-b.wa * 0.7, -0.43], [0, -0.4], [b.wa, -0.45], 0.015, 0.28);
      // silt washed against one flank, a tide line up the back
      soft(c, L.face * b.sh, -0.3, 0.17, SILT, 0.75, 1.5); soft(c, L.face * b.sh * 0.8, -0.12, 0.11, SILT, 0.45); soft(c, -L.face * b.wa, -0.44, 0.12, SILT, 0.5);
    });
    outline(c, path);
    if (look !== 1) { // collar round the nape
      const p = smooth([[-0.1, 0.055], [-0.06, 0.095], [0, 0.105], [0.06, 0.095], [0.1, 0.055], [0.07, 0.012], [0, -0.006 - look * 0.012], [-0.07, 0.012]]);
      part(c, p, { base: tone(L.top, look ? 0.1 : -0.14), lit: "radial", box: [-0.1, -0.02, 0.1, 0.1], hi: 0.3, lo: 0.4, rim: 0.3, line: 1 });
    } else { // the hood, full of water, sagged down between pack and neck
      part(c, smooth([[-0.105, 0.07], [0, 0.1], [0.105, 0.07], [0.12, 0.0], [0.07, -0.075], [0, -0.095], [-0.07, -0.075], [-0.12, 0.0]]), { base: tone(L.top, 0.06), lit: "radial", box: [-0.12, -0.1, 0.12, 0.1], hi: 0.34, lo: 0.5, rim: 0.3, line: 1.1, tex: (q) => { soft(q, 0, 0.02, 0.07, "8,10,12", 0.7, 0.6); fold(q, [-0.09, 0.0], [0, -0.06], [0.09, 0.0], 0.012); } });
    }
  });
}
function pack(c: G, K: Sk): void {
  onBack(c, K.s, K.h, () => {
    for (const m of SIDES) strokeP(c, (q) => { q.moveTo(m * 0.1, -0.06); q.quadraticCurveTo(m * 0.135, 0.0, m * 0.13, 0.05); }, "#2f2b2c", 0.034);
    const p = smooth([[-0.1, -0.055], [0, -0.04], [0.1, -0.055], [0.135, -0.12], [0.14, -0.28], [0.125, -0.38], [0, -0.4], [-0.125, -0.38], [-0.14, -0.28], [-0.135, -0.12]]);
    part(c, p, { base: "#66583c", lit: "radial", box: [-0.14, -0.4, 0.14, -0.04], hi: 0.36, lo: 0.5, rim: 0.36, line: 1.3, tex: (q) => { soft(q, -0.1, -0.3, 0.13, SILT, 0.7); soft(q, 0.08, -0.36, 0.09, "12,12,12", 0.4); } });
    part(c, smooth([[-0.09, -0.235], [0, -0.225], [0.09, -0.235], [0.1, -0.3], [0.085, -0.365], [0, -0.375], [-0.085, -0.365], [-0.1, -0.3]]), { base: "#5c4f36", lit: "radial", box: [-0.1, -0.375, 0.1, -0.22], hi: 0.3, lo: 0.45, rim: 0.3, line: 1 });
    strokeP(c, (q) => { q.moveTo(-0.11, -0.15); q.quadraticCurveTo(0, -0.125, 0.11, -0.15); }, "rgba(10,8,8,0.7)", 0.014);
    strokeP(c, (q) => { q.moveTo(-0.03, -0.055); q.quadraticCurveTo(0, -0.015, 0.03, -0.055); }, "#2f2b2c", 0.016); // grab loop
  });
}
/** What the rain pasted on the side that faced the sky. It stays on when it stands. */
function litter(c: G, look: number, K: Sk): void {
  onBack(c, K.s, K.h, () => {
    if (look === 0) { paper(c, 0.045, -0.17, 0.25, 0.2, 0.42, 5); leaf(c, -0.13, -0.06, 0.07, 0.8, "#5f4f34"); leaf(c, -0.09, -0.45, 0.06, 2.4, "#4f432b"); }
    if (look === 1) { leaf(c, 0.05, -0.17, 0.065, 1.9, "#4b3b27"); leaf(c, -0.07, -0.33, 0.055, 0.3, "#4b3b27"); leaf(c, 0.14, -0.02, 0.055, 2.6, "#57462e"); }
    if (look === 2) {
      leaf(c, -0.17, -0.1, 0.07, 1.0, "#6a5a3c"); leaf(c, 0.14, -0.23, 0.065, 3.7, "#5f5035"); leaf(c, -0.03, -0.47, 0.06, 5.2, "#6a5a3c");
      // a flattened paper cup and its lid mark
      c.save(); c.translate(0.05, -0.08); c.rotate(-0.7);
      part(c, (q) => { q.moveTo(-0.035, -0.06); q.lineTo(0.035, -0.06); q.lineTo(0.05, 0.06); q.quadraticCurveTo(0, 0.075, -0.05, 0.06); q.closePath(); }, { base: "#8f897b", lit: "top", box: [-0.05, -0.06, 0.05, 0.07], hi: 0.3, lo: 0.4, line: 1, tex: (q) => { fillP(q, (g) => g.rect(-0.06, -0.02, 0.12, 0.045), "#5d4a3e"); fold(q, [-0.04, -0.03], [0, 0.01], [0.045, -0.015], 0.01, 0.4); } });
      c.restore();
    }
  });
}
function headOf(c: G, look: number, L: Look, K: Sk): void {
  const s = [0.106, 0.1, 0.113][look]!, [x, y] = K.hd;
  if (K.side > 0.5) {
    headSide(c, K.hd, s, L.skin, L.hair, L.face, K.ht, { bald: look === 2 ? 1 : 0, ...(look === 1 ? { long: 1 } : {}) });
    soft(c, x + L.face * s * 0.75, y - s * 0.1, s * 0.6, MUD, 0.65); // the cheek is in the mud
    return;
  }
  if (look === 1) for (const [a, b, l] of [[-0.05, -0.09, 0.2], [0.0, -0.02, 0.23], [0.05, 0.075, 0.19]] as const) drawTube(c, tube([[x + a, y - s * 0.4], [x + b, y - s * 1.1], [x + b * 1.25, y - s * 0.6 - l]], [0.07, 0.055, 0.016]), L.hair, { folds: [0.4] });
  head(c, x, y, s, L.skin, L.hair, 60 + look * 5, 1, K.ht, false);
  c.save(); c.translate(x, y); c.rotate(K.ht);
  // the half that lay on the road: brow, nose and cheek caked grey
  clipTo(c, (q) => E(q, 0, 0, s * 0.86, s), () => soft(c, L.face * s * 0.35, s * 0.85, s * 0.8, MUD, 0.95));
  if (look !== 2) hairCap(c, s, L.hair, look ? 0.0 : 0.35, 9 + look);
  else { // a bald crown inside a wet grey ring
    const r = (q: G): void => { q.moveTo(-s * 0.9, s * 0.1); q.bezierCurveTo(-s * 1.05, -s * 1.3, s * 1.05, -s * 1.3, s * 0.9, s * 0.1); q.bezierCurveTo(s * 0.62, s * 0.05, s * 0.78, -s * 0.62, 0, -s * 0.66); q.bezierCurveTo(-s * 0.78, -s * 0.62, -s * 0.62, s * 0.05, -s * 0.9, s * 0.1); q.closePath(); };
    part(c, r, { base: L.hair, lit: "radial", box: [-s, -s, s, s * 0.2], hi: 0.3, lo: 0.4, rim: 0.2, line: 0.9, tex: (q) => { for (let i = 0; i < 9; i++) { const a = -0.2 - i * 0.34; strokeP(q, (g) => { g.moveTo(Math.cos(a) * s * 0.6, Math.sin(a) * s * 0.6); g.lineTo(Math.cos(a - 0.2) * s, Math.sin(a - 0.2) * s); }, "rgba(0,0,0,0.35)", s * 0.06); } } });
  }
  if (look === 1) leaf(c, s * 0.35, -s * 0.35, 0.05, 0.6, "#4b3b27");
  c.restore();
}
/** The road's share: rain water, silt banked against the body and leaves caught along it. `print`: the body has left, its shape stays. */
function bed(c: G, look: number, print: boolean): void {
  const K = LIE[look]!, f = LOOKS[look]!.face, mx = (K.s[0] + K.h[0]) / 2;
  // shallow water: many soft pools run together, no edge of its own
  for (const [x, y, r, q] of [[0.05, 0.5, 0.42, 0.8], [0.12, 0.1, 0.46, 1.1], [0.0, -0.35, 0.44, 1.0], [0.1, -0.7, 0.32, 0.8], [-0.24, 0.24, 0.32, 1.2], [0.36, 0.42, 0.26, 0.7], [-0.26, -0.62, 0.26, 0.8]] as const) soft(c, f * x + mx, y, r, "11,15,19", 0.34, q);
  for (const [x, y, r, q] of [[0.27, 0.34, 0.17, 1.3], [0.33, 0.1, 0.19, 1.5], [0.31, -0.16, 0.18, 1.4], [0.27, -0.42, 0.15, 1.5], [0.2, -0.66, 0.12, 1.2], [-0.24, -0.5, 0.12, 1.4]] as const) soft(c, f * x + mx, y, r, SILT, 0.58, q);
  { const h = K.wr[LOOKS[look]!.tw]!; const e = K.el[LOOKS[look]!.tw]!; soft(c, h[0], h[1] + 0.03, 0.23, "11,15,19", 0.36, 0.9); soft(c, (h[0] + e[0]) / 2, (h[1] + e[1]) / 2, 0.24, "11,15,19", 0.34); soft(c, e[0] * 0.75, e[1], 0.26, "11,15,19", 0.34); } // the hand lies in the water
  if (print) { // where it lay: the silt kept its outline
    const s = smooth([backPt(K.s, K.h, -0.2, 0.02), backPt(K.s, K.h, 0, 0.2), backPt(K.s, K.h, 0.2, 0.02), backPt(K.s, K.h, 0.17, -0.3), backPt(K.s, K.h, 0.2, -0.55), K.foot[1]!, [(K.foot[0]![0] + K.foot[1]![0]) / 2, -0.5], K.foot[0]!, backPt(K.s, K.h, -0.2, -0.55), backPt(K.s, K.h, -0.17, -0.3)]);
    fillP(c, s, "rgba(9,11,13,0.24)");
  }
  const lv: readonly (readonly [number, number, number, number])[] = [[0.36, 0.24, 0.5, 0.07], [0.31, 0.13, 2.4, 0.055], [0.4, -0.08, 2.2, 0.065], [0.33, -0.33, 4.1, 0.07], [-0.29, -0.55, 1.2, 0.06]];
  lv.forEach(([x, y, r, s], i) => leaf(c, f * x + mx, y, s, r + look, ["#5a4a30", "#4c4029", "#57482f", "#4f3f28", "#5a4a30"][i]!));
}
function draw(c: G, look: number, pose: string, k: number): void {
  const L = LOOKS[look]!, w = L.b.sh;
  if (pose === "bed") { layer(c, "water and silt", (c) => bed(c, look, true)); return; }
  const K = pose === "lie" ? lie(look, k) : pose === "body" ? lie(look, 0) : pose === "rise" ? rise(look, k) : pose === "strike" ? strike(look, k) : pose === "death" ? fall(look, k) : walk(k, w);
  if (pose === "lie" || pose === "body") layer(c, "water and silt", (c) => bed(c, look, false));
  layer(c, "legs", (c) => legsOf(c, look, L, K));
  layer(c, "arms", (c) => arms(c, look, L, K));
  layer(c, "neck", (c) => neck(c, L, K));
  layer(c, "back", (c) => back(c, look, L, K));
  if (look !== 1) layer(c, "coat skirt", (c) => skirt(c, look, L, K));
  if (look === 1) layer(c, "school bag", (c) => pack(c, K));
  layer(c, "litter", (c) => litter(c, look, K));
  layer(c, "head", (c) => headOf(c, look, L, K));
}

// ───────────── actions ─────────────
const S = "ref:survivor";
const WAKE = 2.5, RISE = 1.0, SPEED = 1.3;
/** Twitching loop: the jerk every 1.6 s, still in between. */
const twitch = (t: number): number => { const q = t % 1.6; return q < 0.8 ? q / 0.8 : 0; };
/** Small game effect: the rainwater answers the jerk. Two pale rings spread from the twitching hand (drawn under the body). */
function ripple(g: G, look: number, x: number, y: number, rot: number, t: number): void {
  const L = LOOKS[look]!, h = LIE[look]!.wr[L.tw], fx = h[1] + 0.05, fy = -h[0], c = Math.cos(rot), s = Math.sin(rot);
  for (const [t0, a] of [[0.16, 0.55], [0.4, 0.36]] as const) {
    const q = (t % 1.6 - t0) / 0.75; if (q < 0 || q > 1) continue;
    const X = x + fx * c - fy * s, Y = y + fx * s + fy * c, r = 0.13 + 0.25 * Math.sqrt(q), al = a * (1 - q) ** 0.8;
    // a wave, not a marker: it catches the light on two sides and is nearly gone between
    const lit = g.createLinearGradient(X - r, Y - r, X + r, Y + r);
    lit.addColorStop(0.1, `rgba(196,212,222,${al})`); lit.addColorStop(0.5, `rgba(196,212,222,${al * 0.25})`); lit.addColorStop(0.9, `rgba(196,212,222,${al * 0.7})`);
    g.save(); g.strokeStyle = lit; g.lineWidth = 0.032; g.beginPath(); g.arc(X, Y, r, 0, TAU); g.stroke(); g.restore();
  }
}
const wakeRing = (g: G, x: number, y: number, a: number): void => { if (a > 0) ring(g, x, y, WAKE, "#e0392f", 0.45 * a, 0.03); };
const angTo = (x0: number, y0: number, x1: number, y1: number): number => Math.atan2(y1 - y0, x1 - x0);
/** The street of bodies: the Sleeper, two ordinary dead (the other two looks, never moving). */
const B = { x: -0.7, y: -0.55, rot: 0.45 };
const px2 = (t: number): number => 3.0 - 0.85 * clamp01((t - 1.7) / 1.45) + 0.5 * ramp(t, 3.4, 4.2);
const PY = -0.3;

export const zombie: Zombie = {
  id: "sleeper", name: "Sleeper",
  idea: "It died face down in the rain, and the street began to cover it.",
  sees: "A whole person flat on the road in dark water, leaves and mud on them, one hand jerking and rippling the water. Standing: the same wet person, leaves still on their back.",
  does: "Lies among the dead bodies and looks like one of them, except that one hand twitches. It gets up when a player comes within 2.5 m, then walks and hits like a Walker. 10 HP. From wave 3, 4 to 6 in a wave.",
  radiusM: 0.35, extentM: 1.15,
  looks: [
    { code: "SL-A", name: "The Overcoat", note: "An older man in a long brown coat, one arm still stretched out. The coat spread on the road like a wing; a page of newspaper is pasted to his back. It stays there when he stands. The stretched hand twitches." },
    { code: "SL-B", name: "The Student", note: "A young woman in a grey hoodie and jeans, canvas school bag still on her back, wet brown hair spread on the road. One arm flung out sideways: that hand twitches. The smallest and thinnest of the three." },
    { code: "SL-C", name: "The Neighbour", note: "A big bald man who went outside in his bathrobe and striped pyjamas. One slipper on, one foot bare. A flat paper cup and leaves stuck on him. The widest shape, lying and standing." },
  ],
  poses: [
    { id: "lie", label: "Lying", when: "Until a player comes within 2.5 m. One hand and forearm jerk hard, once more weaker, then lie still. Nothing else moves.", frames: 10, loop: true },
    { id: "rise", label: "Gets up", when: "The scare: hands under the shoulders, up on all fours, one foot forward, standing. 1 s.", frames: 9 },
    { id: "walk", label: "Walk", when: "Awake: a Walker's shuffle, arms out, mud on the hands, water and leaves on the back.", frames: 10, loop: true },
    { id: "strike", label: "Strike", when: "The hit: both arms up, then down on the player.", frames: 4 },
    { id: "death", label: "Death", when: "Killed on its feet: it falls the way it was found, and the hand is still.", frames: 5 },
    { id: "body", label: "Not a zombie: an ordinary body", when: "For comparison in the actions, and what is left if it is killed while lying: the same drawing with a still hand.", frames: 1 },
    { id: "bed", label: "What it leaves on the road", when: "Drawn on the ground from the moment it gets up: the water, the mud and leaves, and the shape of the body in them.", frames: 1 },
  ],
  elements: {
    "water and silt": "The rain ran down the street and stopped against the body: dark water all round, mud and leaves piled on one side, the uphill side. On the road, under everything. It stays behind when the Sleeper gets up.",
    legs: "Full length, toes down, soles showing: that is what says dead and not crawling. Mud on the lower legs. On the road, under the clothes.",
    arms: "Fallen where they fell. One hand is clear of the clothes, because it is the one that twitches. Hands grey with mud from the road. They come out from under the back.",
    neck: "Links the head to the back. Under the collar.",
    back: "The side that faced the sky: soaked, so the shoulder blades and spine show through the cloth. Mud up one side, the same side as the pile on the road.",
    "coat skirt": "Coat and bathrobe only: cloth heavy with water lies spread over the legs, and drags behind when it walks. Over the legs, held at the waist by the belt.",
    "school bag": "Student only: worn on the back, so above the back and the straps go over the shoulders.",
    litter: "What the wind and rain stuck on a body that didn't move: leaves, a newspaper page, a paper cup. Only on the back, on top of the clothes, and still there when it stands.",
    head: "Lying on one cheek, face toward the side with the mud. Standing, that half of the face is caked grey. The highest part when it stands.",
  },
  actions: [
    {
      id: "among", name: "One of these is not dead", goal: "Look at the hands before you walk through: one of the three is moving.", seconds: 6.6, view: [3.5, 2.1],
      keys: [[0.35, "Three bodies, one hand moves"], [2.9, "Closer..."], [3.5, "2.5 m: it pushes up"], [3.85, "Nearly standing"], [5.0, "It comes, the others lie still"], [6.4, "Dead for good"]],
      parts: [["Hand", "A hard jerk, a weaker one, then still for about a second, until it wakes. The only thing that moves."], ["Rainwater", "Pale rings spread from the hand at each jerk: a small game effect."], ["Other bodies", "Do nothing, ever."], ["Whole body", "Flat, then up in 1 s, turning to the player as it stands."], ["Water and mud", "Stay on the road with the shape of the body in them."], ["Red ring", "The 2.5 m, sketched here only so you can see the distance. The player would not see it."]],
      stage(t, look) {
        const p = px2(t), others: Sprite[] = [{ frame: "body", x: 1.0, y: 1.05, rot: 2.75, look: (look + 1) % 3 }, { frame: "body", x: -2.35, y: 0.95, rot: -1.0, look: (look + 2) % 3 }];
        const face = angTo(B.x, B.y, 2.6, PY), hx = B.x + Math.cos(face) * SPEED * Math.max(0, Math.min(t, 5.3) - 4.2), hy = B.y + Math.sin(face) * SPEED * Math.max(0, Math.min(t, 5.3) - 4.2);
        const you: Sprite = { frame: S, x: p, y: PY, rot: Math.PI + ramp(t, 3.2, 3.6) * (angTo(p, PY, B.x, B.y) + (angTo(p, PY, B.x, B.y) < 0 ? TAU : 0) - Math.PI) };
        if (t < 3.2) return [...others, { frame: "lie", ...B, k: twitch(t) }, you];
        const bed: Sprite = { frame: "bed", ...B };
        if (t < 4.2) return [...others, bed, { frame: "rise", x: B.x, y: B.y, rot: B.rot + (face - B.rot) * ramp(t, 3.6, 4.2), k: (t - 3.2) / RISE }, you];
        return [...others, bed, { frame: t < 5.3 ? "walk" : "death", x: hx, y: hy, rot: face, k: t < 5.3 ? (t - 4.2) * 1.5 : clamp01((t - 5.3) / 0.6) }, you];
      },
      under(g, t, look) { if (t < 3.2) ripple(g, look, B.x, B.y, B.rot, t); wakeRing(g, B.x, B.y, t < 3.2 ? 0.7 : 1 - ramp(t, 3.2, 3.6)); },
      over(g, t) { const q = t - 5.1, a = q < 0 || q > 0.2 ? 0 : 1 - q / 0.2; shotLine(g, 2.65 - 0.82, PY - 0.02, 0.95, -0.44, a); },
    },
    {
      id: "wake", name: "It gets up", goal: "That was a body a second ago. Back off or shoot, now.", seconds: 6.4, view: [3.2, 1.4],
      keys: [[0.4, "Only the hand moves"], [1.85, "2.5 m: it pushes up"], [2.1, "On all fours"], [2.45, "Standing"], [3.6, "Walks like a Walker"], [4.5, "Hits"], [6.2, "Falls as it was found"]],
      parts: [["Hand", "Twitches while it lies. The first thing to push down when it wakes."], ["Head", "Comes off the road first and turns to the player."], ["Back", "Folds up over the knees, then rides upright; what is stuck on it stays."], ["Coat, hair, bag", "Follow late, heavy with water."], ["Water and mud", "Stay on the road."]],
      stage(t) {
        const x0 = -1.5, w = Math.max(0, Math.min(t, 4.2) - 2.6) * SPEED, you: Sprite = { frame: S, x: 2.4 - 1.4 * clamp01(t / 1.6) + 0.45 * ramp(t, 1.8, 2.6) + 0.95 * ramp(t, 5.3, 6.1), y: 0, rot: Math.PI };
        if (t < 1.6) return [{ frame: "lie", x: x0, y: 0, k: twitch(t) }, you];
        const bed: Sprite = { frame: "bed", x: x0, y: 0 };
        if (t < 2.6) return [bed, { frame: "rise", x: x0, y: 0, k: (t - 1.6) / RISE }, you];
        if (t < 4.2) return [bed, { frame: "walk", x: x0 + w, y: 0, k: (t - 2.6) * 1.5 }, you];
        if (t < 5.4) return [bed, { frame: "strike", x: x0 + w + 0.12 * ramp(t, 4.35, 4.5), y: 0, k: t < 4.7 ? (t - 4.2) / 0.3 : 1 - ramp(t, 4.7, 5.1) }, you];
        return [bed, { frame: "death", x: x0 + w + 0.12 - 0.35 * ramp(t, 5.4, 5.8), y: 0, k: clamp01((t - 5.4) / 0.6) }, you];
      },
      under(g, t, look) { if (t < 1.6) ripple(g, look, -1.5, 0, 0, t); wakeRing(g, -1.5, 0, t < 1.6 ? 0.7 : 1 - ramp(t, 1.6, 2)); },
      over(g, t) { const hit = clamp01(1 - Math.abs(t - 4.52) / 0.12); if (hit > 0) { g.save(); g.globalAlpha = hit; g.strokeStyle = "#e0392f"; g.lineWidth = 0.05; g.beginPath(); g.arc(1.45, 0, 0.45, 0, TAU); g.stroke(); g.restore(); } const q = t - 5.25; shotLine(g, 0.98, 0, 0.8, 0, q < 0 || q > 0.18 ? 0 : 1 - q / 0.18); },
    },
    {
      id: "spotted", name: "Spotted first", goal: "You saw the hand move: one shot from far away and it never gets up.", seconds: 4.2, view: [3.2, 1.3],
      keys: [[0.3, "The hand moves"], [1.65, "Stop outside 2.5 m, aim"], [2.03, "Shot where it lies"], [3.5, "The hand is still"]],
      parts: [["Hand", "Twitches, clenches once on the shot, then never moves again."], ["Everything else", "Stays flat. No getting up."], ["Player", "Stays more than 2.5 m away."]],
      stage(t) { return [t < 2 ? { frame: "lie", x: -1.5, y: 0, k: twitch(t) } : { frame: t < 2.25 ? "lie" : "body", x: -1.5 - 0.03 * ramp(t, 2, 2.08), y: 0, k: 0.25 }, { frame: S, x: 2.6 - 0.8 * ramp(t, 0.4, 1.5), y: 0, rot: Math.PI }]; },
      under(g, t, look) { if (t < 2) ripple(g, look, -1.5, 0, 0, t); wakeRing(g, -1.5, 0, 0.7 - 0.7 * ramp(t, 2, 2.5)); },
      over(g, t) { const q = t - 2; shotLine(g, 0.98, 0, -1.05, 0.02, q < 0 || q > 0.16 ? 0 : 1 - q / 0.16); },
    },
  ],
  notes: [
    "In these pictures the ordinary dead bodies are the other two looks without the twitch. In the game they must be drawn in this same style, or the Sleeper is easy to pick out before the hand moves.",
    "The jerk throws the hand about 0.15 m (5 pixels at game size) and the water answers with pale rings. The rings are a small game effect, not part of the body picture. How often it jerks (every 1.6 s here) is the dial for how easy it is to spot.",
    "The getting-up time (1 s) and the walking speed shown (1.3 m/s) are proposals; the list only gives 10 HP and 2.5 m.",
    "It is 1.8 m long when it lies but the game's body is a 0.35 m circle in the middle. Shots at the head or legs would miss unless the lying body gets a longer hit shape.",
    "When it wakes, the water and mud must stay on the road as a second picture (included as a pose).",
  ],
  draw,
};
