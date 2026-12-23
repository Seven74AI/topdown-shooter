/**
 * Stories 14.3 and 14.4: look proposals for the Screamer (SC-A..C) and the Riot zombie (RZ-A..C). Proposal code only
 * (nothing in the game imports it); drawn with the game's kit (`bruteArt.ts › artKit`) in metres, facing +y.
 *
 * SCREAMER, driving idea: "everything left in this body goes into the scream".
 *   Thin limbs and a wasted back (nothing left), a ribcage that swells (the breath), and in the warning the head snaps
 *   back: from above you suddenly see a pale FACE and an open mouth, which no other zombie ever shows.
 * RIOT ZOMBIE, driving idea: "he still holds the line".
 *   The shield arm is locked in front (the only part that still obeys), so all damage, blood and torn armour is on the
 *   sides and the back: that is where he is weak, and where the player must aim.
 *
 * Layers, bottom to top. Screamer: skirt / coat tails, arms, torso, chest, hair behind, neck, head, (C) hand, megaphone.
 * Riot: baton, arms, hands, torso armour, back damage, shoulder pads, helmet, shield (it stands in front and leans back
 * over the hand that holds it).
 */
import { artKit, setArtPixel } from "../../../../apps/client/src/render/city/bruteArt";

type G = CanvasRenderingContext2D;
type Pt = [number, number];
const { mulberry, shade, E, R, blobPath, fillP, strokeP, rivet, part, polyTex, skinTex, clothTex, drawLimb, wound } = artKit;
const TAU = Math.PI * 2;
let P = 1;

function frame(c: G, r: number, refR: number, fn: () => void): void {
  const ppm = r / refR;
  c.save();
  c.rotate(-Math.PI / 2);
  c.scale(ppm, ppm);
  P = 1 / ppm;
  setArtPixel(P);
  fn();
  c.restore();
}

function hand(c: G, at: Pt, ang: number, s: number, skin: string, seed: number, spread: number, curl: number): void {
  c.save();
  c.translate(at[0], at[1]);
  c.rotate(ang - Math.PI / 2);
  for (let k = 0; k < 4; k++) {
    const a = (k - 1.5) * spread * 0.5;
    const bx = (k - 1.5) * s * 0.42;
    const len = s * (k === 1 || k === 2 ? 1.5 : 1.25);
    drawLimb(c, [bx, s * 0.3, bx + Math.sin(a) * len * 0.55, s * 0.4 + Math.cos(a) * len * 0.55, bx + Math.sin(a + curl * (k % 2 ? 1 : -1)) * len, s * 0.4 + Math.cos(a) * len * (1 - curl * 0.4)], [s * 0.34, s * 0.28, s * 0.2], skin, seed + k, { tex: null, hi: 0.25, knobs: false });
  }
  part(c, (q) => blobPath(q, 0, 0, s * 0.78, s * 0.68, seed, 0.12, 32), { base: skin, lit: "radial", box: [-s, -s, s, s], hi: 0.3, lo: 0.45, rim: 0.3, tex: skinTex(seed, 0.6), line: 1 });
  c.restore();
}

function blood(c: G, x: number, y: number, s: number, seed: number): void {
  fillP(c, (q) => blobPath(q, x, y, s, s * 0.8, seed, 0.45, 32), "rgba(46,9,7,0.6)");
  fillP(c, (q) => blobPath(q, x, y, s * 0.55, s * 0.45, seed + 1, 0.4, 24), "rgba(26,5,4,0.65)");
}

function clipTo(c: G, path: (q: G) => void, fn: () => void): void {
  c.save();
  c.beginPath();
  path(c);
  c.clip();
  fn();
  c.restore();
}
function edge(c: G, path: (q: G) => void): void {
  c.beginPath();
  path(c);
  c.strokeStyle = "rgba(6,6,7,0.85)";
  c.lineWidth = 1.4 * P;
  c.stroke();
}

// ─────────────────────────────── Screamer ───────────────────────────────

/** The face, head snapped back (chin forward, +y): black sockets, the open mouth with teeth, blood from the corners. */
function face(c: G, x: number, y: number, s: number, skin: string, seed: number): void {
  c.save();
  c.translate(x, y);
  part(c, (q) => blobPath(q, 0, 0, s * 0.84, s * 1.06, seed, 0.04, 48), { base: skin, lit: "radial", box: [-s, -s, s, s], hi: 0.3, lo: 0.42, rim: 0.3, tex: skinTex(seed, 0.7), line: 1.2 });
  for (const k of [-1, 1]) {
    fillP(c, (q) => blobPath(q, k * s * 0.35, -s * 0.27, s * 0.27, s * 0.23, seed + 1 + k, 0.2, 24), "rgba(74,58,60,0.75)");
    fillP(c, (q) => blobPath(q, k * s * 0.34, -s * 0.28, s * 0.17, s * 0.14, seed + 2 + k, 0.18, 24), "#120c0d");
    strokeP(c, (q) => { // the cheek pulled hollow by the jaw
      q.moveTo(k * s * 0.6, -s * 0.05);
      q.quadraticCurveTo(k * s * 0.5, s * 0.2, k * s * 0.56, s * 0.45);
    }, "rgba(60,48,48,0.35)", s * 0.09);
  }
  strokeP(c, (q) => {
    q.moveTo(0, -s * 0.22);
    q.lineTo(0, s * 0.02);
  }, "rgba(60,45,45,0.55)", s * 0.09);
  // the mouth: the whole lower half of the face
  fillP(c, (q) => blobPath(q, 0, s * 0.47, s * 0.47, s * 0.47, seed + 3, 0.06, 36), "#5d1512");
  fillP(c, (q) => blobPath(q, 0, s * 0.5, s * 0.35, s * 0.35, seed + 4, 0.06, 32), "#170405");
  for (let i = -2; i <= 2; i++) fillP(c, (q) => R(q, i * s * 0.12 - s * 0.045, s * (0.13 + Math.abs(i) * 0.035), s * 0.09, s * 0.1, s * 0.03), "#b8ae90");
  for (const k of [-1, 1]) fillP(c, (q) => blobPath(q, k * s * 0.5, s * 0.55, s * 0.12, s * 0.26, seed + 6 + k, 0.4, 20), "rgba(74,12,10,0.7)");
  c.restore();
}

/** Arms: calm they hang forward and thin; in the warning they are thrown out and back, fingers wide. */
function screamArms(c: G, k: number, skin: string, sleeve: string | null, stain: string, seed: number, only?: number): void {
  for (const s of [-1, 1]) {
    if (only !== undefined && s !== only) continue;
    const S: Pt = [s * 0.17, 0.02];
    const El: Pt = k ? [s * 0.34, -0.08] : [s * 0.23, 0.12];
    const Wr: Pt = k ? [s * 0.45, -0.22] : [s * 0.17, 0.27 + s * 0.02];
    drawLimb(c, [...S, ...El, ...Wr], [0.075, 0.055, 0.045], skin, seed + s, { tex: skinTex(seed + s, 1.5) });
    if (sleeve) drawLimb(c, [...S, ...El, (El[0] + Wr[0]) / 2, (El[1] + Wr[1]) / 2], [0.1, 0.085, 0.085], sleeve, seed + 9 + s, { tex: clothTex(seed + 9 + s, stain), knobs: false, hi: 0.22 });
    hand(c, Wr, k ? Math.atan2(-0.14, s * 0.11) : Math.PI / 2 + s * 0.1, 0.038, skin, seed + 20 + s, k ? 0.95 : 0.25, k ? 0.05 : 0.45);
  }
}

/** SC-A "the mourner": long wet black hair over a grey nightgown; the hair whips back and bares the face. */
function mourner(c: G, k: number): void {
  const skin = "#b9bcae";
  const gown = "#8d8b84";
  const seed = 2100;
  // the gown trailing behind, torn
  part(c, (q) => {
    q.moveTo(-0.17, 0);
    q.bezierCurveTo(-0.24, -0.15, -0.23, -0.26, -0.2, -0.36);
    q.quadraticCurveTo(-0.15, -0.34, -0.11, -0.38);
    q.quadraticCurveTo(-0.05, -0.36, -0.02, -0.39);
    q.quadraticCurveTo(0.01, -0.35, 0.05, -0.37);
    q.quadraticCurveTo(0.1, -0.41, 0.15, -0.36);
    q.quadraticCurveTo(0.18, -0.37, 0.21, -0.34);
    q.bezierCurveTo(0.24, -0.24, 0.23, -0.14, 0.17, 0);
    q.closePath();
  }, { base: shade2(gown, -0.18), lit: "top", box: [-0.24, -0.41, 0.24, 0], hi: 0.22, lo: 0.5, tex: clothTex(seed, "60,22,16"), rim: 0.25 });
  for (const x of [-0.12, -0.03, 0.06, 0.14]) strokeP(c, (q) => {
    q.moveTo(x * 0.7, -0.12);
    q.quadraticCurveTo(x * 0.9, -0.24, x * 1.1, -0.35);
  }, "rgba(20,18,16,0.3)", 0.014); // folds
  screamArms(c, k, skin, null, "", seed + 10);
  const tp = (q: G): void => blobPath(q, 0, k ? -0.02 : -0.05, k ? 0.21 : 0.185, k ? 0.17 : 0.13, seed + 30, 0.05, 56);
  part(c, tp, { base: gown, lit: "radial", box: [-0.21, -0.2, 0.21, 0.15], hi: 0.34, lo: 0.5, tex: clothTex(seed + 31, "70,20,15"), rim: 0.28 });
  clipTo(c, tp, () => blood(c, 0, 0.13, k ? 0.11 : 0.07, seed + 32));
  edge(c, tp);
  const r = mulberry(seed + 40);
  const hair = (back: boolean): void => {
    const len = back ? 0.33 : 0.23;
    const w = back ? 0.2 : 0.115;
    part(c, (q) => {
      q.moveTo(-0.085, 0.08);
      q.bezierCurveTo(-0.12, -0.02, -w, -len * 0.5, -w * 0.85, 0.04 - len);
      q.quadraticCurveTo(-w * 0.6, -len * 0.75, -w * 0.4, -len);
      q.quadraticCurveTo(-w * 0.15, -len * 0.8, w * 0.05, 0.01 - len * 1.08);
      q.quadraticCurveTo(w * 0.25, -len * 0.78, w * 0.5, -len * 0.98);
      q.quadraticCurveTo(w * 0.65, -len * 0.7, w * 0.9, 0.05 - len);
      q.bezierCurveTo(w, -len * 0.5, 0.12, -0.02, 0.085, 0.08);
      q.closePath();
    }, { base: "#1f1b1d", lit: "top", box: [-w, -len, w, 0.08], hi: 0.3, lo: 0.4, rim: 0.2, line: 1.1 });
    for (let i = 0; i < 26; i++) {
      const t = r() * 2 - 1;
      const l = len * (0.7 + r() * 0.42);
      strokeP(c, (q) => {
        q.moveTo(t * 0.07, 0.04);
        q.bezierCurveTo(t * 0.1, -l * 0.3, t * w * 0.9 + (r() - 0.5) * 0.04, -l * 0.6, t * w * 0.95 + (r() - 0.5) * 0.05, -l);
      }, r() < 0.45 ? "rgba(92,86,90,0.55)" : "rgba(8,6,8,0.7)", 0.006 + r() * 0.006);
    }
    if (!back) for (const t of [-0.8, -0.3, 0.25, 0.85]) strokeP(c, (q) => {
      q.moveTo(t * 0.06, 0.14);
      q.quadraticCurveTo(t * 0.1, 0.2, t * 0.09 + 0.01, 0.235 + r() * 0.02);
    }, "#1f1b1d", 0.02); // locks hanging over the face
  };
  hair(k === 1);
  if (k) face(c, 0, 0.09, 0.115, "#cdd0c2", seed + 70);
  else {
    // the crown: wet hair parted in the middle, a line of pale scalp
    part(c, (q) => blobPath(q, 0, 0.08, 0.1, 0.115, seed + 71, 0.05, 40), { base: "#242022", lit: "radial", box: [-0.1, -0.03, 0.1, 0.2], hi: 0.4, lo: 0.4, rim: 0.3, line: 1.1 });
    strokeP(c, (q) => {
      q.moveTo(0.005, -0.01);
      q.quadraticCurveTo(-0.01, 0.08, 0.008, 0.16);
    }, "rgba(170,168,152,0.7)", 0.012);
  }
}
function shade2(h: string, t: number): string {
  const n = parseInt(h.slice(1), 16);
  const f = t < 0 ? 0 : 255;
  return "#" + [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (f - v) * Math.abs(t)).toString(16).padStart(2, "0")).join("");
}

/** SC-B "the split throat": a bare, starved man whose mouth has torn open down to his chest. */
function split(c: G, k: number): void {
  const skin = "#a9a898";
  const seed = 2300;
  screamArms(c, k, skin, null, "", seed);
  const cy = k ? 0.0 : -0.05;
  const tp = (q: G): void => blobPath(q, 0, cy, k ? 0.215 : 0.19, k ? 0.165 : 0.14, seed + 10, 0.05, 56);
  part(c, tp, { base: skin, lit: "radial", box: [-0.22, -0.2, 0.22, 0.2], hi: 0.34, lo: 0.55, tex: skinTex(seed + 11, 1.3), rim: 0.3 });
  clipTo(c, tp, () => {
    // the ribs: calm on the back; in the warning the cage stands out all round
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) strokeP(c, (q) => {
      const y = cy - 0.02 - i * 0.045;
      q.moveTo(s * 0.03, y);
      q.quadraticCurveTo(s * 0.11, y + 0.015, s * 0.19, y - 0.03);
    }, "rgba(58,48,46,0.42)", 0.014);
    if (k) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) strokeP(c, (q) => {
      q.moveTo(s * 0.08, 0.14 - i * 0.05);
      q.quadraticCurveTo(s * 0.15, 0.13 - i * 0.05, s * 0.2, 0.07 - i * 0.05);
    }, "rgba(58,44,42,0.5)", 0.015);
    for (let i = 0; i < 4; i++) fillP(c, (q) => E(q, 0, cy - 0.03 - i * 0.034, 0.015, 0.011), "rgba(214,208,186,0.7)");
  });
  edge(c, tp);
  if (k) {
    // one wound: the mouth, the throat and the breastbone are a single tear, widest at the mouth
    const tear = (w: number) => (q: G): void => {
      q.moveTo(-0.05 * w, 0.06);
      q.bezierCurveTo(-0.085 * w, 0.13, -0.05 * w, 0.2, 0, 0.2 + 0.02 * w);
      q.bezierCurveTo(0.05 * w, 0.2, 0.085 * w, 0.13, 0.05 * w, 0.06);
      q.closePath();
    };
    fillP(c, tear(1.2), "#6b1713");
    fillP(c, tear(0.8), "#1c0505");
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) strokeP(c, (q) => {
      q.moveTo(s * 0.075, 0.1 + i * 0.03);
      q.lineTo(s * 0.03, 0.105 + i * 0.03);
    }, "#cfc6ac", 0.011); // broken ribs across the tear
    face(c, 0, 0.0, 0.115, "#b9b8a6", seed + 20);
  } else {
    part(c, (q) => blobPath(q, 0, 0.1, 0.092, 0.115, seed + 21, 0.05, 40), { base: "#b3b2a0", lit: "radial", box: [-0.1, -0.02, 0.1, 0.22], hi: 0.36, lo: 0.5, tex: skinTex(seed + 22, 1), rim: 0.3, line: 1.2 });
    wound(c, 0.03, 0.06, 0.03, seed + 23);
    fillP(c, (q) => blobPath(q, 0, 0.205, 0.05, 0.028, seed + 24, 0.2, 24), "#5d1512"); // the torn jaw ahead of the skull
    fillP(c, (q) => blobPath(q, 0, 0.207, 0.03, 0.014, seed + 25, 0.2, 20), "#170405");
  }
}

/** SC-C "the steward": still shouting orders at a crowd, a megaphone taped to the hand. */
function steward(c: G, k: number): void {
  const skin = "#8f9584";
  const coat = "#33404a";
  const seed = 2500;
  const megaphone = (x: number, y: number, a: number, s: number): void => {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    part(c, (q) => {
      q.moveTo(-0.03 * s, 0);
      q.lineTo(-0.115 * s, 0.24 * s);
      q.quadraticCurveTo(0, 0.275 * s, 0.115 * s, 0.24 * s);
      q.lineTo(0.03 * s, 0);
      q.closePath();
    }, { base: "#c9c3b2", lit: "top", box: [-0.12 * s, 0, 0.12 * s, 0.27 * s], hi: 0.35, lo: 0.45, tex: polyTex(seed + 1), rim: 0.4 });
    part(c, (q) => {
      q.moveTo(-0.115 * s, 0.24 * s);
      q.quadraticCurveTo(0, 0.275 * s, 0.115 * s, 0.24 * s);
      q.lineTo(0.106 * s, 0.215 * s);
      q.quadraticCurveTo(0, 0.25 * s, -0.106 * s, 0.215 * s);
      q.closePath();
    }, { base: "#9c2a20", lit: "top", box: [-0.12 * s, 0.2 * s, 0.12 * s, 0.27 * s], hi: 0.3, lo: 0.4, rim: 0.3, line: 0.8 });
    part(c, (q) => R(q, -0.045 * s, -0.05 * s, 0.09 * s, 0.075 * s, 0.02), { base: "#9c2a20", lit: "top", box: [-0.045 * s, -0.05 * s, 0.045 * s, 0.03 * s], hi: 0.3, lo: 0.4, line: 0.9 });
    c.restore();
  };
  const sleeveArm = (s: number, El: Pt, Wr: Pt, open: number): void => {
    drawLimb(c, [s * 0.18, 0.0, ...El, ...Wr], [0.08, 0.06, 0.05], skin, seed + s, { tex: skinTex(seed + s, 1) });
    drawLimb(c, [s * 0.18, 0.0, ...El, El[0] + (Wr[0] - El[0]) * 0.7, El[1] + (Wr[1] - El[1]) * 0.7], [0.12, 0.1, 0.09], coat, seed + 4 + s, { tex: clothTex(seed + 4 + s, "60,20,15"), knobs: false, hi: 0.25 });
    hand(c, Wr, Math.atan2(Wr[1] - El[1], Wr[0] - El[0]), 0.04, skin, seed + 8 + s, open, 0.3);
  };
  if (k) {
    sleeveArm(-1, [-0.36, -0.06], [-0.46, -0.2], 0.9);
    sleeveArm(1, [0.27, 0.14], [0.09, 0.25], 0.1);
  } else {
    sleeveArm(-1, [-0.25, 0.12], [-0.2, 0.28], 0.3);
    sleeveArm(1, [0.28, 0.08], [0.27, 0.2], 0.1);
  }
  const tp = (q: G): void => blobPath(q, 0, k ? -0.02 : -0.05, k ? 0.24 : 0.225, k ? 0.165 : 0.14, seed + 20, 0.05, 56);
  part(c, tp, { base: coat, lit: "radial", box: [-0.24, -0.2, 0.24, 0.14], hi: 0.36, lo: 0.55, tex: clothTex(seed + 21, "60,20,15"), rim: 0.3 });
  clipTo(c, tp, () => {
    c.save();
    c.translate(0, -0.105);
    c.scale(-0.001, -0.001);
    c.font = "700 74px sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = "rgba(196,194,178,0.6)";
    c.fillText("STAFF", 0, 0);
    c.restore();
    blood(c, 0.13, 0.02, 0.07, seed + 22);
  });
  edge(c, tp);
  // the strap across the back holds the megaphone
  strokeP(c, (q) => {
    q.moveTo(-0.15, 0.06);
    q.quadraticCurveTo(0.02, -0.06, 0.2, -0.02);
  }, "rgba(18,18,20,0.9)", 0.02);
  if (k) {
    face(c, 0, 0.07, 0.11, "#a5aa98", seed + 30);
    megaphone(0.01, 0.17, 0, 1.15);
    for (let i = 0; i < 3; i++) strokeP(c, (q) => {
      q.moveTo(0.035 + i * 0.012, 0.19 + i * 0.02);
      q.lineTo(0.09, 0.22 + i * 0.02);
    }, "#8d8f90", 0.014); // tape: hand to grip
  } else {
    part(c, (q) => blobPath(q, 0, 0.08, 0.095, 0.108, seed + 31, 0.05, 40), { base: skin, lit: "radial", box: [-0.1, -0.03, 0.1, 0.19], hi: 0.3, lo: 0.5, tex: skinTex(seed + 31, 1), line: 1.1 });
    part(c, (q) => {
      E(q, 0, 0.075, 0.1, 0.1);
    }, { base: "#232a31", lit: "radial", box: [-0.1, -0.03, 0.1, 0.18], hi: 0.35, lo: 0.45, tex: clothTex(seed + 32), rim: 0.3, line: 1.1 }); // the cap
    part(c, (q) => {
      q.moveTo(-0.085, 0.12);
      q.quadraticCurveTo(0, 0.25, 0.085, 0.12);
      q.quadraticCurveTo(0, 0.17, -0.085, 0.12);
      q.closePath();
    }, { base: "#1b2026", lit: "top", box: [-0.09, 0.11, 0.09, 0.22], hi: 0.35, lo: 0.4, line: 1 }); // its peak
    megaphone(0.27, 0.22, -0.25, 0.95);
  }
}

/** The Screamer look `v` (0–2: SC-A..C), facing +x; `warn`: the 1.5 s warning. */
export function drawScreamer(c: G, r: number, v: number, warn: boolean): void {
  frame(c, r, 0.35, () => [mourner, split, steward][v]?.(c, warn ? 1 : 0));
}

// ─────────────────────────────── Riot zombie ───────────────────────────────

interface Riot {
  cloth: string;
  armour: string;
  helmet: string;
  skin: string;
  stain: string;
  pads: boolean;
}
const RIOT: readonly Riot[] = [
  { cloth: "#27303d", armour: "#3a4452", helmet: "#2c3542", skin: "#7f8a78", stain: "60,14,10", pads: true },
  { cloth: "#3d4034", armour: "#2a2c28", helmet: "#34372f", skin: "#858c7a", stain: "60,14,10", pads: true },
  { cloth: "#5b4a35", armour: "#5b4a35", helmet: "#b08a2c", skin: "#808a78", stain: "60,20,12", pads: false },
];

/** A plate held up in front, leaning back over the body: half width `w`, bowed by `bow`, `d` deep as seen from above. */
const plate = (w: number, y: number, bow: number, d: number) => (q: G): void => {
  q.moveTo(-w, y - bow);
  q.quadraticCurveTo(0, y + bow, w, y - bow);
  q.lineTo(w * 0.97, y - bow - d);
  q.quadraticCurveTo(0, y + bow - d, -w * 0.97, y - bow - d);
  q.closePath();
};

function shieldPolice(c: G, y: number): void {
  const p = plate(0.43, y, 0.06, 0.13);
  // polycarbonate: smoky, bright at the edge, the body showing through
  c.save();
  c.globalAlpha = 0.8;
  part(c, p, { base: "#7d92a3", lit: "top", box: [-0.43, y - 0.2, 0.43, y + 0.03], hi: 0.5, lo: 0.35, rim: 0.6, line: 1.2 });
  c.restore();
  clipTo(c, p, () => {
    strokeP(c, (q) => {
      q.moveTo(-0.24, y - 0.055);
      q.quadraticCurveTo(0, y + 0.01, 0.24, y - 0.055);
    }, "rgba(18,24,32,0.9)", 0.055); // the POLICE band
    for (const [x, a] of [[-0.31, 0.5], [0.29, -0.4], [0.34, 0.7]] as const) for (let i = 0; i < 4; i++) strokeP(c, (q) => {
      q.moveTo(x, y - 0.09);
      q.lineTo(x + Math.cos(a + i * 1.6) * 0.06, y - 0.09 + Math.sin(a + i * 1.6) * 0.05);
    }, "rgba(235,242,248,0.7)", 0.007); // bullet stars
  });
  c.save();
  c.translate(0, y - 0.024);
  c.scale(0.001, 0.001);
  c.font = "700 46px sans-serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = "rgba(232,236,240,0.95)";
  c.fillText("POLICE", 0, 0);
  c.restore();
  strokeP(c, (q) => {
    q.moveTo(-0.43, y - 0.06);
    q.quadraticCurveTo(0, y + 0.06, 0.43, y - 0.06);
  }, "rgba(222,234,244,0.85)", 0.016); // the top edge catches the light
}

function shieldBallistic(c: G, y: number): void {
  const p = plate(0.36, y, 0.02, 0.17);
  part(c, p, { base: "#23262a", lit: "top", box: [-0.36, y - 0.2, 0.36, y + 0.02], hi: 0.42, lo: 0.4, tex: polyTex(3101), rim: 0.5, line: 1.5 });
  part(c, (q) => R(q, -0.12, y - 0.115, 0.24, 0.06, 0.012), { base: "#6b8794", lit: "top", box: [-0.12, y - 0.12, 0.12, y - 0.05], hi: 0.55, lo: 0.3, line: 1.2 }); // the viewport
  for (const x of [-0.31, -0.2, 0.2, 0.31]) rivet(c, x, y - 0.045, 0.012, "#5d6268");
  part(c, (q) => R(q, 0.215, y - 0.13, 0.08, 0.045, 0.01), { base: "#8b8f8d", lit: "top", box: [0.21, y - 0.13, 0.3, y - 0.08], hi: 0.4, lo: 0.4, line: 0.9 }); // the dead lamp
  for (const [x, dy] of [[-0.25, 0.1], [-0.06, 0.025], [0.15, 0.03]] as const) fillP(c, (q) => E(q, x, y - dy, 0.014, 0.011), "#a7abab"); // bullet marks to bare metal
}

function shieldDoor(c: G, y: number): void {
  const p = plate(0.47, y, 0.03, 0.2);
  part(c, p, { base: "#8c3b2c", lit: "top", box: [-0.47, y - 0.24, 0.47, y + 0.03], hi: 0.42, lo: 0.45, tex: polyTex(3202), rim: 0.45, line: 1.5 });
  part(c, (q) => {
    q.moveTo(-0.37, y - 0.135);
    q.quadraticCurveTo(-0.05, y - 0.11, 0.13, y - 0.115);
    q.lineTo(0.1, y - 0.185);
    q.quadraticCurveTo(-0.1, y - 0.18, -0.33, y - 0.205);
    q.closePath();
  }, { base: "#2a333a", lit: "top", box: [-0.37, y - 0.21, 0.13, y - 0.1], hi: 0.5, lo: 0.3, line: 1.1 }); // the window, cracked
  strokeP(c, (q) => {
    q.moveTo(-0.24, y - 0.14);
    q.lineTo(-0.16, y - 0.17);
    q.lineTo(-0.05, y - 0.135);
  }, "rgba(220,230,236,0.7)", 0.007);
  part(c, (q) => R(q, 0.22, y - 0.1, 0.12, 0.028, 0.012), { base: "#a9a9a4", lit: "top", box: [0.22, y - 0.1, 0.34, y - 0.07], hi: 0.5, lo: 0.4, line: 0.9 }); // the handle
  fillP(c, (q) => blobPath(q, 0.36, y - 0.15, 0.06, 0.035, 3203, 0.4, 24), "rgba(92,64,44,0.8)"); // scraped to primer
  fillP(c, (q) => blobPath(q, -0.4, y - 0.075, 0.035, 0.03, 3204, 0.4, 24), "rgba(92,64,44,0.8)");
}

/** The Riot zombie look `v` (0–2: RZ-A..C), facing +x, around a 0.42 m body; `shove`: the attack (shield pushed out). */
export function drawRiot(c: G, r: number, v: number, shove: boolean): void {
  const V = RIOT[v] as Riot;
  const seed = 3000 + v * 60;
  frame(c, r, 0.42, () => {
    const out = shove ? 0.09 : 0;
    const y = 0.45 + out;
    const arm = (s: number, El: Pt, Wr: Pt): void => {
      drawLimb(c, [s * 0.24, 0.0, ...El, ...Wr], [0.12, 0.1, 0.08], V.skin, seed + s, { tex: skinTex(seed + s, 1.2) });
      drawLimb(c, [s * 0.24, 0.0, ...El, El[0] + (Wr[0] - El[0]) * 0.75, El[1] + (Wr[1] - El[1]) * 0.75], [0.15, 0.13, 0.11], V.cloth, seed + 5 + s, { tex: clothTex(seed + 5 + s, V.stain), knobs: false, hi: 0.25 });
    };
    // right side: a hanging arm (A: with the baton it never let go of)
    const rw: Pt = [0.33, 0.24 + out * 0.4];
    if (v === 0) drawLimb(c, [rw[0], rw[1], rw[0] - 0.05, rw[1] - 0.36], [0.036, 0.034], "#1c1e21", seed + 8, { tex: polyTex(seed + 8), hi: 0.45, knobs: false });
    arm(1, [0.37, 0.09], rw);
    hand(c, rw, Math.PI / 2 + 0.2, 0.05, V.skin, seed + 11, 0.2, 0.6);
    // left side: locked behind the shield
    const lw: Pt = [-0.13, 0.3 + out];
    arm(-1, [-0.35, 0.14 + out * 0.5], lw);
    hand(c, lw, Math.PI / 2 - 0.5, 0.05, V.skin, seed + 12, 0.1, 0.6);
    const tp = (q: G): void => blobPath(q, 0, -0.07, 0.31, 0.18, seed + 20, 0.04, 60);
    part(c, tp, { base: V.cloth, lit: "radial", box: [-0.31, -0.26, 0.31, 0.12], hi: 0.34, lo: 0.55, tex: clothTex(seed + 21, V.stain), rim: 0.3 });
    clipTo(c, tp, () => {
      if (V.pads) {
        // the back plate, torn open on the right: the weak side shows flesh
        part(c, (q) => R(q, -0.19, -0.225, 0.38, 0.25, 0.05), { base: V.armour, lit: "top", box: [-0.19, -0.23, 0.19, 0.03], hi: 0.34, lo: 0.4, tex: polyTex(seed + 22), rim: 0.35, line: 1.1 });
        for (const x of [-0.12, 0.0]) strokeP(c, (q) => {
          q.moveTo(x, -0.22);
          q.lineTo(x, 0.0);
        }, "rgba(0,0,0,0.3)", 0.012);
      } else {
        // a work jacket: two reflective bands gone grey
        for (const s of [-1, 1]) strokeP(c, (q) => {
          q.moveTo(s * 0.13, -0.26);
          q.lineTo(s * 0.12, 0.1);
        }, "rgba(176,172,150,0.75)", 0.035);
      }
      fillP(c, (q) => blobPath(q, 0.13, -0.15, 0.09, 0.065, seed + 23, 0.35, 32), "rgba(66,22,18,0.8)");
      fillP(c, (q) => blobPath(q, 0.13, -0.15, 0.055, 0.036, seed + 24, 0.35, 28), "#230a09");
      blood(c, -0.08, -0.2, 0.07, seed + 25);
    });
    edge(c, tp);
    if (V.pads) for (const s of [-1, 1]) part(c, (q) => blobPath(q, s * 0.27, -0.01, 0.1, 0.115, seed + 30 + s, 0.05, 36), { base: V.armour, lit: "radial", box: [s * 0.27 - 0.1, -0.13, s * 0.27 + 0.1, 0.11], hi: 0.42, lo: 0.4, tex: polyTex(seed + 31), rim: 0.35, line: 1.2 });
    // the helmet
    const hy = 0.07;
    part(c, (q) => blobPath(q, 0, hy, 0.135, 0.15, seed + 40, 0.02, 48), { base: V.helmet, lit: "radial", box: [-0.14, hy - 0.15, 0.14, hy + 0.15], hi: 0.5, lo: 0.45, tex: polyTex(seed + 41), rim: 0.4, line: 1.4 });
    if (v === 0) {
      part(c, (q) => {
        q.moveTo(-0.125, hy + 0.07);
        q.quadraticCurveTo(0, hy + 0.24, 0.125, hy + 0.07);
        q.quadraticCurveTo(0, hy + 0.14, -0.125, hy + 0.07);
        q.closePath();
      }, { base: "#8fa6b5", lit: "top", box: [-0.13, hy + 0.05, 0.13, hy + 0.2], hi: 0.55, lo: 0.25, line: 1 }); // the visor, pushed up
      strokeP(c, (q) => {
        q.moveTo(0, hy - 0.14);
        q.lineTo(0, hy + 0.06);
      }, "rgba(205,212,220,0.65)", 0.03);
    } else if (v === 1) {
      for (const s of [-1, 1]) part(c, (q) => R(q, s * 0.13 - 0.02, hy - 0.05, 0.04, 0.1, 0.012), { base: "#202320", lit: "top", box: [s * 0.13 - 0.02, hy - 0.05, s * 0.13 + 0.02, hy + 0.05], hi: 0.3, lo: 0.4, line: 0.9 });
      part(c, (q) => R(q, -0.035, hy + 0.08, 0.07, 0.05, 0.01), { base: "#202320", lit: "top", box: [-0.035, hy + 0.08, 0.035, hy + 0.13], hi: 0.35, lo: 0.4, line: 0.9 });
    } else {
      for (const x of [-0.045, 0, 0.045]) strokeP(c, (q) => {
        q.moveTo(x, hy - 0.12);
        q.lineTo(x, hy + 0.11);
      }, "rgba(40,28,8,0.32)", 0.012); // a site helmet's ridges
      fillP(c, (q) => blobPath(q, -0.06, hy - 0.05, 0.04, 0.05, seed + 45, 0.4, 20), "rgba(50,34,16,0.5)");
    }
    [shieldPolice, shieldBallistic, shieldDoor][v]?.(c, y);
  });
}
export const TAKES = [
  { id: "SC-A", draw: drawScreamer, v: 0, refR: 0.35, ext: 1.7 },
  { id: "SC-B", draw: drawScreamer, v: 1, refR: 0.35, ext: 1.7 },
  { id: "SC-C", draw: drawScreamer, v: 2, refR: 0.35, ext: 1.7 },
  { id: "RZ-A", draw: drawRiot, v: 0, refR: 0.42, ext: 1.5 },
  { id: "RZ-B", draw: drawRiot, v: 1, refR: 0.42, ext: 1.5 },
  { id: "RZ-C", draw: drawRiot, v: 2, refR: 0.42, ext: 1.5 },
] as const;
export { TAU };
