import { artKit, clamp01, clothTex, layer, outline, ramp, TAU, type G, type Pt, type Sprite, type Zombie } from "../lib";
import { arm, clipped, ease, fold, grip, hair, leg, mix, note, skull, smooth, soaked, soft, span, tone, trunk, walkLegs, type Path } from "./looter-body";
const { mulberry, R, E, blobPath, fillP, strokeP, part, polyTex, skinTex, drawLimb, rivet, wound } = artKit;

interface Look { skin: string; cloth: string; stain: string; pants: string; shoe: string; cuff: number; seed: number; w: number; wb: number }
const L: readonly Look[] = [
  { skin: "#7f8878", cloth: "#5b4c40", stain: "60,18,12", pants: "#3f4247", shoe: "#8a8880", cuff: 1, seed: 2100, w: 0.265, wb: 0.18 },
  { skin: "#828a78", cloth: "#75616a", stain: "70,18,14", pants: "#44464f", shoe: "#6d5a50", cuff: 0, seed: 2200, w: 0.225, wb: 0.175 },
  { skin: "#8f8a76", cloth: "#9d9b8d", stain: "70,45,28", pants: "#4a4a4d", shoe: "#51382a", cuff: 1, seed: 2300, w: 0.26, wb: 0.215 },
];
const wob = (ph: number, o = 0): number => Math.sin((ph + o) * TAU);

/** Everything one frame needs. The body moves; the arms never leave the bag. */
interface Pose {
  fill: number; // 0 slack – 1 stuffed
  legs: { ph: number; stride: number } | null;
  dy: number; // the trunk forward / back
  lean: number; // twist (rad)
  by: number; // bag centre
  sway: number; // bag rotation (rad)
  headTilt: number;
  headY: number;
  open: number; // how wide the mouth of the bag gapes
  fly: (c: G) => void; // loose notes over everything
  burst: number; // death: 0–1
  tail: number; // B's ponytail swing
}
function poseOf(pose: string, k: number, look: number): Pose {
  const s = wob(k);
  if (pose === "sneak") return { fill: 0.25, legs: { ph: k, stride: 0.15 }, dy: 0, lean: s * 0.05, by: 0.23, sway: s * 0.05, headTilt: wob(k, 0.12) * 0.32, headY: 0.045, open: 0.35, burst: 0, tail: wob(k, -0.12), fly: (c) => trail(c, k, 1) };
  if (pose === "steal") {
    const l = Math.sin(clamp01(k / 0.75) * Math.PI);
    return { fill: mix(0.25, 1, span(k, 0.3, 1)), legs: { ph: 0.05, stride: 0.13 + l * 0.06 }, dy: l * 0.05, lean: 0, by: mix(0.23, 0.24, k) + l * 0.07, sway: Math.sin(k * 9) * 0.04 * (1 - k), headTilt: 0, headY: 0.05 + l * 0.035, open: 0.35 + l * 0.75, burst: 0, tail: l * 0.5, fly: (c) => suck(c, k, look) };
  }
  if (pose === "flee") return { fill: 1, legs: { ph: k, stride: 0.27 }, dy: -0.01 + 0.012 * wob(2 * k), lean: s * 0.09, by: 0.24, sway: -s * 0.085, headTilt: 0.22 * wob(k, 0.25), headY: 0.035, open: 0.6 + 0.12 * wob(2 * k), burst: 0, tail: wob(k, -0.15) * 1.5, fly: (c) => trail(c, k, 3) };
  const e = ease(k);
  return { fill: 1, legs: null, dy: -0.09 + e * 0.07, lean: Math.sin(clamp01(k * 1.4) * Math.PI) * 0.12 + e * 0.06, by: 0.24, sway: e * -0.12, headTilt: e * 0.75, headY: mix(0.035, 0.085, e), open: 0.6 + e * 0.6, burst: e, tail: 0.6 + e * 0.8, fly: () => {} };
}
/** Notes slipping out over the sides, left behind: they shrink as they fall and are gone before the loop repeats. */
function trail(c: G, k: number, n: number): void {
  for (let i = 0; i < n; i++) {
    const t = (k + i / n) % 1;
    const s = i % 2 ? -1 : 1;
    note(c, s * (0.36 + 0.13 * Math.sin(t * 2.6)), 0.3 - t * 0.95, s * (0.5 + t * 4 + i), Math.sin(t * 9 + i), Math.min(1, t * 9) * clamp01((1 - t) * 4), 1.06 - t * 0.2);
  }
}
/** Stolen notes rushing into the mouth of the bag. */
function suck(c: G, k: number, look: number): void {
  for (let i = 0; i < 7; i++) {
    const t = clamp01((k - i * 0.07) / 0.45);
    if (t <= 0 || t >= 1) continue;
    const a = Math.PI / 2 + (i - 3) * 0.2;
    const d = (1 - t * t) * 0.5 + (look === 2 ? 0.06 : 0); // into the suitcase from its front edge
    note(c, Math.cos(a) * d * 1.1, (look === 2 ? 0.4 : 0.33) + Math.sin(a) * d * (look === 2 ? 0.8 : 1), a + t * 3 + i, 1, Math.min(1, t * 6), mix(1.1, 0.8, t));
  }
}

// ───────────────────────────── the three bags (centred on 0,0; +y = away from the body) ─────────────────────────────

/** Half sizes of the bag, so the arms can close on it. */
const bagSize = (look: number, fill: number): Pt => (look === 0 ? [mix(0.37, 0.53, fill), mix(0.15, 0.27, fill)] : look === 1 ? [mix(0.28, 0.46, fill), mix(0.23, 0.39, fill)] : [mix(0.38, 0.41, fill), mix(0.27, 0.3, fill)]);
/** A pressed heap of notes filling the mouth of a bag. */
function heap(c: G, rx: number, ry: number, n: number, seed: number, over = 1): void {
  const r = mulberry(seed);
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, d = Math.sqrt(r()) * over;
    note(c, Math.cos(a) * rx * d, Math.sin(a) * ry * d, (r() - 0.5) * 2.4 + (r() < 0.3 ? 1.4 : 0), r() * 2 - 1);
  }
}
function sportsBag(c: G, fill: number, open: number, burst: number): void {
  const [w, d] = bagSize(0, fill);
  const canvas = "#4c5054";
  const r = mulberry(31);
  const lump = (x: number): number => 1 + (r() - 0.5) * 0.07 * fill + (Math.abs(x) < 0.3 ? 0.03 : 0);
  const p = smooth([[0, d * 1.02], [w * 0.4, d * lump(0.4)], [w * 0.78, d * 0.93], [w * 0.97, d * 0.6], [w * 1.02, 0], [w * 0.97, -d * 0.62], [w * 0.76, -d * 0.93], [w * 0.36, -d * lump(0.4)], [0, -d * 0.96], [-w * 0.38, -d * lump(0.4)], [-w * 0.78, -d * 0.92], [-w * 0.98, -d * 0.58], [-w * 1.01, 0.01], [-w * 0.96, d * 0.62], [-w * 0.76, d * 0.94], [-w * 0.4, d * lump(0.4)]]);
  // the shoulder strap, hanging loose off one end
  strokeP(c, (q) => { q.moveTo(-w * 0.95, -d * 0.2); q.bezierCurveTo(-w * 1.22, -d * 0.5, -w * 1.16, d * 1.0, -w * 0.86, d * 0.72); }, "#17181a", 0.034);
  strokeP(c, (q) => { q.moveTo(-w * 0.95, -d * 0.2); q.bezierCurveTo(-w * 1.22, -d * 0.5, -w * 1.16, d * 1.0, -w * 0.86, d * 0.72); }, "#5a5a56", 0.022);
  part(c, p, { base: canvas, lit: "radial", box: [-w, -d, w, d], hi: 0.3, lo: 0.55, tex: clothTex(32, "50,40,30"), rim: 0.3 });
  clipped(c, p, () => {
    for (const s of [-1, 1]) { // round end panels, piped
      part(c, (q) => { q.moveTo(s * w * 0.74, -d * 1.2); q.quadraticCurveTo(s * w * 0.83, 0, s * w * 0.74, d * 1.2); q.lineTo(s * w * 1.2, d * 1.2); q.lineTo(s * w * 1.2, -d * 1.2); q.closePath(); }, { base: "#5f4644", lit: "radial", box: [Math.min(s * w * 0.72, s * w * 1.1), -d, Math.max(s * w * 0.72, s * w * 1.1), d], hi: 0.25, lo: 0.5, tex: clothTex(33 + s, "30,20,16"), rim: 0, line: 1 });
      strokeP(c, (q) => { q.moveTo(s * w * 0.72, -d * 1.1); q.quadraticCurveTo(s * w * 0.81, 0, s * w * 0.72, d * 1.1); }, "#a9a698", 0.015);
      soft(c, s * w * 0.9, -d * 0.5, 0.06, 0.09, "0,0,0", 0.3);
      // canvas straining from the zip to the ends
      fold(c, s * w * 0.32, d * 0.1, s * w * 0.5, d * 0.35, s * w * 0.68, d * 0.72, 0.02, 0.2);
      fold(c, s * w * 0.34, -d * 0.1, s * w * 0.5, -d * 0.4, s * w * 0.66, -d * 0.75, 0.02, 0.2);
      // carry handles, sewn right round the bag
      strokeP(c, (q) => { q.moveTo(s * w * 0.5, -d * 1.1); q.quadraticCurveTo(s * w * 0.545, 0, s * w * 0.5, d * 1.1); }, "#1b1c1e", 0.046, "butt");
      strokeP(c, (q) => { q.moveTo(s * w * 0.5, -d * 1.1); q.quadraticCurveTo(s * w * 0.545, 0, s * w * 0.5, d * 1.1); }, "#77756c", 0.032, "butt");
    }
  });
  outline(c, p);
  // the burst zip: a gaping mouth of notes
  const m = mix(0.04, 0.115, clamp01(open)) + burst * 0.05;
  const mw = w * 0.62;
  const mouth = smooth([[-mw, 0.03], [-mw * 0.4, 0.03 + m * 0.9], [mw * 0.3, 0.03 + m], [mw, 0.025], [mw * 0.4, 0.03 - m * 0.85], [-mw * 0.35, 0.03 - m]]);
  part(c, mouth, { base: "#241f1c", lit: "top", box: [-mw, -m, mw, m], hi: 0, lo: 0.4, rim: 0, line: 1 });
  strokeP(c, mouth, "#8f8a78", 0.011);
  clipped(c, mouth, () => heap(c, mw * 0.85, m * 0.75, 12, 35));
  c.save(); c.translate(0.02, 0.04); heap(c, mw * 0.55, m * 1.05, Math.round(3 + 5 * fill), 38); c.restore();
}
function binBag(c: G, fill: number, open: number, burst: number): void {
  const [w, d] = bagSize(1, fill);
  const black = "#3c4147";
  const n = 22;
  const r = mulberry(51);
  const pts: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + 0.1;
    const k = 1 + (r() - 0.5) * mix(0.16, 0.1, fill) + (i % 2 ? 0.02 : -0.02);
    pts.push([Math.cos(a) * w * k, Math.sin(a) * d * k]);
  }
  const p = smooth(pts);
  const ky = -d * 0.42; // the neck of the bag, under the chin
  part(c, p, { base: black, lit: "radial", box: [-w, -d, w, d], hi: 0.34, lo: 0.6, tex: polyTex(52), rim: 0.45 });
  clipped(c, p, () => {
    // bundles of notes pushing square corners through the plastic
    for (const [x, y, a, s] of [[0.52, 0.12, 0.5, 1], [-0.5, 0.3, -0.3, 1.05], [0.08, 0.66, 0.15, 1], [-0.72, -0.28, 0.9, 0.9], [0.72, -0.35, -0.7, 0.9]] as const) {
      c.save(); c.translate(x * w, y * d); c.rotate(a);
      const bw = 0.09 * s, bh = 0.05 * s;
      soft(c, 0.012, -0.02, bw * 1.5, bh * 1.7, "0,0,0", 0.4 * fill + 0.1);
      part(c, (q) => R(q, -bw, -bh, 2 * bw, 2 * bh, 0.02), { base: tone(black, 0.09), lit: "top", box: [-bw, -bh, bw, bh], hi: 0.35 * fill, lo: 0.35, rim: 0.25 * fill, inner: 0.25, line: 0 });
      c.restore();
    }
    // the plastic gathers into the neck
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * TAU + r() * 0.2;
      const l = 0.55 + r() * 0.5;
      const x = Math.cos(a) * w * l, y = ky * (1 - l) + Math.sin(a) * d * l;
      fold(c, Math.cos(a) * 0.03, ky + Math.sin(a) * 0.03, x * 0.5 + (r() - 0.5) * 0.04, (ky + y) / 2, x, y, 0.024, 0.32);
      strokeP(c, (q) => { q.moveTo(Math.cos(a + 0.12) * 0.04, ky + Math.sin(a + 0.12) * 0.04); q.quadraticCurveTo(x * 0.5, (ky + y) / 2 + 0.014, x * 0.86, y * 0.86); }, "rgba(196,210,225,0.2)", 0.009);
    }
  });
  outline(c, p);
  // the split seam
  const m = mix(0.03, 0.09, clamp01(open)) + burst * 0.07;
  c.save(); c.translate(-w * 0.12, d * 0.28); c.rotate(-0.22);
  const tw = 0.2 + 0.05 * fill + burst * 0.06;
  const tear = smooth([[-tw, 0.01], [-tw * 0.5, m * 0.8], [-tw * 0.15, m * 0.6], [tw * 0.3, m], [tw, -0.01], [tw * 0.45, -m * 0.7], [tw * 0.1, -m * 0.5], [-tw * 0.4, -m]]);
  part(c, tear, { base: "#22201f", lit: "top", box: [-tw, -m, tw, m], hi: 0, lo: 0.3, rim: 0, line: 0.8 });
  strokeP(c, tear, "#7e868e", 0.009);
  clipped(c, tear, () => heap(c, tw * 0.9, m * 0.8, 10, 55));
  c.translate(0.01, 0.035); heap(c, tw * 0.62, m * 0.95, Math.round(3 + 5 * fill), 58);
  c.restore();
  // the twisted neck and its flared end
  part(c, smooth([[0, ky + 0.045], [0.05, ky + 0.03], [0.085, ky - 0.03], [0.05, ky - 0.075], [0, ky - 0.05], [-0.055, ky - 0.08], [-0.08, ky - 0.02], [-0.045, ky + 0.035]]), { base: tone(black, 0.1), lit: "radial", box: [-0.08, ky - 0.08, 0.08, ky + 0.04], hi: 0.5, lo: 0.5, rim: 0.5, line: 1 });
}
function suitcase(c: G, fill: number, open: number, burst: number): void {
  const [w, d] = bagSize(2, fill);
  const leather = "#80603f";
  const gap = mix(0.012, 0.045, fill) + burst * 0.05;
  const r = mulberry(71);
  // the lower shell, then the notes squeezed out all round, then the lid riding on them
  part(c, (q) => R(q, -w, -d, 2 * w, 2 * d, 0.045), { base: tone(leather, -0.3), lit: "top", box: [-w, -d, w, d], hi: 0.2, lo: 0.4, tex: skinTex(72, 0), rim: 0.3 });
  const N = Math.round(7 + 12 * fill);
  for (let i = 0; i < N; i++) {
    const t = ((i + r() * 1.5) / N) % 1;
    const e = Math.floor(t * 4), u = (t * 4) % 1;
    const out = 0.004 + r() * (0.02 + 0.06 * fill) + 0.01 * open;
    const [x, y, a] = e === 0 ? [mix(-w, w, u), d + out, Math.PI / 2] : e === 1 ? [w + out, mix(d, -d, u), 0] : e === 2 ? [mix(w, -w, u), -d - out * 0.4, Math.PI / 2] : [-w - out, mix(-d, d, u), 0];
    note(c, x * 0.93, y * 0.93, a + (r() - 0.5) * 1.5, r() * 2 - 1);
  }
  c.save();
  c.translate(gap * 0.5, gap * 0.7); c.rotate(0.02 + gap * 0.7);
  const lw = w - 0.012, ld = d - 0.016;
  const lid: Path = (q) => R(q, -lw, -ld, 2 * lw, 2 * ld, 0.05);
  part(c, lid, { base: leather, lit: "radial", box: [-lw, -ld, lw, ld], hi: 0.34, lo: 0.5, tex: skinTex(73, 0), rim: 0.4 });
  clipped(c, lid, () => {
    soft(c, -0.02, 0.02, lw * 0.75, ld * 0.8, "255,235,200", 0.14 * fill); // bulging
    soft(c, 0.12, -0.1, 0.12, 0.09, "30,18,10", 0.35); soft(c, -0.2, 0.13, 0.1, 0.08, "30,18,10", 0.3);
    strokeP(c, (q) => R(q, -lw + 0.022, -ld + 0.022, 2 * lw - 0.044, 2 * ld - 0.044, 0.035), "rgba(40,24,14,0.5)", 0.007);
    // travel labels, worn
    c.save(); c.translate(-lw * 0.02, ld * 0.42); c.rotate(0.25);
    part(c, (q) => E(q, 0, 0, 0.062, 0.043), { base: "#a79a7c", lit: "top", box: [-0.06, -0.04, 0.06, 0.04], hi: 0.15, lo: 0.25, rim: 0.1, line: 0.6 });
    strokeP(c, (q) => E(q, 0, 0, 0.044, 0.028), "rgba(96,50,42,0.7)", 0.009);
    c.restore();
    // two belts, one of them given up when it is full
    for (const s of [-1, 1]) {
      const x = s * lw * 0.52;
      if (s > 0 && fill > 0.7) {
        drawLimb(c, [x, -ld * 1.1, x + 0.01, -ld * 0.35, x + 0.05, -ld * 0.05], [0.05, 0.05, 0.042], "#4c3221", 74, { tex: null, knobs: false });
        drawLimb(c, [x, ld * 1.1, x - 0.01, ld * 0.72, x - 0.05, ld * 0.5], [0.05, 0.05, 0.042], "#4c3221", 75, { tex: null, knobs: false });
      } else {
        part(c, (q) => R(q, x - 0.025, -ld - 0.02, 0.05, 2 * ld + 0.04), { base: "#4c3221", lit: "top", box: [x - 0.025, -ld, x + 0.025, ld], hi: 0.25, lo: 0.3, rim: 0.25, line: 0.9 });
        strokeP(c, (q) => R(q, x - 0.032, ld * 0.45, 0.064, 0.05, 0.01), "#a39468", 0.012);
      }
    }
    // brass corners
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      part(c, (q) => { q.moveTo(sx * lw * 1.1, sy * ld * 1.1); q.lineTo(sx * (lw - 0.085), sy * ld * 1.1); q.quadraticCurveTo(sx * (lw - 0.07), sy * (ld - 0.07), sx * lw * 1.1, sy * (ld - 0.085)); q.closePath(); }, { base: "#8b7b52", lit: "top", box: [sx * lw - 0.08, sy * ld - 0.08, sx * lw + 0.08, sy * ld + 0.08], hi: 0.35, lo: 0.3, rim: 0.3, line: 0.9 });
      rivet(c, sx * (lw - 0.026), sy * (ld - 0.026), 0.009, "#b8a878");
    }
  });
  outline(c, lid);
  c.restore();
}

// ───────────────────────────── the three people ─────────────────────────────

function drawTrunk(c: G, look: number, seed: number): void {
  const V = L[look] as Look;
  const T = { w: V.w, f: 0.03, b: -0.27, wb: V.wb, seed };
  if (look === 0) trunk(c, T, V.cloth, skinTex(seed, 0), () => {
    // a leather jacket: yoke seam, waistband, and the shots that caught him as he ran
    strokeP(c, (q) => { q.moveTo(-0.27, -0.045); q.quadraticCurveTo(0, -0.085, 0.27, -0.045); }, "rgba(0,0,0,0.4)", 0.008);
    strokeP(c, (q) => { q.moveTo(-0.27, -0.055); q.quadraticCurveTo(0, -0.095, 0.27, -0.055); }, "rgba(255,235,210,0.14)", 0.006);
    part(c, (q) => R(q, -0.25, -0.3, 0.5, 0.062), { base: tone(V.cloth, -0.28), lit: "top", box: [-0.25, -0.3, 0.25, -0.24], hi: 0.15, lo: 0.3, rim: 0.2, line: 1 });
    for (const [x, y, s] of [[-0.085, -0.115, 1], [0.045, -0.17, 1.1], [0.11, -0.07, 0.85]] as const) {
      soaked(c, x, y - 0.012, 0.034 * s, seed + Math.round(x * 900), 0.8);
      fillP(c, (q) => E(q, x, y, 0.012 * s, 0.011 * s), "#170403");
    }
  });
  else if (look === 1) trunk(c, T, V.cloth, clothTex(seed, V.stain), () => {
    // the shop apron: straps crossed over the back, tied in a bow; bitten where the neck meets the shoulder
    for (const s of [-1, 1]) drawLimb(c, [s * 0.13, 0.05, s * 0.03, -0.09, -s * 0.12, -0.205], [0.036, 0.034, 0.034], "#a08f70", seed + 5 + s, { tex: clothTex(seed + 6, "80,40,25"), knobs: false, hi: 0.2 });
    drawLimb(c, [-0.23, -0.2, 0, -0.214, 0.23, -0.2], [0.036, 0.034, 0.036], "#a08f70", seed + 8, { tex: clothTex(seed + 9, "80,40,25"), knobs: false, hi: 0.2 });
    for (const s of [-1, 1]) part(c, smooth([[0, -0.212], [s * 0.05, -0.18], [s * 0.078, -0.205], [s * 0.05, -0.238]]), { base: "#ab9a7b", lit: "radial", box: [-0.08, -0.25, 0.08, -0.17], hi: 0.3, lo: 0.4, line: 0.9 });
    part(c, (q) => E(q, 0, -0.211, 0.016, 0.014), { base: "#8f7f62", lit: "radial", box: [-0.016, -0.23, 0.016, -0.2], line: 0.8 });
    soaked(c, -0.135, -0.005, 0.062, seed + 11, 0.85);
    wound(c, -0.13, 0.0, 0.03, seed + 12);
  });
  else trunk(c, T, "#4d4b50", clothTex(seed, V.stain), () => {
    // a waistcoat over a shirt: satin back, cinch and buckle; trampled, so shoe prints in dust
    for (const s of [-1, 1]) part(c, smooth([[s * 0.17, 0.08], [s * 0.2, 0.0], [s * 0.185, -0.08], [s * 0.225, -0.15], [s * 0.34, -0.1], [s * 0.3, 0.08]]), { base: V.cloth, lit: "radial", box: [s > 0 ? 0.17 : -0.3, -0.15, s > 0 ? 0.3 : -0.17, 0.08], hi: 0.3, lo: 0.5, tex: clothTex(seed + s, V.stain), rim: 0, line: 1.1 });
    drawLimb(c, [-0.2, -0.17, -0.02, -0.18], [0.03, 0.026], "#3d3b40", seed + 5, { tex: null, knobs: false }); drawLimb(c, [0.2, -0.17, 0.02, -0.18], [0.03, 0.026], "#3d3b40", seed + 6, { tex: null, knobs: false });
    strokeP(c, (q) => R(q, -0.02, -0.198, 0.04, 0.036, 0.004), "#8b8878", 0.009);
    for (const [x, y, a] of [[-0.085, -0.07, 0.35], [0.09, -0.1, 2.75]] as const) {
      c.save(); c.translate(x, y); c.rotate(a);
      fillP(c, (q) => blobPath(q, 0, 0.045, 0.036, 0.058, 5, 0.06, 28), "rgba(168,158,138,0.5)"); fillP(c, (q) => blobPath(q, 0, -0.05, 0.028, 0.028, 6, 0.06, 20), "rgba(168,158,138,0.5)");
      for (const yy of [0.02, 0.045, 0.07]) fold(c, -0.036, yy, 0, yy + 0.008, 0.036, yy, 0.012, 0.45);
      c.restore();
    }
  });
}
function drawHead(c: G, look: number, y: number, tilt: number, tail: number): void {
  const V = L[look] as Look;
  const seed = V.seed + 80;
  if (look === 0) {
    // a knitted ski mask: ribs from the crown, a rolled hem, the nose and mouth hole pushed forward
    skull(c, 0, y, 0.106, V.skin, seed, tilt, (c, s) => {
      const wool = "#44464b";
      const p: Path = (q) => blobPath(q, 0, -s * 0.05, s * 0.95, s * 1.0, seed + 1, 0.03, 48);
      part(c, p, { base: wool, lit: "radial", box: [-s, -s, s, s], hi: 0.34, lo: 0.55, tex: clothTex(seed, "60,20,14"), rim: 0.3, line: 1.2 });
      clipped(c, p, () => {
        for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU + 0.15; fold(c, Math.cos(a) * s * 0.18, Math.sin(a) * s * 0.18, Math.cos(a + 0.05) * s * 0.6, Math.sin(a + 0.05) * s * 0.6, Math.cos(a) * s, Math.sin(a) * s, 0.012, 0.24); }
        soft(c, 0, s * 0.78, s * 0.5, s * 0.16, "150,140,120", 0.5); // the eye slit
        strokeP(c, (q) => q.arc(0, -s * 0.05, s * 0.86, Math.PI * 1.1, Math.PI * 1.9), tone(wool, 0.16), 0.016);
      });
    }, false);
  } else if (look === 1) {
    skull(c, 0, y, 0.1, V.skin, seed, tilt, (c, s) => {
      const col = "#59392b";
      hair(c, (q) => blobPath(q, 0, -s * 0.16, s * 0.9, s * 0.88, seed + 1, 0.05, 40), s, col, seed + 2, (x, yy) => { const l = Math.hypot(x, yy + 1) || 1; return [-x / l, -(yy + 1) / l]; }, 80);
      fold(c, 0, s * 0.68, s * 0.03, s * 0.2, 0, -s * 0.4, 0.01, 0.35);
      // the ponytail whips behind the body's twist
      drawLimb(c, [0, -s * 0.9, tail * 0.035, -s * 1.6, tail * 0.09, -s * 2.5, tail * 0.12, -s * 3.0], [0.05, 0.075, 0.055, 0.014], col, seed + 3, { tex: null, knobs: false, hi: 0.3 });
      for (const o of [-0.012, 0.012]) fold(c, o, -s, tail * 0.035 + o, -s * 1.7, tail * 0.1 + o * 0.3, -s * 2.7, 0.009, 0.35);
      part(c, (q) => E(q, 0, -s * 0.98, 0.03, 0.017), { base: "#a08f70", lit: "top", box: [-0.03, -s * 1.1, 0.03, -s * 0.9], line: 0.9 });
    });
  } else {
    skull(c, 0, y, 0.104, V.skin, seed, tilt, (c, s) => {
      // bald on top, a grey horseshoe round the back, three strands still combed over
      const grey = "#77756f";
      hair(c, (q) => { blobPath(q, 0, -s * 0.06, s * 0.93, s * 0.98, seed + 1, 0.05, 40); q.moveTo(s * 0.6, s * 0.3); for (let i = 0; i <= 24; i++) { const a = -(i / 24) * TAU; q.lineTo(Math.cos(a) * s * 0.62, s * 0.3 + Math.sin(a) * s * 0.86); } q.closePath(); q.rect(-s * 1.2, s * 0.3, s * 2.4, 0); }, s, grey, seed + 2, (x, yy) => { const l = Math.hypot(x, yy) || 1; return [x / l, yy / l]; }, 90);
      for (const o of [0, 0.14, -0.15]) strokeP(c, (q) => { q.moveTo(-s * 0.66, s * (o - 0.05)); q.quadraticCurveTo(0, s * (o + 0.22), s * 0.6, s * (o + 0.02)); }, "rgba(88,86,80,0.75)", 0.007);
      soft(c, -s * 0.2, s * 0.12, s * 0.3, s * 0.24, "255,250,235", 0.22);
    });
  }
}

export const zombie: Zombie = {
  id: "looter", name: "Looter",
  idea: "Died with the bag in his arms and never let go.",
  sees: "A stuffed bag, wider than its owner, held in front with both arms. Pale notes fall behind it. No reaching hands: the only zombie that isn't grabbing for you.",
  does: "20 HP, never attacks. It comes for the money of your kills, steals up to $60, then runs. After 12 s it is gone with the cash. Kill it first and you get the money back, plus $30.",
  radiusM: 0.35, extentM: 0.92,
  looks: [
    { code: "LO-A", name: "The robber", note: "Ski mask, leather jacket, a sports bag with a burst zip. Shot in the back as he ran: three holes, and he still has the bag. Widest silhouette." },
    { code: "LO-B", name: "The shop girl", note: "Emptied the till into a bin bag. Apron straps crossed on her back, long ponytail, bitten at the neck. A big round shiny bag; the notes come out of a split." },
    { code: "LO-C", name: "The banker", note: "Bald, waistcoat, shirt sleeves, an old leather suitcase. Trampled by the crowd (shoe prints on his back) because he would not drop it. The square one; the lid rides up on the notes." },
  ],
  poses: [
    { id: "flee", label: "Run away", when: "After the theft, up to 12 s: full bag swinging, notes falling behind", frames: 10, loop: true },
    { id: "sneak", label: "Sneak", when: "Before the theft: slow, bag half empty, head turning, looking for money", frames: 10, loop: true },
    { id: "steal", label: "Steal", when: "At a fresh kill: pushes the open bag at the money, the bag swells", frames: 6 },
    { id: "death", label: "Death", when: "Falls on the bag; it bursts under him, his arms stay round it", frames: 5 },
  ],
  elements: {
    blood: "Only in the death: soaks out from under the body, so it lies on the ground, under everything.",
    legs: "Wide, short steps under a heavy load. Under the bag and the trunk.",
    bag: "The idea itself, bigger than its owner. Held against the chest, so it covers the feet and lies under the arms. It is slack before the theft and stuffed after it.",
    arms: "Locked round the bag in every pose, even dead. They lie on the bag and go under the shoulders.",
    hands: "Fingers dug into the bag at the opening: they hold it shut and fail. On top of the bag.",
    trunk: "Bent over the load. Its back tells how each one died without letting go (shot, bitten, trampled).",
    head: "Chin on the bag, the highest part of the body, so on top.",
    notes: "Loose notes in the air: above everything. Pale paper, not bright green. They show which way it ran.",
  },
  actions: [
    {
      id: "steal", name: "Steals the money of a kill", seconds: 3.6, view: [3.0, 1.7],
      goal: "\"Hey, that was MY money\": you see it go from your kill into its bag, and the bag is now fat.",
      keys: [[0.3, "sneaks in, bag slack"], [1.2, "your kill drops: it goes for it"], [1.75, "the notes fly into the bag"], [2.2, "bag full: up to $60 gone"], [3.2, "turns and runs"]],
      parts: [["Legs", "short steps, plant for the grab, then long strides away"], ["Bag", "opens at the money, swells once, stays fat"], ["Head", "searches left and right, then locks on the cash"], ["Notes", "fly from the kill into the bag in 0.6 s, then start to fall behind"], ["Game", "a pale −$60 over the thief when it has it"]],
      stage: stealStage, under: stealUnder, over: stealOver,
    },
    {
      id: "flee", name: "Runs away with it (12 s)", seconds: 12.6, view: [3.0, 1.7],
      goal: "\"Get it before it's gone\": it is quick, it leaves a trail, and time runs out. The picture follows it.",
      keys: [[0.4, "running, notes behind it"], [4.03, "you chase and shoot"], [9.03, "3 s left, it nears the dark"], [11.7, "almost out"], [12.3, "gone, money lost"]],
      parts: [["Legs", "fast strides, 3.4 m/s in this sketch"], ["Bag", "swings against the stride and drags the body with it"], ["Head", "keeps looking back over the shoulders"], ["Notes", "a trail on the ground that you can follow"], ["Game", "a pale ring round it empties over the 12 s: no red, it doesn't hurt you"]],
      stage: fleeStage, under: fleeUnder, over: fleeOver,
    },
    {
      id: "kill", name: "Killed in time", seconds: 3, view: [3.0, 1.7],
      goal: "\"Jackpot\": the bag bursts and more comes out than went in.",
      keys: [[0.4, "20 HP: a short burst does it"], [0.9, "trips over the bag"], [1.25, "the bag bursts"], [2.4, "$60 back, +$30"]],
      parts: [["Legs", "cut out from under it, then lie still"], ["Bag", "takes the fall, splits on the hit"], ["Arms", "never open"], ["Notes", "burst out in 0.2 s, then slide to the shooter"], ["Game", "+$90 once, over the bag"]],
      stage: killStage, under: killUnder, over: killOver,
    },
  ],
  notes: [
    "The game has no fleeing zombie yet: \"goes for the kill's money, then runs from the players, then disappears\" is new behaviour.",
    "Escaping needs a place to vanish (the dark edge or an alley). The sketch fades it out in the dark.",
    "Today a kill's money goes straight to the wallet. The flying notes show where it went; the amount shown is a sketch.",
    "White means pick-ups: the notes are paper-coloured, a bit darker than pick-up white. A dropped note could still look like something to collect.",
    "The bag has two sizes in play (slack, full). The sizes between are only in the 6 steal pictures.",
  ],
  draw(c, look, pose, k) {
    const V = L[look] as Look;
    const S = V.seed;
    const P = poseOf(pose, k, look);
    const [bw, bd] = bagSize(look, P.fill);
    // the bag's near edge stays against the chest: it can only grow away from the body
    const by = P.by - 0.235 + bd;
    const legCol = { pants: V.pants, shoe: V.shoe, stain: V.stain, seed: S + 40 };
    if (P.burst > 0) layer(c, "blood", (c) => { const e = span(k, 0.45, 1); if (e > 0) { fillP(c, (q) => blobPath(q, -0.1, 0.0, 0.42 * e, 0.34 * e, S + 1, 0.3, 48), "rgba(38,9,8,0.85)"); fillP(c, (q) => blobPath(q, -0.12, 0.02, 0.3 * e, 0.23 * e, S + 2, 0.3, 40), "rgba(25,5,5,0.85)"); } });
    layer(c, "legs", (c) => {
      if (P.legs) { walkLegs(c, P.legs.ph, P.legs.stride, -0.19 + P.dy, legCol, 0.105); return; }
      const e = span(k, 0, 0.9); // folding, then stretched out behind
      leg(c, [-0.09, -0.25], [mix(-0.12, -0.17, e), mix(-0.22, -0.46, e)], [mix(-0.1, -0.14, e), mix(-0.4, -0.7, e)], mix(Math.PI / 2, Math.PI * 1.35, e), legCol, 1);
      leg(c, [0.09, -0.25], [mix(0.12, 0.26, e), mix(-0.12, -0.37, e)], [mix(0.1, 0.17, e), mix(-0.15, -0.6, e)], mix(Math.PI / 2, Math.PI * 1.62, e), { ...legCol, seed: S + 47 }, 1);
    });
    layer(c, "bag", (c) => {
      if (P.burst > 0) { // notes thrown out from under it, flat on the ground
        const r = mulberry(S + 5);
        for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU + r() * 0.3; const e = ease(clamp01((P.burst - 0.25) / 0.6)); const d = mix(0.5, 0.8 + r() * 0.5, e); const x = Math.cos(a) * bw * d * 1.1, y = by + Math.sin(a) * bd * d * 1.35; if (e > 0 && y < 0.79) note(c, x, y, r() * 6, r() - 0.5); }
      }
      c.save();
      c.translate(0, by); c.rotate(P.sway); c.scale(1 + P.burst * 0.06, 1 - P.burst * 0.08);
      [sportsBag, binBag, suitcase][look]!(c, P.fill, P.open, P.burst);
      soft(c, 0, -bd - 0.02, 0.24, 0.13, "0,0,0", 0.5); // the body's shade on it
      c.restore();
    });
    // the arms: from the shoulders, round the bag, back to its middle
    const cs = Math.cos(P.sway), sn = Math.sin(P.sway);
    const onBag = (x: number, y: number): Pt => [x * cs - y * sn, by + x * sn + y * cs];
    const ex = look === 0 ? Math.min(0.39, bw * 0.8) : look === 1 ? Math.min(0.39, bw * 0.95) : 0.37;
    const pts = [-1, 1].map((s) => {
      const Sh: Pt = [s * (V.w - 0.055) * Math.cos(P.lean), -0.035 + P.dy + s * (V.w - 0.055) * Math.sin(P.lean)];
      const El = onBag(s * ex, Math.min(-0.03, 0.15 - bd));
      const W = look === 1 ? onBag(s * 0.24, 0.12 + s * 0.02) : look === 2 ? onBag(s * 0.2, 0.05 + s * 0.02) : onBag(s * 0.245, 0.055 + s * 0.012);
      return { s, Sh, El, W };
    });
    layer(c, "arms", (c) => {
      for (const { Sh, El, W } of pts) { // the dent they press into the bag
        strokeP(c, (q) => { q.moveTo(Sh[0], Sh[1]); q.lineTo(El[0] + 0.01, El[1] - 0.02); q.lineTo(W[0] + 0.012, W[1] - 0.02); }, "rgba(0,0,0,0.16)", 0.16);
        strokeP(c, (q) => { q.moveTo(Sh[0], Sh[1]); q.lineTo(El[0] + 0.01, El[1] - 0.015); q.lineTo(W[0] + 0.01, W[1] - 0.015); }, "rgba(0,0,0,0.22)", 0.125);
      }
      for (const { s, Sh, El, W } of pts) arm(c, Sh, El, W, { skin: V.skin, cloth: V.cloth, stain: V.stain, seed: S + 20 + s * 3, cuff: look === 2 ? 0.55 : V.cuff, roll: look === 2, w: look === 1 ? 0.84 : 1, ...(look === 0 ? { tex: skinTex(S + 21 + s, 0) } : {}) });
    });
    layer(c, "hands", (c) => {
      for (const { s, El, W } of pts) {
        const a = Math.atan2(W[1] - El[1], W[0] - El[0]);
        grip(c, W, a + s * 0.25, -s, look === 0 ? "#6a5f53" : V.skin, S + 30 + s, look === 1 ? 0.9 : 1.05, 0.55 + P.open * 0.25);
      }
    });
    layer(c, "trunk", (c) => { c.save(); c.translate(0, P.dy); c.rotate(P.lean); drawTrunk(c, look, S + 10); c.restore(); });
    layer(c, "head", (c) => {
      const hx = -Math.sin(P.lean) * 0.04 + (P.burst ? P.burst * 0.02 : 0), hy = P.headY + P.dy + 0.03;
      soft(c, hx + 0.012, hy - 0.035, 0.125, 0.12, "0,0,0", 0.42);
      c.save(); c.translate(hx, 0); drawHead(c, look, hy, P.headTilt, P.tail); c.restore();
    });
    layer(c, "notes", (c) => P.fly(c));
  },
};

// ───────────────────────────── the actions (stage metres: +x right, +y down) ─────────────────────────────

function label(g: G, s: string, x: number, y: number, a: number, col = "#e9e6d8", size = 0.3): void {
  if (a <= 0) return;
  g.save(); g.globalAlpha = a; g.translate(x, y); g.scale(0.01, 0.01);
  g.font = `800 ${size * 100}px "Arial Narrow", sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
  g.lineWidth = 5; g.strokeStyle = "rgba(0,0,0,0.75)"; g.strokeText(s, 0, 0); g.fillStyle = col; g.fillText(s, 0, 0);
  g.restore();
}
function tracer(g: G, x0: number, y0: number, x1: number, y1: number, a: number): void {
  if (a <= 0) return;
  g.save(); g.globalAlpha = a; g.strokeStyle = "#ffe9b8"; g.lineWidth = 0.025; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  g.fillStyle = "#fff2cf"; g.beginPath(); g.arc(x0, y0, 0.08, 0, TAU); g.fill(); g.restore();
}
/** Shots at a steady rate: brightness 0–1 of the current one. */
const shot = (t: number, from: number, to: number, every: number): number => (t < from || t > to ? 0 : clamp01(1 - ((t - from) % every) / 0.07));
const flat = (g: G, x: number, y: number, rot: number, a: number): void => { if (a <= 0) return; g.save(); g.globalAlpha = a; g.translate(x, y); g.rotate(rot); g.fillStyle = "#b9b9a6"; g.fillRect(-0.075, -0.033, 0.15, 0.066); g.fillStyle = "#7d8471"; g.beginPath(); g.ellipse(0, 0, 0.02, 0.02, 0, 0, TAU); g.fill(); g.restore(); };

const KILL: Pt = [0.75, 0.15];
function stealStage(t: number): Sprite[] {
  const fall = ramp(t, 0.75, 1.1);
  const out: Sprite[] = [
    { frame: "ref:survivor", x: 2.35, y: -0.95, rot: Math.atan2(KILL[1] + 0.95, KILL[0] - 2.35) },
    { frame: "ref:walker", x: KILL[0] + 0.05 * fall, y: KILL[1], rot: -0.5, k: t * 0.9 * (1 - fall), a: 1 - 0.3 * fall, scale: 1 - 0.06 * fall },
  ];
  const go = Math.min(t, 1.35);
  const at: Pt = [-2.4 + (2.4 - 0.12) * ramp(go, -0.4, 1.35), 0.15];
  if (t < 1.35) out.push({ frame: "sneak", x: at[0], y: at[1], rot: 0, k: t * 1.3 });
  else if (t < 2.35) out.push({ frame: "steal", x: at[0], y: at[1], rot: 0, k: (t - 1.35) / 0.85 });
  else {
    const u = t - 2.35;
    const turn = ramp(u, 0, 0.35);
    const rot = Math.PI * 0.86 * turn;
    const d = Math.max(0, u - 0.15) * 2.4;
    out.push({ frame: "flee", x: at[0] + Math.cos(Math.PI * 0.86) * d, y: at[1] + Math.sin(Math.PI * 0.86) * d, rot, k: u * 1.9 });
  }
  return out;
}
function stealUnder(g: G, t: number): void {
  const a = ramp(t, 0.85, 1.2);
  if (a > 0) { g.save(); g.globalAlpha = 0.7 * a; g.fillStyle = "#1a0807"; g.beginPath(); blobPath(g, KILL[0], KILL[1], 0.36 * a, 0.27 * a, 9, 0.3); g.fill(); g.restore(); }
  for (let i = 0; i < 6; i++) flat(g, KILL[0] - 0.12 + Math.cos(i * 2.1) * 0.27, KILL[1] + Math.sin(i * 2.1) * 0.24, i * 1.3, ramp(t, 0.9, 1.05) * (1 - ramp(t, 1.4 + i * 0.06, 1.5 + i * 0.06)));
}
function stealOver(g: G, t: number): void {
  tracer(g, 1.95, -0.62, KILL[0], KILL[1], shot(t, 0.3, 0.8, 0.14));
  for (let i = 0; i < 6; i++) { const u = clamp01((t - 1.42 - i * 0.06) / 0.4); if (u > 0 && u < 1) flat(g, mix(KILL[0] - 0.12 + Math.cos(i * 2.1) * 0.27, 0.3, u), mix(KILL[1] + Math.sin(i * 2.1) * 0.24, 0.15, u) - Math.sin(u * Math.PI) * 0.18, i * 1.3 + u * 5, 1); }
  label(g, "−$60", -0.1, -0.7 - 0.25 * ramp(t, 2.1, 3), ramp(t, 2.05, 2.2) * (1 - ramp(t, 2.9, 3.3)));
}

const RUN = 3.4;
/** The picture follows the thief: its own place on the stage, and how far the street has slid by. */
const fleeX = (t: number): number => -0.4 + 0.25 * Math.sin(t * 0.9) + (t > 11.4 ? (t - 11.4) * 1.3 : 0);
const fleeY = (t: number): number => 0.35 * Math.sin(t * 1.1);
const slid = (t: number): number => Math.min(t, 11.4) * RUN;
function fleeStage(t: number): Sprite[] {
  const rot = Math.atan2(0.385 * Math.cos(t * 1.1), RUN);
  const back = 1.55 + 0.35 * Math.sin(t * 0.7) + ramp(t, 9, 12) * 0.5;
  const sx = fleeX(Math.min(t, 11.4)) - back, sy = fleeY(t - 0.5) + 0.35;
  return [
    { frame: "ref:survivor", x: sx, y: sy, rot: Math.atan2(fleeY(t) - sy, fleeX(t) - sx) },
    { frame: "flee", x: fleeX(t), y: fleeY(t), rot, k: t * 2, a: 1 - ramp(t, 11.75, 12.15) },
  ];
}
function fleeUnder(g: G, t: number): void {
  // the street sliding by: kerb line, dashes, and the notes it dropped
  const d = slid(t);
  g.save();
  g.fillStyle = "rgba(150,150,140,0.22)";
  for (let i = -4; i < 5; i++) { const x = (((i * 1.6 - d) % 11.2) + 16.8) % 11.2 - 5.6; g.fillRect(x, 1.28, 0.9, 0.08); }
  for (let i = -3; i < 4; i++) { const x = (((i * 2.7 - d) % 16.2) + 24.3) % 16.2 - 8.1; g.fillStyle = "rgba(0,0,0,0.25)"; g.beginPath(); g.ellipse(x, -0.9 + (i % 2) * 0.35, 0.45, 0.16, 0.2, 0, TAU); g.fill(); }
  g.restore();
  for (let n = Math.floor(t / 0.45); n >= 0 && n > t / 0.45 - 6; n--) { const t0 = n * 0.45; const x = fleeX(t0) - 0.55 - (d - slid(t0)); flat(g, x, fleeY(t0) + (n % 2 ? 0.34 : -0.3), n * 1.7, 0.85); }
  const w = ramp(t, 10.4, 11.6); // the dark it is running for
  if (w > 0) { const x = 3.2 - 1.9 * w; const q = g.createLinearGradient(x - 0.7, 0, x + 0.5, 0); q.addColorStop(0, "rgba(0,0,0,0)"); q.addColorStop(1, "rgba(3,4,6,0.94)"); g.fillStyle = q; g.fillRect(x - 0.7, -2, 6, 4); }
}
function fleeOver(g: G, t: number): void {
  const x = fleeX(t), y = fleeY(t);
  const left = clamp01(1 - t / 12);
  if (t < 12) {
    g.save(); g.lineWidth = 0.05; g.strokeStyle = "rgba(0,0,0,0.45)"; g.beginPath(); g.arc(x, y, 0.82, 0, TAU); g.stroke();
    g.strokeStyle = "#d9d6c6"; g.globalAlpha = t > 9 ? 0.65 + 0.35 * Math.cos(t * TAU * 2) : 0.8; g.beginPath(); g.arc(x, y, 0.82, -Math.PI / 2, -Math.PI / 2 + TAU * left); g.stroke(); g.restore();
  }
  const [s] = fleeStage(t) as [Sprite];
  const a = Math.max(shot(t, 3.7, 4.5, 0.16), shot(t, 8.7, 9.4, 0.16));
  const r = s.rot ?? 0;
  tracer(g, s.x + Math.cos(r) * 0.75, s.y + Math.sin(r) * 0.75, x + 1.6, y + 1.15 + 0.1 * Math.sin(t * 40), a); // misses, just beside the bag
  label(g, "$60 LOST", 1.0, -0.6, ramp(t, 12, 12.2), "#b9b6aa", 0.32);
}

function killStage(t: number): Sprite[] {
  const hit = 0.7;
  const x = -1.1 + Math.min(t, hit) * 2.3 + 0.35 * ramp(t, hit, hit + 0.4);
  return [
    { frame: "ref:survivor", x: -2.4, y: -0.8, rot: Math.atan2(1.0, x + 2.4) },
    t < hit ? { frame: "flee", x, y: 0.2, rot: 0, k: t * 1.9 } : { frame: "death", x, y: 0.2, rot: 0, k: (t - hit) / 0.55 },
  ];
}
const burstNote = (i: number, t: number): readonly [number, number, number, number] => {
  const a = i * 2.4, u = ramp(t, 1.05, 1.35), go = ramp(t, 1.75 + (i % 5) * 0.07, 2.25 + (i % 5) * 0.07);
  const x = 1.1 + Math.cos(a) * (0.3 + 0.55 * u * (0.6 + (i % 3) * 0.25)), y = 0.2 + Math.sin(a) * (0.2 + 0.6 * u * (0.6 + (i % 3) * 0.25));
  return [mix(x, -2.4, go), mix(y, -0.8, go), a * 2 + go * 6, u * (1 - ramp(go, 0.85, 1))];
};
function killUnder(g: G, t: number): void { if (t < 1.75) for (let i = 0; i < 16; i++) flat(g, ...burstNote(i, t)); }
function killOver(g: G, t: number): void {
  const x = -1.1 + Math.min(t, 0.7) * 2.3;
  const r = Math.atan2(1.0, x + 2.4);
  tracer(g, -2.4 + Math.cos(r) * 0.75, -0.8 + Math.sin(r) * 0.75, x - 0.15, 0.15, shot(t, 0.25, 0.72, 0.15));
  if (t >= 1.75) for (let i = 0; i < 16; i++) flat(g, ...burstNote(i, t));
  label(g, "+$90", 0.95, -0.7 - 0.2 * ramp(t, 1.2, 2.4), ramp(t, 1.15, 1.3) * (1 - ramp(t, 2.6, 2.95)), "#f4f1e4", 0.4);
}
