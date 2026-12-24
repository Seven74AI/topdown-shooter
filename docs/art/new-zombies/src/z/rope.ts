/**
 * The Chained, version 1: the rope (RP).
 * Driving idea: two evacuees roped themselves together so they wouldn't lose each other in the dark.
 *
 * Everything follows from it. The rope goes round each WAIST (so two hands stayed free that night) and the free length is in each
 * inner HAND: they are still holding on. The rope has carried the other's weight for days, so it has pulled the clothes into
 * creases at the waist and the hips toward the partner. They are dressed for the night they left, each pair in what that home had, and
 * the rope is what that home had too. The one kind of damage is the bite that turned them, on the side the partner was not on.
 */
import { artKit, clothTex, layer, ramp, type G, type Pt, type Zombie } from "../lib";
import { berserk, both, sweep, type Pair } from "./rope-acts";
import { arm, backMap, cordPoints, deadRig, drawCord, fold, hair, headAt, hx, inside, legs, mix, mixRig, neck, outlineOf, pool, rageRig, runRig, skull, smooth, soft, sore, stain, tailOf, torso, walkRig, box, type BackMap, type CordPt, type CordStyle, type Person, type Profile, type Rig } from "./rope-kit";
const { mulberry, E, blobPath, fillP, strokeP, part, polyTex, drawLimb } = artKit;

const CORD: readonly CordStyle[] = [
  { kind: "hemp", w: 0.036, col: "#94805c" },
  { kind: "braid", w: 0.032, col: "#7d8486" },
  { kind: "sheet", w: 0.075, col: "#968d7c" },
];
/** The 4 m line between two bodies, in metres. `slack`: 0 = taut in the air, 1 = all of it lying on the street. */
export function drawLine(g: G, x0: number, y0: number, x1: number, y1: number, slack: number, look: number, trail?: Pt): void {
  drawCord(g, cordPoints(x0, y0, x1, y1, slack, undefined, undefined, trail), CORD[look]!);
}

/** Shoulders, ribs, the waist pinched by the rope at v 0.8, then the cloth spreads again. */
const prof = (w: number, waist: number, hip: number): Profile => [[-0.42, 0.05], [-0.36, w * 0.45], [-0.24, w * 0.8], [0.0, w], [0.28, w * 0.97], [0.55, w * 0.84], [0.8, waist], [1.02, hip], [1.25, hip * 0.86], [1.4, hip * 0.4]];
const T = (c: G, x: number, y: number, a: number, fn: () => void): void => { c.save(); c.translate(x, y); c.rotate(a); fn(); c.restore(); };

// ── RP-A: the old couple ──
const husband: Person = {
  w: 0.255, arm: 1, skin: "#87907f", cloth: "#5a5148", stainRgb: "50,22,16", seed: 1100, prof: prof(0.255, 0.172, 0.2),
  sleeve: { col: "#5a5148", to: 0.92, w: 1 }, leg: { col: "#34343a", w: 0.1 }, shoe: "#2a211b",
  tail: { len: 0.17, w: 0.225, col: "#554c43", detail(c, t) { strokeP(c, (q) => { const a = t(0.01, 0.1), b = t(0.02, 1.1); q.moveTo(a[0], a[1]); q.lineTo(b[0], b[1]); }, "rgba(0,0,0,0.55)", 0.014); } }, // the coat's back vent
  back(c, M) {
    // herringbone wool, broad enough to survive the game size
    for (let i = -5; i <= 5; i++) for (let j = -2; j < 9; j++) { const s = i % 2 ? 1 : -1; const a = M(i * 0.05 - 0.02, j * 0.15), b = M(i * 0.05 + 0.02, j * 0.15 + s * 0.1); strokeP(c, (q) => { q.moveTo(a[0], a[1]); q.lineTo(b[0], b[1]); }, "rgba(214,204,186,0.11)", 0.013); }
    strokeP(c, (q) => { const a = M(0, -0.2), b = M(0.004, 1.2); q.moveTo(a[0], a[1]); q.lineTo(b[0], b[1]); }, "rgba(0,0,0,0.3)", 0.008);
    // the scarf she knitted: round the neck, its end down his back
    const a = M(0.045, -0.1), b = M(0.075, 0.18), d = M(0.06, 0.52);
    drawLimb(c, [a[0], a[1], b[0], b[1], d[0], d[1]], [0.07, 0.066, 0.07], "#6a4038", 1130, { knobs: false, tex: clothTex(1130, "40,14,12") });
    for (let i = 0; i < 4; i++) { const p = M(0.035 + i * 0.017, 0.54), q2 = M(0.033 + i * 0.019, 0.66); strokeP(c, (q) => { q.moveTo(p[0], p[1]); q.lineTo(q2[0], q2[1]); }, "#5a362f", 0.01); }
    drawLimb(c, [...M(-0.13, -0.24), ...M(0, -0.12), ...M(0.13, -0.24)], [0.06, 0.075, 0.06], "#734840", 1131, { knobs: false, tex: clothTex(1131, "40,14,12") });
    const w = M(-0.17, 0.08); stain(c, w[0], w[1], 0.06, 1133); sore(c, w[0], w[1], 0.026, 1134);
  },
  head(c, h) {
    skull(c, h, "#8d9583");
    // bald crown, a horseshoe of thin white hair from ear to ear round the back
    const s = h.s, y = -s * h.up * 0.75;
    inside(c, (q) => blobPath(q, 0, 0, s * 0.98, s * 1.12, 1139, 0.06, 40), () => {
      for (const [w, a] of [[0.5, 0.3], [0.34, 0.4], [0.2, 0.45]] as const) strokeP(c, (q) => { q.moveTo(-s * 0.92, y + s * 0.2); q.bezierCurveTo(-s * 1.0, y - s * 1.35, s * 1.0, y - s * 1.35, s * 0.92, y + s * 0.2); }, `rgba(166,163,152,${a})`, s * w);
    });
    if (h.up < 0.6) { soft(c, -s * 0.25, s * 0.1, s * 0.3, "235,240,235", 0.2); for (const [x, yy] of [[0.2, 0.2], [-0.1, -0.2], [0.3, -0.15]] as const) soft(c, x * s, yy * s, s * 0.14, "72,56,40", 0.5); }
  },
};
const wife: Person = {
  w: 0.225, arm: 0.88, skin: "#969c8c", cloth: "#5c6b62", stainRgb: "48,24,16", seed: 1200, prof: prof(0.225, 0.158, 0.2),
  sleeve: { col: "#5c6b62", to: 0.9, w: 0.98 }, leg: { col: "#6d655c", w: 0.075 }, shoe: "#3a2c28",
  tail: { len: 0.2, w: 0.24, col: "#55635b", detail(c, t) { quilt(c, (x, v) => t(x, v), 0.24, 0.0, 1.1, 0.075, 0.4); } },
  back(c, M) {
    quilt(c, M, 0.24, -0.4, 1.5, 0.075, 0.36);
    const w = M(0.15, 0.1); stain(c, w[0], w[1], 0.06, 1233); sore(c, w[0], w[1], 0.024, 1234);
    // handbag strap across the back; the bag rides on the outer hip
    strokeP(c, (q) => { const a = M(-0.13, -0.3), b = M(0.02, 0.4), d = M(0.18, 0.95); q.moveTo(a[0], a[1]); q.quadraticCurveTo(b[0], b[1], d[0], d[1]); }, "rgba(18,12,10,0.95)", 0.03);
    strokeP(c, (q) => { const a = M(-0.13, -0.3), b = M(0.02, 0.4), d = M(0.18, 0.95); q.moveTo(a[0], a[1]); q.quadraticCurveTo(b[0], b[1], d[0], d[1]); }, "#6b4636", 0.018);
  },
  head(c, h) {
    // headscarf: covers the skull, tied under the chin, its point lying on the neck
    const s = h.s;
    skull(c, h, "#9ba08f");
    const f = s * mix(0.72, 0.0, h.up);
    const pts: Pt[] = [[0, f], [s * 0.62, f - s * 0.12], [s * 1.0, -s * 0.25], [s * 0.92, -s * 0.85], [s * 0.5, -s * 1.35], [0.04 * s, -s * 1.95], [-s * 0.5, -s * 1.35], [-s * 0.92, -s * 0.85], [-s * 1.0, -s * 0.25], [-s * 0.62, f - s * 0.12]];
    const path = smooth(pts);
    part(c, path, { base: "#a08a70", lit: "radial", box: box(pts), hi: 0.34, lo: 0.5, rim: 0.3, tex: clothTex(1240, "60,30,20"), line: 1.2 });
    inside(c, path, () => {
      const r = mulberry(1241);
      for (let i = 0; i < 9; i++) { const x = (r() - 0.5) * 1.7 * s, y = (0.4 - r() * 1.9) * s; fillP(c, (q) => blobPath(q, x, y, s * 0.17, s * 0.14, 1242 + i, 0.4, 16), "rgba(110,52,50,0.62)"); fillP(c, (q) => E(q, x, y, s * 0.05, s * 0.05), "rgba(214,196,160,0.7)"); }
      strokeP(c, (q) => { q.moveTo(-s * 0.75, f - s * 0.36); q.quadraticCurveTo(0, f - s * 0.1, s * 0.75, f - s * 0.36); }, "rgba(70,34,32,0.55)", s * 0.12);
      fold(c, [-s * 0.6, -s * 0.5], [-s * 0.2, -s * 1.0], [0, -s * 1.8], s * 0.09); fold(c, [s * 0.6, -s * 0.5], [s * 0.25, -s * 1.0], [s * 0.05, -s * 1.8], s * 0.09);
    });
  },
};
/** Diamond quilting: puffed cushions between sewn lines. */
function quilt(c: G, M: BackMap, w: number, v0: number, v1: number, d: number, dv: number): void {
  for (let i = -6; i <= 6; i++) for (const s of [-1, 1]) strokeP(c, (q) => { const a = M(i * d, v0), b = M(i * d + s * ((v1 - v0) / dv) * d, v1); q.moveTo(a[0], a[1]); q.lineTo(b[0], b[1]); }, "rgba(0,0,0,0.2)", 0.009);
  for (let i = -5; i <= 5; i++) for (let j = 0; j < 7; j++) { const x = (i + (j % 2 ? 0.5 : 0)) * d; if (Math.abs(x) > w) continue; const p = M(x, v0 + (j + 0.5) * dv * 0.5); soft(c, p[0], p[1], d * 0.4, "228,235,228", 0.12); }
}

// ── RP-B: the two brothers ──
const GINGER = "#553a28";
const bigBrother: Person = {
  w: 0.285, arm: 1.05, skin: "#8b8f7d", cloth: "#4a5760", stainRgb: "46,20,16", seed: 1300, prof: prof(0.285, 0.19, 0.215),
  sleeve: { col: "#4a5760", to: 0.93, w: 1.28 }, leg: { col: "#3d3a35", w: 0.115 }, shoe: "#6a655c",
  back(c, M) {
    // down jacket: fat baffles across the back, crushed flat where the rope bites
    for (let j = -1; j < 6; j++) {
      const v = -0.16 + j * 0.24;
      const a = M(-0.3, v + 0.05), m = M(0, v - 0.03), b = M(0.3, v + 0.05);
      strokeP(c, (q) => { q.moveTo(a[0], a[1]); q.quadraticCurveTo(m[0], m[1], b[0], b[1]); }, "rgba(0,0,0,0.42)", 0.011);
      const p = (x: number): Pt => M(x, v + 0.1);
      strokeP(c, (q) => { const [e, f, g2] = [p(-0.24), M(0, v + 0.07), p(0.24)]; q.moveTo(e[0], e[1]); q.quadraticCurveTo(f[0], f[1], g2[0], g2[1]); }, "rgba(222,232,240,0.13)", 0.022);
    }
    // the bite tore the shell: down feathers puff out, dark with blood round the hole
    const w = M(0.17, 0.12); stain(c, w[0], w[1], 0.065, 1333);
    for (const [x, y, z] of [[0.03, 0.02, 0.024], [0.045, -0.008, 0.017], [-0.012, -0.03, 0.02], [0.02, -0.036, 0.013]] as const) fillP(c, (q) => blobPath(q, w[0] + x, w[1] + y, z, z * 0.7, 1335 + Math.round(z * 1e3), 0.4, 18, x * 20), "rgba(142,136,122,0.9)");
    sore(c, w[0], w[1], 0.024, 1334);
    // hood lying flat behind the neck
    const pts = [M(-0.13, -0.32), M(0, -0.16), M(0.13, -0.32), M(0.12, -0.02), M(0.05, 0.16), M(-0.05, 0.16), M(-0.12, -0.02)];
    part(c, smooth(pts), { base: "#434f58", lit: "radial", box: box(pts), hi: 0.3, lo: 0.5, tex: clothTex(1336, "40,20,16"), rim: 0.3 });
  },
  sleeveDetail(c, at, _s, w) { for (const u of [0.14, 0.3, 0.46, 0.62, 0.78]) strokeP(c, (q) => { const a = at(u - 0.02, w(u)), m = at(u + 0.05, 0), b = at(u - 0.02, -w(u)); q.moveTo(a[0], a[1]); q.quadraticCurveTo(m[0], m[1], b[0], b[1]); }, "rgba(0,0,0,0.4)", 0.011); },
  head(c, h) { skull(c, h, "#949885", { beard: "#4a3425" }); hair(c, h, GINGER, { front: 0.5, w: 0.86, len: -0.12, clumps: 12 }); },
};
const littleBrother: Person = {
  w: 0.23, arm: 0.92, skin: "#9a9c8a", cloth: "#77746b", stainRgb: "56,24,18", seed: 1400, prof: prof(0.23, 0.152, 0.17),
  sleeve: { col: "#77746b", to: 0.9, w: 1.02 }, leg: { col: "#46505a", w: 0.092 }, shoe: "#8a8478",
  back(c, M) { const w = M(-0.17, 0.0); stain(c, w[0], w[1], 0.06, 1433); sore(c, w[0], w[1], 0.024, 1434); },
  head(c, h) { skull(c, h, "#a0a18f"); hair(c, h, "#5f412c", { front: 0.62, w: 1.02, len: 0.32, clumps: 17 }); },
};
/** His hiking pack, high on the shoulders above the rope, the sleeping mat rolled across the top. */
function pack(c: G, r: Rig): void {
  const M = backMap(r);
  const p0 = M(0, 0.12);
  T(c, p0[0], p0[1], r.st, () => {
    for (const s of [-1, 1]) drawLimb(c, [s * 0.1, -0.02, s * 0.13, 0.06, s * 0.115, 0.1], [0.045, 0.042, 0.035], "#2e2c28", 1450 + s, { knobs: false, tex: null });
    const bag = smooth([[0.13, 0.03], [0.15, -0.05], [0.14, -0.13], [0.07, -0.165], [-0.07, -0.165], [-0.14, -0.13], [-0.15, -0.05], [-0.13, 0.03]]);
    part(c, bag, { base: "#665538", lit: "radial", box: [-0.15, -0.17, 0.15, 0.04], hi: 0.35, lo: 0.55, tex: clothTex(1452, "40,24,14"), rim: 0.32, line: 1.4 });
    part(c, smooth([[0.08, -0.03], [0.09, -0.12], [0, -0.135], [-0.09, -0.12], [-0.08, -0.03]]), { base: "#5b4b31", lit: "top", box: [-0.09, -0.14, 0.09, -0.02], hi: 0.3, lo: 0.4, tex: clothTex(1453), line: 1 }); // front pocket
    for (const s of [-1, 1]) { strokeP(c, (q) => { q.moveTo(s * 0.055, 0.02); q.lineTo(s * 0.06, -0.16); }, "rgba(20,17,13,0.85)", 0.016); part(c, (q) => { q.rect(s * 0.058 - 0.014, -0.08, 0.028, 0.02); }, { base: "#8d8d88", lit: "top", box: [-0.08, -0.08, 0.08, -0.06], hi: 0.4, lo: 0.3, line: 0.8 }); }
    // the mat
    drawLimb(c, [-0.21, 0.045, 0, 0.05, 0.21, 0.045], [0.095, 0.1, 0.095], "#6d7f86", 1455, { knobs: false, tex: polyTex(1455), hi: 0.38 });
    for (const x of [-0.1, 0.1]) strokeP(c, (q) => { q.moveTo(x, -0.004); q.quadraticCurveTo(x + 0.014, 0.047, x, 0.097); }, "rgba(18,16,14,0.9)", 0.017);
    for (const s of [-1, 1]) { fillP(c, (q) => E(q, s * 0.232, 0.045, 0.02, 0.04), "#54646a"); strokeP(c, (q) => { q.ellipse(s * 0.234, 0.045, 0.009, 0.02, 0, 0, 6.28); }, "rgba(0,0,0,0.5)", 0.007); }
  });
}

// ── RP-C: the mother and her grown son ──
const mother: Person = {
  w: 0.215, arm: 0.82, skin: "#a0a192", cloth: "#87727a", stainRgb: "54,20,18", seed: 1500, prof: prof(0.215, 0.15, 0.195),
  sleeve: { col: "#87727a", to: 0.74, w: 1.12 }, leg: { col: "#9b9b8c", w: 0.066 }, shoe: "#b0a28c",
  tail: { len: 0.21, w: 0.25, col: "#806c74", detail(c, t) { flowers(c, (x, v) => t(x, v), 1570, 11, 0.24, 0.05, 0.95); } },
  back(c, M) { flowers(c, M, 1560, 12, 0.21, -0.2, 1.3); const w = M(-0.13, 0.12); stain(c, w[0], w[1], 0.06, 1533); sore(c, w[0], w[1], 0.022, 1534);
    drawLimb(c, [...M(-0.11, -0.28), ...M(0, -0.08), ...M(0.11, -0.28)], [0.04, 0.05, 0.04], "#a3929a", 1535, { knobs: false, tex: clothTex(1535) }); }, // shawl collar
  head(c, h) {
    skull(c, h, "#a6a798");
    hair(c, h, "#8f8d88", { front: 0.55, w: 0.95, len: 0.02, clumps: 16 });
    const s = h.s, y = -s * (0.62 + h.up * 0.55); // the bun she slept in
    part(c, (q) => blobPath(q, s * 0.05, y, s * 0.42, s * 0.38, 1541, 0.09, 30), { base: "#a19f99", lit: "radial", box: [-s * 0.4, y - s * 0.4, s * 0.45, y + s * 0.4], hi: 0.4, lo: 0.5, rim: 0.3, line: 1.1 });
    for (const a of [0.2, 0.55]) strokeP(c, (q) => { q.ellipse(s * 0.05, y, s * 0.3 * (1 - a * 0.5), s * 0.26 * (1 - a * 0.5), 0.6, a * 4, a * 4 + 4.4); }, "rgba(0,0,0,0.32)", s * 0.07);
  },
};
function flowers(c: G, M: BackMap, seed: number, n: number, w: number, v0: number, v1: number): void {
  const r = mulberry(seed);
  for (let i = 0; i < n; i++) {
    const p = M((((i * 0.618) % 1) - 0.5) * 2 * w, mix(v0, v1, (i + 0.5) / n));
    const s = 0.017 + r() * 0.007, a0 = r() * 6;
    for (let k = 0; k < 5; k++) fillP(c, (q) => E(q, p[0] + Math.cos(a0 + k * 1.257) * s * 0.72, p[1] + Math.sin(a0 + k * 1.257) * s * 0.72, s * 0.5, s * 0.5), "rgba(196,176,164,0.62)");
    fillP(c, (q) => E(q, p[0], p[1], s * 0.36, s * 0.36), "rgba(98,54,50,0.8)");
  }
}
const son: Person = {
  w: 0.31, arm: 1.28, skin: "#89917e", cloth: "#89917e", stainRgb: "60,24,18", seed: 1600, prof: prof(0.31, 0.215, 0.235),
  sleeve: null, leg: { col: "#5c6470", w: 0.125 }, shoe: "#89917e",
  back(c, M) {
    // bare shoulders; the vest he slept in
    for (const s of [-1, 1]) { const p = M(s * 0.2, -0.1); soft(c, p[0], p[1], 0.1, "230,236,225", 0.16); }
    const pts = [M(-0.13, -0.42), M(-0.085, -0.3), M(-0.085, 0.0), M(0, 0.07), M(0.085, 0.0), M(0.085, -0.3), M(0.13, -0.42), M(0.15, -0.1), M(0.185, 0.22), M(0.28, 0.42), M(0.27, 0.8), M(0.28, 1.5), M(-0.28, 1.5), M(-0.27, 0.8), M(-0.28, 0.42), M(-0.185, 0.22), M(-0.15, -0.1)];
    const path = smooth(pts);
    part(c, path, { base: "#96927f", lit: "radial", box: box(pts), hi: 0.25, lo: 0.5, tex: clothTex(1640, "92,60,40"), rim: 0.3 });
    inside(c, path, () => {
      const m = M(0, 0.55); soft(c, m[0], m[1], 0.12, "84,68,42", 0.42, 0.8); // old sweat down the spine
      for (const x of [-0.18, -0.07, 0.06, 0.17]) fold(c, M(x * 0.8, 0.8), M(x * 0.95, 0.55), M(x * 1.15, 0.25), 0.014);
      const l = M(0, 1.2); soft(c, l[0], l[1], 0.26, "0,0,0", 0.35, 0.45);
    });
    const w = M(0.22, 0.02); stain(c, w[0], w[1], 0.05, 1633, 0.45); sore(c, w[0], w[1], 0.032, 1634);
  },
  armDetail(c, at, s) {
    // a faded swallow / anchor sleeve on one arm
    if (s < 0) { strokeP(c, (q) => { const a = at(0.18, 0.02), m = at(0.3, -0.03), b = at(0.42, 0.024); q.moveTo(a[0], a[1]); q.quadraticCurveTo(m[0], m[1], b[0], b[1]); }, "rgba(34,46,52,0.6)", 0.017); const p = at(0.31, 0.006); fillP(c, (q) => blobPath(q, p[0], p[1], 0.022, 0.016, 1650, 0.4, 18), "rgba(34,46,52,0.55)"); }
  },
  head(c, h) {
    skull(c, h, "#8f9783", { beard: "rgba(38,34,28,0.55)", jaw: 1.1 });
    const s = h.s; soft(c, 0, -s * (0.25 + h.up * 0.5), s * 0.75, "40,36,30", 0.62, 0.9); // shaved head
    if (h.up < 0.6) { const a: Pt = [-s * 0.45, -s * 0.05], b: Pt = [-s * 0.1, -s * 0.6]; strokeP(c, (q) => { q.moveTo(a[0], a[1]); q.quadraticCurveTo(-s * 0.35, -s * 0.4, b[0], b[1]); }, "rgba(66,34,28,0.75)", s * 0.09); }
  },
};
const PEOPLE: readonly (readonly [Person, Person])[] = [[husband, wife], [bigBrother, littleBrother], [mother, son]];

// ── rope on the body ──
const sideOf = (i: 0 | 1): -1 | 1 => (i ? 1 : -1);
const V = 0.8; // the rope's place on the back (between ribs and hips)
const waistOf = (p: Person): number => (p.prof.find(([v]) => v === V) as readonly [number, number])[1];
const holdPt = (p: Person): Pt => [p.w + 0.155, 0.1];
const knotAt = (p: Person, r: Rig, h: number): Pt => backMap(r)(h * waistOf(p) * 0.98, V + 0.05);

function rigOf(p: Person, i: 0 | 1, pose: string, k: number): Rig {
  const h = sideOf(i);
  const w0 = walkRig(0.25, h, p.w, holdPt(p));
  if (pose === "rage") { const u = ramp(k, 0, 0.9); return mixRig(w0, rageRig(h, p.w, false), u); }
  if (pose === "berserk") return runRig(k, h, p.w, false);
  if (pose === "dead") return mixRig(w0, deadRig(h, p.w), ramp(k, 0, 1));
  return walkRig(k, h, p.w, holdPt(p));
}
/** Where the line leaves body `i` in its own drawing (x, y, height): the holding hand, or the knot once that hand lets go. */
export function anchorOf(look: number, i: 0 | 1, pose: string, k: number): CordPt {
  const p = PEOPLE[look]![i], r = rigOf(p, i, pose, k), h = sideOf(i);
  const hd = r.hand[i ? 1 : 0], kn = knotAt(p, r, h);
  if (pose === "walk") return [hd[0], hd[1], 0.9];
  const g = pose === "berserk" ? 1 : ramp(k, 0, 0.45);
  return [mix(hd[0], kn[0], g), mix(hd[1], kn[1], g), pose === "dead" ? mix(0.9, 0.05, ramp(k, 0, 0.8)) : 0.92];
}
function body(c: G, look: number, i: 0 | 1, pose: string, k: number): void {
  const p = PEOPLE[look]![i], h = sideOf(i), r = rigOf(p, i, pose, k), st = CORD[look]!;
  const M = backMap(r);
  const wst = waistOf(p), kn = knotAt(p, r, h);
  const sway = pose === "walk" ? Math.sin(k * 6.283 - 0.9) * 0.1 : pose === "berserk" ? Math.sin(k * 6.283 - 0.9) * 0.2 : 0;
  const held = pose === "walk" || (pose !== "berserk" && k < 0.34);
  if (pose === "dead") pool(c, -h * 0.1, 0.16, 0.34, ramp(k, 0.45, 1), p.seed);
  layer(c, "legs", (g) => legs(g, p, r));
  if (p.tail) layer(c, "coat tail", (g) => tailOf(g, p, r, sway));
  const hd = r.hand[i ? 1 : 0];
  layer(c, "line in hand", (g) => {
    if (held) { // from the knot, a loose loop up to the hand that still holds it
      const a: Pt = [kn[0], kn[1]], b: Pt = [hd[0], hd[1]];
      const m: Pt = [mix(a[0], b[0], 0.62) + h * 0.05, mix(a[1], b[1], 0.35) - 0.085];
      const pts: CordPt[] = [];
      for (let q = 0; q <= 14; q++) { const u = q / 14, v = 1 - u; pts.push([v * v * a[0] + 2 * u * v * m[0] + u * u * b[0], v * v * a[1] + 2 * u * v * m[1] + u * u * b[1], 0.2]); }
      drawCord(g, pts, st, false);
    }
  });
  const arms = (g: G): void => { arm(g, p, r, 0); arm(g, p, r, 1); };
  layer(c, "arms", arms);
  layer(c, "neck", (g) => neck(g, p, r));
  layer(c, "body", (g) => torso(g, p, r, true));
  layer(c, "rope round the waist", (g) => {
    const sheet = st.kind === "sheet";
    // shadow it presses into the cloth, then two turns, then the knot on the partner's side
    const turn = (dv: number, w: number): CordPt[] => { const out: CordPt[] = []; for (let q = 0; q <= 16; q++) { const u = q / 8 - 1; const z = M(u * w, V + dv + 0.1 * (1 - u * u)); out.push([z[0], z[1], 0]); } return out; };
    const e = turn(0.04, wst); inside(g, smooth(outlineOf(M, p.prof)), () => strokeP(g, (q) => e.forEach((z, n) => (n ? q.lineTo(z[0], z[1]) : q.moveTo(z[0], z[1]))), "rgba(0,0,0,0.3)", sheet ? 0.12 : 0.095));
    for (const dv of sheet ? [0] : [-0.1, 0.12]) drawCord(g, turn(dv, wst * 1.02), sheet ? { ...st, w: 0.062 } : st, false);
    const kx = (x: number, y: number): CordPt => [kn[0] + h * x, kn[1] + y, 0];
    const s = sheet ? 1.25 : 1;
    if (sheet) {
      for (const [x, y] of [[-0.05, -0.1], [0.0, -0.125]] as const) drawCord(g, [kx(-0.01, 0), kx(x * 0.6, y * 0.6), kx(x, y)], { ...st, w: 0.05 }, false);
      part(g, (q) => blobPath(q, kn[0] - h * 0.005, kn[1], 0.046, 0.04, 1700, 0.1, 28), { base: "#9a917f", lit: "radial", box: [kn[0] - 0.05, kn[1] - 0.05, kn[0] + 0.05, kn[1] + 0.05], hi: 0.35, lo: 0.5, rim: 0.3 });
      fold(g, [kn[0] - 0.03, kn[1] - 0.02], [kn[0], kn[1] + 0.012], [kn[0] + 0.03, kn[1] - 0.012], 0.011);
    } else {
      drawCord(g, [kx(-0.01, 0), kx(-0.03, -0.05), kx(-0.015, -0.1)], st, false); // the tail end
      drawCord(g, [kx(-0.045 * s, 0.022), kx(-0.01, 0.034), kx(0.012, 0.004), kx(-0.012, -0.028), kx(-0.04, -0.01)], st, false);
      drawCord(g, [kx(-0.035, 0.03), kx(-0.008, -0.026)], st, false);
      if (look === 1) { // climbers: the knot is clipped with a steel ring
        g.beginPath(); g.ellipse(kn[0] + h * 0.012, kn[1] + 0.004, 0.027, 0.04, h * 0.5, 0, 6.283); g.strokeStyle = "#141518"; g.lineWidth = 0.019; g.stroke(); g.strokeStyle = "#a2a7ab"; g.lineWidth = 0.0105; g.stroke();
      }
    }
  });
  if (look === 1 && i === 1) layer(c, "backpack", (g) => pack(g, r));
  if (look === 0 && i === 1) layer(c, "handbag", (g) => {
    const z = M(0.2, 1.1);
    T(g, z[0], z[1], r.ht + 0.35 + sway * 0.6, () => {
      part(g, smooth([[-0.05, 0.03], [0.05, 0.03], [0.065, -0.05], [0.045, -0.085], [-0.045, -0.085], [-0.065, -0.05]]), { base: "#6e4839", lit: "top", box: [-0.065, -0.09, 0.065, 0.03], hi: 0.4, lo: 0.5, rim: 0.35, tex: polyTex(1260) });
      strokeP(g, (q) => { q.moveTo(-0.055, -0.02); q.quadraticCurveTo(0, -0.045, 0.055, -0.02); }, "rgba(20,10,8,0.6)", 0.009); fillP(g, (q) => E(q, 0, -0.036, 0.012, 0.01), "#b0a078");
    });
  });
  layer(c, "head", (g) => headAt(g, p, r, 0.106 * (p === son ? 1.08 : p === mother || p === wife ? 0.95 : 1), 0));
}

const pair: Pair = {
  cast: [
    { walk: "walk1", rage: "rage1", run: "berserk1", dead: "dead1", stride: 0.62, runStride: 1.5 },
    { walk: "walk2", rage: "rage2", run: "berserk2", dead: "dead2", stride: 0.62, runStride: 1.5 },
  ],
  anchor: (f, k, look) => anchorOf(look, f.endsWith("2") ? 1 : 0, f.slice(0, -1), f.startsWith("walk") || f.startsWith("berserk") ? Math.floor((((k % 1) + 1) % 1) * 10 + 1e-6) / 10 : k),
  style: (look) => CORD[look]!,
  line: drawLine,
  end(g, x, y, a, look) { // the torn end, frayed
    const st = CORD[look]!;
    g.save(); g.translate(x, y); g.rotate(a); g.strokeStyle = hx(st.col, -0.12); g.lineCap = "round"; g.lineWidth = st.w * 0.3;
    for (const k of [-0.7, -0.25, 0.25, 0.7]) { g.beginPath(); g.moveTo(-0.01, k * st.w * 0.3); g.quadraticCurveTo(0.05, k * 0.03, 0.09, k * 0.075); g.stroke(); }
    g.restore();
  },
};

export const zombie: Zombie = {
  id: "rope", name: "The Chained: the rope",
  idea: "Two evacuees roped themselves together so they wouldn't lose each other in the dark. They still haven't let go.",
  sees: "Two bodies side by side, each with one arm out sideways holding the same line; the line between them is the shape you learn to fear.",
  does: "Two bodies with 40 HP each and 4 m of rope between them. They spread out on both sides of you: when the tight rope sweeps you, it knocks you 1 m. Kill one and the other lets go, rears up for 0.7 s, then runs at you at 4 m/s with the rope dragging behind. Wave 5+, one pair alive.",
  radiusM: 0.35, extentM: 0.95,
  looks: [
    { code: "RP-A", name: "The old couple", note: "He in his wool overcoat and the scarf she knitted, she in a quilted coat, headscarf and handbag. Hemp rope from the garden shed." },
    { code: "RP-B", name: "The two brothers", note: "Same red hair: the big one in a down jacket torn by the bite, the little one under a hiking pack with a rolled mat. Grey climbing rope, clipped with a steel ring." },
    { code: "RP-C", name: "The mother and her grown son", note: "Woken in the night: she in a flowered dressing gown and her bun, he barefoot in his vest and pyjama bottoms, twice her size. The line is torn bed sheets, knotted every half metre." },
  ],
  poses: [
    { id: "pair", label: "Both together", when: "For the pick only: the two bodies close, as they first shuffle in. In the game they are two separate bodies", frames: 10, loop: true },
    { id: "walk1", label: "First body, walking", when: "Moving, while both are alive", frames: 10, loop: true },
    { id: "walk2", label: "Second body, walking", when: "Moving, while both are alive", frames: 10, loop: true },
    { id: "rage1", label: "First body, warning", when: "The second one just died: 0.7 s before it runs", frames: 5 },
    { id: "rage2", label: "Second body, warning", when: "The first one just died: 0.7 s before it runs", frames: 5 },
    { id: "berserk1", label: "First body, berserk", when: "Running at 4 m/s, alone", frames: 10, loop: true },
    { id: "berserk2", label: "Second body, berserk", when: "Running at 4 m/s, alone", frames: 10, loop: true },
    { id: "dead1", label: "First body, death", when: "Killed: falls in 0.5 s, the last frame stays", frames: 5 },
    { id: "dead2", label: "Second body, death", when: "Killed: falls in 0.5 s, the last frame stays", frames: 5 },
  ],
  elements: {
    blood: "Death only. Lies on the street, under everything.",
    legs: "Shoes for the night they left (slippers, bare feet for the ones pulled from bed). On the street, so under all the rest.",
    "coat tail": "Coats and gown hang from the waist, so they cover the legs and are covered by the back. They swing late, behind the hips.",
    "line in hand": "The free rope, from the knot at the waist up to the hand. It hangs outside the coat, but the arm is higher and covers it.",
    arms: "One reaches for you, the other stays out sideways, shut round the rope: they are still holding on to each other. Under the shoulders, over the coat tail.",
    neck: "Shows only when the head is thrown forward or lies on its side. It goes into the collar, so it sits under it.",
    body: "Hunched back in that person's own clothes. The rope gathers the cloth into creases at the waist. The bite is on the shoulder away from the partner, the side nobody watched.",
    "rope round the waist": "Tied over the clothes, so on top of them. The knot sits on the partner's side, where the pull is.",
    backpack: "RP-B's little brother packed for days. Worn over the jacket, high on the shoulders, above the rope.",
    handbag: "RP-A's wife took it along. It hangs from a strap on her outer hip, over the coat.",
    head: "Highest part. Down while they walk; thrown back at the sky in the warning, when the face shows for the first time.",
  },
  actions: [
    sweep(pair, {
      id: "sweep", name: "The rope sweeps you",
      goal: "Two slow bodies spread out, the rope lifts off the street between them: get out from the middle.",
      keys: [[0.2, "together, the rope lies on the street"], [1.4, "they spread out, the slack goes"], [2.3, "tight: the rope is off the street"], [2.78, "it catches the survivor and bends"], [3.15, "knocked 1 m"], [4.4, "they turn in, the rope goes slack"]],
      parts: [["Bodies", "walk forward and apart, always facing where they go; turn in after the hit"], ["Holding arms", "stretched toward each other the whole time"], ["Rope", "slack on the street, then lifts (its shadow slides away from it), bends on the hit, whips back"], ["Survivor", "busy shooting one of them; thrown 1 m in 0.3 s"], ["Dust", "only on the hit and the landing"]],
    }),
    berserk(pair, 1, {
      id: "alone", name: "One dies, the other goes berserk",
      goal: "You killed half of it, and the other half knows: you have 0.7 s.",
      keys: [[0.6, "the survivor shoots one of them"], [1.1, "it falls, reaching for the other"], [1.6, "the other lets go, face to the sky"], [2.1, "it runs, 4 m/s"], [2.5, "the rope drags behind"], [2.95, "on you"]],
      parts: [["The dead one", "falls in 0.5 s with its arm toward its partner"], ["The other", "stops, straightens, both arms torn wide, head back for 0.7 s, then runs low and clawing"], ["Rope", "tears off the dead one during the warning, then follows the runner's path along the street"], ["Survivor", "turns to the second target only after the first falls"]],
    }),
    both(pair, {
      id: "both", name: "How players beat it: both at once",
      goal: "Bring both down together and nobody is left to go berserk.",
      keys: [[0.4, "each survivor takes one"], [1.4, "the first falls"], [1.7, "the second falls before it can react"], [2.6, "still tied"]],
      parts: [["Bodies", "fall 0.2 s apart, each toward the other"], ["Rope", "settles on the street between them, unbroken"], ["Survivors", "one target each"]],
    }),
  ],
  notes: [
    "The game has no enemy made of two bodies yet: the rope needs its own drawing between them and its own hit test.",
    "To decide later: how long after the first death the second one can still die without going berserk. The drawing leaves 0.7 s.",
    "Seen from straight above, a hanging rope is a straight line. Its height shows only by its shadow, so a tight rope and a low one look close at game size.",
  ],
  draw(c, look, pose, k) {
    if (pose === "pair") {
      const D = 0.46;
      const a = anchorOf(look, 0, "walk", k), k2 = (k + 0.4) % 1, b = anchorOf(look, 1, "walk", k2);
      layer(c, "line between them", (g) => { // the spare rope hangs in a bight between the two hands
        const A: Pt = [a[0] + D, a[1]], B: Pt = [b[0] - D, b[1]];
        const pts: CordPt[] = [];
        for (let q = 0; q <= 40; q++) { const u = q / 40, w = 4 * u * (1 - u); const th = Math.PI * u; pts.push([mix(A[0], B[0], (1 - Math.cos(th)) / 2) + (u - 0.5) * -0.34 * w * w + 0.04 * Math.sin(u * 6.28), mix(A[1], B[1], u) - 0.62 * Math.pow(Math.sin(th), 1.0), 0.1]); }
        drawCord(g, pts, CORD[look]!);
      });
      c.save(); c.translate(D, 0); body(c, look, 0, "walk", k); c.restore();
      c.save(); c.translate(-D, 0); body(c, look, 1, "walk", k2); c.restore();
      return;
    }
    body(c, look, pose.endsWith("2") ? 1 : 0, pose.slice(0, -1), k);
  },
};
zombie.elements satisfies Record<string, string>;
(zombie.elements as Record<string, string>)["line between them"] = "The rope itself, on the street, so under both bodies. Drawn by the game between the two; it is in this picture only for the pick.";
