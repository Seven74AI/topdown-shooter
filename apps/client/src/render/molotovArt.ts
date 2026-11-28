import { fbm } from "./city/groundDamageArt";

/**
 * Story 9.18 (MO-R, designer 2026-11-28): the Molotov cone's ART geometry, shared by the proposal card
 * (`docs/art/photoreal-5/src/fire-r2.ts`, which bakes the atlas textures from it) and the game's view (which places the
 * flames on the same fuel spots). Moved here unchanged from the card so there is one source.
 *
 * The art is baked at the designer's numbers (`MO_R`); the sim's shape comes from `consumables.json › molotovs.cone`
 * (`hazards/molotovCone.ts`). `molotovArt.test.ts` checks that the two are the same teardrop (M-A: the fire is drawn
 * where it burns), so a balance change of the cone fails a test until the art is re-baked.
 *
 * Bake-time code (allocates): call once per view, never per frame.
 */
/** looks.html `molEnv`: the fire fades over its last 0.6 s (the card's and the game's). */
export const MOLOTOV_FADE_S = 0.6;

/** The card's deterministic random (`kit.ts › rng`, mulberry32), copied so the spots are the card's to the bit. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const MO_R = { reach0: 2, reach1: 4.5, growS: 1.0, halfDeg: 35, back1: 0.8, durS: 4 } as const;
const SIN_A = Math.sin((MO_R.halfDeg * Math.PI) / 180);
/** Full-size shape: back radius r0 at the impact, front radius r1 at d ahead (d + r1 = reach1). */
export const SH_D = (MO_R.reach1 - MO_R.back1) / (1 + SIN_A); // 2.35 m
export const SH_R0 = MO_R.back1; // 0.8 m
export const SH_R1 = SH_R0 + SH_D * SIN_A; // 2.15 m
const SB = (SH_R0 - SH_R1) / SH_D;
const SA = Math.sqrt(1 - SB * SB);
/**
 * Signed distance (m) from (x, y) to the full-size teardrop (x along the throw from the impact); < 0 inside. The
 * "uneven capsule" (Inigo Quilez): exact, a few multiplies, no allocation. It is also the sim's test the story would
 * use: a body of radius r burns when `sdCone(p / k) * k < r` (k = reach / reach1).
 */
export function sdCone(x: number, y: number): number {
  const px = Math.abs(y);
  const py = x;
  const k = -SB * px + SA * py;
  if (k < 0) return Math.hypot(px, py) - SH_R0;
  if (k > SA * SH_D) return Math.hypot(px, py - SH_D) - SH_R1;
  return SA * px + SB * py - SH_R0;
}
export interface Blob {
  x: number;
  y: number;
  r: number;
  th: number;
  d: number;
}
/** Half-width of the full-size teardrop at x (m from the impact, along the throw): its outline seen from the axis. */
export function halfW(x: number): number {
  if (x <= -SH_R0) return 0;
  // the widest |y| still inside, by bisection on the signed distance (bake only)
  let lo = 0;
  let hi = SH_R1 + 0.1;
  if (sdCone(x, 0) >= 0) return 0;
  for (let i = 0; i < 18; i++) {
    const m = (lo + hi) / 2;
    if (sdCone(x, m) < 0) lo = m;
    else hi = m;
  }
  return lo;
}
/**
 * How much fuel lies at (x, y) at full size, 0 … 1: a thick puddle where the bottle broke, a sheet thrown forward
 * that thins toward its sides and front, a ragged edge 0.12–0.45 m inside the zone's edge (noise), dry islands.
 */
export function fuelAt(x: number, y: number): number {
  const sd = sdCone(x, y);
  const n = fbm(x * 1.6 + 7, y * 1.6 + 3, 512, 4);
  const margin = 0.12 + 0.33 * n;
  if (sd > -margin) return 0;
  const hw = Math.max(0.3, halfW(x));
  const side = Math.min(1, Math.abs(y) / hw);
  const puddle = Math.max(0, 1 - Math.hypot(x * 0.9, y) / 0.75);
  const sheet = (1 - side * side) * (1 - Math.max(0, x) / 6.5);
  const edge = Math.min(1, (-sd - margin) / 0.18); // soft ragged rim
  const islands = fbm(x * 3.1 + 11, y * 3.1 + 5, 513, 3);
  const th = Math.max(puddle, 0.3 + 0.62 * sheet) * edge * (islands < 0.28 ? islands / 0.28 : 1);
  return Math.max(0, Math.min(1, th + (n - 0.5) * 0.25));
}
/** Flame spots: points on the fuel at full size, with how much fuel is there (th) and their distance (d). */
export function splashR(): Blob[] {
  const r = mulberry32(5121);
  const out: Blob[] = [];
  for (let i = 0; out.length < 260 && i < 6000; i++) {
    const x = -SH_R0 + r() * (MO_R.reach1 + SH_R0);
    const y = (r() * 2 - 1) * SH_R1;
    const th = fuelAt(x, y);
    if (th < 0.18 || r() > th) continue;
    out.push({ x, y, r: 0.18, th, d: Math.hypot(x, y) });
  }
  return out;
}

/** Every MO-R texture spans this box at full size (m from the impact; x = the throw). */
export const BOX = { x0: -0.9, x1: 4.6, y0: -2.3, y1: 2.3 };
export const BPXM = 40;
