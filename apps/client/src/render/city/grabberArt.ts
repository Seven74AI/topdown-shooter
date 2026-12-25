/**
 * Story 15.7: the Grabber's two looks (designer 2026-12-24: GR-B the mechanic, GR-C the cyclist): hauling itself along on its arms,
 * opening them wide (the warning), snatching, holding a survivor (two pictures: one under the player, one over), letting go, falling.
 * Ported unchanged from the picked page (`docs/art/new-zombies/src/z/grabber.ts`, looks 1 and 2 there; metres, facing +y;
 * `drawGrabber` takes the game's convention: `r` px, facing +x).
 *
 * Driving idea: pinned under a car, it tore itself free; both arms stretched out of their sockets. One kind of damage: the car.
 * Where the wheel stood explains each look (on the hips; over shoulder and head). The person pulled, the car didn't give, the
 * shoulders did: empty sockets, taut bruised skin, then the arm bone's head far down the arm, elbows loose, hands grown big from
 * hauling. The sleeves tore off exactly at the sockets.
 */
import { backPath, backPt, bones, claw, clipTo, drawTube, fold, hairCap, headTop, keyed, onBack, outline, shoe, smooth, soft, tube, type Build, type Mark, type Tube } from "./bodyKit";
import { artKit } from "./bruteArt";
import { TAU, el, frame, tone, type G, type Pt } from "./newZombieKit";
const { E, blobPath, fillP, strokeP, part } = artKit;

export type GrabberPose = "walk" | "reach" | "snatch" | "hold" | "holdover" | "slip" | "death";

interface Sk { s: Pt; h: Pt; hd: Pt; ht: number; arm: [Pt[], Pt[]]; ha: [number, number]; curl: number; spr: number; knee: [Pt, Pt]; foot: [Pt, Pt]; fa: [number, number]; fl: number }
const SIDES = [-1, 1] as const;
const UP = Math.PI / 2;

interface Look { b: Build; skin: string; top: string; under: string; legs: string; shoe: string; sole: string; hair: string; bald: number; glove?: string; hs: number; aw: number }
/** GR-B, GR-C. */
const MECH = 0;
const CYCL = 1;
const LOOKS: readonly Look[] = [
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
    knee[i] = look === MECH && m > 0 ? [0.17, -0.2 + f * 0.02] : [m * (0.13 + (look === MECH ? 0.03 : 0)), -0.12 + f * 0.08];
    foot[i] = look === MECH && m > 0 ? [0.2, -0.33 + f * 0.035] : [m * (0.135 + (look === MECH ? 0.03 : 0)), -0.18 + f * 0.17];
  });
  return { s: [sw * 0.018, 0.09], h: [-sw * 0.022, look === MECH ? -0.23 : -0.19], hd: [sw * 0.02, 0.25], ht: -sw * 0.1, arm, ha, curl: 0.22, spr: 0.55, knee, foot, fa: look === MECH ? [UP + 0.12, -0.35] : [UP + 0.12, UP - 0.12], fl: 0 };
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
/** The hug, measured on a survivor standing 0.64 m ahead (`zombies.json › grabber`) with their back to it. Side +1 goes over their shoulder, side −1 under their arm and up the other side. */
function hold(look: number, k: number): Sk {
  const q = 0.5 - 0.5 * Math.cos(k * TAU); // squeeze
  return still(look, {
    s: [0, 0.12 + q * 0.015], hd: [-0.07, 0.31 + q * 0.012], ht: 0.3 + q * 0.12, h: [0.0, look === MECH ? -0.2 : -0.16],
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
/** A broad oily tyre track along a curve: chunky tread blocks, a dark crushed bed and rolled-up edges. */
function tyre(c: G, a: Pt, b: Pt, w: number, bend = 0, al = 1, dust?: string): void {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  c.save(); c.translate(a[0], a[1]); c.rotate(Math.atan2(b[1] - a[1], b[0] - a[0]));
  const y = (x: number): number => bend * Math.sin((x / L) * Math.PI);
  const band = (e: number) => (q: G): void => { for (let i = 0; i <= 12; i++) { const x = (i / 12) * L; if (i) q.lineTo(x, y(x) - e); else q.moveTo(x, y(x) - e); } for (let i = 12; i >= 0; i--) { const x = (i / 12) * L; q.lineTo(x, y(x) + e); } q.closePath(); };
  fillP(c, band(w * 0.6), `rgba(12,11,10,${0.22 * al})`); fillP(c, band(w * 0.5), `rgba(16,14,13,${0.42 * al})`);
  for (const m of [-1, 1]) strokeP(c, (q) => { for (let i = 0; i <= 12; i++) { const x = (i / 12) * L; if (i) q.lineTo(x, y(x) + m * w * 0.58); else q.moveTo(x, y(x) + m * w * 0.58); } }, `rgba(200,200,195,${0.16 * al})`, 0.014);
  const st = 0.075, ink = dust ? `rgba(${dust},${0.42 * al})` : `rgba(14,13,12,${0.8 * al})`;
  for (let x = -st; x < L; x += st) for (const m of [-1, 1]) {
    const yy = y(x + st / 2), h = w * 0.5;
    // a swept bar from the middle groove to the shoulder, cut in two blocks
    const bar = (a: number, z: number): void => fillP(c, (q) => { q.moveTo(x + st * a * 1.1, yy + m * h * a); q.lineTo(x + st * (a * 1.1 + 0.58), yy + m * h * a); q.lineTo(x + st * (z * 1.1 + 0.58), yy + m * h * z); q.lineTo(x + st * z * 1.1, yy + m * h * z); q.closePath(); }, ink);
    bar(0.1, 0.52); bar(0.66, 0.98);
  }
  c.restore();
}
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
  const t = armTube(L, K, i), m = SIDES[i], W = K.arm[i][3] as Pt;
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
    const kn = K.knee[i] as Pt, ft = K.foot[i] as Pt, sole = K.fl, a0 = K.fa[i] as number, set = 0.075 * (1 - sole), hl: Pt = [ft[0] - Math.cos(a0) * set, ft[1] - Math.sin(a0) * set]; // standing: the heel shows behind the hem
    shoe(c, hl, a0, [0.21, 0.16][look] as number, L.shoe, L.sole, sole, m);
    const base = look === CYCL ? L.skin : L.legs;
    // the mechanic's shins are pressed flat: wider and thinner-looking where the sill came down
    const ws = look === MECH ? [0.17, 0.165, 0.15, 0.175, 0.12] : [0.13, 0.115, 0.09, 0.1, 0.062];
    drawTube(c, tube([hip, kn, ft], ws), base, { ...(look === CYCL ? {} : { weave: 60 + i }), folds: look === CYCL ? [] : [0.35, 0.48, 0.6, 0.9], marks: look === MECH ? [[0.55, 0, 0.12, "12,11,10", 0.7], [0.75, 0.2, 0.09, "12,11,10", 0.6]] : [[0.55, 0.2, 0.05, "90,50,44", 0.4], [0.8, 0, 0.05, "40,34,30", 0.5]] });
    if (look === CYCL) drawTube(c, tube([hip, [hip[0] + (kn[0] - hip[0]) * 0.75, hip[1] + (kn[1] - hip[1]) * 0.75]], [0.145, 0.135]), L.legs, { folds: [0.4] }); // shorts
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
      if (look === MECH) {
        // coverall: yoke seam, waist elastic, a rag in the back pocket
        strokeP(c, (q) => { q.moveTo(-0.25, -0.1); q.quadraticCurveTo(0, -0.125, 0.25, -0.1); }, "rgba(0,0,0,0.35)", 0.012);
        strokeP(c, (q) => { q.moveTo(-0.25, -0.115); q.quadraticCurveTo(0, -0.14, 0.25, -0.115); }, "rgba(215,200,175,0.2)", 0.01);
        for (let i = -4; i <= 4; i++) fold(c, [i * 0.05, -0.3], [i * 0.048, -0.33], [i * 0.05, -0.37], 0.012, 0.3);
      }
      if (look === CYCL) {
        // cycling jersey: maroon yoke and band, three back pockets
        fillP(c, (q) => { q.moveTo(-0.3, 0.12); q.lineTo(0.3, 0.12); q.lineTo(0.3, -0.05); q.quadraticCurveTo(0, -0.12, -0.3, -0.05); q.closePath(); }, "#5c3230");
        for (const x of [-0.16, -0.053, 0.053]) part(c, (q) => { q.moveTo(x, -0.38); q.quadraticCurveTo(x + 0.053, -0.395, x + 0.107, -0.38); q.lineTo(x + 0.104, -0.5); q.lineTo(x + 0.003, -0.5); q.closePath(); }, { base: "#5c3230", lit: "top", box: [x, -0.5, x + 0.107, -0.38], hi: 0.25, lo: 0.35, line: 0.8 });
        part(c, (q) => q.rect(0.075, -0.42, 0.055, 0.07), { base: "#9a8f70", lit: "top", box: [0.07, -0.42, 0.13, -0.35], line: 0.8 }); // the bar she never ate
      }
      bones(c, b, look === MECH ? 0.7 : 1.1);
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
      if (look === MECH) { soft(c, 0.14, -0.4, 0.24, "8,8,8", 0.75); tyre(c, [0.17, -0.6], [-0.27, -0.13], 0.19, -0.02); split(c, 0.04, -0.24, 0.03, 6); soft(c, 0.12, -0.13, 0.12, "10,9,8", 0.75, 1.3); soft(c, 0.13, -0.15, 0.035, "150,160,175", 0.3, 1.8); }
      if (look === CYCL) { soft(c, -0.08, -0.16, 0.2, "10,10,10", 0.45); tyre(c, [-0.15, -0.55], [-0.06, 0.14], 0.16, 0.02); split(c, -0.02, -0.2, 0.026, 6); }
    });
    outline(c, path);
  });
}
/** What is left of the sleeves: a torn ring at each socket, tatters pointing the way the arm went. */
function sleeve(c: G, L: Look, K: Sk, i: 0 | 1): void {
  const m = SIDES[i], S = backPt(K.s, K.h, m * (L.b.sh - 0.035), -0.03), a = Math.atan2((K.arm[i][0] as Pt)[1] - S[1], (K.arm[i][0] as Pt)[0] - S[0]);
  c.save(); c.translate(S[0], S[1]); c.rotate(a);
  const w = 0.066 * (L.b.sh / 0.205), p = (q: G): void => { q.moveTo(-0.045, -w * 0.9); q.quadraticCurveTo(0.0, -w * 1.15, 0.035, -w); q.lineTo(0.088, -w * 0.72); q.lineTo(0.046, -w * 0.42); q.lineTo(0.075, -w * 0.05); q.lineTo(0.04, w * 0.22); q.lineTo(0.1, w * 0.62); q.lineTo(0.035, w * 0.95); q.quadraticCurveTo(0, w * 1.1, -0.045, w * 0.9); q.quadraticCurveTo(-0.075, 0, -0.045, -w * 0.9); q.closePath(); };
  part(c, p, { base: tone(L.under, -0.1), lit: "top", box: [-0.07, -w, 0.1, w], hi: 0.16, lo: 0.4, rim: 0.22, line: 1.1, tex: (q) => { soft(q, 0.055, 0, 0.055, "62,14,14", 0.75); fold(q, [-0.04, -w], [-0.01, 0], [-0.04, w], 0.012, 0.3); } });
  c.restore();
}
function headOf(c: G, look: number, L: Look, K: Sk): void {
  const s = [0.112, 0.1][look] as number;
  if (look === CYCL) { // a braid, torn half loose, thrown over the back
    const w = Math.sin(K.ht * 3) * 0.03;
    drawTube(c, tube([[K.hd[0], K.hd[1] - 0.05], [K.s[0] + 0.05 + w, K.s[1] - 0.04], [K.s[0] + 0.075 + w * 1.6, K.s[1] - 0.17], [K.s[0] + 0.05 + w * 2, K.s[1] - 0.25]], [0.06, 0.056, 0.05, 0.04, 0.02]), L.hair, { folds: [0.2, 0.34, 0.48, 0.62, 0.76, 0.88] });
  }
  headTop(c, K.hd[0], K.hd[1], s, L.skin, L.hair, 87 + look * 7, K.ht);
  c.save(); c.translate(K.hd[0], K.hd[1]); c.rotate(K.ht);
  if (look === CYCL) hairCap(c, s, L.hair, L.bald, 6 + look);
  if (look === MECH) { // grease-black cap worn backwards, peak over the nape
    part(c, (q) => { q.moveTo(-s * 0.62, -s * 0.5); q.bezierCurveTo(-s * 0.75, -s * 1.5, s * 0.75, -s * 1.5, s * 0.62, -s * 0.5); q.closePath(); }, { base: "#4b4238", lit: "top", box: [-s, -s * 1.4, s, -s * 0.4], hi: 0.3, lo: 0.4, line: 1.1 });
    part(c, (q) => E(q, 0, -s * 0.04, s * 0.92, s * 0.94), { base: "#5b5043", lit: "radial", box: [-s, -s, s, s], hi: 0.34, lo: 0.5, rim: 0.3, line: 1.2, tex: (q) => { for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.3; strokeP(q, (g) => { g.moveTo(0, -s * 0.04); g.lineTo(Math.cos(a) * s, Math.sin(a) * s); }, "rgba(0,0,0,0.3)", s * 0.05); } soft(q, s * 0.3, -s * 0.3, s * 0.55, "10,9,8", 0.65); } });
    fillP(c, (q) => E(q, 0, -s * 0.04, s * 0.1, s * 0.1), "#3a332b");
  }
  if (look === CYCL) { // the helmet took the wheel: long vents, one side caved in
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

function figure(c: G, look: number, pose: GrabberPose, k: number): void {
  const L = LOOKS[look % LOOKS.length] as Look;
  const K = pose === "walk" ? walk(look, k) : pose === "reach" ? reach(look, k) : pose === "snatch" ? snatch(look, k) : pose === "death" ? fall(look, k) : pose === "slip" ? slip(look, k) : hold(look, k);
  if (pose === "holdover") {
    el(c, "arm over the shoulder", (c) => clipTo(c, (q) => q.rect(-2, 0.24, 4, 3), () => drawArm(c, L, K, 1)));
    el(c, "gripping hand", (c) => drawArm(c, L, K, 0, "hand"));
    el(c, "head", (c) => headOf(c, look, L, K));
    return;
  }
  el(c, "legs", (c) => legs(c, look, L, K));
  el(c, "arms", (c) => { drawArm(c, L, K, 0, pose === "hold" ? "arm" : "all"); drawArm(c, L, K, 1); });
  el(c, "torn sleeves", (c) => { sleeve(c, L, K, 0); sleeve(c, L, K, 1); });
  el(c, "neck", (c) => neck(c, L, K));
  el(c, "back", (c) => torso(c, look, L, K));
  el(c, "crush", (c) => crush(c, look, L, K));
  if (pose !== "hold") el(c, "head", (c) => headOf(c, look, L, K));
}

/** Look `look` (0 = GR-B) `k` (0 to 1) of the way through `pose`: `r` px = the 0.35 m radius, facing +x. `hold` and `holdover` are one moment. */
export function drawGrabber(c: G, r: number, look: number, pose: GrabberPose, k: number): void {
  frame(c, r, 0.35, () => figure(c, look, pose, k));
}
