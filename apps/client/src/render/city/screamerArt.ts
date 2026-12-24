/**
 * Story 14.3: the Screamer's two looks (designer 2026-12-24: SC-A the mourner, SC-C the steward) in every pose of the approved
 * action plan, ported from `docs/art/14-3/src/models.ts` (metres, facing +y; the exported function takes the game's
 * convention: `r` px, facing +x).
 *
 * Driving idea: "everything left in this body goes into the scream". Wasted limbs, a ribcage that holds the breath, and the
 * head that snaps back and shows a pale face. Dying, it folds: nothing is left in it.
 */
import { artKit } from "./bruteArt";
import { TAU, arm, clipTo, cloth, edge, el, frame, hand, lerp, limb, soft, swing, tone, type Arm, type G, type Pt } from "./newZombieKit";

const { mulberry, E, R, blobPath, fillP, strokeP, part, skinTex, drawLimb } = artKit;

export type ScreamKey = "walk" | "strike" | "inhale" | "warn" | "scream" | "sag" | "heap";
interface SP {
  /** Head: 0 looking ahead (the crown shows) … 1 snapped back (the face shows); mouth 0–1.2. */
  tilt: number;
  open: number;
  head: Pt;
  hrot: number;
  /** Chest: centre y, half width, half depth. */
  chest: readonly [number, number, number];
  /** Hair or hem let go (wider, longer). */
  hair: readonly [number, number];
  L: Arm;
  R: Arm;
  mega: readonly [number, number, number];
}
const SA: Readonly<Record<ScreamKey, SP>> = {
  walk: { tilt: 0, open: 0, head: [0, 0.08], hrot: 0, chest: [-0.05, 0.185, 0.13], hair: [0.115, 0.23], L: arm(0.23, 0.12, 0.17, 0.25, 0.25, 0.45), R: arm(0.23, 0.12, 0.17, 0.29, 0.25, 0.45), mega: [0, 0, 0] },
  strike: { tilt: 0, open: 0, head: [0, 0.13], hrot: 0, chest: [-0.02, 0.185, 0.14], hair: [0.125, 0.25], L: arm(0.22, 0.17, 0.1, 0.36, 0.7, 0.1), R: arm(0.22, 0.18, 0.12, 0.38, 0.7, 0.1), mega: [0, 0, 0] },
  inhale: { tilt: 0.5, open: 0.35, head: [0, 0.085], hrot: 0, chest: [-0.035, 0.2, 0.152], hair: [0.15, 0.28], L: arm(0.29, 0.05, 0.33, 0.09, 0.5, 0.25), R: arm(0.29, 0.05, 0.33, 0.09, 0.5, 0.25), mega: [0, 0, 0] },
  warn: { tilt: 1, open: 1, head: [0, 0.09], hrot: 0, chest: [-0.02, 0.21, 0.17], hair: [0.2, 0.33], L: arm(0.34, -0.08, 0.45, -0.22, 0.95, 0.05), R: arm(0.34, -0.08, 0.45, -0.22, 0.95, 0.05), mega: [0, 0, 0] },
  scream: { tilt: 1, open: 1.22, head: [0, 0.115], hrot: 0, chest: [-0.03, 0.178, 0.125], hair: [0.255, 0.35], L: arm(0.34, 0.05, 0.455, 0.13, 1.05, 0.02), R: arm(0.34, 0.05, 0.455, 0.13, 1.05, 0.02), mega: [0, 0, 0] },
  sag: { tilt: 0, open: 0, head: [0.01, 0.11], hrot: 0.12, chest: [-0.05, 0.18, 0.15], hair: [0.13, 0.22], L: arm(0.26, 0.09, 0.25, 0.2, 0.3, 0.5), R: arm(0.25, 0.08, 0.23, 0.19, 0.3, 0.5), mega: [0, 0, 0] },
  heap: { tilt: 0, open: 0, head: [0.03, 0.17], hrot: 0.3, chest: [-0.02, 0.185, 0.19], hair: [0.2, 0.26], L: arm(0.29, 0.05, 0.27, 0.2, 0.5, 0.4), R: arm(0.28, 0.0, 0.33, 0.12, 0.5, 0.4), mega: [0, 0, 0] },
};
const SC: Readonly<Record<ScreamKey, SP>> = {
  walk: { ...SA.walk, chest: [-0.05, 0.225, 0.14], L: arm(0.25, 0.12, 0.2, 0.28, 0.3, 0.3), R: arm(0.28, 0.08, 0.27, 0.2, 0.1, 0.3), mega: [0.27, 0.22, -0.25] },
  strike: { ...SA.strike, chest: [-0.03, 0.225, 0.145], L: arm(0.24, 0.17, 0.13, 0.35, 0.7, 0.1), R: arm(0.27, 0.13, 0.17, 0.25, 0.1, 0.3), mega: [0.16, 0.26, 0.12] },
  inhale: { ...SA.inhale, head: [0, 0.07], chest: [-0.035, 0.232, 0.152], L: arm(0.31, 0.06, 0.35, 0.09, 0.6, 0.3), R: arm(0.29, 0.12, 0.2, 0.24, 0.1, 0.3), mega: [0.13, 0.215, -0.1] },
  warn: { ...SA.warn, head: [0, 0.07], chest: [-0.02, 0.24, 0.165], L: arm(0.36, -0.06, 0.46, -0.2, 0.9, 0.3), R: arm(0.27, 0.14, 0.09, 0.25, 0.1, 0.3), mega: [0.01, 0.17, 0] },
  scream: { ...SA.scream, head: [0, 0.085], chest: [-0.03, 0.218, 0.135], L: arm(0.3, 0.12, 0.27, 0.36, 0.12, 0.05), R: arm(0.28, 0.16, 0.09, 0.285, 0.1, 0.3), mega: [0.005, 0.205, 0] },
  sag: { ...SA.sag, chest: [-0.05, 0.22, 0.16], L: arm(0.28, 0.09, 0.27, 0.22, 0.3, 0.5), R: arm(0.3, 0.06, 0.29, 0.16, 0.1, 0.3), mega: [0.29, 0.18, -0.6] },
  heap: { ...SA.heap, chest: [-0.03, 0.22, 0.2], L: arm(0.31, 0.04, 0.29, 0.19, 0.5, 0.4), R: arm(0.31, 0.0, 0.3, 0.12, 0.1, 0.3), mega: [0.3, 0.13, -0.95] },
};

/** The face, turned up by `tilt`: black sockets, the mouth open by `open`. */
function face(c: G, x: number, y: number, s: number, skin: string, seed: number, tilt: number, open: number): void {
  c.save();
  c.translate(x, y + (1 - tilt) * s * 0.55);
  c.scale(1, lerp(0.4, 1, tilt));
  part(c, (q) => blobPath(q, 0, 0, s * 0.84, s * 1.06, seed, 0.04, 48), { base: skin, lit: "radial", box: [-s, -s, s, s], hi: 0.3, lo: 0.42, rim: 0.3, tex: skinTex(seed, 0), line: 1.2 });
  for (const k of [-1, 1]) {
    soft(c, k * s * 0.35, -s * 0.26, s * 0.36, s * 0.31, "60,46,48", 0.85);
    fillP(c, (q) => blobPath(q, k * s * 0.34, -s * 0.28, s * 0.18, s * 0.15, seed + 2 + k, 0.18, 24), "#120c0d");
    soft(c, k * s * 0.56, s * 0.2, s * 0.13, s * 0.32, "60,48,48", 0.4); // the cheek pulled hollow by the jaw
  }
  soft(c, 0, -s * 0.08, s * 0.08, s * 0.18, "60,45,45", 0.6);
  const m = Math.min(1.2, open);
  const mw = s * lerp(0.26, 0.47, Math.min(1, m));
  const mh = s * 0.47 * m;
  const my = s * (0.4 + 0.07 * m);
  fillP(c, (q) => blobPath(q, 0, my, mw, mh, seed + 3, 0.06, 36), "#5d1512");
  fillP(c, (q) => blobPath(q, 0, my + mh * 0.06, mw * 0.76, mh * 0.76, seed + 4, 0.06, 32), "#170405");
  if (m > 0.7) {
    strokeP(c, (q) => { // the upper teeth: one worn row
      q.moveTo(-mw * 0.6, my - mh * 0.48);
      q.quadraticCurveTo(0, my - mh * 0.92, mw * 0.6, my - mh * 0.48);
    }, "#a59b80", s * 0.1);
  }
  for (const k of [-1, 1]) soft(c, k * mw * 1.05, my + mh * 0.2, s * 0.14, s * 0.32 * m, "74,12,10", 0.8);
  c.restore();
}

/** One lock of wet hair: a tapered, bent wedge. */
function lock(c: G, x0: number, y0: number, x1: number, y1: number, w: number, bend: number, col: string): void {
  const mx = (x0 + x1) / 2 + bend;
  const my = (y0 + y1) / 2;
  fillP(c, (q) => {
    q.moveTo(x0 - w / 2, y0);
    q.quadraticCurveTo(mx - w * 0.6, my, x1, y1);
    q.quadraticCurveTo(mx + w * 0.6, my, x0 + w / 2, y0);
    q.closePath();
  }, col);
}
/** One wet strand: a bent, tapering limb with a round tip. */
function strand(c: G, x0: number, y0: number, x1: number, y1: number, w: number, bend: number): void {
  const pts: number[] = [];
  const ws: number[] = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    pts.push(lerp(x0, x1, t) + bend * Math.sin(t * Math.PI * 1.3), lerp(y0, y1, t));
    ws.push(w * (1 - 0.55 * t));
  }
  drawLimb(c, pts, ws, "#262123", 7, { tex: null, knobs: false, hi: 0.3 });
}
/** Hair falling back from the head (−y) over the back: one mass, a few big locks. */
function hairMass(c: G, w: number, len: number, seed: number): void {
  const base = "#1f1b1d";
  const path = (q: G): void => {
    q.moveTo(-0.085, 0.0);
    q.bezierCurveTo(-0.12, -0.1, -w, -len * 0.5, -w * 0.85, -0.04 - len);
    q.quadraticCurveTo(-w * 0.62, -len * 0.92, -w * 0.4, -0.08 - len);
    q.quadraticCurveTo(-w * 0.15, -len * 0.98, w * 0.05, -0.07 - len * 1.08);
    q.quadraticCurveTo(w * 0.25, -len * 0.96, w * 0.5, -0.08 - len * 0.98);
    q.quadraticCurveTo(w * 0.65, -len * 0.9, w * 0.9, -0.03 - len);
    q.bezierCurveTo(w, -len * 0.5, 0.12, -0.1, 0.085, 0.0);
    q.closePath();
  };
  part(c, path, { base, lit: "top", box: [-w, -len - 0.1, w, 0], hi: 0.3, lo: 0.4, rim: 0.2, line: 1.1 });
  const r = mulberry(seed);
  clipTo(c, path, () => {
    for (const [t, l] of [[-0.75, 0.9], [-0.42, 1.1], [-0.1, 0.95], [0.3, 1.12], [0.68, 0.92]] as const) {
      const b = (r() - 0.5) * 0.05;
      lock(c, t * 0.07, -0.02, t * w * 0.95, -0.05 - len * l, 0.03 + r() * 0.022, b, r() < 0.5 ? "rgba(74,68,73,0.5)" : "rgba(8,6,8,0.5)");
    }
  });
}

function drawArm(c: G, s: number, A: Arm, sh: Pt, skin: string, seed: number, sw: number, o: { bare?: boolean; coat?: string; stain?: string; w: number }): void {
  const S: Pt = [s * sh[0], sh[1]];
  const El: Pt = [s * A.E[0], A.E[1]];
  const W: Pt = [s * A.W[0], A.W[1]];
  swing(c, S, sw, () => {
    limb(c, S, El, W, o.coat ? [0.08, 0.06, 0.05] : [0.075, 0.056, 0.045], skin, seed + s, skinTex(seed + s, 0.6));
    if (o.coat) limb(c, S, El, W, [0.12, 0.1, 0.09], o.coat, seed + 4 + s, cloth(seed + 4 + s, o.stain), 0.82, 0.25);
    hand(c, W, Math.atan2(W[1] - El[1], W[0] - El[0]), o.w, skin, seed + 20 + s, A.sp, A.cu);
  });
}

/** SC-A "the mourner": long wet black hair over a grey nightgown. */
function mourner(c: G, k: ScreamKey, ph: number): void {
  const Z = SA[k];
  const walk = k === "walk";
  const sw = walk ? Math.sin(ph * TAU) : 0;
  const lag = walk ? Math.sin((ph - 0.12) * TAU) : 0;
  const skin = "#b9bcae";
  const gown = "#8d8b84";
  const seed = 2100;
  const heap = k === "heap";
  const [cy, crx, cry] = Z.chest;
  el(c, "gown", (q0) => {
    if (heap) {
      // the empty gown settles round it
      const pth = (q: G): void => blobPath(q, 0.0, -0.13, 0.31, 0.25, seed + 3, 0.16, 64);
      part(q0, pth, { base: tone(gown, -0.14), lit: "radial", box: [-0.31, -0.4, 0.31, 0.12], hi: 0.26, lo: 0.5, tex: cloth(seed, "60,22,16"), rim: 0.25 });
      clipTo(q0, pth, () => {
        for (const [a, l, w] of [[-2.75, 0.24, 0.03], [-1.95, 0.25, 0.036], [-0.95, 0.26, 0.032]] as const) {
          q0.save(); // folds run out from the body
          q0.translate(0, -0.1);
          q0.rotate(a);
          soft(q0, l, 0, 0.1, w, "18,16,15", 0.5);
          q0.restore();
        }
      });
      return;
    }
    q0.rotate(lag * 0.06); // the hem follows the steps
    const g = k === "sag" ? 1.12 : 1;
    q0.scale(g, k === "sag" ? 0.94 : 1);
    const pth = (q: G): void => {
      q.moveTo(-0.17, 0);
      q.bezierCurveTo(-0.24, -0.15, -0.23, -0.26, -0.2, -0.36);
      q.quadraticCurveTo(-0.15, -0.34, -0.11, -0.38);
      q.quadraticCurveTo(-0.05, -0.36, -0.02, -0.39);
      q.quadraticCurveTo(0.01, -0.35, 0.05, -0.37);
      q.quadraticCurveTo(0.1, -0.41, 0.15, -0.36);
      q.quadraticCurveTo(0.18, -0.37, 0.21, -0.34);
      q.bezierCurveTo(0.24, -0.24, 0.23, -0.14, 0.17, 0);
      q.closePath();
    };
    part(q0, pth, { base: tone(gown, -0.12), lit: "top", box: [-0.24, -0.41, 0.24, 0], hi: 0.22, lo: 0.5, tex: cloth(seed, "60,22,16"), rim: 0.25 });
    clipTo(q0, pth, () => { // three deep folds, none alike
      soft(q0, -0.13, -0.27, 0.035, 0.12, "18,16,15", 0.5);
      soft(q0, 0.03, -0.32, 0.03, 0.09, "18,16,15", 0.42);
      soft(q0, 0.15, -0.24, 0.032, 0.13, "18,16,15", 0.46);
    });
  });
  const arms = (): void => {
    for (const s of [-1, 1]) el(c, s < 0 ? "armL" : "armR", (q) => drawArm(q, s, s < 0 ? Z.L : Z.R, [0.17, 0.02], skin, seed + 10, walk ? s * sw * 0.17 : 0, { w: 0.038 }));
  };
  const chest = (): void =>
    el(c, "chest", (q0) => {
      const tp = (q: G): void => blobPath(q, 0, cy, crx, cry, seed + 30, 0.05, 56);
      part(q0, tp, { base: heap ? tone(gown, -0.12) : gown, lit: "radial", box: [-0.21, cy - cry - 0.01, 0.21, cy + cry], hi: 0.34, lo: heap ? 0.25 : 0.42, tex: cloth(seed + 31, "70,20,15"), rim: heap ? 0 : 0.24, inner: heap ? 0 : 0.32, line: 0 });
      clipTo(q0, tp, () => soft(q0, 0, 0.12, 0.13, 0.09, "50,10,8", 0.75)); // blood that ran from the mouth
      q0.save(); // outline round the shoulders only: at the back the chest runs into the skirt of the same gown
      q0.beginPath();
      q0.rect(-0.4, heap ? cy : cy - cry * 0.45, 0.8, 0.8);
      q0.clip();
      edge(q0, tp);
      q0.restore();
    });
  const [hx, hy] = Z.head;
  const hd = (q: G, r: number, fn: () => void): void => {
    q.translate(hx + sw * 0.012, hy);
    q.rotate(r);
    fn();
  };
  const hair = (): void => el(c, "hair", (q) => hd(q, lag * 0.11 + Z.hrot, () => hairMass(q, Z.hair[0], Z.hair[1], seed + 40)));
  const crown = (): void =>
    el(c, "head", (q) => hd(q, sw * 0.08 + Z.hrot, () => {
      const u = Z.tilt; // half back, the crown slides behind the face
      part(q, (p) => blobPath(p, 0, -u * 0.05, 0.1, 0.115 - u * 0.03, seed + 71, 0.05, 40), { base: "#242022", lit: "radial", box: [-0.1, -0.12, 0.1, 0.12], hi: 0.4, lo: 0.4, rim: 0.3, line: 1.1 });
      if (u < 0.2) strokeP(q, (p) => { // the parting: a line of pale scalp
        p.moveTo(0.005, -0.09);
        p.quadraticCurveTo(-0.01, 0, 0.008, 0.08);
      }, "rgba(170,168,152,0.6)", 0.013);
    }));
  const fringe = (): void =>
    el(c, "fringe", (q) => hd(q, sw * 0.08 + Z.hrot, () => { // locks hanging over the face
      const l = heap ? 1.9 : 1;
      for (const [t, e, w, b] of [[-0.07, 0.15, 0.024, -0.014], [-0.022, 0.182, 0.028, 0.012], [0.034, 0.17, 0.026, -0.01], [0.074, 0.142, 0.022, 0.016]] as const) strand(q, t * 0.85, 0.05, t * 1.05 * l, heap ? e * 1.35 : e, w * (heap ? 1.6 : 1), b);
    }));
  const theFace = (): void => el(c, "face", (q) => hd(q, 0, () => face(q, 0, 0, 0.115, "#cdd0c2", seed + 70, Z.tilt, Z.open)));
  arms();
  if (heap) { // folded forward: the head hangs lower than the back, the hair spills off it
    hair0();
    crown();
    fringe();
    chest();
    return;
  }
  chest();
  hair();
  if (Z.tilt < 0.9) crown();
  if (Z.tilt > 0.2) theFace();
  else fringe();

  function hair0(): void {
    el(c, "hair", (q) => hd(q, Math.PI + Z.hrot, () => hairMass(q, Z.hair[0], Z.hair[1] * 0.72, seed + 40)));
  }
}

/** SC-C "the steward": still shouting orders at a crowd, a megaphone taped to the hand. */
function steward(c: G, k: ScreamKey, ph: number): void {
  const Z = SC[k];
  const walk = k === "walk";
  const sw = walk ? Math.sin(ph * TAU) : 0;
  const lag = walk ? Math.sin((ph - 0.12) * TAU) : 0;
  const heap = k === "heap";
  const skin = "#8f9584";
  const coat = "#33404a";
  const seed = 2500;
  const [cy, crx, cry] = Z.chest;
  const MS = 1.05; // one size in every pose
  const RS: Pt = [0.18, 0];
  const withMega = (q: G, fn: () => void): void => swing(q, RS, walk ? sw * 0.13 : 0, () => {
    q.translate(Z.mega[0], Z.mega[1]);
    q.rotate(Z.mega[2] + lag * 0.05);
    q.scale(MS, MS);
    fn();
  });
  const mega = (): void =>
    el(c, "megaphone", (q0) => withMega(q0, () => {
      part(q0, (q) => {
        q.moveTo(-0.03, 0);
        q.lineTo(-0.115, 0.24);
        q.quadraticCurveTo(0, 0.275, 0.115, 0.24);
        q.lineTo(0.03, 0);
        q.closePath();
      }, { base: "#bdb7a6", lit: "top", box: [-0.12, 0, 0.12, 0.27], hi: 0.35, lo: 0.45, tex: cloth(seed + 1, "58,40,30"), rim: 0.4 });
      part(q0, (q) => {
        q.moveTo(-0.115, 0.24);
        q.quadraticCurveTo(0, 0.275, 0.115, 0.24);
        q.lineTo(0.106, 0.212);
        q.quadraticCurveTo(0, 0.247, -0.106, 0.212);
        q.closePath();
      }, { base: "#9c2a20", lit: "top", box: [-0.12, 0.2, 0.12, 0.27], hi: 0.3, lo: 0.4, rim: 0.3, line: 0.8 });
      part(q0, (q) => R(q, -0.045, -0.05, 0.09, 0.075, 0.02), { base: "#9c2a20", lit: "top", box: [-0.045, -0.05, 0.045, 0.03], hi: 0.3, lo: 0.4, line: 0.9 });
    }));
  const tape = (): void =>
    el(c, "tape", (q0) => withMega(q0, () => part(q0, (q) => {
      q.moveTo(-0.05, 0.036);
      q.quadraticCurveTo(0.02, 0.046, 0.075, 0.034);
      q.lineTo(0.08, 0.07);
      q.quadraticCurveTo(0.02, 0.084, -0.06, 0.074);
      q.closePath();
    }, { base: "#7d7f80", lit: "top", box: [-0.06, 0.03, 0.08, 0.085], hi: 0.35, lo: 0.4, rim: 0.2, line: 0.8 })));
  const armOf = (s: number): void => el(c, s < 0 ? "armL" : "armR", (q) => drawArm(q, s, s < 0 ? Z.L : Z.R, RS, skin, seed, walk ? (s < 0 ? -sw * 0.17 : sw * 0.13) : 0, { w: 0.04, coat, stain: "60,20,15" }));
  const tp = (q: G): void => blobPath(q, 0, cy, crx, cry, seed + 20, 0.05, 56);
  const jacket = (): void => {
    el(c, "jacket", (q0) => {
      part(q0, tp, { base: coat, lit: "radial", box: [-0.24, cy - cry - 0.01, 0.24, cy + cry], hi: 0.36, lo: 0.55, tex: cloth(seed + 21, "60,20,15"), rim: 0.3, line: 0 });
      clipTo(q0, tp, () => soft(q0, 0.14, 0.03, 0.09, 0.08, "44,9,7", 0.75));
      edge(q0, tp);
    });
    el(c, "staff", (q0) => clipTo(q0, tp, () => {
      q0.translate(0, cy - cry * 0.4);
      q0.rotate(Math.PI);
      q0.scale(0.001, 0.001);
      q0.font = "700 74px sans-serif";
      q0.textAlign = "center";
      q0.textBaseline = "middle";
      q0.fillStyle = "rgba(196,194,178,0.6)";
      q0.fillText("STAFF", 0, 0);
    }));
    el(c, "strap", (q0) => clipTo(q0, tp, () => strokeP(q0, (q) => {
      q.moveTo(-0.17, 0.08);
      q.quadraticCurveTo(0.02, -0.06, 0.24, -0.02);
    }, "#57544b", 0.024))); // webbing: a dark line came out as a crease that cut the back in two
  };
  const hd = (q: G, fn: () => void): void => {
    q.translate(Z.head[0] + sw * 0.012, Z.head[1] + (Z.tilt < 0.2 && !heap ? 0.005 : 0));
    q.rotate(sw * 0.08 + Z.hrot);
    fn();
  };
  const head = (): void =>
    el(c, "head", (q) => hd(q, () => {
      part(q, (p) => blobPath(p, 0, 0, 0.095, 0.108, seed + 31, 0.05, 40), { base: skin, lit: "radial", box: [-0.1, -0.11, 0.1, 0.11], hi: 0.3, lo: 0.5, tex: skinTex(seed + 31, 0), line: 1.1 });
      if (heap) soft(q, 0, -0.01, 0.085, 0.095, "34,28,24", 0.75); // cropped hair, the cap has come off
    }));
  const capCrown = (q: G): void => part(q, (p) => E(p, 0, 0, 0.1, 0.1), { base: "#2a333b", lit: "radial", box: [-0.1, -0.1, 0.1, 0.1], hi: 0.35, lo: 0.45, tex: cloth(seed + 32), rim: 0.3, line: 1.1 });
  const capPeak = (q: G): void => part(q, (p) => {
    p.moveTo(-0.085, 0.045);
    p.quadraticCurveTo(0, 0.19, 0.085, 0.045);
    p.quadraticCurveTo(0, 0.095, -0.085, 0.045);
    p.closePath();
  }, { base: "#1b2026", lit: "top", box: [-0.09, 0.035, 0.09, 0.145], hi: 0.35, lo: 0.4, line: 1 });
  const cap = (): void =>
    el(c, "cap", (q) => {
      if (heap) { // rolled off in front
        q.translate(-0.15, 0.33);
        q.rotate(0.9);
        capPeak(q); // lying on its side: the peak sticks out from under the crown
        part(q, (p) => E(p, 0, -0.012, 0.098, 0.074), { base: "#2a333b", lit: "radial", box: [-0.1, -0.09, 0.1, 0.07], hi: 0.35, lo: 0.45, tex: cloth(seed + 32), rim: 0.3, line: 1.1 });
        return;
      }
      hd(q, () => {
        if (Z.tilt > 0.2) q.translate(0, -0.055 * Z.tilt - 0.01); // head back: the cap is behind the face
        capCrown(q);
        if (Z.tilt < 0.2) capPeak(q);
      });
    });
  /** Head back, the peak stands up off the forehead: from above, a thin dark band over it. */
  const peakUp = (): void =>
    el(c, "peak", (q) => hd(q, () => part(q, (p) => {
      const y = lerp(-0.005, -0.075, Z.tilt);
      p.moveTo(-0.09, y);
      p.quadraticCurveTo(0, y - 0.052, 0.09, y);
      p.quadraticCurveTo(0, y - 0.012, -0.09, y);
      p.closePath();
    }, { base: "#1b2026", lit: "top", box: [-0.09, -0.13, 0.09, 0], hi: 0.35, lo: 0.3, line: 1 })));
  if (heap) { // the megaphone lies on the ground, the taped hand on top of it
    mega();
    armOf(-1);
    armOf(1);
    tape();
    head();
    jacket();
    cap();
    return;
  }
  armOf(-1);
  armOf(1);
  jacket();
  if (Z.tilt > 0.2) {
    cap();
    el(c, "face", (q) => hd(q, () => face(q, 0, 0, 0.11, "#a5aa98", seed + 30, Z.tilt, Z.open)));
    peakUp();
  } else {
    head();
    cap();
  }
  mega();
  tape();
}

/** Screamer look 0 (SC-A) or 1 (SC-C) in pose `k`; `ph` (0–1) is the walk loop. `r` px = 0.35 m. */
export function drawScreamer(c: G, r: number, look: number, k: ScreamKey, ph = 0): void {
  frame(c, r, 0.35, () => (look ? steward : mourner)(c, k, ph));
}
