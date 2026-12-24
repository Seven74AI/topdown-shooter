/**
 * Story 15.2: the Sleeper's two looks (designer 2026-12-24: SL-B the student, SL-C the neighbour), lying, getting up, walking,
 * hitting and falling, ported unchanged from the picked page (`docs/art/new-zombies/src/z/sleeper.ts`; metres, facing +y; the
 * exported functions take the game's convention: `r` px, facing +x).
 *
 * Driving idea: it died face down in the rain and the street began to cover it. Clothes soaked dark, silt against one flank, leaves
 * pasted on the side that faced the sky; face, hands and knees caked with the road's mud. Standing up it is the same person. The
 * still bodies in the streets are the lying picture at rest, so nothing tells them apart but the hand that jerks.
 */
import { artKit } from "./bruteArt";
import { backPath, backPt, bareFoot, blend, bones, claw, clipTo, drawTube, fold, hairCap, headSide, headTop, keyed, leaf, onBack, outline, shoe, smooth, soft, tube, type Build } from "./bodyKit";
import { TAU, el, frame, tone, type G, type Pt } from "./newZombieKit";
const { blobPath, fillP, strokeP, part, E } = artKit;

export type SleeperPose = "lie" | "rise" | "walk" | "strike" | "death" | "body" | "bed";
const STUDENT = 0;
const ROBE = 1;

/** A pose: shoulders, hips, head (and its tilt), elbows, wrists, hands (angle, curl), knees, feet, soles up, the robe's hem and half width, head on its cheek. */
interface Sk { s: Pt; h: Pt; hd: Pt; ht: number; el: [Pt, Pt]; wr: [Pt, Pt]; ha: [number, number]; curl: [number, number]; knee: [Pt, Pt]; foot: [Pt, Pt]; fa: [number, number]; sole: number; hem: Pt; hw: number; side: number }
const SIDES = [-1, 1] as const;
const UP = Math.PI / 2;
const SILT = "96,88,74", MUD = "104,96,82";

interface Look { b: Build; skin: string; top: string; legs: string; shoe: string; sole: string; hair: string; face: 1 | -1; arm: number; leg: number; hs: number; tw: 0 | 1 }
const LOOKS: readonly Look[] = [
  { b: { sh: 0.195, wa: 0.145, hi: 0.17 }, skin: "#a39e8e", top: "#74736a", legs: "#46505a", shoe: "#8a857a", sole: "#a19c90", hair: "#513c2e", face: -1, arm: 0.95, leg: 0.95, hs: 0.049, tw: 0 },
  { b: { sh: 0.265, wa: 0.25, hi: 0.24 }, skin: "#9d9484", top: "#5d4240", legs: "#87857b", shoe: "#5d4a38", sole: "#7c7264", hair: "#8b8880", face: 1, arm: 1.2, leg: 1.15, hs: 0.06, tw: 1 },
];

// ───────────── poses ─────────────
const LIE: readonly Sk[] = [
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
      if (look === ROBE && i === 0) bareFoot(c, ft, K.fa[i]!, 0.23, L.skin, m);
      else shoe(c, ft, K.fa[i]!, [0.215, 0.235][look]!, L.shoe, L.sole, K.sole, m);
    };
    if (!up) foot();
    const ws = [0.17, 0.155, 0.13, 0.13, look === STUDENT ? 0.095 : 0.125].map((w) => w * L.leg);
    drawTube(c, tube([hip, kn, ft], ws), L.legs, {
      weave: 40 + i, folds: [0.3, 0.44, 0.53, 0.62, 0.86],
      marks: [[0.5, 0, 0.1, "20,20,20", 0.4], [0.7, -0.3 * m, 0.11, SILT, 0.55], [0.95, 0, 0.09, SILT, 0.6], [0.25, 0.4, 0.05, "190,205,225", 0.18]],
      more: (q, t) => { if (look === ROBE) for (const v of [-0.6, -0.15, 0.3, 0.75]) strokeP(q, (g) => { for (let u = 0; u <= 1; u += 0.1) { const p = t.at(u, v); if (u) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); } }, "rgba(58,52,58,0.5)", 0.011); },
    });
    if (up) foot();
  });
  onBack(c, K.s, K.h, () => part(c, (q) => blobPath(q, 0, -0.44, L.b.hi * 1.0, 0.13, 4, 0.04, 40), { base: L.legs, lit: "radial", box: [-L.b.hi, -0.58, L.b.hi, -0.3], hi: 0.24, lo: 0.45, line: 1.2, tex: (q) => {
    strokeP(q, (g) => { g.moveTo(0, -0.36); g.lineTo(0, -0.6); }, "rgba(0,0,0,0.45)", 0.016);
    if (look === STUDENT) for (const m of SIDES) strokeP(q, (g) => { g.moveTo(m * 0.05, -0.4); g.lineTo(m * 0.05, -0.49); g.lineTo(m * 0.09, -0.51); g.lineTo(m * 0.13, -0.49); g.lineTo(m * 0.13, -0.4); }, "rgba(0,0,0,0.35)", 0.009);
  } }));
}
/** The soaked skirt of the bathrobe: it lies wherever the water left it. */
function skirt(c: G, L: Look, K: Sk): void {
  const a = backPt(K.s, K.h, -L.b.wa * 0.97, -0.34), b = backPt(K.s, K.h, L.b.wa * 0.97, -0.34), [hx, hy] = K.hem, w = K.hw;
  const at = (x: number, y: number): Pt => { const l: Pt = [a[0] + (hx - w - a[0]) * y, a[1] + (hy - a[1]) * y], r: Pt = [b[0] + (hx + w - b[0]) * y, b[1] + (hy - b[1]) * y], f = (x + 1) / 2; return [l[0] + (r[0] - l[0]) * f, l[1] + (r[1] - l[1]) * f]; };
  const p = smooth([a, at(-1.04, 0.45), at(-1.0, 0.92), at(-0.62, 1.04), at(-0.22, 0.97), at(-0.05, 1.06), [at(0.02, 0.62)[0], at(0.02, 0.62)[1]], at(0.1, 1.0), at(0.45, 1.05), at(0.9, 0.96), at(1.05, 0.5), b, at(0, -0.12)]);
  part(c, p, { base: tone(L.top, -0.06), lit: "radial", box: [hx - w, hy, hx + w, a[1]], hi: 0.26, lo: 0.46, rim: 0.3, line: 1.2, tex: (q) => {
    for (const x of [-0.75, -0.42, 0.35, 0.68]) fold(q, at(x * 0.8, 0.02), at(x * 1.0, 0.5), at(x * 1.08, 1), 0.016, 0.42);
    soft(q, at(0.7, 0.8)[0], at(0.7, 0.8)[1], 0.15, SILT, 0.6); soft(q, at(-0.6, 1)[0], at(-0.6, 1)[1], 0.12, SILT, 0.5); soft(q, at(-0.4, 0.4)[0], at(-0.4, 0.4)[1], 0.09, "190,205,225", 0.14);
  } });
  // the belt holds it at the waist, over the seam
  onBack(c, K.s, K.h, () => {
    const w = L.b.wa * 1.02, h = 0.03, y = -0.335;
    part(c, (q) => { q.moveTo(-w, y + h); q.quadraticCurveTo(0, y + h + 0.02, w, y + h); q.lineTo(w, y - h); q.quadraticCurveTo(0, y - h + 0.02, -w, y - h); q.closePath(); }, { base: tone(L.top, -0.35), lit: "top", box: [-w, y - h, w, y + h + 0.02], hi: 0.25, lo: 0.3, rim: 0.25, line: 1 });
  });
}
function arms(c: G, look: number, L: Look, K: Sk): void {
  SIDES.forEach((m, i) => {
    const S = backPt(K.s, K.h, m * (L.b.sh - 0.045), -0.035), t = tube([S, K.el[i]!, K.wr[i]!], [0.13, 0.12, 0.105, 0.1, 0.092].map((w) => w * L.arm));
    claw(c, K.wr[i]!, K.ha[i]!, L.hs, L.skin, m, { spread: 0.55, curl: K.curl[i]!, long: 1.1, dirt: MUD });
    drawTube(c, t, L.top, { weave: 50 + i, folds: [0.3, 0.42, 0.5, 0.58, 0.8], marks: [[0.5, 0, 0.08, "18,18,18", 0.4], [0.9, 0, 0.09, MUD, 0.6], [0.2, -0.4, 0.05, "190,205,225", 0.18], [0.65, 0.5 * m, 0.07, SILT, 0.5]], more: (q) => { const a = t.at(0.965, -1.2), b = t.at(0.965, 1.2); strokeP(q, (g) => { g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); }, "rgba(0,0,0,0.4)", look === STUDENT ? 0.03 : 0.014); } });
  });
}
const neck = (c: G, L: Look, K: Sk): void => drawTube(c, tube([backPt(K.s, K.h, 0, 0), K.hd], [0.13, 0.115]), L.skin, { marks: [[0.5, 0, 0.08, "60,52,60", 0.5]] });
function back(c: G, look: number, L: Look, K: Sk): void {
  const b = L.b, path = backPath(b);
  onBack(c, K.s, K.h, () => {
    part(c, path, { base: L.top, lit: "radial", box: [-b.sh, -0.52, b.sh, 0.07], hi: 0.3, lo: 0.5, rim: 0.32, line: 1.2, tex: (q) => { for (let i = 0; i < 10; i++) soft(q, Math.sin(i * 2.4) * b.sh * 0.8, 0.02 - i * 0.055, 0.085, i % 2 ? "14,14,14" : "190,205,225", i % 2 ? 0.26 : 0.09); } });
    clipTo(c, path, () => {
      bones(c, b, look === ROBE ? 0.7 : 1.2); // soaked cloth clings
      for (const m of SIDES) for (const [y, d] of [[-0.09, -0.1], [-0.19, -0.2]] as const) fold(c, [m * (b.sh - 0.005), y], [m * b.sh * 0.6, y - 0.045], [m * b.sh * 0.15, d - 0.09], 0.016, 0.34);
      fold(c, [-b.wa, -0.27], [0, -0.315], [b.wa * 0.7, -0.25], 0.016, 0.32); fold(c, [-b.wa * 0.7, -0.43], [0, -0.4], [b.wa, -0.45], 0.015, 0.28);
      // silt washed against one flank, a tide line up the back
      soft(c, L.face * b.sh, -0.3, 0.17, SILT, 0.75, 1.5); soft(c, L.face * b.sh * 0.8, -0.12, 0.11, SILT, 0.45); soft(c, -L.face * b.wa, -0.44, 0.12, SILT, 0.5);
    });
    outline(c, path);
    if (look === ROBE) { // collar round the nape
      const p = smooth([[-0.1, 0.055], [-0.06, 0.095], [0, 0.105], [0.06, 0.095], [0.1, 0.055], [0.07, 0.012], [0, -0.03], [-0.07, 0.012]]);
      part(c, p, { base: tone(L.top, 0.1), lit: "radial", box: [-0.1, -0.02, 0.1, 0.1], hi: 0.3, lo: 0.4, rim: 0.3, line: 1 });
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
    if (look === STUDENT) { leaf(c, 0.05, -0.17, 0.065, 1.9, "#4b3b27"); leaf(c, -0.07, -0.33, 0.055, 0.3, "#4b3b27"); leaf(c, 0.14, -0.02, 0.055, 2.6, "#57462e"); }
    if (look === ROBE) {
      leaf(c, -0.17, -0.1, 0.07, 1.0, "#6a5a3c"); leaf(c, 0.14, -0.23, 0.065, 3.7, "#5f5035"); leaf(c, -0.03, -0.47, 0.06, 5.2, "#6a5a3c");
      // a flattened paper cup and its lid mark
      c.save(); c.translate(0.05, -0.08); c.rotate(-0.7);
      part(c, (q) => { q.moveTo(-0.035, -0.06); q.lineTo(0.035, -0.06); q.lineTo(0.05, 0.06); q.quadraticCurveTo(0, 0.075, -0.05, 0.06); q.closePath(); }, { base: "#8f897b", lit: "top", box: [-0.05, -0.06, 0.05, 0.07], hi: 0.3, lo: 0.4, line: 1, tex: (q) => { fillP(q, (g) => g.rect(-0.06, -0.02, 0.12, 0.045), "#5d4a3e"); fold(q, [-0.04, -0.03], [0, 0.01], [0.045, -0.015], 0.01, 0.4); } });
      c.restore();
    }
  });
}
function headOf(c: G, look: number, L: Look, K: Sk): void {
  const s = [0.1, 0.113][look]!, [x, y] = K.hd;
  if (K.side > 0.5) {
    headSide(c, K.hd, s, L.skin, L.hair, L.face, K.ht, { bald: look === ROBE ? 1 : 0, ...(look === STUDENT ? { long: 1 } : {}) });
    soft(c, x + L.face * s * 0.75, y - s * 0.1, s * 0.6, MUD, 0.65); // the cheek is in the mud
    return;
  }
  if (look === STUDENT) for (const [a, b, l] of [[-0.05, -0.09, 0.2], [0.0, -0.02, 0.23], [0.05, 0.075, 0.19]] as const) drawTube(c, tube([[x + a, y - s * 0.4], [x + b, y - s * 1.1], [x + b * 1.25, y - s * 0.6 - l]], [0.07, 0.055, 0.016]), L.hair, { folds: [0.4] });
  headTop(c, x, y, s, L.skin, L.hair, 65 + look * 5, K.ht);
  c.save(); c.translate(x, y); c.rotate(K.ht);
  // the half that lay on the road: brow, nose and cheek caked grey
  clipTo(c, (q) => E(q, 0, 0, s * 0.86, s), () => soft(c, L.face * s * 0.35, s * 0.85, s * 0.8, MUD, 0.95));
  if (look === STUDENT) hairCap(c, s, L.hair, 0, 10);
  else { // a bald crown inside a wet grey ring
    const r = (q: G): void => { q.moveTo(-s * 0.9, s * 0.1); q.bezierCurveTo(-s * 1.05, -s * 1.3, s * 1.05, -s * 1.3, s * 0.9, s * 0.1); q.bezierCurveTo(s * 0.62, s * 0.05, s * 0.78, -s * 0.62, 0, -s * 0.66); q.bezierCurveTo(-s * 0.78, -s * 0.62, -s * 0.62, s * 0.05, -s * 0.9, s * 0.1); q.closePath(); };
    part(c, r, { base: L.hair, lit: "radial", box: [-s, -s, s, s * 0.2], hi: 0.3, lo: 0.4, rim: 0.2, line: 0.9, tex: (q) => { for (let i = 0; i < 9; i++) { const a = -0.2 - i * 0.34; strokeP(q, (g) => { g.moveTo(Math.cos(a) * s * 0.6, Math.sin(a) * s * 0.6); g.lineTo(Math.cos(a - 0.2) * s, Math.sin(a - 0.2) * s); }, "rgba(0,0,0,0.35)", s * 0.06); } } });
  }
  if (look === STUDENT) leaf(c, s * 0.35, -s * 0.35, 0.05, 0.6, "#4b3b27");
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
  lv.forEach(([x, y, r, s], i) => leaf(c, f * x + mx, y, s, r + 1 + look, ["#5a4a30", "#4c4029", "#57482f", "#4f3f28", "#5a4a30"][i]!));
}
function draw(c: G, look: number, pose: SleeperPose, k: number): void {
  const L = LOOKS[look]!, w = L.b.sh;
  if (pose === "bed") { el(c, "water and silt", (q) => bed(q, look, true)); return; }
  const K = pose === "lie" ? lie(look, k) : pose === "body" ? lie(look, 0) : pose === "rise" ? rise(look, k) : pose === "strike" ? strike(look, k) : pose === "death" ? fall(look, k) : walk(k, w);
  if (pose === "lie" || pose === "body") el(c, "water and silt", (q) => bed(q, look, false));
  el(c, "legs", (q) => legsOf(q, look, L, K));
  el(c, "arms", (q) => arms(q, look, L, K));
  el(c, "neck", (q) => neck(q, L, K));
  el(c, "back", (q) => back(q, look, L, K));
  if (look === ROBE) el(c, "coat skirt", (q) => skirt(q, L, K));
  if (look === STUDENT) el(c, "school bag", (q) => pack(q, K));
  el(c, "litter", (q) => litter(q, look, K));
  el(c, "head", (q) => headOf(q, look, L, K));
}

/** The Sleeper's look `look` (0 the student, 1 the neighbour) in `pose`, `k` of the way through it (0–1), the game's convention. */
export function drawSleeper(c: G, r: number, look: number, pose: SleeperPose, k = 0): void {
  frame(c, r, 0.35, () => draw(c, look, pose, k));
}
/** The twitching hand as it lies (m, facing +x, from the body's middle): the rings on the water start there. */
export const SLEEPER_HAND: readonly Pt[] = LOOKS.map((L, i) => { const h = LIE[i]!.wr[L.tw]; return [h[1] + 0.05, -h[0]] as const; });
