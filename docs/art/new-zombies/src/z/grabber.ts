/**
 * The Grabber. Driving idea (accepted): pinned under a car, it tore itself free; both arms stretched out of their sockets.
 * One kind of damage: the car. Where the wheel stood explains each look (across the back, on the hips, over shoulder and head).
 * The person pulled, the car didn't give, the shoulders did: empty sockets, taut bruised skin, then the arm bone's head far
 * down the arm, elbows loose, hands grown big from hauling. The sleeves tore off exactly at the sockets.
 */
import { artKit, clamp01, head, layer, outline, ramp, ring, TAU, type G, type Pt, type Sprite, type Zombie } from "../lib";
import { backPath, backPt, bones, claw, clipTo, drawTube, fold, hairCap, keyed, onBack, puff, shoe, shotLine, smooth, soft, tone, tube, tyre, type Build, type Mark, type Tube } from "./grabber-kit";
const { E, blobPath, fillP, strokeP, part } = artKit;

interface Sk { s: Pt; h: Pt; hd: Pt; ht: number; arm: [Pt[], Pt[]]; ha: [number, number]; curl: number; spr: number; knee: [Pt, Pt]; foot: [Pt, Pt]; fa: [number, number]; fl: number }
const SIDES = [-1, 1] as const;
const UP = Math.PI / 2;

interface Look { b: Build; skin: string; top: string; under: string; legs: string; shoe: string; sole: string; hair: string; bald: number; glove?: string; hs: number; aw: number }
const LOOKS: readonly Look[] = [
  { b: { sh: 0.228, wa: 0.15, hi: 0.16 }, skin: "#a3a392", top: "#43454c", under: "#a3a198", legs: "#3d3e42", shoe: "#3b2c22", sole: "#4a4038", hair: "#33271d", bald: 0.25, hs: 0.084, aw: 1.18 },
  { b: { sh: 0.27, wa: 0.225, hi: 0.215 }, skin: "#a08f7c", top: "#6e5a41", under: "#6e5a41", legs: "#65533d", shoe: "#3a342e", sole: "#57503f", hair: "#3a3632", bald: 0.6, hs: 0.096, aw: 1.4 },
  { b: { sh: 0.205, wa: 0.13, hi: 0.165 }, skin: "#b3a595", top: "#b0a78f", under: "#b0a78f", legs: "#35363a", shoe: "#8d897f", sole: "#4b4a48", hair: "#54301f", bald: 0, glove: "#3a3a3d", hs: 0.078, aw: 1.08 },
];

// ───────────── poses ─────────────
/** One arm walking on its hand: planted (0–0.6, the body passes over it), then swung forward. */
function gait(p: number): { y: number; lift: number } {
  if (p < 0.6) return { y: 1.0 - (p / 0.6) * 0.42, lift: 0 };
  const q = (p - 0.6) / 0.4;
  return { y: 0.58 + (q * q * (3 - 2 * q)) * 0.42, lift: Math.sin(q * Math.PI) };
}
function walk(look: number, k: number): Sk {
  const sw = Math.sin(k * TAU);
  const arm: [Pt[], Pt[]] = [[], []], knee: [Pt, Pt] = [[0, 0], [0, 0]], foot: [Pt, Pt] = [[0, 0], [0, 0]], ha: [number, number] = [0, 0];
  SIDES.forEach((m, i) => {
    const g = gait((((k + (m > 0 ? 0.05 : 0.55)) % 1) + 1) % 1);
    const bend = (1.0 - g.y) * 0.42 + g.lift * 0.06, hx = 0.21 + g.lift * 0.1;
    arm[i] = [[m * 0.245, 0.2], [m * (0.3 + bend), 0.1 + g.y * 0.42], [m * (0.27 + bend * 0.75), 0.1 + g.y * 0.68], [m * hx, g.y - 0.03]];
    ha[i] = UP + m * (0.12 - g.lift * 0.3);
    // it stands: the bent back hides the legs; one foot shows behind on the back step. The mechanic's right foot is turned out and scrapes
    const f = Math.sin(k * TAU + (m > 0 ? Math.PI : 0));
    knee[i] = look === 1 && m > 0 ? [0.17, -0.2 + f * 0.02] : [m * (0.13 + (look === 1 ? 0.03 : 0)), -0.12 + f * 0.08];
    foot[i] = look === 1 && m > 0 ? [0.2, -0.33 + f * 0.035] : [m * (0.135 + (look === 1 ? 0.03 : 0)), -0.18 + f * 0.17];
  });
  return { s: [sw * 0.018, 0.09], h: [-sw * 0.022, look === 1 ? -0.23 : -0.19], hd: [sw * 0.02, 0.25], ht: -sw * 0.1, arm, ha, curl: 0.22, spr: 0.55, knee, foot, fa: look === 1 ? [UP + 0.12, -0.35] : [UP + 0.12, UP - 0.12], fl: 0 };
}
const sym = (p: Pt[]): [Pt[], Pt[]] => [p.map(([x, y]) => [-x, y] as Pt), p];
function still(look: number, o: Partial<Sk>): Sk { return { ...walk(look, 0.25), s: [0, 0.09], hd: [0, 0.25], ht: 0, ...o }; }
/** The warning: it rears back and opens both arms wide. The gap between the hands is where you must not stand. */
function reach(look: number, k: number): Sk {
  const a = walk(look, 0.05);
  const wide = still(look, { s: [0, 0.02], hd: [0, 0.16], arm: sym([[0.31, 0.09], [0.58, 0.2], [0.76, 0.42], [0.8, 0.66]]), ha: [UP + 0.15, UP - 0.15], curl: 0.02, spr: 1 });
  const full = still(look, { s: [0, 0.0], hd: [0, 0.13], arm: sym([[0.31, 0.06], [0.63, 0.13], [0.86, 0.36], [0.9, 0.62]]), ha: [UP - 0.1, UP + 0.1], curl: 0.0, spr: 1.15 });
  return keyed([[0, a], [0.6, wide], [1, full]], k);
}
/** The hug, measured on a survivor standing `HOLD_D` ahead with their back to it. Side +1 goes over their shoulder, side −1 under their arm and up the other side. */
const HOLD_D = 0.64;
function hold(look: number, k: number): Sk {
  const q = 0.5 - 0.5 * Math.cos(k * TAU); // squeeze
  return still(look, {
    s: [0, 0.12 + q * 0.015], hd: [-0.07, 0.31 + q * 0.012], ht: 0.3 + q * 0.12, h: [0.0, look === 1 ? -0.2 : -0.16],
    arm: [
      [[-0.31, 0.22], [-0.43 + q * 0.03, 0.56], [-0.3 + q * 0.02, 0.92 - q * 0.02], [0.1, 0.98 - q * 0.02]],
      [[0.28, 0.27], [0.31 - q * 0.02, 0.56], [0.2 - q * 0.02, 0.84 - q * 0.01], [-0.02, 0.89 - q * 0.01]],
    ],
    ha: [-0.55, Math.PI + 0.35], curl: 0.5 + q * 0.15, spr: 0.55,
  });
}
const LUNGE = (look: number): Sk => still(look, { s: [0, 0.2], hd: [0, 0.36], arm: sym([[0.27, 0.36], [0.5, 0.64], [0.42, 0.9], [0.2, 1.04]]), ha: [UP - 0.5, UP + 0.5], curl: 0.1, spr: 0.9 });
function snatch(look: number, k: number): Sk {
  return keyed([[0, reach(look, 1)], [0.6, LUNGE(look)], [1, hold(look, 0)]], k);
}
/** The grip slips: the loose arms can't lock for long. They slide off, drop open, and it sways back. */
function slip(look: number, k: number): Sk {
  const drop = still(look, { s: [0, 0.03], hd: [0.03, 0.18], ht: -0.3, arm: [[[-0.3, 0.13], [-0.5, 0.24], [-0.58, 0.48], [-0.5, 0.7]], [[0.3, 0.12], [0.46, 0.28], [0.48, 0.52], [0.4, 0.76]]], ha: [UP - 0.2, UP + 0.1], curl: 0.5, spr: 0.4 });
  return keyed([[0, hold(look, 0)], [0.45, LUNGE(look)], [1, drop]], k);
}
function fall(look: number, k: number): Sk {
  const a = LUNGE(look);
  const drop = still(look, { s: [0.02, 0.1], h: [0, -0.22], hd: [0.05, 0.27], ht: 0.4, arm: [[[-0.28, 0.17], [-0.46, 0.3], [-0.5, 0.52], [-0.4, 0.74]], [[0.27, 0.2], [0.4, 0.4], [0.33, 0.66], [0.3, 0.9]]], ha: [UP - 0.3, UP - 0.2], curl: 0.4, spr: 0.5 });
  const flat = still(look, { s: [0.03, 0.12], h: [-0.02, -0.37], hd: [0.08, 0.3], ht: 0.75, arm: [[[-0.29, 0.13], [-0.55, 0.22], [-0.72, 0.42], [-0.64, 0.7]], [[0.29, 0.22], [0.36, 0.48], [0.24, 0.74], [0.32, 0.98]]], ha: [UP - 0.45, UP - 0.5], curl: 0.55, spr: 0.7, knee: [[-0.15, -0.66], [0.2, -0.63]], foot: [[-0.17, -0.96], [0.13, -0.95]], fa: [-UP - 0.5 + TAU, -UP + 0.3], fl: 1 });
  return keyed([[0, a], [0.5, drop], [1, flat]], k);
}

// ───────────── drawing ─────────────
/** The torn-out arm: empty socket, taut skin, the bone's head, long upper arm, loose elbow, forearm, thin wrist. */
const ARM_W = [0.074, 0.05, 0.043, 0.098, 0.074, 0.064, 0.076, 0.082, 0.066, 0.05];
const ARM_MARKS: readonly Mark[] = [
  [0.03, 0, 0.07, "74,20,34", 0.85], [0.12, 0.2, 0.055, "92,30,44", 0.8], [0.2, -0.2, 0.05, "84,36,58", 0.6], [0.33, -0.1, 0.045, "232,226,205", 0.5], [0.37, 0.7, 0.04, "70,40,64", 0.5],
  [0.5, 0.4, 0.05, "70,64,74", 0.4], [0.55, -0.4, 0.03, "232,226,205", 0.3], [0.7, 0.5, 0.05, "58,60,48", 0.45], [0.85, 0.2, 0.06, "24,20,16", 0.55], [0.97, 0, 0.07, "18,15,12", 0.65],
];
function armTube(L: Look, K: Sk, i: 0 | 1): Tube {
  const m = SIDES[i], S = backPt(K.s, K.h, m * (L.b.sh - 0.035), -0.03);
  return tube([S, ...K.arm[i]], ARM_W.map((w) => w * L.aw), 34);
}
function drawArm(c: G, L: Look, K: Sk, i: 0 | 1, part: "all" | "arm" | "hand" = "all"): void {
  const t = armTube(L, K, i), m = SIDES[i], W = K.arm[i][3]!;
  if (part !== "hand") drawTube(c, t, L.skin, { marks: ARM_MARKS, more: (q) => {
    // cords of the torn joint, pulled tight along the empty skin; then the long tendon to the hand
    for (const v of [-0.35, 0.35]) strokeP(q, (g) => { for (let u = 0.04; u <= 0.27; u += 0.05) { const p = t.at(u, v * (1 - u)); if (u < 0.05) g.moveTo(p[0], p[1]); else g.lineTo(p[0], p[1]); } }, "rgba(222,196,180,0.4)", 0.009);
    strokeP(q, (g) => { for (let u = 0.62; u <= 0.98; u += 0.06) { const p = t.at(u, 0.15); if (u < 0.63) g.moveTo(p[0], p[1]); else g.lineTo(p[0], p[1]); } }, "rgba(60,48,66,0.4)", 0.011);
  } });
  if (part !== "arm") claw(c, W, K.ha[i], L.hs, L.skin, m, { spread: K.spr, curl: K.curl, long: 1.35, dirt: "16,13,11", ...(L.glove ? { glove: L.glove } : {}) });
}
function legs(c: G, look: number, L: Look, K: Sk): void {
  SIDES.forEach((m, i) => {
    const hip = backPt(K.s, K.h, m * L.b.hi * 0.55, -0.47);
    const kn = K.knee[i]!, ft = K.foot[i]!, sole = K.fl, a0 = K.fa[i]!, set = 0.075 * (1 - sole), hl: Pt = [ft[0] - Math.cos(a0) * set, ft[1] - Math.sin(a0) * set]; // standing: the heel shows behind the hem
    if (look !== 2) shoe(c, hl, a0, [0.17, 0.21, 0.16][look]!, L.shoe, L.sole, sole, m);
    else shoe(c, hl, a0, 0.16, L.shoe, L.sole, sole, m);
    const base = look === 2 ? L.skin : L.legs;
    // the mechanic's shins are pressed flat: wider and thinner-looking where the sill came down
    const ws = look === 1 ? [0.17, 0.165, 0.15, 0.175, 0.12] : look === 2 ? [0.13, 0.115, 0.09, 0.1, 0.062] : [0.15, 0.135, 0.115, 0.115, 0.105];
    drawTube(c, tube([hip, kn, ft], ws), base, { ...(look === 2 ? {} : { weave: 60 + i }), folds: look === 2 ? [] : [0.35, 0.48, 0.6, 0.9], marks: look === 1 ? [[0.55, 0, 0.12, "12,11,10", 0.7], [0.75, 0.2, 0.09, "12,11,10", 0.6]] : look === 2 ? [[0.55, 0.2, 0.05, "90,50,44", 0.4], [0.8, 0, 0.05, "40,34,30", 0.5]] : [[0.6, 0, 0.09, "14,12,11", 0.5]] });
    if (look === 2) drawTube(c, tube([hip, [hip[0] + (kn[0] - hip[0]) * 0.75, hip[1] + (kn[1] - hip[1]) * 0.75]], [0.145, 0.135]), L.legs, { folds: [0.4] }); // shorts
  });
  // the seat
  onBack(c, K.s, K.h, () => { const p = (q: G): void => blobPath(q, 0, -0.45, L.b.hi * 1.02, 0.13, 4, 0.04, 40); part(c, p, { base: L.legs, lit: "radial", box: [-L.b.hi, -0.6, L.b.hi, -0.34], hi: 0.24, lo: 0.45, line: 1.2, tex: (q) => { strokeP(q, (g) => { g.moveTo(0, -0.38); g.lineTo(0, -0.6); }, "rgba(0,0,0,0.4)", 0.016); } }); });
}
const neck = (c: G, L: Look, K: Sk): void => drawTube(c, tube([backPt(K.s, K.h, 0, 0), K.hd], [0.135, 0.115]), L.skin, { marks: [[0.55, 0, 0.09, "60,40,56", 0.6]] });
function torso(c: G, look: number, L: Look, K: Sk): void {
  const b = L.b, path = backPath(b, 0.012, 0.02);
  onBack(c, K.s, K.h, () => {
    part(c, path, { base: L.top, lit: "radial", box: [-b.sh, -0.52, b.sh, 0.07], hi: 0.3, lo: 0.5, rim: 0.32, line: 1.2, tex: (q) => {
      for (let i = 0; i < 9; i++) soft(q, Math.sin(i * 2.4) * b.sh * 0.8, -0.05 - i * 0.05, 0.08, i % 2 ? "14,14,14" : "185,190,195", i % 2 ? 0.22 : 0.08);
    } });
    clipTo(c, path, () => {
      if (look === 0) {
        // the shirt shows in the waistcoat's armholes and collar; the back strap with its buckle
        for (const m of SIDES) { part(c, smooth([[m * 0.215, 0.05], [m * 0.14, 0.035], [m * 0.135, -0.06], [m * 0.165, -0.15], [m * 0.225, -0.16]]), { base: L.under, lit: "radial", box: [m > 0 ? 0.12 : -0.23, -0.16, m > 0 ? 0.23 : -0.12, 0.06], hi: 0.3, lo: 0.4, line: 0.9 }); fold(c, [m * 0.2, -0.0], [m * 0.17, -0.06], [m * 0.19, -0.14], 0.012); }
        strokeP(c, (q) => { q.moveTo(0, 0.02); q.lineTo(0, -0.52); }, "rgba(0,0,0,0.35)", 0.01);
        strokeP(c, (q) => { q.moveTo(-0.15, -0.355); q.quadraticCurveTo(0, -0.335, 0.15, -0.355); }, "#2c2d31", 0.034, "butt");
        part(c, (q) => q.rect(-0.022, -0.366, 0.044, 0.042), { base: "#8d8a80", lit: "top", box: [-0.022, -0.366, 0.022, -0.32], line: 0.8 });
      }
      if (look === 1) {
        // coverall: yoke seam, waist elastic, a rag in the back pocket
        strokeP(c, (q) => { q.moveTo(-0.25, -0.1); q.quadraticCurveTo(0, -0.125, 0.25, -0.1); }, "rgba(0,0,0,0.35)", 0.012);
        strokeP(c, (q) => { q.moveTo(-0.25, -0.115); q.quadraticCurveTo(0, -0.14, 0.25, -0.115); }, "rgba(215,200,175,0.2)", 0.01);
        for (let i = -4; i <= 4; i++) fold(c, [i * 0.05, -0.3], [i * 0.048, -0.33], [i * 0.05, -0.37], 0.012, 0.3);
      }
      if (look === 2) {
        // cycling jersey: maroon yoke and band, three back pockets
        fillP(c, (q) => { q.moveTo(-0.3, 0.12); q.lineTo(0.3, 0.12); q.lineTo(0.3, -0.05); q.quadraticCurveTo(0, -0.12, -0.3, -0.05); q.closePath(); }, "#5c3230");
        for (const x of [-0.16, -0.053, 0.053]) part(c, (q) => { q.moveTo(x, -0.38); q.quadraticCurveTo(x + 0.053, -0.395, x + 0.107, -0.38); q.lineTo(x + 0.104, -0.5); q.lineTo(x + 0.003, -0.5); q.closePath(); }, { base: "#5c3230", lit: "top", box: [x, -0.5, x + 0.107, -0.38], hi: 0.25, lo: 0.35, line: 0.8 });
        part(c, (q) => q.rect(0.075, -0.42, 0.055, 0.07), { base: "#9a8f70", lit: "top", box: [0.07, -0.42, 0.13, -0.35], line: 0.8 }); // the bar she never ate
      }
      bones(c, b, look === 1 ? 0.7 : 1.1);
      // everything is pulled toward the two empty sockets
      for (const m of SIDES) for (const [y, d] of [[-0.05, -0.02], [-0.11, -0.1], [-0.17, -0.2]] as const) fold(c, [m * (b.sh - 0.01), y], [m * b.sh * 0.6, y - 0.03], [m * b.sh * 0.18, d - 0.12], 0.014, 0.36);
      fold(c, [-b.wa, -0.3], [0, -0.33], [b.wa * 0.7, -0.28], 0.014, 0.3); fold(c, [-b.wa * 0.8, -0.42], [0, -0.39], [b.wa, -0.43], 0.014, 0.26);
    });
  });
}
/** Skin and cloth split by the weight: a dark lens with a wet lip, no bright bead. */
function split(c: G, x: number, y: number, s: number, seed: number): void {
  const a = seed * 1.3, dx = Math.cos(a) * s * 1.7, dy = Math.sin(a) * s * 1.7;
  soft(c, x, y, s * 2.4, "58,12,10", 0.75);
  fillP(c, (q) => { q.moveTo(x - dx, y - dy); q.quadraticCurveTo(x - dy * 0.55, y + dx * 0.55, x + dx, y + dy); q.quadraticCurveTo(x + dy * 0.45, y - dx * 0.45, x - dx, y - dy); q.closePath(); }, "#4a100d");
  strokeP(c, (q) => { q.moveTo(x - dx * 0.8, y - dy * 0.8); q.quadraticCurveTo(x - dy * 0.3, y + dx * 0.3, x + dx * 0.8, y + dy * 0.8); }, "rgba(140,62,52,0.55)", s * 0.3);
}
/** Where the wheel stood. */
function crush(c: G, look: number, L: Look, K: Sk): void {
  const path = backPath(L.b, 0.012, 0.02);
  onBack(c, K.s, K.h, () => {
    clipTo(c, path, () => {
      if (look === 0) { soft(c, 0.02, -0.22, 0.24, "10,10,10", 0.4); tyre(c, [-0.3, -0.44], [0.3, -0.02], 0.17, 0.012, 1, "150,142,124"); split(c, 0.13, -0.07, 0.026, 6); soft(c, -0.16, -0.36, 0.09, "64,12,10", 0.6); }
      if (look === 1) { soft(c, 0.14, -0.4, 0.24, "8,8,8", 0.75); tyre(c, [0.17, -0.6], [-0.27, -0.13], 0.19, -0.02); split(c, 0.04, -0.24, 0.03, 6); soft(c, 0.12, -0.13, 0.12, "10,9,8", 0.75, 1.3); soft(c, 0.13, -0.15, 0.035, "150,160,175", 0.3, 1.8); }
      if (look === 2) { soft(c, -0.08, -0.16, 0.2, "10,10,10", 0.45); tyre(c, [-0.15, -0.55], [-0.06, 0.14], 0.16, 0.02); split(c, -0.02, -0.2, 0.026, 6); }
    });
    outline(c, path);
  });
}
/** What is left of the sleeves: a torn ring at each socket, tatters pointing the way the arm went. */
function sleeve(c: G, L: Look, K: Sk, i: 0 | 1): void {
  const m = SIDES[i], S = backPt(K.s, K.h, m * (L.b.sh - 0.035), -0.03), a = Math.atan2(K.arm[i][0]![1] - S[1], K.arm[i][0]![0] - S[0]);
  c.save(); c.translate(S[0], S[1]); c.rotate(a);
  const w = 0.066 * (L.b.sh / 0.205), p = (q: G): void => { q.moveTo(-0.045, -w * 0.9); q.quadraticCurveTo(0.0, -w * 1.15, 0.035, -w); q.lineTo(0.088, -w * 0.72); q.lineTo(0.046, -w * 0.42); q.lineTo(0.075, -w * 0.05); q.lineTo(0.04, w * 0.22); q.lineTo(0.1, w * 0.62); q.lineTo(0.035, w * 0.95); q.quadraticCurveTo(0, w * 1.1, -0.045, w * 0.9); q.quadraticCurveTo(-0.075, 0, -0.045, -w * 0.9); q.closePath(); };
  part(c, p, { base: tone(L.under, -0.1), lit: "top", box: [-0.07, -w, 0.1, w], hi: 0.16, lo: 0.4, rim: 0.22, line: 1.1, tex: (q) => { soft(q, 0.055, 0, 0.055, "62,14,14", 0.75); fold(q, [-0.04, -w], [-0.01, 0], [-0.04, w], 0.012, 0.3); } });
  c.restore();
}
function headOf(c: G, look: number, L: Look, K: Sk): void {
  const s = [0.104, 0.112, 0.1][look]!;
  if (look === 2) { // a braid, torn half loose, thrown over the back
    const w = Math.sin(K.ht * 3) * 0.03;
    drawTube(c, tube([[K.hd[0], K.hd[1] - 0.05], [K.s[0] + 0.05 + w, K.s[1] - 0.04], [K.s[0] + 0.075 + w * 1.6, K.s[1] - 0.17], [K.s[0] + 0.05 + w * 2, K.s[1] - 0.25]], [0.06, 0.056, 0.05, 0.04, 0.02]), L.hair, { folds: [0.2, 0.34, 0.48, 0.62, 0.76, 0.88] });
  }
  if (look === 0) { // the tie, thrown over the shoulder by the pull
    const o = (x: number, y: number): Pt => backPt(K.s, K.h, x, y);
    const tie = (q: G): void => { for (const [i, [x, y]] of ([[-0.05, 0.06], [-0.022, 0.05], [-0.075, -0.1], [-0.045, -0.24], [-0.085, -0.3], [-0.115, -0.23], [-0.105, -0.1]] as Pt[]).entries()) { const p = o(x, y); if (i) q.lineTo(p[0], p[1]); else q.moveTo(p[0], p[1]); } q.closePath(); };
    part(c, tie, { base: "#6b3b33", lit: "top", box: [K.s[0] - 0.14, K.s[1] - 0.3, K.s[0], K.s[1] + 0.07], hi: 0.3, lo: 0.3, rim: 0.3, line: 1, tex: (q) => { for (let i = 0; i < 4; i++) { const a = o(-0.14, -0.02 - i * 0.07), b = o(0, 0.03 - i * 0.07); strokeP(q, (g) => { g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); }, "rgba(190,175,140,0.4)", 0.012); } } });
  }
  head(c, K.hd[0], K.hd[1], s, L.skin, L.hair, 80 + look * 7, 1, K.ht, false);
  c.save(); c.translate(K.hd[0], K.hd[1]); c.rotate(K.ht);
  if (look !== 1) hairCap(c, s, L.hair, L.bald, 5 + look);
  if (look === 1) { // grease-black cap worn backwards, peak over the nape
    part(c, (q) => { q.moveTo(-s * 0.62, -s * 0.5); q.bezierCurveTo(-s * 0.75, -s * 1.5, s * 0.75, -s * 1.5, s * 0.62, -s * 0.5); q.closePath(); }, { base: "#4b4238", lit: "top", box: [-s, -s * 1.4, s, -s * 0.4], hi: 0.3, lo: 0.4, line: 1.1 });
    part(c, (q) => E(q, 0, -s * 0.04, s * 0.92, s * 0.94), { base: "#5b5043", lit: "radial", box: [-s, -s, s, s], hi: 0.34, lo: 0.5, rim: 0.3, line: 1.2, tex: (q) => { for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.3; strokeP(q, (g) => { g.moveTo(0, -s * 0.04); g.lineTo(Math.cos(a) * s, Math.sin(a) * s); }, "rgba(0,0,0,0.3)", s * 0.05); } soft(q, s * 0.3, -s * 0.3, s * 0.55, "10,9,8", 0.65); } });
    fillP(c, (q) => E(q, 0, -s * 0.04, s * 0.1, s * 0.1), "#3a332b");
  }
  if (look === 2) { // the helmet took the wheel: long vents, one side caved in
    const p = smooth([[0, s * 1.22], [s * 0.6, s * 0.98], [s * 0.98, s * 0.2], [s * 0.9, -s * 0.7], [s * 0.45, -s * 1.22], [-s * 0.4, -s * 1.2], [-s * 0.72, -s * 0.72], [-s * 0.7, 0], [-s * 0.78, s * 0.5], [-s * 0.55, s * 1.0]]);
    part(c, p, { base: "#a9a79f", lit: "radial", box: [-s, -s * 1.2, s, s * 1.2], hi: 0.4, lo: 0.5, rim: 0.4, line: 1.3, tex: (q) => {
      // a town helmet: smooth shell, two long shallow vents, the tread stamped over the caved side
      for (const x of [0.12, 0.52]) strokeP(q, (g) => { g.moveTo(x * s, s * 0.75); g.quadraticCurveTo(x * s * 1.25, 0, x * s, -s * 0.8); }, "rgba(40,38,38,0.7)", s * 0.13);
      soft(q, -s * 0.6, -s * 0.1, s * 0.45, "12,11,10", 0.7, 1.7); tyre(q, [-s * 0.62, -s * 1.3], [-s * 0.42, s * 1.3], s * 0.72);
      strokeP(q, (g) => { g.moveTo(-s * 0.9, s * 0.35); g.lineTo(-s * 0.35, s * 0.2); g.lineTo(-s * 0.2, -s * 0.15); g.lineTo(s * 0.2, -s * 0.3); }, "rgba(30,12,10,0.9)", s * 0.07);
    } });
  }
  c.restore();
}

function draw(c: G, look: number, pose: string, k: number): void {
  const L = LOOKS[look]!;
  const K = pose === "walk" ? walk(look, k) : pose === "reach" ? reach(look, k) : pose === "snatch" ? snatch(look, k) : pose === "death" ? fall(look, k) : pose === "slip" ? slip(look, k) : hold(look, k);
  if (pose === "holdover") {
    layer(c, "arm over the shoulder", (c) => clipTo(c, (q) => q.rect(-2, 0.24, 4, 3), () => drawArm(c, L, K, 1)));
    layer(c, "gripping hand", (c) => drawArm(c, L, K, 0, "hand"));
    layer(c, "head", (c) => headOf(c, look, L, K));
    return;
  }
  layer(c, "legs", (c) => legs(c, look, L, K));
  layer(c, "arms", (c) => { drawArm(c, L, K, 0, pose === "hold" ? "arm" : "all"); drawArm(c, L, K, 1); });
  layer(c, "torn sleeves", (c) => { sleeve(c, L, K, 0); sleeve(c, L, K, 1); });
  layer(c, "neck", (c) => neck(c, L, K));
  layer(c, "back", (c) => torso(c, look, L, K));
  layer(c, "crush", (c) => crush(c, look, L, K));
  if (pose !== "hold") layer(c, "head", (c) => headOf(c, look, L, K));
}

// ───────────── actions ─────────────
const S = "ref:survivor";
const REACH_M = 1.15, SX = 0.5;
/** Approach (to 1.2 s), warning (to 2.0 s), snatch (to 2.2 s) on a survivor at `sx`, 0. */
function grab(t: number, sx: number): Sprite {
  const x0 = sx - HOLD_D - 0.6;
  if (t < 1.2) return { frame: "walk", x: x0 - (1.2 - t) * 1.4, y: 0, k: t * 1.67 };
  if (t < 2.0) return { frame: "reach", x: x0, y: 0, k: clamp01((t - 1.2) / 0.6) };
  const q = clamp01((t - 2) / 0.2);
  return { frame: "snatch", x: x0 + 0.6 * q, y: 0, k: q };
}
/** Bottom to top: its body and the arm under theirs, the survivor, the arm over their shoulder, both hands and the head. */
function held(t: number, sx: number): Sprite[] {
  const k = (t * 1.25) % 1, j = Math.sin(t * 9) * 0.01, rot = Math.sin(t * 7) * 0.05;
  return [{ frame: "hold", x: sx - HOLD_D, y: 0, k }, { frame: S, x: sx + j, y: j, rot }, { frame: "holdover", x: sx - HOLD_D, y: 0, k }];
}
const warn = (g: G, t: number, sx: number): void => { if (t > 1.2 && t < 2.05) { const q = (t - 1.2) / 0.8; ring(g, sx, 0, 0.62, "#e0392f", 0.35 + 0.5 * q, 0.03 + 0.03 * q); } };
/** The hold clock over the held player (white = people) and a red pulse at each second of damage. */
function clock(g: G, t: number, t0: number, len: number, sx: number): void {
  const q = clamp01((t - t0) / len);
  const b = clamp01(1 - ((t - t0) % 1) / 0.35), R = 1.02;
  g.save(); g.lineWidth = 0.035; g.strokeStyle = "rgba(0,0,0,0.4)"; g.beginPath(); g.arc(sx, 0, R, 0, TAU); g.stroke();
  g.strokeStyle = `rgba(${240 - 16 * b},${240 - 190 * b},${235 - 195 * b},0.8)`; g.lineWidth = 0.035 + 0.04 * b; g.beginPath(); g.arc(sx, 0, R, -UP, -UP + TAU * (1 - q)); g.stroke();
  g.restore();
}
const toward = (x0: number, y0: number, x1: number, y1: number): number => Math.atan2(y1 - y0, x1 - x0);
const beat = (t: number, a: number, b: number, every: number): number => (t < a || t > b ? 0 : clamp01(1 - ((t - a) % every) / 0.09));
const MX = 1.7, MY = 1.45; // the teammate
const GX = SX - HOLD_D;
const muzzle = (x: number, y: number, r: number): Pt => [x + Math.cos(r) * 0.82, y + Math.sin(r) * 0.82];

export const zombie: Zombie = {
  id: "grabber", name: "Grabber",
  idea: "Pinned under a car, it tore itself free: both arms stretched out of their sockets, twice too long, still reaching.",
  sees: "Two pale bare arms, longer than the rest of its body, with big open hands, on a small bent back. The arms are the longest thing on it.",
  does: "30 HP. It walks with both arms out in front. Close to a player it stops and opens both arms for 0.8 s, then snatches. Held: you can't walk and can't shoot it, and you lose 5 health a second for 5 s (2 s when you play alone). A teammate frees you by killing it. From wave 5, at most 2 alive.",
  radiusM: 0.35, extentM: 1.3,
  looks: [
    { code: "GR-A", name: "The Commuter", note: "Thin office man. The wheel crossed his back: a dusty tyre track runs over the dark waistcoat from hip to shoulder. The tie flew over his shoulder when he pulled. His white shirt sleeves tore off at the sockets." },
    { code: "GR-B", name: "The Mechanic", note: "Big and heavy. The car slipped off its jack onto his hip: one oily tread from hip to shoulder, so the right foot is turned out and scrapes along. Worn brown overalls, greasy cap on backwards, the thickest arms and biggest hands." },
    { code: "GR-C", name: "The Cyclist", note: "Slim woman. The wheel went up one side of her back and over her head: the helmet is caved in and carries the tread. Cream and maroon jersey, bare legs, fingerless gloves, a long red-brown braid." },
  ],
  poses: [
    { id: "walk", label: "Walk", when: "Moving. One hand plants on the road and the body is hauled past it, then the other. The feet follow in short steps under the bent back.", frames: 10, loop: true },
    { id: "reach", label: "Warning", when: "The 0.8 s warning: it rears back and both arms open wide.", frames: 6 },
    { id: "snatch", label: "Snatch", when: "The grab, 0.2 s: the arms whip shut.", frames: 5 },
    { id: "hold", label: "Hold, under the player", when: "While it holds: its body, and the arm that goes under the player's arm. The player is drawn on top of this.", frames: 6, loop: true },
    { id: "holdover", label: "Hold, over the player", when: "The same moment, drawn on top of the player: the arm over their shoulder, the hand that came round, and its head pushed against their neck.", frames: 6, loop: true },
    { id: "slip", label: "Grip slips", when: "The hold ends by itself (5 s, or 2 s alone), or the snatch missed: the arms slide off and it sways back.", frames: 5 },
    { id: "death", label: "Death", when: "Killed: it falls on its face, arms thrown out in front.", frames: 5 },
  ],
  elements: {
    legs: "The car pinned the lower body, so the legs are weak and take short steps. It stands bent over them: from above you see one foot behind, or a shoe beside the hip. Full length only when it lies dead. Lowest, under everything else.",
    arms: "What the pull did, from the shoulder out: an empty dark socket, tight bruised skin, the head of the arm bone a hand's width too far down, a loose elbow, a long forearm. Bare, because the sleeve tore off. Dirty hands, because it walks on them. They hang from under the shoulders, so the sleeves and the back cover their roots.",
    "torn sleeves": "The cloth gave way exactly where the joint did. The tatters point along the arm. Over the arm they wrapped, under the back's edge they are sewn to.",
    neck: "Links the head to the bent back. Under the collar.",
    back: "Bent forward by the weight of the arms. Every fold runs to the two empty sockets. Over the hips and the arm roots.",
    crush: "Where the wheel stood: the tread, the oil and one split. The only kind of damage on the body. Printed on the clothes, so on top of the back.",
    head: "Up and forward, looking at what it wants. The highest part when it stoops; in the hold it is above the player's pack. The tie or the braid falls from it onto the back.",
    "arm over the shoulder": "In the hold only: it passes over the player's shoulder and across the chest, so it is drawn above the player.",
    "gripping hand": "In the hold only: the other arm went under the player's arm, its hand comes up on the far side and clamps on top.",
  },
  actions: [
    {
      id: "grab", name: "Caught, and freed by a teammate", goal: "The arms are around you and you can't get out: shout for a friend.", seconds: 7, view: [3.0, 2.2],
      keys: [[0.5, "It comes from behind"], [1.85, "0.8 s warning: both arms open"], [2.12, "The snatch"], [3.6, "Held: 5 damage a second"], [4.63, "The teammate shoots it"], [6.3, "Dead: the player is free"]],
      parts: [["Arms", "Open wide through the warning, whip shut on the snatch, then squeeze in time with the damage."], ["Back", "Rears back in the warning, presses against the player in the hold."], ["Head", "Always on the player; tucks into their neck in the hold."], ["Legs", "Short steps under the body; planted in the hold."], ["Player", "Struggles on the spot, can't turn."], ["White ring", "How long the hold still lasts. It flashes red at each second of damage."]],
      stage(t) {
        const mate = toward(MX, MY, GX, 0), look0 = -0.4;
        const m: Sprite = { frame: S, x: MX, y: MY, rot: t < 3.1 ? look0 : t < 3.7 ? look0 + (mate - look0) * ramp(t, 3.1, 3.7) : mate };
        if (t < 2.2) return [m, grab(t, SX), { frame: S, x: SX, y: 0 }];
        if (t < 5.2) return [m, ...held(t, SX)];
        const q = t - 5.2, out = ramp(q, 0, 0.5) * 0.75;
        return [{ frame: "death", x: GX, y: 0, k: clamp01(q / 0.6) }, m, { frame: S, x: SX + out, y: 0 }];
      },
      under(g, t) { warn(g, t, SX); puff(g, GX, 0, 0.5, t > 5.7 ? 0.5 * (1 - ramp(t, 5.7, 6.3)) : 0); },
      over(g, t) {
        if (t >= 2.2 && t < 5.2) clock(g, t, 2.2, 5, SX);
        const r = toward(MX, MY, GX, 0), z = muzzle(MX, MY, r); shotLine(g, z[0], z[1], GX, 0.08, beat(t, 3.8, 5.15, 0.27));
      },
    },
    {
      id: "solo", name: "Alone: the grip slips after 2 s", goal: "Alone it hurts, but it can't keep you: turn round and finish it.", seconds: 6.2, view: [3.0, 1.7],
      keys: [[1.9, "Warning"], [3.2, "Held for 2 s"], [4.35, "The loose arms slide off"], [4.92, "Turned round: shoot it"], [6.1, "Down"]],
      parts: [["Arms", "The same hold, then they slide off and hang open."], ["Back", "Sways back, off balance: weak for about a second."], ["Player", "Runs clear, turns, shoots."]],
      stage(t) {
        if (t < 2.2) return [grab(t, SX), { frame: S, x: SX, y: 0 }];
        if (t < 4.2) return held(t, SX);
        const run = ramp(t, 4.2, 4.65), turn = ramp(t, 4.6, 4.85), back = ramp(t, 4.2, 4.7) * 0.35;
        const z: Sprite = t < 5.5 ? { frame: "slip", x: GX - back, y: 0, k: clamp01((t - 4.2) / 0.5) } : { frame: "death", x: GX - back, y: 0, k: clamp01((t - 5.5) / 0.55) };
        return [z, { frame: S, x: SX + 1.35 * run, y: 0, rot: Math.PI * turn }];
      },
      under(g, t) { warn(g, t, SX); },
      over(g, t) { if (t >= 2.2 && t < 4.2) clock(g, t, 2.2, 2, SX); shotLine(g, SX + 1.35 - 0.82, 0, GX - 0.2, 0, beat(t, 4.9, 5.5, 0.27)); },
    },
    {
      id: "dodge", name: "Dodged", goal: "0.8 s is enough to step out of the arms: they close on nothing.", seconds: 4.6, view: [3.0, 1.9],
      keys: [[1.6, "The arms open: move"], [2.0, "Out from between the hands"], [2.15, "They close on nothing"], [2.89, "Off balance: shoot it"], [4.4, "Down"]],
      parts: [["Arms", "Open, then shut on empty air."], ["Back", "Falls forward with the miss, then sways."], ["Player", "Steps sideways during the warning, turns and shoots."]],
      stage(t) {
        const d = ramp(t, 1.45, 2.0), px = SX + 0.75 * d, py = 1.25 * d, r = toward(px, py, GX, 0);
        const p: Sprite = { frame: S, x: px, y: py, rot: r * ramp(t, 1.9, 2.4) };
        const z: Sprite = t < 2.2 ? grab(t, SX) : t < 3.5 ? { frame: "slip", x: GX - 0.12 * ramp(t, 2.3, 2.7), y: 0, k: clamp01((t - 2.25) / 0.5) } : { frame: "death", x: GX - 0.12, y: 0, k: clamp01((t - 3.5) / 0.55) };
        return [z, p];
      },
      under(g, t) { warn(g, t, SX); },
      over(g, t) { const px = SX + 0.75, py = 1.25, z = muzzle(px, py, toward(px, py, GX, 0)); shotLine(g, z[0], z[1], GX - 0.05, 0.1, beat(t, 2.6, 3.5, 0.27)); },
    },
  ],
  notes: [
    "The hold needs two pictures in the game: one under the player and one over the player. They must move together. It also only fits if the player's body turns to face away from the Grabber for the length of the hold.",
    "The arms reach about 1.1 m, but the body you shoot is a normal 0.35 m circle. Bullets that pass through an arm would miss, and that may feel wrong.",
    `Proposal: the snatch starts when a player is within ${REACH_M} m, and a miss leaves it helpless for about 1 s. Neither number is in the list yet.`,
    "In the actions, the ring on the ground, the hold clock and the shots are rough sketches of game effects.",
  ],
  draw,
};
