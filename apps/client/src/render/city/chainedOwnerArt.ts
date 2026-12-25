/**
 * Story 15.8, part B: the owner at the other end of the leash (designer 2026-12-24: DG-A the old man, DG-B the jogger, DG-C the
 * doorman). Ported unchanged from the picked page (`docs/art/new-zombies/src/z/dog.ts`; metres, facing +y). `chainedArt.ts` draws
 * them as looks 6 to 8 of the Chained. Pure: the bake worker imports it.
 *
 * Driving idea: a dead man still walking the dog. The leash hand locked shut when he died, so it never opens, in any pose, and the
 * dog drags that arm out toward it. One bite, on the side away from the dog.
 */
import { ramp } from "../animSample";
import { artKit } from "./bruteArt";
import type { ChainedPose } from "./chainedArt";
import { arm, box, deadRig, drawCord, fold, hair, headAt, legs, mix, mixRig, neck, pool, rageRig, runRig, skull, smooth, soft, sore, stain, tailOf, torso, walkRig, type CordPt, type CordStyle, type Person, type Profile, type Rig } from "./chainedKit";
import { el, type G, type Pt } from "./newZombieKit";
const { E, blobPath, fillP, strokeP, part, clothTex, polyTex, drawLimb } = artKit;

/** What each owner leads the dog with: stitched leather, flat tape off a reel, a steel chain. */
export const LEASH: readonly CordStyle[] = [
  { kind: "strap", w: 0.032, col: "#86643f" },
  { kind: "tape", w: 0.024, col: "#a3a6a4" },
  { kind: "chain", w: 0.058, col: "#a0a5a8" },
];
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

// ── the owner's leash hand ──
const H = -1 as const; // the dog walks on this side
const holdPt = (p: Person): Pt => [p.w + 0.1, 0.235];
function rigOf(p: Person, pose: ChainedPose, k: number): Rig {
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
export function drawOwner(c: G, look: number, pose: ChainedPose, k: number): void {
  const p = OWNERS[look]!, r = rigOf(p, pose, k);
  const sw = pose === "walk" ? Math.sin(k * 6.283 - 0.9) : pose === "berserk" ? 2 * Math.sin(k * 6.283 - 0.9) : 0;
  if (pose === "dead") pool(c, 0.1, 0.16, 0.34, ramp(k, 0.45, 1), p.seed);
  el(c, "legs", (g) => legs(g, p, r));
  if (p.tail) el(c, "coat tail", (g) => tailOf(g, p, r, sw * 0.1));
  if (look < 2) el(c, "leash handle", (g) => handle(g, look, r));
  el(c, "arms", (g) => { arm(g, p, r, 0); arm(g, p, r, 1); });
  if (look === 2) el(c, "chain round the wrist", (g) => wrap(g, r));
  el(c, "neck", (g) => neck(g, p, r));
  el(c, "body", (g) => torso(g, p, r, false));
  el(c, "head", (g) => headAt(g, p, r, look === 2 ? 0.115 : look === 1 ? 0.1 : 0.104, -sw * 0.8));
}

/** Where the leash leaves owner `look` in his drawing (x, y, height): the locked fist. */
export function ownerAnchor(look: number, pose: ChainedPose, k: number): CordPt {
  const h = rigOf(OWNERS[look] as Person, pose, k).hand[0];
  return [h[0], h[1], pose === "dead" ? mix(0.9, 0.05, ramp(k, 0, 0.8)) : 0.9];
}
/** How far ahead the middle of his head is (m). */
export const ownerHeadM = (look: number, pose: ChainedPose, k: number): number => rigOf(OWNERS[look] as Person, pose, k).head[1];
