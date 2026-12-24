/**
 * Stories 14.3 and 14.4: the four picked looks (SC-A mourner, SC-C steward, RZ-A riot police, RZ-C car door), drawn in
 * every pose the action plan needs. This file, not `takes.ts` (the pick as the designer saw it), is what the build ports.
 * Metres, facing +y (the frame turns it to the game's +x). Same frame, scale and identity as the pick.
 *
 * SCREAMER, driving idea: "everything left in this body goes into the scream".
 *   Wasted limbs, a ribcage that holds the breath, and the head that snaps back and shows a pale face. Dying, it folds:
 *   nothing is left in it.
 * RIOT ZOMBIE, driving idea: "he still holds the line".
 *   The shield arm is locked; the shield never swings with the walk. The torn armour is on his back, where he is weak.
 *   Dying, he goes down with his shield and lies on it.
 *
 * Every element is drawn through `el()`: the inspector, the layer check and the frame check of the page use the same calls
 * the picture is made of. The layer order of each pose is `ORDER` in `plan.ts`.
 */
import { artKit, setArtPixel } from "../../../../apps/client/src/render/city/bruteArt";

export type G = CanvasRenderingContext2D;
type Pt = readonly [number, number];
type Tex = (c: G, x0: number, y0: number, x1: number, y1: number) => void;
const { mulberry, E, R, blobPath, fillP, strokeP, part, polyTex, skinTex, drawLimb } = artKit;
const TAU = Math.PI * 2;
let P = 1;

// ─────────────────────────────── element switch ───────────────────────────────

export type ElMode = { kind: "draw" } | { kind: "log"; out: string[] } | { kind: "inspect"; el: string } | { kind: "only"; el: string };
let mode: ElMode = { kind: "draw" };
export function withMode<T>(m: ElMode, fn: () => T): T {
  mode = m;
  try {
    return fn();
  } finally {
    mode = { kind: "draw" };
  }
}
/** One element of a model. Inspecting, it is drawn aside, tinted (cyan or grey) and laid at its own place in the order. */
function el(c: G, name: string, fn: (c: G) => void): void {
  if (mode.kind === "log") {
    mode.out.push(name);
    return;
  }
  if (mode.kind === "only" && mode.el !== name) return;
  if (mode.kind !== "inspect") {
    c.save();
    fn(c);
    c.restore();
    return;
  }
  const t = document.createElement("canvas");
  t.width = c.canvas.width;
  t.height = c.canvas.height;
  const q = t.getContext("2d") as G;
  q.setTransform(c.getTransform());
  q.save();
  fn(q);
  q.restore();
  q.setTransform(1, 0, 0, 1, 0, 0);
  q.globalCompositeOperation = "source-atop";
  const on = mode.el === name;
  q.globalAlpha = on ? 0.82 : 0.86;
  q.fillStyle = on ? "#19e3f2" : "#5b6167";
  q.fillRect(0, 0, t.width, t.height);
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.drawImage(t, 0, 0);
  c.restore();
}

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

// ─────────────────────────────── kit ───────────────────────────────

const mix = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
function tone(h: string, t: number): string {
  const n = parseInt(h.slice(1), 16);
  const f = t < 0 ? 0 : 255;
  return "#" + [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (f - v) * Math.abs(t)).toString(16).padStart(2, "0")).join("");
}
/** Worn cloth: soft patches only. The relight adds the weave; lines drawn here came out as hatching. */
const cloth = (seed: number, stain = "60,30,20"): Tex => (c, x0, y0, x1, y1) => {
  const r = mulberry(seed);
  const w = x1 - x0;
  const h = y1 - y0;
  for (let i = 0; i < 8; i++) {
    const x = x0 + r() * w;
    const y = y0 + r() * h;
    const rr = Math.min(w, h) * (0.16 + r() * 0.3);
    const col = i % 4 === 0 ? stain : "16,15,14";
    const g = c.createRadialGradient(x, y, 0, x, y, rr);
    g.addColorStop(0, `rgba(${col},${0.12 + r() * 0.18})`);
    g.addColorStop(1, `rgba(${col},0)`);
    c.fillStyle = g;
    c.fillRect(x - rr, y - rr, 2 * rr, 2 * rr);
  }
};
/** A soft patch (soaked blood, dirt, scraped paint): no edge, so the relight makes no crease ring round it. */
function soft(c: G, x: number, y: number, rx: number, ry: number, rgb: string, a: number): void {
  c.save();
  c.translate(x, y);
  c.scale(1, ry / rx);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, `rgba(${rgb},${a})`);
  g.addColorStop(0.5, `rgba(${rgb},${a * 0.7})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g;
  c.fillRect(-rx, -rx, 2 * rx, 2 * rx);
  c.restore();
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
/** A limb through shoulder, elbow, wrist with a round elbow; drawn up to `to` (0–1: a sleeve's cuff). */
function limb(c: G, S: Pt, El: Pt, W: Pt, w: readonly [number, number, number], col: string, seed: number, tex: Tex, to = 1, hi = 0.28): void {
  const a = mix(S, El, 0.6);
  const b = mix(El, W, 0.4);
  const n = 12;
  const pts: number[] = [];
  const ws: number[] = [];
  for (let i = 0; i <= n; i++) {
    const u = (i / n) * to;
    let p: Pt;
    if (u < 0.35) p = mix(S, a, u / 0.35);
    else if (u < 0.65) {
      const t = (u - 0.35) / 0.3;
      p = mix(mix(a, El, t), mix(El, b, t), t);
    } else p = mix(b, W, (u - 0.65) / 0.35);
    pts.push(p[0], p[1]);
    ws.push(u < 0.5 ? lerp(w[0], w[1], u * 2) : lerp(w[1], w[2], u * 2 - 1));
  }
  drawLimb(c, pts, ws, col, seed, { tex, knobs: false, hi });
}
function hand(c: G, at: Pt, ang: number, s: number, skin: string, seed: number, spread: number, curl: number): void {
  c.save();
  c.translate(at[0], at[1]);
  c.rotate(ang - Math.PI / 2);
  for (let k = 0; k < 4; k++) {
    const a = (k - 1.5) * spread * 0.5;
    const bx = (k - 1.5) * s * 0.42;
    const len = s * (k === 1 || k === 2 ? 1.5 : 1.25);
    drawLimb(c, [bx, s * 0.3, bx + Math.sin(a) * len * 0.55, s * 0.4 + Math.cos(a) * len * 0.55, bx + Math.sin(a + curl * (k % 2 ? 1 : -1)) * len, s * 0.4 + Math.cos(a) * len * (1 - curl * 0.4)], [s * 0.36, s * 0.32, s * 0.24], skin, seed + k, { tex: null, hi: 0.25, knobs: false });
  }
  part(c, (q) => blobPath(q, 0, 0, s * 0.78, s * 0.68, seed, 0.12, 32), { base: skin, lit: "radial", box: [-s, -s, s, s], hi: 0.3, lo: 0.45, rim: 0.3, tex: skinTex(seed, 0.6), line: 1 });
  c.restore();
}
/** Stretch along the body about the shoulder: an arm swinging fore and aft keeps its own detail (nothing is redrawn). */
function swing(c: G, S: Pt, f: number, fn: () => void): void {
  c.save();
  c.translate(S[0], S[1]);
  c.scale(1, 1 + f);
  c.translate(-S[0], -S[1]);
  fn();
  c.restore();
}

// ─────────────────────────────── Screamer ───────────────────────────────

export type ScreamKey = "walk" | "strike" | "inhale" | "warn" | "scream" | "sag" | "heap";
interface Arm {
  E: Pt;
  W: Pt;
  /** Fingers: spread, curl. */
  sp: number;
  cu: number;
}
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
/** Left arms are written with x > 0 and mirrored. */
const arm = (ex: number, ey: number, wx: number, wy: number, sp: number, cu: number): Arm => ({ E: [ex, ey], W: [wx, wy], sp, cu });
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

// ─────────────────────────────── Riot zombie ───────────────────────────────

export type RiotKey = "walk" | "pull" | "shove" | "brace" | "flinch" | "kneel" | "tip" | "fall" | "down";
interface RP {
  /** Shield: front edge y, turn, how it stands (1 as held, small: upright), or lying: near edge y + length seen. */
  sh: number;
  srot: number;
  sk: number;
  flat?: readonly [number, number];
  /** Torso: centre y, half depth, turn. */
  t: readonly [number, number, number];
  head: readonly [number, number, number];
  R: Arm;
  L: Arm;
  /** Shoulder line y; how much of the legs shows. */
  sy: number;
  legs: number;
  /** The baton from the right hand: direction (rad, 0 = straight back). */
  bat: number;
}
const HOLD = (sh: number, e = 0): Arm => arm(0.35, 0.14 + e, 0.13, sh - 0.15, 0.1, 0.6);
const RZ: Readonly<Record<RiotKey, RP>> = {
  walk: { sh: 0.45, srot: 0, sk: 1, t: [-0.07, 0.18, 0], head: [0, 0.07, 0], R: arm(0.37, 0.09, 0.33, 0.24, 0.2, 0.6), L: HOLD(0.45), sy: 0, legs: 0, bat: 0.62 },
  pull: { sh: 0.385, srot: 0, sk: 1, t: [-0.105, 0.17, -0.1], head: [0, 0.035, 0], R: arm(0.4, -0.02, 0.39, 0.12, 0.2, 0.7), L: HOLD(0.385, -0.03), sy: -0.03, legs: 0, bat: 0.75 },
  shove: { sh: 0.54, srot: 0, sk: 1, t: [-0.04, 0.19, 0.06], head: [0, 0.105, 0], R: arm(0.36, 0.13, 0.3, 0.29, 0.2, 0.6), L: HOLD(0.54, 0.05), sy: 0.03, legs: 0, bat: 0.5 },
  brace: { sh: 0.425, srot: 0, sk: 1, t: [-0.055, 0.18, 0], head: [0, 0.135, 0], R: arm(0.35, 0.1, 0.27, 0.23, 0.2, 0.7), L: HOLD(0.425), sy: 0.015, legs: 0, bat: 0.5 },
  flinch: { sh: 0.44, srot: 0.08, sk: 1, t: [-0.08, 0.175, 0.26], head: [0.02, 0.06, 0.38], R: arm(0.42, 0.02, 0.46, 0.15, 0.7, 0.1), L: HOLD(0.44), sy: 0, legs: 0, bat: 0.45 },
  kneel: { sh: 0.44, srot: 0, sk: 0.42, t: [-0.05, 0.2, 0], head: [0.01, 0.12, 0.1], R: arm(0.38, 0.05, 0.37, 0.18, 0.4, 0.5), L: HOLD(0.485), sy: 0.02, legs: 0.18, bat: 0.8 },
  tip: { sh: 0, srot: 0, sk: 1, flat: [0.41, 0.22], t: [-0.01, 0.225, 0], head: [0.01, 0.215, 0.11], R: arm(0.39, 0.13, 0.42, 0.28, 0.5, 0.4), L: arm(0.33, 0.23, 0.14, 0.42, 0.1, 0.6), sy: 0.08, legs: 0.36, bat: 1.0 },
  fall: { sh: 0, srot: 0, sk: 1, flat: [0.4, 0.5], t: [0.05, 0.26, 0], head: [0.01, 0.34, 0.12], R: arm(0.4, 0.25, 0.46, 0.4, 0.6, 0.3), L: arm(0.31, 0.36, 0.14, 0.52, 0.1, 0.6), sy: 0.17, legs: 0.6, bat: 1.3 },
  down: { sh: 0, srot: 0, sk: 1, flat: [0.4, 0.92], t: [0.16, 0.34, 0], head: [0.02, 0.6, 0.28], R: arm(0.44, 0.5, 0.53, 0.68, 0.7, 0.2), L: arm(0.34, 0.62, 0.14, 0.8, 0.1, 0.6), sy: 0.36, legs: 1, bat: 2.35 },
};
interface Riot {
  cloth: string;
  armour: string;
  helmet: string;
  skin: string;
  stain: string;
  pants: string;
  police: boolean;
}
const RIOT: readonly Riot[] = [
  { cloth: "#27303d", armour: "#3a4452", helmet: "#2c3542", skin: "#7f8a78", stain: "60,14,10", pants: "#232a35", police: true },
  { cloth: "#5b4a35", armour: "#5b4a35", helmet: "#b08a2c", skin: "#808a78", stain: "60,20,12", pants: "#3d434c", police: false },
];

/** A plate held up in front, leaning back over the body: half width `w`, bowed by `bow`, `d` deep as seen from above. */
const plate = (w: number, y: number, bow: number, d: number) => (q: G): void => {
  q.moveTo(-w, y - bow);
  q.quadraticCurveTo(0, y + bow, w, y - bow);
  q.lineTo(w * 0.97, y - bow - d);
  q.quadraticCurveTo(0, y + bow - d, -w * 0.97, y - bow - d);
  q.closePath();
};
/** Where a round starred the polycarbonate: a pale bruise and a few uneven cracks. */
function star(c: G, x: number, y: number, s: number, seed: number): void {
  const r = mulberry(seed);
  soft(c, x, y, s * 0.5, s * 0.4, "232,240,246", 0.55);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + r() * 0.7;
    const l = s * (0.5 + r() * 0.6);
    strokeP(c, (q) => {
      q.moveTo(x, y);
      q.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l * 0.8);
    }, "rgba(228,237,244,0.55)", 0.007);
  }
}
function word(c: G, x: number, y: number, s: string, px: number, sx: number, sy: number, col: string): void {
  c.save();
  c.translate(x, y);
  c.scale(sx * 0.001, sy * 0.001);
  c.font = `700 ${px}px sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = col;
  c.fillText(s, 0, 0);
  c.restore();
}

function shieldPolice(c: G, y: number): void {
  const p = plate(0.43, y, 0.06, 0.13);
  c.save();
  c.globalAlpha = 0.8;
  part(c, p, { base: "#7d92a3", lit: "top", box: [-0.43, y - 0.2, 0.43, y + 0.03], hi: 0.5, lo: 0.35, rim: 0.6, line: 1.2 });
  c.restore();
  clipTo(c, p, () => {
    strokeP(c, (q) => {
      q.moveTo(-0.24, y - 0.055);
      q.quadraticCurveTo(0, y + 0.01, 0.24, y - 0.055);
    }, "rgba(18,24,32,0.9)", 0.055); // the POLICE band
    star(c, -0.32, y - 0.1, 0.06, 3101);
    star(c, 0.32, y - 0.095, 0.075, 3107);
  });
  word(c, 0, y - 0.024, "POLICE", 46, 1, 1, "rgba(232,236,240,0.95)");
  strokeP(c, (q) => {
    q.moveTo(-0.43, y - 0.06);
    q.quadraticCurveTo(0, y + 0.06, 0.43, y - 0.06);
  }, "rgba(222,234,244,0.85)", 0.016);
}
function shieldDoor(c: G, y: number): void {
  const p = plate(0.47, y, 0.03, 0.2);
  part(c, p, { base: "#8c3b2c", lit: "top", box: [-0.47, y - 0.24, 0.47, y + 0.03], hi: 0.42, lo: 0.45, tex: polyTex(3202), rim: 0.45, line: 1.5 });
  part(c, (q) => {
    q.moveTo(-0.37, y - 0.135);
    q.quadraticCurveTo(-0.05, y - 0.11, 0.13, y - 0.115);
    q.lineTo(0.1, y - 0.168);
    q.quadraticCurveTo(-0.1, y - 0.163, -0.33, y - 0.186);
    q.closePath();
  }, { base: "#2a333a", lit: "top", box: [-0.37, y - 0.21, 0.13, y - 0.1], hi: 0.5, lo: 0.3, line: 1.1 });
  strokeP(c, (q) => {
    q.moveTo(-0.24, y - 0.14);
    q.lineTo(-0.16, y - 0.17);
    q.lineTo(-0.05, y - 0.135);
  }, "rgba(220,230,236,0.6)", 0.008);
  part(c, (q) => R(q, 0.22, y - 0.1, 0.12, 0.028, 0.012), { base: "#a9a9a4", lit: "top", box: [0.22, y - 0.1, 0.34, y - 0.07], hi: 0.5, lo: 0.4, line: 0.9 });
  clipTo(c, p, () => { // scraped to primer: soft, or each scrape reads as a lump
    soft(c, 0.36, y - 0.16, 0.09, 0.05, "70,52,40", 0.85);
    soft(c, -0.41, y - 0.075, 0.06, 0.05, "70,52,40", 0.8);
  });
}
/** The shield lying on its front: we see the side he held. `y` near edge, `len` its height as seen. */
function flatPolice(c: G, y: number, len: number): void {
  c.save();
  c.translate(0, y);
  c.scale(1, len / 0.92);
  const p = (q: G): void => R(q, -0.43, 0, 0.86, 0.92, 0.07);
  c.globalAlpha = 0.82;
  part(c, p, { base: "#73879a", lit: "top", box: [-0.43, 0, 0.43, 0.92], hi: 0.4, lo: 0.4, rim: 0.5, line: 1.2 });
  c.globalAlpha = 1;
  clipTo(c, p, () => {
    fillP(c, (q) => R(q, -0.3, 0.6, 0.6, 0.13, 0.02), "rgba(24,31,40,0.75)");
    word(c, 0, 0.665, "POLICE", 105, 1, -1, "rgba(206,214,222,0.5)"); // read through the plate, so back to front
    star(c, -0.31, 0.45, 0.09, 3101);
    star(c, 0.31, 0.5, 0.11, 3107);
  });
  part(c, (q) => R(q, -0.24, 0.32, 0.24, 0.16, 0.03), { base: "#22262b", lit: "top", box: [-0.24, 0.32, 0, 0.48], hi: 0.3, lo: 0.4, tex: polyTex(3111), line: 1 }); // the arm pad
  c.restore();
}
function flatDoor(c: G, y: number, len: number): void {
  c.save();
  c.translate(0, y);
  c.scale(1, len / 0.92);
  const outer = (q: G): void => {
    q.moveTo(-0.45, 0.02);
    q.quadraticCurveTo(0, -0.02, 0.45, 0.02);
    q.lineTo(0.47, 0.52);
    q.lineTo(0.2, 0.9);
    q.quadraticCurveTo(-0.12, 0.94, -0.4, 0.9);
    q.lineTo(-0.47, 0.52);
    q.closePath();
  };
  part(c, outer, { base: "#8c3b2c", lit: "top", box: [-0.47, 0, 0.47, 0.92], hi: 0.35, lo: 0.45, tex: polyTex(3202), rim: 0.4, line: 1.5 });
  part(c, (q) => {
    q.moveTo(-0.4, 0.57);
    q.lineTo(0.37, 0.57);
    q.lineTo(0.17, 0.85);
    q.quadraticCurveTo(-0.12, 0.88, -0.35, 0.85);
    q.closePath();
  }, { base: "#2a333a", lit: "top", box: [-0.4, 0.57, 0.37, 0.87], hi: 0.45, lo: 0.3, line: 1.1 });
  part(c, (q) => R(q, -0.41, 0.06, 0.82, 0.44, 0.04), { base: "#4a4239", lit: "top", box: [-0.41, 0.06, 0.41, 0.5], hi: 0.28, lo: 0.42, tex: cloth(3215, "50,30,20"), rim: 0.25, line: 1.1 }); // the inside trim
  part(c, (q) => R(q, -0.24, 0.36, 0.34, 0.07, 0.03), { base: "#2b2723", lit: "top", box: [-0.24, 0.36, 0.1, 0.43], hi: 0.35, lo: 0.4, line: 1 }); // the armrest he held
  c.restore();
}

/** Riot look 0 (RZ-A) or 1 (RZ-C) in pose `k`; `ph` (0–1) is the walk loop. `r` px = 0.42 m. */
export function drawRiot(c: G, r: number, look: number, k: RiotKey, ph = 0): void {
  const V = RIOT[look] as Riot;
  const Z = RZ[k];
  const seed = 3000 + (look ? 120 : 0);
  const walk = k === "walk";
  const sw = walk ? Math.sin(ph * TAU) : 0;
  const lag = walk ? Math.sin((ph - 0.12) * TAU) : 0;
  const lying = Z.flat !== undefined;
  const [ty, try_, trot] = Z.t;
  const roll = trot + sw * 0.055; // the shoulders roll; the shield does not
  frame(c, r, 0.42, () => {
    /** A point fixed on the torso. */
    const onT = (x: number, y: number): Pt => [x * Math.cos(roll) - y * Math.sin(roll), x * Math.sin(roll) + y * Math.cos(roll)];
    const flat = (): void => el(c, "shield", (q) => (V.police ? flatPolice : flatDoor)(q, (Z.flat as Pt)[0], (Z.flat as Pt)[1]));
    const legs = (): void =>
      el(c, "legs", (q) => {
        const hip = ty - try_ * 0.6;
        const L = 0.62 * Z.legs;
        for (const s of [-1, 1]) {
          const x1 = s * (0.13 + 0.06 * Z.legs);
          const fy = hip - 0.08 - L;
          part(q, (p) => E(p, x1 + s * 0.012, fy, 0.062, 0.1), { base: "#1f1d1b", lit: "radial", box: [x1 - 0.07, fy - 0.1, x1 + 0.07, fy + 0.1], hi: 0.3, lo: 0.45, rim: 0.3, line: 1.1 });
          limb(q, [s * 0.12, hip], [s * 0.15, hip - L * 0.5], [x1, hip - L], [0.18, 0.155, 0.125], V.pants, seed + 70 + s, cloth(seed + 70 + s, V.stain), 1, 0.2);
        }
      });
    const S = (s: number): Pt => onT(s * 0.24, Z.sy);
    const armW = [0.15, 0.13, 0.11] as const;
    const RW: Pt = Z.R.W;
    const swingR = (q: G, fn: () => void): void => swing(q, S(1), walk ? -sw * 0.16 : 0, fn);
    const baton = (): void =>
      el(c, "baton", (q) => swingR(q, () => {
        const a = Z.bat + lag * 0.08;
        const dx = Math.sin(a);
        const dy = -Math.cos(a);
        drawLimb(q, [RW[0] - dx * 0.05, RW[1] - dy * 0.05, RW[0] + dx * 0.3, RW[1] + dy * 0.3], [0.038, 0.036], "#24272b", seed + 8, { tex: polyTex(seed + 8), hi: 0.5, knobs: false });
      }));
    const armR = (): void => {
      el(c, "armR", (q) => swingR(q, () => {
        limb(q, S(1), Z.R.E, RW, [0.12, 0.1, 0.08], V.skin, seed + 1, skinTex(seed + 1, 0.6));
        limb(q, S(1), Z.R.E, RW, armW, V.cloth, seed + 6, cloth(seed + 6, V.stain), 0.84, 0.25);
      }));
      el(c, "handR", (q) => swingR(q, () => hand(q, RW, Math.atan2(RW[1] - Z.R.E[1], RW[0] - Z.R.E[0]), 0.05, V.skin, seed + 11, Z.R.sp, Z.R.cu)));
    };
    const armL = (): void => {
      const El: Pt = [-Z.L.E[0], Z.L.E[1]];
      const W: Pt = [-Z.L.W[0], Z.L.W[1]];
      el(c, "armL", (q) => {
        limb(q, S(-1), El, W, [0.12, 0.1, 0.08], V.skin, seed - 1, skinTex(seed - 1, 0.6));
        limb(q, S(-1), El, W, armW, V.cloth, seed + 4, cloth(seed + 4, V.stain), 0.84, 0.25);
      });
      el(c, "handL", (q) => hand(q, W, Math.PI / 2 - 0.5, 0.05, V.skin, seed + 12, Z.L.sp, Z.L.cu));
    };
    /** The torso's own frame: everything on it is drawn where the pick has it and moves with it. */
    const inT = (q: G, fn: () => void): void => {
      q.rotate(roll);
      q.translate(0, ty);
      q.scale(1, try_ / 0.18);
      q.translate(0, 0.07);
      fn();
    };
    const tp = (q: G): void => blobPath(q, 0, -0.07, 0.31, 0.18, seed + 20, 0.04, 60);
    const torso = (): void => {
      el(c, "torso", (q) => inT(q, () => {
        part(q, tp, { base: V.cloth, lit: "radial", box: [-0.31, -0.26, 0.31, 0.12], hi: 0.34, lo: 0.55, tex: cloth(seed + 21, V.stain), rim: 0.3 });
        clipTo(q, tp, () => soft(q, -0.12, -0.19, 0.1, 0.07, "40,9,7", 0.6));
      }));
      el(c, "back", (q) => inT(q, () => clipTo(q, tp, () => {
        if (V.police) {
          part(q, (p) => R(p, -0.19, -0.225, 0.38, 0.25, 0.05), { base: V.armour, lit: "top", box: [-0.19, -0.23, 0.19, 0.03], hi: 0.34, lo: 0.4, tex: polyTex(seed + 22), rim: 0.35, line: 1.1 });
          soft(q, -0.03, -0.12, 0.018, 0.12, "8,10,14", 0.5); // the spine groove
          soft(q, -0.12, -0.18, 0.07, 0.05, "40,9,7", 0.5);
        } else for (const s of [-1, 1]) strokeP(q, (p) => { // two reflective bands gone grey
          p.moveTo(s * 0.13, -0.26);
          p.lineTo(s * 0.12, 0.1);
        }, "rgba(150,147,130,0.75)", 0.035);
      })));
      // torn open on the right: the cloth (or plate) is gone and grey flesh shows, bitten in the middle
      el(c, "tear", (q) => inT(q, () => clipTo(q, tp, () => {
        const hole = (p: G): void => blobPath(p, 0.13, -0.15, 0.088, 0.062, seed + 23, 0.38, 40);
        soft(q, 0.13, -0.15, 0.13, 0.095, "36,9,7", 0.75);
        part(q, hole, { base: tone(V.skin, -0.5), lit: "radial", box: [0.04, -0.22, 0.22, -0.08], hi: 0.15, lo: 0.45, tex: skinTex(seed + 24, 0), rim: 0, inner: 0.4, line: 1 });
        clipTo(q, hole, () => {
          soft(q, 0.135, -0.15, 0.092, 0.066, "78,16,13", 1);
          soft(q, 0.14, -0.148, 0.036, 0.026, "24,5,5", 0.95);
        });
      })));
      if (V.police) el(c, "pads", (q) => {
        for (const s of [-1, 1]) {
          const [px, py] = onT(s * 0.27, Z.sy - 0.01);
          q.save();
          q.translate(px, py);
          q.rotate(roll);
          part(q, (p) => blobPath(p, 0, 0, 0.1, 0.115, seed + 30 + s, 0.05, 36), { base: V.armour, lit: "radial", box: [-0.1, -0.12, 0.1, 0.12], hi: 0.42, lo: 0.4, tex: polyTex(seed + 31), rim: 0.35, line: 1.2 });
          q.restore();
        }
      });
    };
    const onHead = (q: G, fn: () => void): void => {
      q.translate(Z.head[0] + sw * 0.008, Z.head[1]);
      q.rotate(Z.head[2] - lag * 0.045); // the head trails the shoulders
      fn();
    };
    const helmet = (): void => {
      el(c, "helmet", (q) => onHead(q, () => {
        part(q, (p) => blobPath(p, 0, 0, 0.135, 0.15, seed + 40, 0.02, 48), { base: V.helmet, lit: "radial", box: [-0.14, -0.15, 0.14, 0.15], hi: 0.5, lo: 0.45, tex: polyTex(seed + 41), rim: 0.4, line: 1.4 });
        if (V.police) strokeP(q, (p) => {
          p.moveTo(0, -0.14);
          p.lineTo(0, 0.06);
        }, "rgba(205,212,220,0.65)", 0.03);
        else {
          soft(q, 0, -0.01, 0.024, 0.12, "40,28,8", 0.45); // a site helmet's ridges
          soft(q, -0.06, -0.01, 0.018, 0.1, "40,28,8", 0.4);
          soft(q, 0.06, -0.01, 0.018, 0.1, "40,28,8", 0.4);
          soft(q, -0.06, -0.06, 0.055, 0.06, "50,34,16", 0.5);
        }
      }));
      if (V.police) el(c, "visor", (q) => onHead(q, () => part(q, (p) => {
        p.moveTo(-0.125, 0.07);
        p.quadraticCurveTo(0, 0.24, 0.125, 0.07);
        p.quadraticCurveTo(0, 0.14, -0.125, 0.07);
        p.closePath();
      }, { base: "#8fa6b5", lit: "top", box: [-0.13, 0.05, 0.13, 0.2], hi: 0.55, lo: 0.25, line: 1 })));
    };
    const held = (): void =>
      el(c, "shield", (q) => {
        q.rotate(Z.srot);
        q.translate(0, Z.sh);
        q.scale(1, Z.sk);
        q.translate(0, -Z.sh);
        (V.police ? shieldPolice : shieldDoor)(q, Z.sh);
      });
    if (lying) flat();
    if (Z.legs > 0) legs();
    if (V.police) baton();
    armR();
    armL();
    torso();
    helmet();
    if (!lying) held();
  });
}
