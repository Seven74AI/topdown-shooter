/**
 * Story 15.8, part B: the dog on the leash (designer 2026-12-24: DG-A the shepherd, DG-B the greyhound, DG-C the rottweiler), the
 * game's first four-legged body: trotting, howling when its owner died, galloping, dead on its side. Ported from the
 * picked page, drawn as there but 8 cm further back, so that its middle is the middle its circle has in the game
 * (`docs/art/new-zombies/src/z/dog-body.ts` and `dog.ts`; metres, facing +y; `drawDog` takes the game's convention: `r`
 * px, facing +x). Pure: the bake worker imports it.
 *
 * Driving idea: nobody fed the dog, so ribs, spine and hip bones show; the leash has pulled for days, so the collar has worn a bare
 * ring in its fur, and is dragged round to the owner's side. One bite in the flank away from him.
 */
import { ramp } from "../animSample";
import { artKit } from "./bruteArt";
import { box, hx, inside, mix, mixP, pool, smooth, soft, sore, stain } from "./chainedKit";
import { TAU, el, frame, px, type G, type Pt } from "./newZombieKit";
import type { ChainedPose } from "./chainedArt";
const { mulberry, E, blobPath, fillP, strokeP, part, skinTex, drawLimb } = artKit;

interface Breed {
  seed: number;
  /** Body outline: [u along the spine (0 rump … 1 withers), half width]. Deep chest, narrow waist, hips. */
  prof: readonly (readonly [number, number])[];
  /** Rump and withers y (m), neck length, neck width, skull half-width, head length, muzzle half-width. */
  rump: number; withers: number; neck: number; neckW: number; skull: number; headL: number; muzzle: number;
  legW: number; paw: number;
  coat: string; dark: string; leg: string; pawCol: string; muzzleCol: string;
  ears: "prick" | "rose" | "drop";
  tail: { len: number; w0: number; w1: number; bushy: boolean };
  /** How raggedy the outline is (m). */
  shag: number;
  /** How far the bones push through: ribs, spine, hip bones (0–1). */
  bones: number;
  marks(c: G, B: SpineMap): void;
  collar: { col: string; w: number; studs: boolean };
}
/** Body coordinates: x across (m), u along the spine. */
type SpineMap = (x: number, u: number) => Pt;

interface DogRig {
  rump: Pt; withers: Pt; /** sideways bow of the spine (m) */ bow: number;
  head: Pt; headA: number; /** 0 level … 1 thrown up at the sky (shorter from above) */ up: number; jaw: number; ears: number;
  /** Paws: left fore, right fore, left hind, right hind (left = +x). */
  paw: [Pt, Pt, Pt, Pt]; lift: [number, number, number, number];
  tail: number; tailOut: number; hackles: number;
}
const LEGS = [[1, 1], [-1, 1], [1, 0], [-1, 0]] as const; // [side, fore]

function map(r: DogRig): SpineMap {
  return (x, u) => {
    const k = Math.max(0, Math.min(1, u)), s = Math.sin(Math.PI * k);
    const px0 = mix(r.rump[0], r.withers[0], k) + r.bow * s, py = mix(r.rump[1], r.withers[1], k);
    const dx = r.withers[0] - r.rump[0] + r.bow * Math.PI * Math.cos(Math.PI * k), dy = r.withers[1] - r.rump[1];
    const l = Math.hypot(dx, dy) || 1, over = (u - k) * 0.5;
    return [px0 + (x * dy) / l + (over * dx) / l, py - (x * dx) / l + (over * dy) / l];
  };
}
const legRoot = (B: SpineMap, b: Breed, side: number, fore: number): Pt => B(side * (fore ? b.prof[b.prof.length - 3]![1] * 0.72 : b.prof[2]![1] * 0.72), fore ? 0.86 : 0.13);

function trot(b: Breed, k: number): DogRig {
  // diagonal pairs land together; a dead dog's trot: paws wide, head hanging, hips rolling
  const st = 0.165;
  const cyc = (p: number): [number, number] => { const q = ((p % 1) + 1) % 1; return q < 0.55 ? [1 - (2 * q) / 0.55, 0] : [-Math.cos(((q - 0.55) / 0.45) * Math.PI), Math.sin(((q - 0.55) / 0.45) * Math.PI)]; };
  const sw = Math.sin(k * TAU);
  const ph = [0, 0.5, 0.5, 0];
  const w = Math.max(...b.prof.map((p) => p[1]));
  const f = LEGS.map(([s, fore], i) => { const [y, l] = cyc(k + ph[i]!); return { p: [s * w * (fore ? 0.74 : 0.8), (fore ? b.withers + 0.03 : b.rump + 0.0) + y * st] as Pt, l }; });
  return {
    rump: [-sw * 0.012, b.rump], withers: [sw * 0.012, b.withers], bow: sw * 0.014,
    head: [sw * 0.022, b.withers + b.neck], headA: -sw * 0.1, up: 0, jaw: 0.25, ears: 0,
    paw: f.map((q) => q.p) as DogRig["paw"], lift: f.map((q) => q.l) as DogRig["lift"], tail: Math.sin(k * TAU - 1) * 0.3, tailOut: 0, hackles: 0,
  };
}
function gallop(b: Breed, k: number): DogRig {
  // hinds push together, the body flies out long, the fores land and pull, the spine folds
  const a = k * TAU, open = Math.cos(a); // +1: stretched, −1: folded, hinds past the fores
  const w = Math.max(...b.prof.map((p) => p[1]));
  const s1 = 0.055 * open;
  const rump = b.rump - s1 * 0.9, wi = b.withers + 0.03 + s1;
  const reach = (off: number): number => Math.cos(a + off);
  const f = [
    [w * 0.62, wi + 0.05 + 0.24 * reach(-0.25)], [-w * 0.62, wi + 0.05 + 0.24 * reach(0.35)],
    [w * 1.02, rump + 0.02 - 0.25 * reach(0.2)], [-w * 1.02, rump + 0.02 - 0.25 * reach(-0.35)],
  ] as Pt[];
  const lf = [-0.25, 0.35, 0.2, -0.35].map((o) => Math.max(0, Math.sin(a + o)));
  return {
    rump: [0.01 * Math.sin(a), rump], withers: [-0.008 * Math.sin(a), wi], bow: 0.012 * Math.sin(a),
    head: [-0.01 * Math.sin(a), wi + b.neck * 1.12 + 0.02 * open], headA: 0.05 * Math.sin(a), up: 0, jaw: 1, ears: 1,
    paw: f as DogRig["paw"], lift: lf as DogRig["lift"], tail: 0.18 * Math.sin(a), tailOut: 0.6, hackles: 1,
  };
}
/** The tell: stops dead, legs braced wide, hackles up, head thrown up to howl. */
function howl(b: Breed): DogRig {
  const w = Math.max(...b.prof.map((p) => p[1]));
  return {
    rump: [0.03, b.rump + 0.07], withers: [0, b.withers - 0.03], bow: 0.02, head: [0, b.withers - 0.03 + b.neck * 0.62], headA: 0.1, up: 1, jaw: 1, ears: 1,
    paw: [[w * 1.3, b.withers + 0.1], [-w * 1.3, b.withers + 0.07], [w * 1.35, b.rump - 0.02], [-w * 1.28, b.rump + 0.02]], lift: [0, 0, 0, 0], tail: 0.1, tailOut: 1, hackles: 1,
  };
}
function mixDog(a: DogRig, b: DogRig, t: number): DogRig {
  const go = (p: unknown, q: unknown): unknown => (typeof p === "number" ? mix(p, q as number, t) : (p as unknown[]).map((v, i) => go(v, (q as unknown[])[i])));
  const o: Record<string, unknown> = {};
  for (const k of Object.keys(a) as (keyof DogRig)[]) o[k] = go(a[k], b[k]);
  return o as unknown as DogRig;
}
function dogRig(b: Breed, pose: string, k: number): DogRig {
  if (pose === "gallop") return gallop(b, k);
  if (pose === "rage") return mixDog(trot(b, 0.25), howl(b), ramp(k, 0, 0.8));
  return trot(b, k);
}
/** Where the leash clips on: the ring at the side of the collar, turned to the owner by the pull. `side` +1 = its left. */
function collarPt(b: Breed, r: DogRig, side: number): Pt {
  const w = map(r)(0, 1.02), h = r.head, f = 0.6;
  const a = Math.atan2(h[1] - w[1], h[0] - w[0]) - Math.PI / 2;
  const x = side * (b.neckW * 0.5 + 0.012);
  return [mix(w[0], h[0], f) + x * Math.cos(a), mix(w[1], h[1], f) + x * Math.sin(a)];
}

function paw(c: G, at: Pt, a: number, s: number, col: string, seed: number, lift: number): void {
  c.save(); c.translate(at[0], at[1]); c.rotate(a); const z = s * (1 + lift * 0.08); c.scale(z, z);
  for (const [x, y] of [[-0.62, 0.62], [-0.24, 0.98], [0.24, 0.98], [0.62, 0.62]] as const) {
    fillP(c, (q) => E(q, x * 1.04, y + 0.42, 0.1, 0.26), "#151312"); // claws
    part(c, (q) => E(q, x, y, 0.33, 0.42), { base: col, lit: "radial", box: [x - 0.3, y - 0.4, x + 0.3, y + 0.4], hi: 0.35, lo: 0.4, rim: 0.2, line: 0.9 });
  }
  part(c, (q) => blobPath(q, 0, 0, 0.8, 0.85, seed, 0.05, 24), { base: col, lit: "radial", box: [-0.8, -0.8, 0.8, 0.8], hi: 0.3, lo: 0.45, rim: 0.25, line: 0.9 });
  c.restore();
}
function leg(c: G, b: Breed, B: SpineMap, r: DogRig, i: number): void {
  const [side, fore] = LEGS[i]!;
  const root = legRoot(B, b, side, fore), p = r.paw[i]!;
  // from above: the fore leg folds back at the elbow, the hind leg forward at the knee and back at the hock
  const d = Math.hypot(p[0] - root[0], p[1] - root[1]);
  const mid = mixP(root, p, 0.5);
  const j: Pt = [mid[0] + side * (0.018 + 0.02 * r.lift[i]!), mid[1] + (fore ? -0.03 : 0.035) * (1 - Math.min(1, d / 0.3) * 0.6)];
  const w = b.legW;
  const pts = fore ? [...root, ...j, ...p] : [...root, ...j, ...mixP(j, p, 0.55), ...p];
  const ws = fore ? [w * 1.9, w * 1.25, w * 0.85] : [w * 2.3, w * 1.5, w * 0.9, w * 0.8];
  drawLimb(c, pts, ws, b.leg, b.seed + 10 + i, { knobs: false, tex: skinTex(b.seed + 10 + i, 0.2), hi: 0.24 });
  paw(c, p, side * -0.1, b.paw, b.pawCol, b.seed + 20 + i, r.lift[i]!);
}
/** Clumps of matted fur lying the way fur lies: back from the head, outward from the spine. Few and soft. */
function fur(c: G, b: Breed, B: SpineMap, n: number): void {
  const r = mulberry(b.seed + 5);
  for (let i = 0; i < n; i++) {
    const u = 0.02 + r() * 0.98, s = r() < 0.5 ? -1 : 1, x = s * (0.012 + r() * 0.12);
    const a = B(x, u), l = 0.09 + r() * 0.08, e = B(x + s * (0.012 + r() * 0.022), u - l), m = B(x + s * 0.004, u - l * 0.5);
    strokeP(c, (q) => { q.moveTo(a[0], a[1]); q.quadraticCurveTo(m[0], m[1], e[0], e[1]); }, i % 3 ? `rgba(0,0,0,${0.1 + r() * 0.12})` : "rgba(235,225,205,0.09)", 0.008 + r() * 0.009);
  }
}
function dogBody(c: G, b: Breed, r: DogRig, side: number): void {
  const B = map(r);
  const rs = mulberry(b.seed);
  el(c, "dog legs", (g) => { for (const i of [2, 3, 0, 1]) leg(g, b, B, r, i); });
  el(c, "tail", (g) => tail(g, b, B, r));
  const edge = (s: number): Pt[] => b.prof.slice(0, -1).flatMap(([u, w], i) => {
    const z = (rs() - 0.5) * b.shag * 2, out: Pt[] = [B(s * (w + z), u)];
    const nx = i < b.prof.length - 2 ? b.prof[i + 1] : undefined;
    if (nx && b.shag > 0.004) { out.push(B(s * (mix(w, nx[1], 0.5) + b.shag * 1.1), mix(u, nx[0], 0.42)), B(s * (mix(w, nx[1], 0.6) - b.shag * 0.5), mix(u, nx[0], 0.62))); }
    return out;
  });
  const nk = (s: number): Pt[] => {
    const w = B(0, 1), a = Math.atan2(r.head[1] - w[1], r.head[0] - w[0]) - Math.PI / 2;
    return ([[0.3, 0.66], [0.62, 0.53], [0.95, 0.47]] as const).map(([f, k]) => { const x = s * b.neckW * k; return [mix(w[0], r.head[0], f) + x * Math.cos(a), mix(w[1], r.head[1], f) + x * Math.sin(a)]; });
  };
  const pts = [...edge(1), ...nk(1), ...[...edge(-1), ...nk(-1)].reverse()];
  el(c, "dog body", (g) => {
    const path = smooth(pts);
    part(g, path, { base: b.coat, lit: "radial", box: box(pts), hi: 0.34, lo: 0.6, tex: skinTex(b.seed + 40, 0.35), rim: 0.28 });
    inside(g, path, () => {
      b.marks(g, B);
      fur(g, b, B, b.shag > 0.004 ? 80 : 34);
      // starved: the flanks sink behind the ribs, the hip bones and spine stand up
      for (const s of [-1, 1]) {
        const f = B(s * 0.085, 0.33); soft(g, f[0], f[1], 0.095, "0,0,0", 0.55 * b.bones + 0.15);
        const h = B(s * 0.052, 0.14); soft(g, h[0], h[1], 0.036, "236,230,214", 0.3 * b.bones);
        const sh = B(s * 0.058, 0.88); soft(g, sh[0], sh[1], 0.055, "236,230,214", 0.2);
        for (let i = 0; i < 5; i++) { // rib shadows, curving back
          const u = 0.74 - i * 0.075, wMax = 0.15;
          const a = B(s * 0.028, u + 0.03), m = B(s * 0.08, u + 0.035), e = B(s * wMax, u - 0.045);
          strokeP(g, (q) => { q.moveTo(a[0], a[1]); q.quadraticCurveTo(m[0], m[1], e[0], e[1]); }, `rgba(0,0,0,${0.27 * b.bones})`, 0.016);
          const a2 = B(s * 0.034, u + 0.067), m2 = B(s * 0.08, u + 0.07), e2 = B(s * wMax, u - 0.01);
          strokeP(g, (q) => { q.moveTo(a2[0], a2[1]); q.quadraticCurveTo(m2[0], m2[1], e2[0], e2[1]); }, `rgba(238,230,212,${0.09 * b.bones})`, 0.016);
        }
      }
      for (let i = 0; i < 12; i++) { const p = B(0, 0.05 + i * 0.077); soft(g, p[0], p[1], 0.02, "240,232,214", 0.26 * b.bones); }
      if (r.hackles > 0.05) { // hackles: the mane along the spine stands on end, from the neck to the rump
        const q = mulberry(b.seed + 8);
        for (let i = 0; i < 17; i++) for (const s of [-1, 1]) {
          const u = 0.06 + (i / 16) * 1.0, l = (0.034 + q() * 0.024) * r.hackles, back = 0.075 + q() * 0.05;
          const a = B(s * 0.002, u + 0.05), t = B(s * l, u - back), e = B(s * 0.002, u - 0.035);
          fillP(g, (z) => { z.moveTo(a[0], a[1]); z.quadraticCurveTo((a[0] + t[0]) / 2 + s * 0.012, (a[1] + t[1]) / 2, t[0], t[1]); z.lineTo(e[0], e[1]); z.closePath(); }, i % 2 ? hx(b.dark, -0.3) : hx(b.dark, -0.05));
        }
      }
      // one old bite in the flank away from the owner's side
      const w = B(-side * 0.082, 0.5); stain(g, w[0], w[1], 0.05, b.seed + 50); sore(g, w[0], w[1], 0.03, b.seed + 51, 0.8);
      for (const o of [-0.012, 0.01]) strokeP(g, (q) => { const a = B(-side * 0.064, 0.5 + o * 2), e = B(-side * 0.102, 0.49 + o * 2); q.moveTo(a[0], a[1]); q.lineTo(e[0], e[1]); }, "rgba(176,166,142,0.8)", 0.007);
    });
    g.beginPath(); path(g); g.strokeStyle = "rgba(6,6,7,0.8)"; g.lineWidth = 1.2 * px(); g.stroke();
  });
  el(c, "collar", (g) => collar(g, b, r, side));
  el(c, "dog head", (g) => { g.save(); g.translate(r.head[0], r.head[1]); g.rotate(r.headA); dogHead(g, b, r); g.restore(); });
}
function tail(c: G, b: Breed, B: SpineMap, r: DogRig): void {
  const t = b.tail, a = B(0, 0.04), n = 6;
  const p: number[] = [a[0], a[1]], w: number[] = [t.w0];
  const len = t.len * mix(0.82, 1, r.tailOut);
  for (let i = 1; i <= n; i++) { const u = i / n; p.push(a[0] + r.tail * 0.22 * u * u * (t.len / 0.35), a[1] - len * u); w.push(t.bushy ? mix(t.w0, t.w1, u) + Math.sin(Math.PI * u) * 0.045 : mix(t.w0, t.w1, u)); }
  drawLimb(c, p, w, b.dark, b.seed + 60, { knobs: false, tex: skinTex(b.seed + 60, 0), hi: 0.3 });
  if (t.bushy) for (let i = 1; i < 10; i++) { const u = i / 10, s = i % 2 ? 1 : -1; const x = a[0] + r.tail * 0.22 * u * u, y = a[1] - len * u; strokeP(c, (q) => { q.moveTo(x, y + 0.02); q.quadraticCurveTo(x + s * 0.012, y - 0.03, x + s * 0.026, y - 0.085); }, i % 2 ? "rgba(0,0,0,0.2)" : "rgba(170,150,115,0.2)", 0.014); }
}
function collar(c: G, b: Breed, r: DogRig, side: number): void {
  const w = map(r)(0, 1.02), h = r.head, f = 0.6;
  const a = Math.atan2(h[1] - w[1], h[0] - w[0]) - Math.PI / 2;
  c.save(); c.translate(mix(w[0], h[0], f), mix(w[1], h[1], f)); c.rotate(a);
  const n = b.neckW * 0.5 + 0.006;
  // the fur is worn off in a ring where the collar pulled for days
  strokeP(c, (q) => { q.moveTo(-n, -0.028); q.quadraticCurveTo(0, -0.012, n, -0.028); }, "rgba(86,50,44,0.85)", 0.036);
  const band = (col: string, k: number): void => strokeP(c, (q) => { q.moveTo(-n, 0); q.quadraticCurveTo(0, 0.022, n, 0); }, col, k, "butt");
  band("rgba(8,8,9,0.95)", b.collar.w + 0.01); band(b.collar.col, b.collar.w); band(hx(b.collar.col, 0.16), b.collar.w * 0.3);
  if (b.collar.studs) for (let i = -2; i <= 2; i++) { const x = (i / 2.4) * n; fillP(c, (q) => E(q, x, 0.011 - (x / n) * (x / n) * 0.011, 0.0095, 0.0095), "#0c0d0e"); fillP(c, (q) => E(q, x, 0.012 - (x / n) * (x / n) * 0.011, 0.007, 0.007), "#a9adb0"); }
  // the ring, dragged round to the owner's side
  strokeP(c, (q) => E(q, side * (n + 0.006), 0, 0.017, 0.017), "#0d0e10", 0.013); strokeP(c, (q) => E(q, side * (n + 0.006), 0, 0.017, 0.017), "#9ba0a4", 0.007);
  c.restore();
}
function dogHead(c: G, b: Breed, r: DogRig): void {
  const k = 1 - 0.32 * r.up; // thrown up: the muzzle points at the sky and looks shorter
  const S = b.skull, L = b.headL * k, m = b.muzzle;
  const ear = (s: number): void => {
    const back = r.ears;
    let p: Pt[];
    if (b.ears === "prick") p = [[s * S * 0.3, 0.014], [s * S * mix(0.85, 0.9, back), mix(0.05, -0.02, back)], [s * S * mix(1.72, 1.3, back), mix(0.062, -0.15, back)], [s * S * mix(1.35, 0.7, back), mix(-0.018, -0.085, back)], [s * S * 0.6, -0.05]];
    else if (b.ears === "rose") p = [[s * S * 0.55, 0.01], [s * S * 1.0, -0.012], [s * S * mix(1.35, 0.95, back), -0.058], [s * S * mix(1.0, 0.55, back), -0.1], [s * S * 0.5, -0.035]];
    else p = [[s * S * 0.6, 0.022], [s * S * 1.12, 0.03], [s * S * mix(1.42, 1.34, back), mix(0.055, -0.045, back)], [s * S * 1.2, mix(-0.012, -0.075, back)], [s * S * 0.68, -0.04]];
    part(c, smooth(p), { base: b.dark, lit: "radial", box: box(p), hi: 0.32, lo: 0.45, rim: 0.32, line: 1.1 });
    if (b.ears === "prick" && back < 0.6) { const q0 = p.map((v) => mixP(v, [s * S * 1.0, 0.012], 0.4)); fillP(c, smooth(q0), "rgba(88,58,52,0.75)"); }
  };
  // lower jaw first: when the mouth opens it shows either side of the muzzle, wet and dark, with the teeth
  if (r.jaw > 0.4) {
    const j = r.jaw;
    const p: Pt[] = [[-m * 1.35 * j, L * 0.3], [-m * 1.5 * j, L * 0.62], [-m * 0.95, L * 0.9], [m * 0.95, L * 0.9], [m * 1.5 * j, L * 0.62], [m * 1.35 * j, L * 0.3]];
    part(c, smooth(p), { base: "#3a1c19", lit: "radial", box: box(p), hi: 0.15, lo: 0.5, rim: 0.15, line: 1.2 });
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const y = L * (0.52 + i * 0.13), x = s * m * (1.3 - i * 0.08) * j; fillP(c, (q) => { q.moveTo(x, y - 0.007); q.lineTo(x + s * -0.017, y); q.lineTo(x, y + 0.008); q.closePath(); }, "#c5bca2"); }
  }
  if (b.ears !== "drop") for (const s of [-1, 1]) ear(s);
  const pts: Pt[] = [[0, L * 1.01], [m * 0.8, L * 0.985], [m * 1.08, L * 0.86], [m * 1.06, L * 0.6], [m * 1.2, L * 0.44], [S * 0.97, L * 0.23], [S, L * 0.02], [S * 0.72, -L * 0.24], [0, -L * 0.32], [-S * 0.72, -L * 0.24], [-S, L * 0.02], [-S * 0.97, L * 0.23], [-m * 1.2, L * 0.44], [-m * 1.06, L * 0.6], [-m * 1.08, L * 0.86], [-m * 0.8, L * 0.985]];
  const path = smooth(pts);
  part(c, path, { base: b.coat, lit: "radial", box: box(pts), hi: 0.36, lo: 0.5, rim: 0.32, tex: skinTex(b.seed + 70, 0.2), line: 1.3 });
  inside(c, path, () => {
    soft(c, 0, L * 0.8, m * 2.3, rgb(b.muzzleCol), 0.95, 1.25);
    soft(c, 0, -L * 0.08, S * 0.85, rgb(b.dark), 0.5);
    strokeP(c, (q) => { q.moveTo(0, -L * 0.22); q.lineTo(0, L * 0.3); }, "rgba(0,0,0,0.28)", 0.012); // furrow
    for (const s of [-1, 1]) {
      soft(c, s * S * 0.62, -L * 0.02, S * 0.36, "240,232,214", 0.16); // cheek bones
      soft(c, s * S * 0.52, L * 0.27, S * 0.42, "10,8,8", 0.75); // sunken socket
      fillP(c, (q) => E(q, s * S * 0.55, L * 0.285, S * 0.15, S * 0.12, s * 0.5), "#c6cbbd"); // clouded eye
      fillP(c, (q) => E(q, s * S * 0.56, L * 0.29, S * 0.055, S * 0.055), "#5c6058");
    }
    // the bridge of the nose wrinkles in the snarl
    if (r.jaw > 0.6) for (const y of [0.5, 0.58]) strokeP(c, (q) => { q.moveTo(-m * 0.7, L * y); q.quadraticCurveTo(0, L * (y - 0.05), m * 0.7, L * y); }, "rgba(0,0,0,0.4)", 0.007);
    fillP(c, (q) => blobPath(q, m * 0.4, L * 0.72, m * 0.6, m * 0.9, b.seed + 71, 0.4, 20), "rgba(48,14,11,0.55)"); // old blood on the lips
  });
  if (b.ears === "drop") for (const s of [-1, 1]) ear(s);
  part(c, (q) => blobPath(q, 0, L * 0.965, m * 0.5, m * 0.4, b.seed + 72, 0.05, 20), { base: "#1b1918", lit: "radial", box: [-m * 0.5, L * 0.9, m * 0.5, L * 1.05], hi: 0.55, lo: 0.4, rim: 0.4, line: 0.9 });
}
const rgb = (h: string): string => { const n = parseInt(h.slice(1), 16); return `${n >> 16},${(n >> 8) & 255},${n & 255}`; };

/** Dead on its side, seen from above: now the whole profile shows. The legs point to the owner's side. `k`: legs settle, blood spreads. */
function deadDog(c: G, b: Breed, side: number, k: number): void {
  c.save();
  if (side < 0) c.scale(-1, 1); // drawn with the belly and legs toward +x
  const R = b.rump, W = b.withers, L = W - R;
  const ch = b.prof[b.prof.length - 3]![1], wa = Math.min(...b.prof.slice(2, -2).map((p) => p[1]));
  pool(c, 0.02, R + L * 0.55, 0.24, k, b.seed + 90);
  const stiff = mix(0.6, 1, k);
  const lg = (c: G, root: Pt, j: Pt, h: Pt, p: Pt, w: number, dark: boolean, i: number, hind: boolean): void => {
    const at = (q: Pt): Pt => [mix(root[0], q[0], stiff), mix(root[1] - 0.03, q[1], stiff)];
    const col = dark ? hx(b.leg, -0.28) : b.leg;
    drawLimb(c, [...root, ...at(j), ...at(h), ...at(p)], hind ? [w * 3, w * 2, w * 0.95, w * 0.85] : [w * 2.4, w * 1.4, w * 0.95, w * 0.85], col, b.seed + 91 + i, { knobs: false, tex: skinTex(b.seed + 91 + i, 0.2) });
    const e = at(p), a = at(h); paw(c, e, Math.atan2(e[1] - a[1], e[0] - a[0]) - Math.PI / 2, b.paw * 0.9, dark ? hx(b.pawCol, -0.28) : b.pawCol, b.seed + 95 + i, 0);
  };
  const lw = b.legW;
  const fr: Pt = [ch * 0.35, W - 0.05], hr: Pt = [0.03, R + 0.1];
  el(c, "dog legs", (g) => {
    lg(g, fr, [ch + 0.05, W + 0.03], [ch + 0.17, W + 0.06], [ch + 0.27, W + 0.1], lw, true, 0, false);
    lg(g, hr, [ch + 0.02, R + 0.18], [ch + 0.08, R + 0.05], [ch + 0.2, R + 0.0], lw, true, 1, true);
  });
  el(c, "tail", (g) => {
    const t = b.tail, p: number[] = [], w: number[] = [];
    for (let i = 0; i <= 6; i++) { const u = i / 6; p.push(-0.03 + 0.12 * u * u * (t.len / 0.35), R + 0.02 - t.len * 0.9 * u); w.push(t.bushy ? mix(t.w0, t.w1, u) + Math.sin(Math.PI * u) * 0.05 : mix(t.w0, t.w1, u)); }
    drawLimb(g, p, w, b.dark, b.seed + 60, { knobs: false, tex: skinTex(b.seed + 60, 0), hi: 0.28 });
  });
  const y = (u: number): number => R + L * u;
  const pts: Pt[] = [[-0.03, y(-0.02)], [-0.085, y(0.1)], [-0.1, y(0.35)], [-0.095, y(0.7)], [-0.1, y(0.95)], [-0.05, y(1.1)], [0.05, y(1.08)], [ch * 1.02, y(0.9)], [ch * 1.12, y(0.72)], [ch * 0.85, y(0.5)], [wa * 0.75, y(0.3)], [wa * 0.95, y(0.12)], [0.04, y(0)]];
  const path = smooth(pts);
  const hd: Pt = [0.03, W + b.neck * 1.02];
  el(c, "dog body", (g) => {
    drawLimb(g, [-0.02, W - 0.02, 0.0, W + b.neck * 0.5, ...hd], [b.neckW * 1.6, b.neckW * 1.3, b.neckW * 1.1], b.coat, b.seed + 31, { knobs: false, tex: skinTex(b.seed + 31, 0.3) });
    part(g, path, { base: b.coat, lit: "radial", box: box(pts), hi: 0.3, lo: 0.55, tex: skinTex(b.seed + 40, 0.35), rim: 0.26 });
    inside(g, path, () => {
      strokeP(g, (q) => { q.moveTo(-0.1, y(0)); q.quadraticCurveTo(-0.11, y(0.5), -0.09, y(1.1)); }, hx(b.dark, 0), 0.115); // the dark back
      soft(g, ch * 0.8, y(0.32), 0.09, "0,0,0", 0.5);
      for (let i = 0; i < 6; i++) { const u = 0.84 - i * 0.075; for (const [o, col, w] of [[0, `rgba(0,0,0,${0.28 * b.bones + 0.04})`, 0.014], [0.03, `rgba(238,230,212,${0.09 * b.bones})`, 0.013]] as const) strokeP(g, (q) => { q.moveTo(-0.05, y(u + o + 0.05)); q.quadraticCurveTo(ch * 0.5, y(u + o + 0.02), ch * 0.95, y(u + o - 0.1)); }, col, w); }
      soft(g, -0.01, y(0.13), 0.06, "240,232,214", 0.2); soft(g, 0.0, y(0.9), 0.07, "240,232,214", 0.18);
      stain(g, 0.02, y(0.5), 0.06, b.seed + 50); sore(g, 0.02, y(0.5), 0.032, b.seed + 51, 0.8);
    });
    g.beginPath(); path(g); g.strokeStyle = "rgba(6,6,7,0.8)"; g.lineWidth = 1.2 * px(); g.stroke();
  });
  el(c, "dog legs", (g) => {
    lg(g, fr, [ch * 0.9, W - 0.07], [ch + 0.12, W - 0.02], [ch + 0.25, W - 0.03], lw, false, 2, false);
    lg(g, hr, [wa * 0.6 + 0.05, R + 0.17], [ch + 0.0, R - 0.02], [ch + 0.13, R - 0.09], lw, false, 3, true);
  });
  el(c, "collar", (g) => { const n = b.neckW * 0.62, cy = W + b.neck * 0.55; strokeP(g, (q) => { q.moveTo(-n, cy + 0.01); q.lineTo(n, cy - 0.01); }, "rgba(8,8,9,0.95)", b.collar.w + 0.01, "butt"); strokeP(g, (q) => { q.moveTo(-n, cy + 0.01); q.lineTo(n, cy - 0.01); }, b.collar.col, b.collar.w, "butt"); });
  el(c, "dog head", (g) => {
    g.save(); g.translate(hd[0], hd[1]); g.rotate(-0.55); // profile, nose toward the owner
    const H = b.headL, S = b.skull, m = b.muzzle;
    const jaw: Pt[] = [[S * 0.3, H * 0.1], [m * 1.5, H * 0.45], [m * 1.95, H * 0.8], [m * 1.3, H * 0.84], [m * 0.2, H * 0.4]];
    part(g, smooth(jaw), { base: hx(b.coat, -0.2), lit: "radial", box: box(jaw), hi: 0.25, lo: 0.5, line: 1.2 });
    const p: Pt[] = [[-S * 0.75, -H * 0.18], [-S * 0.95, H * 0.05], [-S * 0.7, H * 0.3], [-m * 0.75, H * 0.45], [-m * 0.7, H * 0.85], [0, H * 1.0], [m * 0.85, H * 0.88], [m * 0.85, H * 0.5], [S * 0.75, H * 0.2], [S * 0.7, -H * 0.12], [0, -H * 0.3]];
    const hp = smooth(p);
    part(g, hp, { base: b.coat, lit: "radial", box: box(p), hi: 0.34, lo: 0.5, rim: 0.3, tex: skinTex(b.seed + 70, 0.2), line: 1.3 });
    inside(g, hp, () => { soft(g, 0, H * 0.8, m * 2.2, rgb(b.muzzleCol), 0.9, 1.2); soft(g, -S * 0.25, H * 0.27, S * 0.3, "10,8,8", 0.7); fillP(g, (q) => E(q, -S * 0.25, H * 0.27, S * 0.12, S * 0.08), "#8e9288"); });
    fillP(g, (q) => blobPath(q, -m * 0.2, H * 0.96, m * 0.42, m * 0.35, 3, 0.05, 16), "#1b1918");
    const e: Pt[] = b.ears === "prick" ? [[-S * 0.5, -0.01], [-S * 0.2, 0.03], [S * 0.1, -0.02], [-S * 0.5, -0.13]] : b.ears === "rose" ? [[-S * 0.4, 0.0], [0, 0.0], [-S * 0.1, -0.09]] : [[-S * 0.5, 0.0], [S * 0.15, 0.02], [S * 0.35, -0.075], [-S * 0.25, -0.085]];
    part(g, smooth(e), { base: b.dark, lit: "radial", box: box(e), hi: 0.3, lo: 0.45, rim: 0.3, line: 1.1 });
    g.restore();
  });
  c.restore();
}
/** The leash end of a dead dog, in its drawing. */
const deadCollarPt = (b: Breed, side: number): Pt => [side * (b.neckW * 0.62 + 0.005), b.withers + b.neck * 0.55];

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

/** The page's names of its poses. */
const POSE = { walk: "trot", rage: "rage", berserk: "gallop", dead: "dead" } as const;
/** It is drawn this far back (m): nose and rump are as far from the middle, where its long body is hit (`chainedDog.ts`). */
const BACK_M = 0.08;
/** Dog `v` (0 = DG-A), `k` (0 to 1) of the way through `pose`: `r` px = the 0.35 m radius, facing +x. */
export function drawDog(c: G, r: number, v: number, pose: ChainedPose, k: number): void {
  frame(c, r, 0.35, () => {
    c.translate(0, -BACK_M);
    dog(c, v, POSE[pose], k);
  });
}
/** As `chainedPoints`: where the leash leaves the ring of its collar (m ahead, to its right, height), and how far ahead its eyes are. */
export function dogPoints(v: number, pose: ChainedPose, k: number, out: { [i: number]: number }, at = 0): void {
  const b = DOGS[v] as Breed;
  const rig = pose === "dead" ? fall(b, Math.min(k, 0.45)) : dogRig(b, POSE[pose], k);
  const p = pose === "dead" && k >= 0.45 ? deadCollarPt(b, 1) : collarPt(b, rig, 1);
  out[at] = p[1] - BACK_M;
  out[at + 1] = -p[0];
  out[at + 2] = pose === "dead" ? mix(0.5, 0.08, ramp(k, 0, 0.6)) : 0.55;
  out[at + 3] = rig.head[1] - BACK_M + b.headL * (1 - 0.32 * rig.up) * 0.285;
}
