/**
 * The Chained, version 2: the leash (DG).
 * Driving idea: a dead man (or woman) still walking the dog.
 *
 * Everything follows from it. The leash hand locked shut when the owner died, so it never opens, in any pose. The dog still pulls, so that
 * arm is dragged out toward it, and the collar has worn a bare ring in its fur. Nobody fed the dog: ribs, spine and hip bones show. Each
 * owner is dressed for that last walk, and dog, clothes and leash belong to the same person. One kind of damage: one bite each, on the
 * side away from the other.
 */
import { artKit, clothTex, layer, ramp, type G, type Pt, type Zombie } from "../lib";
import { collarPt, deadCollarPt, deadDog, dogBody, dogRig, mixDog, type Breed, type DogRig } from "./dog-body";
import { berserk, both, sweep, type Pair } from "./rope-acts";
import { arm, box, cordPoints, deadRig, drawCord, fold, hair, headAt, hx, legs, mix, mixRig, neck, pool, rageRig, runRig, skull, smooth, soft, sore, stain, tailOf, torso, walkRig, type CordPt, type CordStyle, type Person, type Profile, type Rig } from "./rope-kit";
const { mulberry, E, blobPath, fillP, strokeP, part, polyTex, drawLimb } = artKit;

const LEASH: readonly CordStyle[] = [
  { kind: "strap", w: 0.032, col: "#86643f" },
  { kind: "tape", w: 0.024, col: "#a3a6a4" },
  { kind: "chain", w: 0.058, col: "#a0a5a8" },
];
/** The 4 m leash between two bodies, in metres. `slack`: 0 = taut in the air, 1 = all of it lying on the street. */
export function drawLine(g: G, x0: number, y0: number, x1: number, y1: number, slack: number, look: number, trail?: Pt): void {
  drawCord(g, cordPoints(x0, y0, x1, y1, slack, 0.9, 0.55, trail), LEASH[look]!);
}
const prof = (w: number, waist: number, hip: number): Profile => [[-0.42, 0.05], [-0.36, w * 0.45], [-0.24, w * 0.8], [0.0, w], [0.28, w * 0.97], [0.55, w * 0.86], [0.8, waist], [1.02, hip], [1.25, hip * 0.86], [1.4, hip * 0.4]];

// ── DG-A: the old man in his raincoat ──
const oldMan: Person = {
  w: 0.25, arm: 0.95, skin: "#8d9484", cloth: "#7d7260", stainRgb: "50,24,16", seed: 2100, prof: prof(0.25, 0.178, 0.205),
  sleeve: { col: "#7d7260", to: 0.92, w: 1.06 }, leg: { col: "#3c3935", w: 0.095 }, shoe: "#33271f",
  tail: { len: 0.22, w: 0.25, col: "#756a59", detail(c, t) { strokeP(c, (q) => { const a = t(-0.01, 0.12), b = t(0.015, 1.1); q.moveTo(a[0], a[1]); q.lineTo(b[0], b[1]); }, "rgba(0,0,0,0.5)", 0.014); } },
  back(c, M) {
    // trench coat: the storm flap over the shoulders, the belt with its buckle strap at the back
    const f = [M(-0.27, -0.3), M(0, -0.1), M(0.27, -0.3), M(0.25, 0.22), M(0.12, 0.4), M(0, 0.44), M(-0.12, 0.4), M(-0.25, 0.22)];
    part(c, smooth(f), { base: "#847966", lit: "radial", box: box(f), hi: 0.26, lo: 0.42, tex: clothTex(2140, "50,24,16"), rim: 0.28 });
    const l = [M(-0.19, 0.74), M(0, 0.84), M(0.19, 0.74)];
    drawLimb(c, l.flat(), [0.044, 0.046, 0.044], "#645947", 2141, { knobs: false, tex: clothTex(2141) });
    const b = M(0.05, 0.81); strokeP(c, (q) => q.rect(b[0] - 0.018, b[1] - 0.022, 0.036, 0.042), "#2c2822", 0.012);
    fold(c, M(-0.12, 0.72), M(-0.13, 0.6), M(-0.19, 0.45)); fold(c, M(0.1, 0.72), M(0.12, 0.6), M(0.16, 0.45)); fold(c, M(0, 0.72), M(0.01, 0.6), M(-0.01, 0.48));
    const w = M(0.17, 0.0); stain(c, w[0], w[1], 0.065, 2133); sore(c, w[0], w[1], 0.026, 2134);
    drawLimb(c, [...M(-0.12, -0.3), ...M(0, -0.14), ...M(0.12, -0.3)], [0.045, 0.06, 0.045], "#6d6250", 2142, { knobs: false, tex: clothTex(2142) }); // collar turned up
  },
  head(c, h) {
    skull(c, h, "#939a89");
    // his felt hat: the brim is the widest thing on him; it slides back when he looks up
    const s = h.s, y = -s * (0.06 + 0.95 * h.up);
    part(c, (q) => blobPath(q, 0, y, s * 1.5, s * (1.58 - h.up * 0.35), 2150, 0.035, 48), { base: "#4b4338", lit: "radial", box: [-s * 1.5, y - s * 1.55, s * 1.5, y + s * 1.55], hi: 0.34, lo: 0.5, rim: 0.36, tex: polyTex(2150), line: 1.3 });
    part(c, (q) => E(q, 0, y - s * 0.05, s * 0.93, s * 1.02), { base: "#2a2521", lit: "radial", box: [-s, y - s, s, y + s], hi: 0.1, lo: 0.4, rim: 0, line: 0.8 }); // the ribbon
    part(c, (q) => blobPath(q, 0, y - s * 0.03, s * 0.8, s * 0.9, 2151, 0.04, 36), { base: "#544b3f", lit: "radial", box: [-s, y - s, s, y + s], hi: 0.4, lo: 0.5, rim: 0.3, tex: polyTex(2151), line: 1 });
    strokeP(c, (q) => { q.moveTo(0, y - s * 0.62); q.quadraticCurveTo(s * 0.05, y, 0, y + s * 0.58); }, "rgba(0,0,0,0.32)", s * 0.3);
    strokeP(c, (q) => { q.moveTo(0, y - s * 0.5); q.lineTo(0, y + s * 0.46); }, "rgba(0,0,0,0.35)", s * 0.12); // the pinch in the crown
    soft(c, -s * 0.9, y - s * 0.7, s * 0.5, "38,28,18", 0.4);
  },
};
// ── DG-B: the runner ──
const runner: Person = {
  w: 0.22, arm: 0.88, skin: "#9da08f", cloth: "#6d4b58", stainRgb: "40,14,14", seed: 2200, prof: prof(0.22, 0.142, 0.17),
  sleeve: { col: "#6d4b58", to: 0.93, w: 0.88 }, leg: { col: "#2c2e33", w: 0.082 }, shoe: "#a8a396",
  back(c, M) {
    // running jacket: dark side panels, a pale reflective V, a little pocket with its zip
    for (const s of [-1, 1]) { const p = [M(s * 0.24, 0.1), M(s * 0.15, 0.3), M(s * 0.115, 0.7), M(s * 0.13, 1.4), M(s * 0.26, 1.4)]; fillP(c, smooth(p), "rgba(38,30,38,0.72)"); }
    for (const [col, w] of [["rgba(20,20,22,0.7)", 0.027], ["#a9aca6", 0.017]] as const) strokeP(c, (q) => { const a = M(-0.19, -0.02), b = M(0, 0.42), d = M(0.19, -0.02); q.moveTo(a[0], a[1]); q.lineTo(b[0], b[1]); q.lineTo(d[0], d[1]); }, col, w);
    strokeP(c, (q) => { const a = M(-0.055, 0.84), b = M(0.055, 0.84); q.moveTo(a[0], a[1]); q.lineTo(b[0], b[1]); }, "rgba(12,12,14,0.8)", 0.012);
    fold(c, M(-0.05, 1.0), M(-0.06, 0.75), M(-0.12, 0.5)); fold(c, M(0.05, 1.0), M(0.07, 0.75), M(0.1, 0.52));
    const w = M(0.14, 0.16); stain(c, w[0], w[1], 0.06, 2233); sore(c, w[0], w[1], 0.024, 2234);
  },
  armDetail() { /* sleeves to the wrist */ },
  sleeveDetail(c, at, s, w) {
    for (const u of [0.45, 0.56]) fold(c, at(u, w(u) * 0.8), at(u + 0.03, 0), at(u, -w(u) * 0.6), 0.008);
    if (s < 0) return; // the phone strapped to her free arm, screen cracked and dead
    const a = at(0.24, 0), b = at(0.3, 0), an = Math.atan2(b[1] - a[1], b[0] - a[0]);
    c.save(); c.translate(a[0], a[1]); c.rotate(an);
    strokeP(c, (q) => { q.moveTo(0, -w(0.24)); q.lineTo(0, w(0.24)); }, "#17181b", 0.05, "butt");
    part(c, (q) => { q.rect(-0.043, -0.024, 0.086, 0.048); }, { base: "#23272d", lit: "top", box: [-0.043, -0.024, 0.043, 0.024], hi: 0.5, lo: 0.3, rim: 0.4, line: 1 });
    strokeP(c, (q) => { q.moveTo(-0.03, -0.014); q.lineTo(0.0, 0.004); q.lineTo(0.03, -0.004); q.moveTo(0, 0.004); q.lineTo(0.008, 0.02); }, "rgba(190,200,210,0.5)", 0.004);
    c.restore();
  },
  head(c, h) {
    const s = h.s, y = -s * h.up * 0.85;
    // ponytail swings opposite to the shoulders, under the band
    const e = h.sway * s * 0.9;
    drawLimb(c, [0, y - s * 0.8, e * 0.35, y - s * 1.35, e * 0.8, y - s * 1.95, e, y - s * 2.45], [s * 0.42, s * 0.62, s * 0.5, s * 0.14], "#4f4334", 2260, { knobs: false, tex: null, hi: 0.32 });
    for (const x of [-0.12, 0.1]) strokeP(c, (q) => { q.moveTo(x * s, y - s * 0.95); q.quadraticCurveTo(e * 0.5 + x * s, y - s * 1.6, e * 0.9 + x * s * 0.5, y - s * 2.2); }, "rgba(0,0,0,0.35)", s * 0.09);
    skull(c, h, "#a3a595"); hair(c, h, "#564938", { front: 0.55, w: 0.93, len: -0.02, clumps: 15 });
    strokeP(c, (q) => { q.moveTo(-s * 0.9, y + s * 0.05); q.quadraticCurveTo(0, y + s * 0.72, s * 0.9, y + s * 0.05); }, "rgba(12,12,14,0.9)", s * 0.27);
    strokeP(c, (q) => { q.moveTo(-s * 0.9, y + s * 0.05); q.quadraticCurveTo(0, y + s * 0.72, s * 0.9, y + s * 0.05); }, "#9b9c96", s * 0.17); // headband
    fillP(c, (q) => E(q, 0, y - s * 0.92, s * 0.2, s * 0.13), "#1c1a1c");
  },
};
// ── DG-C: the doorman ──
const doorman: Person = {
  w: 0.315, arm: 1.32, skin: "#868d7c", cloth: "#35312e", stainRgb: "46,18,14", seed: 2300, prof: prof(0.315, 0.225, 0.235),
  sleeve: null, leg: { col: "#434b57", w: 0.12 }, shoe: "#26221f",
  back(c, M) {
    // bare round shoulders outside a cut-off leather vest; the club patch on its back
    for (const s of [-1, 1]) { const p = [M(s * 0.225, -0.42), M(s * 0.235, 0.0), M(s * 0.25, 0.32), M(s * 0.42, 0.36), M(s * 0.42, -0.42)]; part(c, smooth(p), { base: "#868d7c", lit: "radial", box: box(p), hi: 0.32, lo: 0.4, tex: artKit.skinTex(2340 + s, 1), rim: 0.2, line: 1.1 }); }
    for (const [x, v] of [[-0.12, 0.62], [0.1, 0.7], [0.0, 0.98]] as const) { const p = M(x, v); soft(c, p[0], p[1], 0.075, "190,196,206", 0.16, 0.5); } // worn leather sheen
    strokeP(c, (q) => { const a = M(-0.225, 0.0), b = M(0, -0.06), d = M(0.225, 0.0); q.moveTo(a[0], a[1]); q.quadraticCurveTo(b[0], b[1], d[0], d[1]); }, "rgba(0,0,0,0.5)", 0.009);
    const o = M(0, 0.44);
    part(c, (q) => E(q, o[0], o[1], 0.098, 0.07), { base: "#4c4238", lit: "radial", box: [o[0] - 0.1, o[1] - 0.07, o[0] + 0.1, o[1] + 0.07], hi: 0.2, lo: 0.35, tex: clothTex(2342), rim: 0.2, line: 1 });
    // a dog's head on the patch: he named the club after his dog
    fillP(c, smooth([[o[0], o[1] - 0.045], [o[0] + 0.026, o[1] - 0.025], [o[0] + 0.04, o[1] + 0.005], [o[0] + 0.056, o[1] + 0.038], [o[0] + 0.022, o[1] + 0.03], [o[0] - 0.022, o[1] + 0.03], [o[0] - 0.056, o[1] + 0.038], [o[0] - 0.04, o[1] + 0.005], [o[0] - 0.026, o[1] - 0.025]]), "rgba(172,162,140,0.85)");
    for (const s of [-1, 1]) fillP(c, (q) => E(q, o[0] + s * 0.017, o[1] + 0.004, 0.0085, 0.007), "#2c2620");
    fillP(c, (q) => E(q, o[0], o[1] - 0.034, 0.01, 0.008), "#2c2620");
    fold(c, M(-0.2, 0.95), M(-0.17, 0.75), M(-0.2, 0.5)); fold(c, M(0.2, 0.95), M(0.17, 0.75), M(0.2, 0.5));
    const w = M(0.27, 0.04); stain(c, w[0], w[1], 0.05, 2333, 0.4); sore(c, w[0], w[1], 0.034, 2334);
  },
  armDetail(c, at, s) { // blocky old tattoos, both arms
    for (const [u, z] of s > 0 ? [[0.3, 0.036], [0.42, 0.028], [0.66, 0.026]] as const : [[0.34, 0.034], [0.62, 0.028]] as const) { const p = at(u, 0.004); fillP(c, (q) => blobPath(q, p[0], p[1], z, z * 0.6, 2350 + Math.round(u * 100), 0.45, 24), "rgba(32,42,48,0.55)"); }
  },
  head(c, h) {
    skull(c, h, "#8d9483", { beard: "#3f362c", jaw: 1.15 });
    const s = h.s;
    if (h.up < 0.6) { soft(c, -s * 0.25, -s * 0.1, s * 0.42, "236,240,232", 0.2); for (const y of [-0.62, -0.78]) strokeP(c, (q) => { q.moveTo(-s * 0.42, y * s); q.quadraticCurveTo(0, (y + 0.12) * s, s * 0.42, y * s); }, "rgba(0,0,0,0.28)", s * 0.07); } // bald, folds at the neck
  },
};
const OWNERS: readonly Person[] = [oldMan, runner, doorman];

// ── the dogs ──
const shepherd: Breed = {
  seed: 2500, prof: [[-0.07, 0.035], [0.02, 0.085], [0.14, 0.106], [0.34, 0.082], [0.55, 0.116], [0.75, 0.134], [0.9, 0.122], [1.03, 0.078]],
  rump: -0.33, withers: 0.17, neck: 0.185, neckW: 0.125, skull: 0.073, headL: 0.205, muzzle: 0.035, legW: 0.042, paw: 0.031,
  coat: "#7a664a", dark: "#2f2a25", leg: "#665741", pawCol: "#6e5f48", muzzleCol: "#26211d", ears: "prick", tail: { len: 0.36, w0: 0.06, w1: 0.035, bushy: true }, shag: 0.007, bones: 0.55,
  marks(c, B) { // the black saddle
    const e = [B(0.05, 1.08), B(0.105, 0.86), B(0.1, 0.62), B(0.055, 0.42), B(0.07, 0.24), B(0.035, -0.1), B(-0.035, -0.1), B(-0.07, 0.24), B(-0.055, 0.42), B(-0.1, 0.62), B(-0.105, 0.86), B(-0.05, 1.08)];
    fillP(c, smooth(e), "rgba(40,35,31,0.62)"); const i = e.map((p, k) => { const m = B(0, [1.08, 0.86, 0.62, 0.42, 0.24, -0.1, -0.1, 0.24, 0.42, 0.62, 0.86, 1.08][k]!); return [mix(m[0], p[0], 0.72), mix(m[1], p[1], 0.72)] as Pt; }); fillP(c, smooth(i), "rgba(34,30,27,0.6)");
  },
  collar: { col: "#6f4c30", w: 0.03, studs: false },
};
const greyhound: Breed = {
  seed: 2600, prof: [[-0.06, 0.025], [0.02, 0.058], [0.14, 0.078], [0.33, 0.047], [0.5, 0.07], [0.72, 0.096], [0.9, 0.084], [1.03, 0.05]],
  rump: -0.35, withers: 0.17, neck: 0.215, neckW: 0.076, skull: 0.047, headL: 0.225, muzzle: 0.0255, legW: 0.03, paw: 0.026,
  coat: "#8e8370", dark: "#5e5548", leg: "#766c5c", pawCol: "#7e7565", muzzleCol: "#3a332c", ears: "rose", tail: { len: 0.36, w0: 0.032, w1: 0.012, bushy: false }, shag: 0.0025, bones: 1,
  marks(c, B) { // brindle: broken dark bands
    const r = mulberry(2610);
    for (let i = 0; i < 15; i++) for (const s of [-1, 1]) { const u = 0.03 + i * 0.066 + r() * 0.02, x0 = 0.008 + r() * 0.02, x1 = x0 + 0.04 + r() * 0.05; const a = B(s * x0, u + 0.02), m = B(s * (x0 + x1) * 0.5, u), b = B(s * x1, u - 0.035); strokeP(c, (q) => { q.moveTo(a[0], a[1]); q.quadraticCurveTo(m[0], m[1], b[0], b[1]); }, "rgba(48,38,28,0.34)", 0.01 + r() * 0.006); }
  },
  collar: { col: "#5b3f4b", w: 0.042, studs: false },
};
const rottweiler: Breed = {
  seed: 2700, prof: [[-0.08, 0.045], [0.02, 0.11], [0.14, 0.14], [0.34, 0.12], [0.55, 0.148], [0.75, 0.172], [0.9, 0.158], [1.03, 0.108]],
  rump: -0.31, withers: 0.17, neck: 0.165, neckW: 0.165, skull: 0.09, headL: 0.185, muzzle: 0.047, legW: 0.056, paw: 0.039,
  coat: "#403a35", dark: "#2f2a27", leg: "#4a4038", pawCol: "#5f4a35", muzzleCol: "#66492f", ears: "drop", tail: { len: 0.1, w0: 0.05, w1: 0.036, bushy: false }, shag: 0.004, bones: 0.62,
  marks(c, B) { for (const s of [-1, 1]) { const p = B(s * 0.14, 0.98); soft(c, p[0], p[1], 0.06, "124,88,54", 0.6); const q = B(s * 0.1, -0.03); soft(c, q[0], q[1], 0.05, "124,88,54", 0.45); } },
  collar: { col: "#1f1d1c", w: 0.042, studs: true },
};
const DOGS: readonly Breed[] = [shepherd, greyhound, rottweiler];

// ── the owner's leash hand ──
const H = -1 as const; // the dog walks on this side
const holdPt = (p: Person): Pt => [p.w + 0.1, 0.235];
function rigOf(p: Person, pose: string, k: number): Rig {
  const w0 = walkRig(0.25, H, p.w, holdPt(p));
  if (pose === "rage") return mixRig(w0, rageRig(H, p.w, true), ramp(k, 0, 0.9));
  if (pose === "berserk") return runRig(k, H, p.w, true);
  if (pose === "dead") { const d = deadRig(H, p.w); d.open[0] = 0; return mixRig(w0, d, ramp(k, 0, 1)); }
  return walkRig(k, H, p.w, holdPt(p));
}
function handle(c: G, look: number, r: Rig): void {
  const h = r.hand[0], a = r.ha[0];
  c.save(); c.translate(h[0], h[1]); c.rotate(a - Math.PI / 2);
  if (look === 0) { // stitched leather loop round the wrist
    for (const [col, w] of [["#1d140d", 0.036], ["#86643f", 0.023]] as const) strokeP(c, (q) => { q.ellipse(0, -0.05, 0.05, 0.062, 0, 0, Math.PI * 2); }, col, w);
  } else if (look === 1) { // the plastic reel of a pull-out leash
    part(c, smooth([[-0.05, 0.06], [0.03, 0.075], [0.075, 0.03], [0.07, -0.045], [0.0, -0.075], [-0.06, -0.04]]), { base: "#4d5358", lit: "radial", box: [-0.06, -0.075, 0.075, 0.075], hi: 0.45, lo: 0.45, rim: 0.4, tex: polyTex(2280), line: 1.3 });
    part(c, (q) => E(q, 0.028, 0.0, 0.032, 0.034), { base: "#8b8d8a", lit: "radial", box: [0, -0.034, 0.06, 0.034], hi: 0.4, lo: 0.4, rim: 0.3, line: 0.9 });
  }
  c.restore();
}
function wrap(c: G, r: Rig): void { // the doorman's chain, wound three times round fist and wrist
  const h = r.hand[0], e = r.el[0], a = Math.atan2(h[1] - e[1], h[0] - e[0]);
  const at = (u: number, o: number): CordPt => [h[0] - Math.cos(a) * u - Math.sin(a) * o, h[1] - Math.sin(a) * u + Math.cos(a) * o, 0];
  for (const u of [0.115, 0.07]) drawCord(c, [at(u + 0.012, 0.05), at(u, 0), at(u - 0.012, -0.05)], { ...LEASH[2]!, w: 0.046 }, false);
}
function owner(c: G, look: number, pose: string, k: number): void {
  const p = OWNERS[look]!, r = rigOf(p, pose, k);
  const sw = pose === "walk" ? Math.sin(k * 6.283 - 0.9) : pose === "berserk" ? 2 * Math.sin(k * 6.283 - 0.9) : 0;
  if (pose === "dead") pool(c, 0.1, 0.16, 0.34, ramp(k, 0.45, 1), p.seed);
  layer(c, "legs", (g) => legs(g, p, r));
  if (p.tail) layer(c, "coat tail", (g) => tailOf(g, p, r, sw * 0.1));
  if (look < 2) layer(c, "leash handle", (g) => handle(g, look, r));
  layer(c, "arms", (g) => { arm(g, p, r, 0); arm(g, p, r, 1); });
  if (look === 2) layer(c, "chain round the wrist", (g) => wrap(g, r));
  layer(c, "neck", (g) => neck(g, p, r));
  layer(c, "body", (g) => torso(g, p, r, false));
  layer(c, "head", (g) => headAt(g, p, r, look === 2 ? 0.115 : look === 1 ? 0.1 : 0.104, -sw * 0.8));
}
/** Hit: the legs slide out from under it and the head drops to one side, before it rolls over. */
function fall(b: Breed, k: number): DogRig {
  const down: DogRig = { ...dogRig(b, "rage", 1), up: 0.2, jaw: 0.6, hackles: 0, tailOut: 0.3, withers: [0.03, b.withers - 0.07], head: [0.07, b.withers + b.neck * 0.74], headA: -0.5 };
  return mixDog(dogRig(b, "trot", 0.25), down, ramp(k, -0.2, 0.34));
}
function dog(c: G, look: number, pose: string, k: number): void {
  const b = DOGS[look]!;
  if (pose === "dead") {
    if (k < 0.45) dogBody(c, b, fall(b, k), 1);
    else deadDog(c, b, 1, (k - 0.45) / 0.55);
    return;
  }
  dogBody(c, b, dogRig(b, pose, k), 1);
}
/** Where the leash leaves each body (x, y, height): the locked fist, or the ring of the collar. */
export function anchorOf(look: number, who: string, pose: string, k: number): CordPt {
  if (who === "owner") { const h = rigOf(OWNERS[look]!, pose, k).hand[0]; return [h[0], h[1], pose === "dead" ? mix(0.9, 0.05, ramp(k, 0, 0.8)) : 0.9]; }
  const b = DOGS[look]!;
  if (pose === "dead") { const p = k < 0.45 ? collarPt(b, fall(b, k), 1) : deadCollarPt(b, 1); return [p[0], p[1], mix(0.5, 0.08, ramp(k, 0, 0.6))]; }
  const p = collarPt(b, dogRig(b, pose, k), 1);
  return [p[0], p[1], 0.55];
}
const LOOPS = ["walk", "trot", "gallop", "berserk"];
const split = (f: string): [string, string] => f.split("_") as [string, string];
const ownerCast = { walk: "owner_walk", rage: "owner_rage", run: "owner_berserk", dead: "owner_dead", stride: 0.7, runStride: 1.5 };
const dogCast = { walk: "dog_trot", rage: "dog_rage", run: "dog_gallop", dead: "dog_dead", stride: 0.56, runStride: 1.55 };
const pair: Pair = {
  cast: [ownerCast, dogCast],
  anchor(f, k, look) { const [who, pose] = split(f); return anchorOf(look, who, pose, LOOPS.includes(pose) ? Math.floor((((k % 1) + 1) % 1) * 10 + 1e-6) / 10 : k); },
  style: (look) => LEASH[look]!,
  line: drawLine,
  end(g, x, y, a, look, alive) {
    g.save(); g.translate(x, y); g.rotate(a); g.lineCap = "round";
    if (alive === 0) { // the snap hook that tore out of the collar
      for (const [col, w] of [["#101113", 0.034], ["#a4a8ab", 0.018]] as const) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(0, 0); g.lineTo(0.05, 0); g.stroke(); g.beginPath(); g.arc(0.085, 0, 0.032, 2.6, 2.6 + 4.6); g.stroke(); }
    } else { g.strokeStyle = hx(LEASH[look]!.col, -0.15); g.lineWidth = LEASH[look]!.w * 0.3; for (const k of [-0.6, 0, 0.6]) { g.beginPath(); g.moveTo(-0.01, k * 0.01); g.lineTo(0.05, k * 0.05); g.stroke(); } }
    g.restore();
  },
};

export const zombie: Zombie = {
  id: "dog", name: "The Chained: the leash",
  idea: "A dead man still walking the dog. The hand locked shut on the leash when the owner died, and the dog has been pulling ever since.",
  sees: "One upright body, one long low body on four legs, a line between them.",
  does: "An owner and a dog, 40 HP each, with 4 m of leash between them. They pass on both sides of you: when the tight leash sweeps you, it knocks you 1 m. Kill one and the other stops for 0.7 s (the dog howls, the owner screams at the sky), then runs at you at 4 m/s with the leash dragging behind. Wave 5+, one pair alive.",
  radiusM: 0.35, extentM: 0.95,
  looks: [
    { code: "DG-A", name: "The old man and the shepherd", note: "Raincoat, belt and felt hat; a German shepherd with a black saddle, pricked ears and a bushy tail. Stitched leather leash." },
    { code: "DG-B", name: "The jogger and the greyhound", note: "Running jacket with a reflective V, ponytail, phone on her arm; a brindle greyhound, all ribs, spine and whip tail. Flat tape from a pull-out reel." },
    { code: "DG-C", name: "The doorman and the rottweiler", note: "Bare tattooed arms, cut-off leather vest with a dog patch, beard; a broad black and tan rottweiler in a studded collar. Steel chain wound round his wrist." },
  ],
  poses: [
    { id: "pair", label: "Both together", when: "For the pick only: owner and dog close, as they first walk in. In the game they are two separate bodies", frames: 10, loop: true },
    { id: "owner_walk", label: "Owner, walking", when: "Moving, while both are alive", frames: 10, loop: true },
    { id: "dog_trot", label: "Dog, trotting", when: "Moving, while both are alive: opposite legs land together", frames: 10, loop: true },
    { id: "owner_rage", label: "Owner, warning", when: "The dog just died: 0.7 s before the owner runs", frames: 5 },
    { id: "dog_rage", label: "Dog, warning", when: "The owner just died: it howls for 0.7 s before it runs", frames: 5 },
    { id: "owner_berserk", label: "Owner, berserk", when: "Running at 4 m/s, alone, the leash still in the fist", frames: 10, loop: true },
    { id: "dog_gallop", label: "Dog, berserk", when: "Galloping at 4 m/s, alone", frames: 10, loop: true },
    { id: "owner_dead", label: "Owner, death", when: "Killed: falls in 0.5 s, the last frame stays", frames: 5 },
    { id: "dog_dead", label: "Dog, death", when: "Killed: the legs give, it rolls on its side in 0.5 s, the last frame stays", frames: 5 },
  ],
  elements: {
    blood: "Death only. Lies on the street, under everything.",
    legs: "Trousers and shoes for a walk. On the street, so under all the rest.",
    "coat tail": "DG-A's raincoat hangs from the belt over his legs, and swings late behind the hips.",
    "leash handle": "The leather loop round the wrist (A) or the plastic reel (B). The fist is shut round it, so the fingers are on top.",
    arms: "One reaches for you. The other is dragged out toward the dog, its fist locked: it never opens, not even in death. Under the shoulders.",
    "chain round the wrist": "DG-C wound the chain round his wrist to hold a strong dog. Over the skin of the arm.",
    neck: "Shows only when the head is thrown forward or lies on its side.",
    body: "Hunched back, twisted toward the dog that pulls. The clothes say who it was. The bite is on the shoulder away from the dog.",
    head: "Highest part. Down while walking; thrown back at the sky in the warning.",
    "dog legs": "Four legs, lowest part of the dog. Seen from above only the feet and what sticks out past the body. In death the two upper legs lie on top of the belly.",
    tail: "Grows out of the hips, so the rump covers its root. Hangs while it trots, streams straight back in the gallop.",
    "dog body": "Long spine, deep chest, narrow waist, hips. Nobody fed it: ribs, spine and hip bones show. The fur along the spine stands up when it goes berserk.",
    collar: "Round the neck, over the fur, under the head. It has worn a bare ring in the coat; the ring is dragged round to the owner's side.",
    "dog head": "In front and above the neck. Ears up or loose while walking, flat back in the warning and the gallop, when the jaws open.",
    "line between them": "The leash itself: under both bodies. Drawn by the game between the two; it is in this picture only for the pick.",
  },
  actions: [
    sweep(pair, {
      id: "sweep", name: "The leash sweeps you",
      goal: "The owner takes one side, the dog the other, the leash lifts off the street between them: get out from the middle.",
      keys: [[0.2, "together, the leash lies on the street"], [1.4, "they spread out, the slack goes"], [2.3, "tight: the leash is off the street"], [2.78, "it catches the survivor and bends"], [3.15, "knocked 1 m"], [4.4, "they turn in, the leash goes slack"]],
      parts: [["Owner", "walks forward and out, the leash arm dragged toward the dog"], ["Dog", "trots forward and out on the other side, head low"], ["Leash", "slack on the street, then lifts, bends on the hit, whips back"], ["Survivor", "busy shooting the owner; thrown 1 m in 0.3 s"], ["Dust", "only on the hit and the landing"]],
    }),
    berserk(pair, 0, {
      id: "dogalone", name: "The owner dies, the dog goes berserk",
      goal: "The dog howls: you have 0.7 s before it is on you.",
      keys: [[0.6, "the survivor shoots the owner"], [1.1, "the owner falls, fist still shut"], [1.6, "the dog howls, fur on end"], [2.1, "it gallops, 4 m/s"], [2.5, "the leash drags behind"], [2.95, "on you"]],
      parts: [["Owner", "falls in 0.5 s, the leash arm stretched toward the dog"], ["Dog", "stops with legs braced, howls 0.7 s, then a true gallop: stretched long, then folded"], ["Leash", "tears off at the owner's fist during the howl, then follows the dog's path"], ["Survivor", "turns to the dog only after the owner falls"]],
    }),
    berserk(pair, 1, {
      id: "owneralone", name: "The dog dies, the owner goes berserk",
      goal: "You killed the dog. Now the owner wants you.",
      keys: [[0.6, "the survivor shoots the dog"], [1.1, "it rolls on its side"], [1.6, "the owner screams at the sky"], [2.1, "the owner runs, 4 m/s"], [2.5, "the leash drags behind"], [2.95, "on you"]],
      parts: [["Dog", "legs give, it rolls on its side in 0.5 s"], ["Owner", "stops, straightens, arms torn wide for 0.7 s, then runs low; one arm claws, the other keeps the leash"], ["Leash", "the hook tears out of the collar and drags behind"], ["Survivor", "turns to the owner only after the dog falls"]],
    }),
    both(pair, {
      id: "both", name: "How players beat it: both at once",
      goal: "Bring both down together and nobody is left to go berserk.",
      keys: [[0.4, "each survivor takes one"], [1.4, "the owner falls"], [1.7, "the dog falls before it can react"], [2.6, "still tied"]],
      parts: [["Bodies", "fall 0.2 s apart"], ["Leash", "settles on the street between them, unbroken"], ["Survivors", "one target each"]],
    }),
  ],
  notes: [
    "Weak spot: the dog's warning is small at game size (from above a howl is only a shorter head, braced legs and raised fur). It will need a sound or a hop back.",
    "When the leash is slack it runs back along the dog and partly under it, so the join at the collar is hard to see until it goes tight.",
    "The game has no enemy made of two bodies yet: the leash needs its own drawing between them and its own hit test.",
    "The dog is long and narrow: its collision circle (0.35 m) leaves nose and tail outside. Shots at the head would miss a round body; it may need two circles.",
    "The dog has no bite of its own yet: contact uses the gallop with its jaws open.",
    "To decide later: how long after the first death the second one can still die without going berserk. The drawing leaves 0.7 s.",
  ],
  draw(c, look, pose, k) {
    if (pose === "pair") {
      const D = 0.42, k2 = (k + 0.2) % 1, up = 0.12;
      const a = anchorOf(look, "owner", "walk", k), b = anchorOf(look, "dog", "trot", k2);
      layer(c, "line between them", (g) => {
        const A: Pt = [a[0] + D, a[1] - up], B: Pt = [b[0] - D, b[1] + 0.02], pts: CordPt[] = [];
        for (let q = 0; q <= 50; q++) { const u = q / 50, th = Math.PI * u, w = 4 * u * (1 - u); pts.push([mix(A[0], B[0], (1 - Math.cos(th)) / 2) + (u - 0.5) * -0.3 * w * w + 0.15 * ramp(u, 0.45, 0.8) * (1 - ramp(u, 0.9, 1)), mix(A[1], B[1], u) - 0.72 * Math.sin(th), 0.12]); }
        drawCord(g, pts, LEASH[look]!);
      });
      c.save(); c.translate(-D, 0.02); dog(c, look, "trot", k2); c.restore();
      c.save(); c.translate(D, -up); owner(c, look, "walk", k); c.restore();
      return;
    }
    const [who, p] = split(pose);
    if (who === "owner") owner(c, look, p, k); else dog(c, look, p, k);
  },
};
