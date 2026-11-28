import { GRENADE_FRAME_M, MOLOTOV_FRAME_M, MOLOTOV_RAG_X_M } from "./city/throwArt";
import { ROUND_W_M } from "./city/blastFxAtlas";
import { fireFlicker, WIND_X, WIND_Y } from "./city/fireParticles";
import { FLAME_STEPS } from "./city/fireSprites";
import type { FxSink } from "./fx/fxSink";

/**
 * Story 9.17 (designer picks 2026-11-28, `docs/art/photoreal-decisions.md` › FX group 5): the `fire` family's
 * layouts, Phaser-free. Each function is a card's `draw()` from `docs/art/photoreal-5/src/` ported to the game: it
 * places sprites of the `fire` atlas (`FIRE_FRAMES`) into sinks (one per depth/blend layer), statelessly from the time
 * and a seed, with no allocation (`hash` replaces the page's `rng` closures).
 *
 * - EX1-G (`fire-g.ts › ex1G`): the launcher blast;
 * - EX2-A (`fire.ts › blastA`): the mine / hand-grenade blast's particles (today's `BlastParticles`, take A's pictures);
 * - GR-R (`fire-r2.ts › grR`, `moR` bottle): the items in flight and their shadow blobs;
 * - FI-R (`fire-car.ts › carLook("R")`): the car fire;
 * - FS-A (`fire.ts › fsLook("A")`): the flame streams' pictures, pilot light and soot wisps.
 */
export const FIRE_FX_FAMILY = "fire";

/** The page's rings and zones are baked with their edge at 96 % of the half size. */
export const EDGE = 0.96;
/** Take A's flame steps (white-hot → red-brown) and variants. */
export const FLAME_A_STEPS = 6;
export const FLAME_A_VARIANTS = 4;

const names: string[] = [];
const add = (n: string): number => names.push(n) - 1;
const range = (n: number, f: (i: number) => string): number => {
  const first = names.length;
  for (let i = 0; i < n; i++) add(f(i));
  return first;
};
/** Frame indices into `FIRE_FRAMES`. */
export const FR = {
  spark: add("fx_fire_spark_0"),
  flash: add("fx_fire_flash_0"),
  pool: add("fx_fire_pool_0"),
  scorch: add("fx_fire_scorch_0"),
  scorchGlow: add("fx_fire_scorchglow_0"),
  round: add("fx_fire_round_0"),
  roundShCrisp: add("fx_fire_roundshadow_crisp"),
  roundShSoft: add("fx_fire_roundshadow_soft"),
  heat: add("fx_fire_heat_0"),
  heatLine: add("fx_fire_heatline_0"),
  stain: add("fx_fire_stain_0"),
  fuel: add("fx_fire_fuel_0"),
  flame0: range(FLAME_A_STEPS * FLAME_A_VARIANTS, (i) => `fx_fire_flame${Math.floor(i / FLAME_A_VARIANTS)}_${i % FLAME_A_VARIANTS}`),
  torch0: range(4, (i) => `fx_fire_torch_${i}`),
  soot0: range(9, (i) => `fx_fire_soot${Math.floor(i / 3)}_${i % 3}`),
  dust0: range(9, (i) => `fx_fire_dust${Math.floor(i / 3)}_${i % 3}`),
  chunk0: range(6, (i) => `fx_fire_chunk_${i}`),
  chunkShadow0: range(6, (i) => `fx_fire_chunkshadow_${i}`),
  front0: range(3, (i) => `fx_fire_front_${i}`),
  hand0: range(3, (i) => `fx_fire_hand_${i}`),
  handShCrisp0: range(3, (i) => `fx_fire_handshadow${i}_crisp`),
  handShSoft0: range(3, (i) => `fx_fire_handshadow${i}_soft`),
  bottle0: range(3, (i) => `fx_fire_bottle_${i}`),
  bottleShCrisp0: range(3, (i) => `fx_fire_bottleshadow${i}_crisp`),
  bottleShSoft0: range(3, (i) => `fx_fire_bottleshadow${i}_soft`),
} as const;
/** Every frame the game draws from the `fire` atlas (index = `FR`). */
export const FIRE_FRAMES: readonly string[] = names;

/** A flame of take A: step 0 (white-hot) … 5 (red-brown), variant 0–3. */
export const flameF = (step: number, v: number): number => FR.flame0 + (step < 0 ? 0 : step > FLAME_A_STEPS - 1 ? FLAME_A_STEPS - 1 : step) * FLAME_A_VARIANTS + (v & 3);
/** Lit soot / lit concrete dust: tone 0 (young) … 2 (old), variant 0–2. */
export const sootF = (tone: number, v: number): number => FR.soot0 + Math.min(2, Math.max(0, tone)) * 3 + (v % 3);
export const dustF = (tone: number, v: number): number => FR.dust0 + Math.min(2, Math.max(0, tone)) * 3 + (v % 3);

/** The page's hash (fire-gkit.ts): a stateless [0, 1) of an integer. */
export function hash(n: number): number {
  let x = (n | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}
/** A seeded stream without a closure (the page's `rng(seed)` per cycle): `rs(seed)` then `rn()`. */
let rState = 0;
const rs = (seed: number): void => {
  rState = Math.imul(seed | 0, 0x2545f491) ^ 0x6d2b79f5;
};
const rn = (): number => hash(rState++);

const easeOut = (x: number): number => 1 - Math.pow(1 - (x < 0 ? 0 : x > 1 ? 1 : x), 3);
/** The street's wind, normalised (fireParticles 0.55, 0.32). */
const WL = Math.hypot(WIND_X, WIND_Y);
export const WIND_UX = WIND_X / WL;
export const WIND_UY = WIND_Y / WL;
const WIND_ANG = Math.atan2(WIND_UY, WIND_UX);

/* ======================================= EX1-G ======================================= */

/** EX1-G's times (s): flash, the front reaching R, the front gone, the light pool gone, the whole look. */
export const EX1 = {
  flashS: 0.08,
  frontS: 0.12,
  frontEndS: 0.42,
  poolS: 0.5,
  emberS: 1.52,
  lifeS: 3.2,
} as const;

export interface Ex1Sinks {
  /** Embers in the fresh scorch (ADD, on the ground). */
  scorchGlow: FxSink;
  /** The light pool to R (ADD). */
  pool: FxSink;
  /** Soot (normal, under the bodies). */
  smoke: FxSink;
  /** The chunks' shadows (normal, on the ground). */
  chunkShadow: FxSink;
  /** The chunks (normal, over the bodies). */
  chunk: FxSink;
  /** The fireball's flames (ADD). */
  flame: FxSink;
  /** The blast front (ADD). */
  front: FxSink;
  /** The flash (ADD). */
  flash: FxSink;
}

/** The front's radius at age t (reaches R exactly at `EX1.frontS`). */
export const ex1FrontR = (t: number, R: number): number => R * easeOut(t / EX1.frontS);
/** The front's alpha at age t (0.75 while it grows, cooling out by ≈ 0.35 s). */
export const ex1FrontAlpha = (t: number): number => (t >= EX1.frontEndS ? 0 : t < EX1.frontS ? 0.75 : Math.max(0, 0.75 - (t - EX1.frontS) / 0.3));
/** The front's temperature step at age t: white, orange, red-brown. */
export const ex1FrontStep = (t: number): number => (t < 0.08 ? 0 : t < 0.2 ? 1 : 2);

/**
 * EX1-G at age `t` s of a blast of radius `R` at (x, y), `seed` per blast, `low` = `?fx=low` (13 flames, 4 smoke).
 * The scorch itself is the view's (it lives 30 s in `Explosions`' scorch slots).
 */
export function layoutEx1(t: number, x: number, y: number, R: number, seed: number, low: boolean, s: Ex1Sinks): void {
  if (t < 0 || t > EX1.lifeS) return;
  if (t < EX1.emberS) {
    const ea = t < 0.12 ? t / 0.12 : Math.max(0, 1 - (t - 0.12) / 1.4);
    s.scorchGlow.put(FR.scorchGlow, x, y, R * 1.2, -1, 0.7, ea * 0.85);
  }
  if (t < EX1.poolS) s.pool.put(FR.pool, x, y, 2 * R, -1, 0, 0.9 * (t < 0.05 ? 1 : Math.max(0, 1 - (t - 0.05) / 0.45)));
  // soot rising from the centre, downwind (may drift past R)
  const nSmoke = low ? 4 : 8;
  for (let k = 0; k < nSmoke; k++) {
    const born = 0.1 + hash(k * 7 + seed) * 0.2;
    const life = 2.6 + hash(k * 3 + 1) * 0.6;
    const a = (t - born) / life;
    if (a < 0 || a > 1) continue;
    const ang = hash(k * 11 + 5 + seed) * Math.PI * 2;
    const r0 = R * 0.45 * hash(k * 13 + 2);
    const dd = a * life * 0.6;
    s.smoke.put(sootF(Math.floor(a * 3), k), x + Math.cos(ang) * r0 + WIND_UX * dd, y + Math.sin(ang) * r0 + WIND_UY * dd - a * 0.4, 1.2 + a * 2.0, -1, k + a, Math.min(1, a / 0.06) * (1 - a * 0.9));
  }
  // six chunks hop out and land on their own shadows inside R
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + hash(k + seed * 17) * 0.8;
    const land = R * (0.45 + 0.4 * hash(k * 5 + 3));
    const tl = 0.4 + 0.2 * hash(k * 9);
    ex1Chunk(t, x, y, k, a, land, tl, 0.5, 0.22, 2.4, s);
  }
  // the fireball: flames thrown out, their bright part 5 cm inside R, cooling by temperature
  const n = low ? 13 : 26;
  const grow = easeOut(t / EX1.frontS);
  for (let k = 0; k < n; k++) {
    const life = 0.35 + hash(k * 31 + 7) * 0.35;
    const age = t / life;
    if (age >= 1) continue;
    const ang = (k / n) * Math.PI * 2 + hash(k * 17 + seed) * 0.6;
    const f = k % 2 === 0 ? 0.1 + 0.45 * hash(k * 3) : 0.5 + 0.45 * hash(k * 5 + 1);
    let d = f * R * grow;
    let size = (1.0 + 0.7 * hash(k * 7 + 2)) * (0.6 + 0.4 * grow) * Math.sin(Math.PI * Math.min(1, age * 1.1 + 0.08)) ** 0.6;
    d += WIND_UX * age * 0.15;
    if (d + size * 0.45 > R - 0.05) size = Math.max(0, (R - 0.05 - d) / 0.45);
    if (size < 0.05) continue;
    s.flame.put(flameF(Math.min(5, Math.floor(age * 5.5)), k), x + Math.cos(ang) * d, y + Math.sin(ang) * d, size * 0.9, size, ang + Math.PI / 2 + (hash(k * 37) - 0.5) * 1.6, (1 - age * 0.4) * 0.8);
  }
  if (t < EX1.frontEndS) {
    const a = ex1FrontAlpha(t);
    if (a > 0) s.front.put(FR.front0 + ex1FrontStep(t), x, y, (2 * ex1FrontR(t, R)) / EDGE, -1, seed, a);
  }
  if (t < EX1.flashS) s.flash.put(FR.flash, x, y, R * 1.7 * (0.75 + 0.25 * (t / EX1.flashS)), -1, 0, 1 - t / EX1.flashS);
}

function ex1Chunk(t: number, cx: number, cy: number, k: number, a: number, land: number, tl: number, h: number, size: number, fadeAt: number, s: Ex1Sinks): void {
  const u = Math.min(1, t / tl);
  const d = land * easeOut(u * 0.6 + 0.4 * u * u);
  const z = 4 * h * u * (1 - u);
  const x = cx + Math.cos(a) * d;
  const y = cy + Math.sin(a) * d;
  const alpha = t < fadeAt ? 1 : Math.max(0, 1 - (t - fadeAt) / 0.6);
  if (alpha <= 0) return;
  const rot = k * 1.7 + (u < 1 ? t * (6 + k) : tl * (6 + k));
  // the page draws the shadow `sh.width / ch.width` wider: its canvas carries a 4 px blur margin (the frame's own sw)
  s.chunkShadow.put(FR.chunkShadow0 + (k % 6), x + 0.02 + z * 0.35, y + 0.03 + z * 0.45, size * (CHUNK_SHADOW_K[k % 6] as number), -1, rot, alpha * Math.max(0.25, 0.75 - z * 0.3));
  s.chunk.put(FR.chunk0 + (k % 6), x, y - z * 0.15, size * (1 + z * 0.3), -1, rot, alpha);
}
/**
 * Per chunk: its shadow's canvas width over the chunk's (the page's shadow canvas is the chunk's + 8 px of blur
 * margin), so the shadow's dark body matches the chunk (the page's `size * sh.width / ch.width`). ≈ 54 / 46 until the
 * view sets the atlas's own page sizes (`setChunkShadowK`).
 */
export const CHUNK_SHADOW_K = new Float32Array(6).fill(54 / 46);
export function setChunkShadowK(k: number, shadowW: number, chunkW: number): void {
  if (k >= 0 && k < 6 && chunkW > 0 && shadowW > 0) CHUNK_SHADOW_K[k] = shadowW / chunkW;
}

/* ======================================= EX2-A ======================================= */

/** Particle kinds (`grenadeFx.ts` P_*), repeated so this file stays free of the sim's pools. */
const K_FLAME = 1;
const K_SMOKE = 2;
const K_EMBER = 3;
const K_DEBRIS = 4;
const K_DUST = 5;
export interface Ex2Sinks {
  smoke: FxSink;
  chunkShadow: FxSink;
  chunk: FxSink;
  flame: FxSink;
  ember: FxSink;
}
/** One `BlastParticles.draw` result. */
export interface Ex2Particle {
  x: number;
  y: number;
  w: number;
  h: number;
  rot: number;
  alpha: number;
  variant: number;
  t: number;
}

/**
 * EX2-A (`fire.ts › blastA`, shockwave): one of today's particles in take A's pictures. `slot` picks the chunk; `z`
 * is the chunk's height (its shadow is pushed down-right by it and meets it on landing).
 */
export function layoutEx2Particle(kind: number, slot: number, z: number, d: Ex2Particle, s: Ex2Sinks): void {
  if (kind === K_SMOKE || kind === K_DUST) {
    const tone = Math.min(2, Math.floor(d.t * 3));
    s.smoke.put(kind === K_SMOKE ? sootF(tone, d.variant) : dustF(tone, d.variant), d.x, d.y, d.w * 1.05, d.h * 1.05, d.rot, Math.min(0.85, d.alpha * 1.25));
  } else if (kind === K_DEBRIS) {
    const c = slot % 6;
    const gy = d.y + z * 0.15; // the ground under the lifted chunk
    s.chunkShadow.put(FR.chunkShadow0 + c, d.x + 0.02 + z * 0.35, gy + 0.03 + z * 0.45, d.w * 1.4 * (CHUNK_SHADOW_K[c] as number), -1, d.rot, d.alpha * Math.max(0.25, 0.75 - z * 0.3));
    s.chunk.put(FR.chunk0 + c, d.x, d.y, d.w * 1.4, d.h * 1.4, d.rot, d.alpha);
  } else if (kind === K_FLAME) {
    s.flame.put(flameF(Math.floor(d.t * FLAME_A_STEPS * 1.4), d.variant), d.x, d.y, d.w * 1.1, d.h * 1.1, d.rot, Math.min(1, d.alpha * 1.15));
  } else if (kind === K_EMBER) {
    s.ember.put(FR.spark, d.x, d.y, d.w * 1.3, d.h * 1.6, d.rot, d.alpha);
  }
}

/**
 * B2: EX2-A's shock ring in pale concrete grey (designer "Reco" 2026-11-28: white = pick-ups / people). Taken from the
 * page's dust palette (`fire-kit.ts › takeA` dust): the oldest, settled tone (108, 104, 98) at its brightest lit
 * point (key light 1.17 × detail 1.275 × the light's cool tint 0.93 / 0.98 / 1.06) = (150, 152, 155).
 */
export const EX2_RING_GREY = 0x96989b;
/** The ring's width (m) and its soft additive halo (page: `ringStroke(…, 0.07, …, 0.25)`: 4 × as wide, 25 %). */
export const EX2_RING_W_M = 0.07;
export const EX2_RING_GLOW = 0.25;
/** EX2-A's flash (page: 2.6 R, harder: alpha^0.7, turned 0.4). */
export const EX2_FLASH_R = 2.6;

/* ======================================= GR-R ======================================= */

/** The game's shadow offset per metre of height (GrenadeView): down-right, the key light upper left. */
export const SHADOW_DX_PER_M = 0.35;
export const SHADOW_DY_PER_M = 0.45;
/** The item looks bigger the higher it is. */
export const ITEM_SCALE_PER_M = 0.3;
export interface GrShadow {
  /** 0 on the ground … 1 at the arc's top. */
  hk: number;
  /** The blob's size factor (1 + 0.25 per metre: 38 % wider at 1.5 m). */
  grow: number;
  /** The crisp and the soft blob's alphas (cross-faded by height: no step). */
  crisp: number;
  soft: number;
  /** The blob's centre offset from the item's ground point (m). */
  dx: number;
  dy: number;
}
/** GR-R's shadow at height z on an arc of peak `arcM` (dark 0.80 on the ground → 0.38 at the top). */
export function grShadow(z: number, arcM: number, out: GrShadow): GrShadow {
  const hk = arcM > 0 ? Math.min(1, Math.max(0, z / arcM)) : 0;
  const dark = 0.8 - 0.42 * hk;
  out.hk = hk;
  out.grow = 1 + 0.25 * z;
  out.crisp = dark * (1 - hk);
  out.soft = dark * hk * 1.3;
  out.dx = z * SHADOW_DX_PER_M;
  out.dy = z * SHADOW_DY_PER_M;
  return out;
}

/** The thrown things. */
export const ITEM_ROUND = 0;
export const ITEM_HAND = 1;
export const ITEM_BOTTLE = 2;
/** Read scales (GrenadeView): round 3 ×, hand grenade 2.2 ×, bottle 1.5 ×; the relit canvas is 1.1 / 1.12 the picture. */
const ITEM_W = [ROUND_W_M * 3 * 1.1, GRENADE_FRAME_M.w * 2.2 * 1.12, MOLOTOV_FRAME_M.w * 1.5 * 1.12] as const;
/** The rag's flame (MO-R: take A's step 1, 0.3 m × the item's scale, 14 Hz) and its warm pool (0.9 m). */
export const RAG_FLAME_M = 0.3;
export const RAG_FLAME_HZ = 14;
export const RAG_POOL_M = 0.9;

export interface GrSinks {
  shadow: FxSink;
  item: FxSink;
  /** The rag's light pool and flame (ADD), only for a bottle in the air. */
  ragPool: FxSink;
  rag: FxSink;
}
const sh: GrShadow = { hk: 0, grow: 1, crisp: 0, soft: 0, dx: 0, dy: 0 };

/**
 * GR-R: a thrown thing at ground point (x, y), height z, turned `rot` (the round: its heading; thrown items: the
 * tumble). `v` the throw variant, `airborne` false once landed (the rag stops), `tS` the view clock, `phase` per slot.
 */
export function layoutThrown(item: number, v: number, x: number, y: number, z: number, rot: number, arcM: number, airborne: boolean, tS: number, phase: number, s: GrSinks): void {
  grShadow(z, arcM, sh);
  const w = ITEM_W[item] as number;
  const vv = v < 0 ? 0 : v > 2 ? 2 : v;
  const crisp = item === ITEM_ROUND ? FR.roundShCrisp : item === ITEM_HAND ? FR.handShCrisp0 + vv : FR.bottleShCrisp0 + vv;
  const soft = item === ITEM_ROUND ? FR.roundShSoft : item === ITEM_HAND ? FR.handShSoft0 + vv : FR.bottleShSoft0 + vv;
  // a blob frame is the item's canvas doubled, centred on the item: drawn 2 × its width (× the growth)
  s.shadow.put(crisp, x + sh.dx, y + sh.dy, 2 * w * sh.grow, -1, rot, sh.crisp);
  s.shadow.put(soft, x + sh.dx, y + sh.dy, 2 * w * sh.grow, -1, rot, sh.soft);
  const sc = 1 + z * ITEM_SCALE_PER_M;
  const iy = y - z * 0.15;
  const frame = item === ITEM_ROUND ? FR.round : item === ITEM_HAND ? FR.hand0 + vv : FR.bottle0 + vv;
  s.item.put(frame, x, iy, w * sc, -1, rot, 1);
  if (item !== ITEM_BOTTLE || !airborne) return;
  const k = sc * 1.5;
  const nx = (MOLOTOV_RAG_X_M[vv] ?? 0.15) * k;
  const rx = x + Math.cos(rot) * nx;
  const ry = iy + Math.sin(rot) * nx - 0.26 * 0.25 * k;
  s.ragPool.put(FR.pool, rx, ry + 0.1, RAG_POOL_M, -1, 0, 0.35 * fireFlicker(tS, 1 + phase));
  s.rag.put(flameF(1, Math.floor(tS * RAG_FLAME_HZ + phase * 3)), rx, ry - 0.04 * k, RAG_FLAME_M * k, -1, -Math.PI / 2 + Math.sin(tS * 20 + phase) * 0.3, 0.95);
}

/** The launcher's propellant trail (GR-R): 5 puffs 0.035 s apart, gone in ≈ 0.2 s. Puff `k` (1–5) at a past pose. */
export const TRAIL_PUFFS = 5;
export const TRAIL_STEP_S = 0.035;
export function layoutTrailPuff(k: number, x: number, y: number, z: number, s: FxSink): void {
  s.put(sootF(1, k), x, y - z * 0.15, 0.12 + k * TRAIL_STEP_S * 1.2, -1, k, Math.max(0, 0.6 * (1 - (k * TRAIL_STEP_S) / 0.22)));
}

/* ======================================= FI-R ======================================= */

/** The page's car (`fire-car.ts`): 4.5 × 2.0 m; parts in car metres (x forward, y to the car's right). */
const PAGE_CAR_LEN = 4.5;
const PAGE_CAR_W = 2.0;
const TYRES = [1.35, -0.88, 1.35, 0.88, -1.3, -0.88, -1.3, 0.88] as const;
const POOL = { x: -1.3, y: 1.15, rx: 0.6, ry: 0.42 } as const;
/** cabin, engine, tyres, fuel pool: flames (n), size, life, drift (m/s downwind), alpha. */
const SRC = [
  { n: 18, s0: 0.8, s1: 1.2, l0: 0.45, l1: 0.8, drift: 0.9, a: 0.66 },
  { n: 14, s0: 0.55, s1: 0.85, l0: 0.35, l1: 0.65, drift: 0.8, a: 0.78 },
  { n: 8, s0: 0.3, s1: 0.45, l0: 0.5, l1: 0.9, drift: 0.3, a: 0.78 },
  { n: 14, s0: 0.4, s1: 0.7, l0: 0.4, l1: 0.7, drift: 0.35, a: 0.78 },
] as const;
/** The flames per part at full quality (cabin 18, engine 14, tyres 8, fuel pool 14) and with `?fx=low` (half). */
export const carFlameCount = (part: number, low: boolean): number => (low ? Math.ceil(SRC[part]!.n / 2) : SRC[part]!.n);
export const CAR_EMBERS = 12;
export const CAR_SMOKE = 14;
/**
 * FI-R's numbers, halved by the designer's pick B (2026-11-28: the heat circle about half as strong in the game): glow
 * 0.12 + 0.03 × flicker (page FI-R 0.24 + 0.06); heat line 0.11 at rest, + 0.09 on the damage tick (0.22 + 0.18).
 */
export const FI_GLOW_ALPHA = 0.12;
export const FI_GLOW_FLICKER = 0.03;
export const FI_LINE_ALPHA = 0.11;
export const FI_LINE_PULSE = 0.09;
/** The car light pool (3.2 m at 0.22 × flicker, 0.2 m ahead of the centre). */
const CAR_LIGHT_M = 3.2;

/** One burning car (world metres). */
export interface CarFireSpot {
  /** The zone's centre and radius (the damage circle). */
  zx: number;
  zy: number;
  R: number;
  /** The car's centre, facing (radians: its front), length and width (m). */
  cx: number;
  cy: number;
  angle: number;
  len: number;
  wid: number;
  /** Per fire (its slot), so two cars don't flicker in step. */
  seed: number;
}
export interface CarSinks {
  /** Soot burnt into the asphalt under the car, the fuel stain, the burnt-out cabin (normal, ground). */
  mark: FxSink;
  /** The heat on the ground and the heat line (ADD, ground). */
  heat: FxSink;
  /** The car light (ADD). */
  light: FxSink;
  flame: FxSink;
  ember: FxSink;
  smoke: FxSink;
}

/** Car metres → world (rotated by the car's facing, scaled from the page's 4.5 × 2.0 car to this car). */
const P = { x: 0, y: 0 };
function toWorld(c: CarFireSpot, lx: number, ly: number): typeof P {
  const ax = lx * (c.len / PAGE_CAR_LEN);
  const ay = ly * (c.wid / PAGE_CAR_W);
  const ca = Math.cos(c.angle);
  const sa = Math.sin(c.angle);
  P.x = c.cx + ax * ca - ay * sa;
  P.y = c.cy + ax * sa + ay * ca;
  return P;
}

/** The heat line's alpha for a damage-tick pulse 0..1 (`fireRing.ts › damageTickPulse`). */
export const fiLineAlpha = (pulse: number): number => FI_LINE_ALPHA + FI_LINE_PULSE * Math.min(1, Math.max(0, pulse));
/** The heat glow's alpha for a flicker. */
export const fiGlowAlpha = (flicker: number): number => FI_GLOW_ALPHA + FI_GLOW_FLICKER * flicker;

/**
 * FI-R at the view clock `tS`: flames on the car's own fuel (cabin, engine, tyres, a fuel pool under the rear),
 * downwind, their bright part held 5 cm inside R; embers and smoke downwind; the soot marks; the car light; and the
 * circle only from heat (glow + heat line, `pulse` = the damage tick).
 */
export function layoutCarFire(tS: number, c: CarFireSpot, pulse: number, low: boolean, s: CarSinks): void {
  const fl = fireFlicker(tS, 0.7 + c.seed);
  const lx = c.len / PAGE_CAR_LEN;
  const wy = c.wid / PAGE_CAR_W;
  // the marks (B6): the soot burnt into the asphalt under the car is the bake's scorch (drawCity, under the baked
  // car: the page's under-car stain drawn here would lie OVER the car and black it out); the fuel stain from under
  // the rear; the burnt-out cabin's soot on the car (it makes the added flames read amber, not lemon)
  let p = toWorld(c, POOL.x, POOL.y);
  s.mark.put(FR.fuel, p.x, p.y, POOL.rx * 2.4 * lx, POOL.ry * 2.4 * wy, c.angle, 0.95);
  p = toWorld(c, 0.3, 0);
  s.mark.put(FR.stain, p.x, p.y, 3.3 * lx, 1.5 * wy, c.angle, 0.95);
  // the circle: heat glow + heat line, both drawn 2R / 0.96 wide (their edge on R)
  s.heat.put(FR.heat, c.zx, c.zy, (2 * c.R) / EDGE, -1, 0, fiGlowAlpha(fl));
  s.heat.put(FR.heatLine, c.zx, c.zy, (2 * c.R) / EDGE, -1, 0, fiLineAlpha(pulse));
  p = toWorld(c, 0.2, 0);
  s.light.put(FR.pool, p.x, p.y, CAR_LIGHT_M * Math.max(lx, wy), -1, 0, 0.22 * fl);
  // flames: stateless slots per part (age from the clock and the slot's phase; spot and shape per cycle)
  const flameRot = WIND_ANG + Math.PI / 2;
  const fit = c.R - 0.05;
  for (let si = 0; si < 4; si++) {
    const src = SRC[si]!;
    const n = carFlameCount(si, low);
    for (let k = 0; k < n; k++) {
      const life = src.l0 + hash(si * 977 + k * 13) * (src.l1 - src.l0);
      const ph = hash(si * 31 + k * 7 + 3) * life;
      const cyc = Math.floor((tS + ph) / life);
      const age = (tS + ph - cyc * life) / life;
      rs(si * 100003 + k * 7919 + cyc * 31 + c.seed * 3);
      let px: number;
      let py: number;
      if (si === 0) {
        px = -0.8 + rn() * 1.6;
        py = -0.6 + rn() * 1.2;
      } else if (si === 1) {
        px = 1.0 + rn() * 0.6;
        py = -0.55 + rn() * 1.1;
      } else if (si === 2) {
        const t = Math.floor(rn() * 4) & 3;
        px = TYRES[t * 2] as number;
        py = TYRES[t * 2 + 1] as number;
      } else {
        const a = rn() * Math.PI * 2;
        const d = Math.sqrt(rn());
        px = POOL.x + Math.cos(a) * POOL.rx * d;
        py = POOL.y + Math.sin(a) * POOL.ry * d;
      }
      p = toWorld(c, px, py);
      const dd = src.drift * age * life;
      const zx = p.x + WIND_UX * dd;
      const zy = p.y + WIND_UY * dd;
      let size = (src.s0 + rn() * (src.s1 - src.s0)) * Math.sin(Math.PI * Math.min(1, age * 1.15)) ** 0.7;
      const dz = Math.hypot(zx - c.zx, zy - c.zy);
      if (dz + size * 0.45 > fit) size *= Math.max(0, (fit - dz) / (size * 0.45));
      if (size < 0.04) continue;
      const step = Math.min(5, 1 + Math.floor(age * 4.5));
      s.flame.put(flameF(step, k + cyc), zx, zy, size * 0.75, size * 1.25, flameRot + (rn() - 0.5) * 0.5, src.a * (1 - age * 0.35));
    }
  }
  // embers from the cabin, downwind
  const ne = low ? CAR_EMBERS >> 1 : CAR_EMBERS;
  for (let k = 0; k < ne; k++) {
    const life = 1.0 + hash(k * 5 + 1) * 0.6;
    const ph = hash(k * 11 + 2) * life;
    const cyc = Math.floor((tS + ph) / life);
    const a = (tS + ph - cyc * life) / life;
    rs(k * 613 + cyc * 17 + c.seed * 5);
    p = toWorld(c, -0.6 + rn() * 1.2, -0.5 + rn() * 1.0);
    const d = a * life * (1.1 + rn() * 0.8);
    s.ember.put(FR.spark, p.x + WIND_UX * d + Math.sin(a * 9 + k) * 0.12, p.y + WIND_UY * d + Math.cos(a * 7 + k) * 0.12, 0.07, -1, 0, (1 - a) * 0.9);
  }
  // black smoke from the cabin and engine, born downwind of the flames (it may cross R)
  const ns = low ? CAR_SMOKE >> 1 : CAR_SMOKE;
  for (let k = 0; k < ns; k++) {
    const life = 3.2 + hash(k * 3 + 9) * 1.0;
    const ph = hash(k * 19 + 4) * life;
    const cyc = Math.floor((tS + ph) / life);
    const a = (tS + ph - cyc * life) / life;
    rs(k * 211 + cyc * 7 + 5 + c.seed * 11);
    const cabin = rn() < 0.7;
    const sx = cabin ? -0.6 + rn() * 1.2 : 1.0 + rn() * 0.5;
    const sy = cabin ? -0.45 + rn() * 0.9 : -0.4 + rn() * 0.8;
    p = toWorld(c, sx, sy);
    const d = 0.75 + a * life * 0.85;
    s.smoke.put(sootF(Math.floor(a * 3), k), p.x + WIND_UX * d, p.y + WIND_UY * d, 0.9 + a * 2.4, -1, k + a, Math.min(1, a / 0.2) * 0.9 * (1 - a * 0.85));
  }
}

/* ======================================= FS-A ======================================= */

/** A stream particle's take-A flame: today's ramp step (0 … FLAME_STEPS − 1) → take A's 6 steps. */
export const streamStepA = (rampStep: number): number => Math.min(FLAME_A_STEPS - 1, Math.floor((Math.max(0, rampStep) * FLAME_A_STEPS) / FLAME_STEPS));
/** FS-A's pilot light (0.45 m, ADD) and floor pool alpha (0.42 × flicker); the soot wisps (6 per flamer, 0.78 s cycles). */
export const PILOT_M = 0.45;
export const STREAM_POOL_ALPHA = 0.42;
export const WISPS = 6;
export const WISP_CYCLE_S = 0.78;
export const WISP_AFTER_S = 0.8;
/**
 * FS-A's soot wisps of one flamer at the view clock `tS`: born from the stream's end (ex, ey) on a cycle while it fired
 * (`fireFromS` … `fireToS`; at least 0.2 s after it opened), drifting downwind and rising for 0.78 s. `wide` is the
 * cone's width at its end, `len` the stream's length, (dx, dy) the aim. (ex, ey) is 0.8 × len along the aim.
 */
export function layoutWisps(tS: number, fireFromS: number, fireToS: number, ex: number, ey: number, dx: number, dy: number, len: number, wide: number, s: FxSink): void {
  if (tS - fireToS > WISP_AFTER_S) return;
  for (let j = 0; j < WISPS; j++) {
    const born = Math.floor((tS - j * 0.13) / WISP_CYCLE_S) * WISP_CYCLE_S + j * 0.13;
    if (born < fireFromS + 0.2 || born > fireToS) continue;
    const u = (tS - born) / WISP_CYCLE_S;
    if (u < 0 || u > 1) continue;
    const along = 0.06 * j * len; // the page: the stream's end at 0.8 × its length, + 0.06 × length per wisp
    const across = ((j % 3) - 1) * wide * 0.18;
    const x = ex + dx * along - dy * across + 0.88 * u;
    const y = ey + dy * along + dx * across + (0.32 * 1.4 - 0.2) * u - 0.3 * u;
    s.put(sootF(1 + (j & 1), j), x, y, 0.35 + u * 0.9, -1, j + u, 0.5 * (1 - u) * Math.min(1, u * 5));
  }
}
