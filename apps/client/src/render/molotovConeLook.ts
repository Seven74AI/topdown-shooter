import { sdConeFull, type MolotovConeShape } from "@topdown/shared";
import { fireFlicker } from "./city/fireParticles";
import { FX_WIND, FxRand } from "./fx/fxKitCore";
import { BOX, BPXM, MOLOTOV_FADE_S, splashR } from "./molotovArt";
import { MolotovFires, type MolotovZoneDraw } from "./molotovFx";

/**
 * Story 9.18 (AC 10, MO-R): the Molotov cone's look, laid out per frame as a flat list of sprites — the card's
 * `moR().draw` (`docs/art/photoreal-5/src/fire-r2.ts`) moved into the game, Phaser-free so it can be tested
 * (`molotovConeLook.test.ts`: nothing bright past the edge or the clip; counts within the caps). `MolotovView`
 * puts the list on pooled images from the `molotov` atlas.
 *
 * One shape for all (the card's composition): the five full-size teardrop textures (fuel, scorch, heat, heat
 * line, light pool) are scaled from the impact by the zone's growth k(t) and cut at its clip (`clipPx`, in the
 * texture's page pixels); the flames sit on the card's fuel spots (`molotovArt.ts › splashR`), lit by a front running
 * out at 5 m/s, each one's bright part kept inside the teardrop AND before the clip; the glass shards and the 0.12 s
 * whoosh at the impact; thin soot downwind (may cross the edge). The fade: thin fuel goes out first over the last
 * 0.6 s while the zone keeps its size. Everything animates from the time and the zone's seed (stateless per frame).
 *
 * No allocation per frame: the list is preallocated (`ConeDraw`), the random stream reseeded.
 */
export const enum ConeLayer {
  Scorch = 0,
  Fuel = 1,
  Heat = 2,
  Line = 3,
  Pool = 4,
  Shard = 5,
  Glow = 6,
  Flame = 7,
  Smoke = 8,
  /** The cheap tier's heat + heat line in one pre-blended frame (zones past `coneMaxFull`). */
  HeatLine = 9,
}
/** The five full-size box textures, in layer order (their atlas names). */
export const CONE_BOX_FRAMES = ["fx_molotov_scorch_0", "fx_molotov_fuel_0", "fx_molotov_heat_0", "fx_molotov_line_0", "fx_molotov_pool_0"] as const;
/** Flame frames by [step * 4 + variant] (steps 0 young … 5 old), soot by [age * 3 + variant]. */
export const CONE_FLAME_FRAMES: readonly string[] = Array.from({ length: 24 }, (_, i) => `fx_molotov_flame${i >> 2}_${i & 3}`);
export const CONE_SOOT_FRAMES: readonly string[] = Array.from({ length: 9 }, (_, i) => `fx_molotov_soot${Math.floor(i / 3)}_${i % 3}`);
export const CONE_SHARD_FRAME = "fx_molotov_shard_0";
export const CONE_GLOW_FRAME = "fx_molotov_glow_0";
export const CONE_HEATLINE_FRAME = "fx_molotov_heatline_0";

/** Visual numbers (the card's; client config, not balance: dead-city-model fx.md › FX 8). */
export const CONE_LOOK = Object.freeze({
  /** Flames per zone at full quality / `?fx=low` (the card: 56 / 28). */
  flames: 56,
  flamesLow: 28,
  smoke: 8,
  smokeLow: 4,
  shards: 7,
  /** The whoosh: 1 glow + 4 flames, 0.12 s. */
  whooshS: 0.12,
  burnMps: 5,
  /** The scorch mark after the fire (its own pool: `maxLiveMolotovZones` slots, this long, or the next build). */
  scorchS: 30,
  scorchFadeS: 5,
  scorchAlpha: 0.75,
});

/** The box textures' full-size span (m, the zone frame) and their page centre (BOX's middle). */
const BOX_W_M = BOX.x1 - BOX.x0;
const BOX_H_M = BOX.y1 - BOX.y0;
const BOX_CU = (BOX.x0 + BOX.x1) / 2;
const BOX_CV = (BOX.y0 + BOX.y1) / 2;

/** The game's wind, normalised (the card's `WIND`). */
const WL = Math.hypot(FX_WIND.x, FX_WIND.y);
const WX = FX_WIND.x / WL;
const WY = FX_WIND.y / WL;
const WIND_ANG = Math.atan2(WY, WX);

/** The card's integer hash (`fire-gkit.ts › hash`). */
export function coneHash(n: number): number {
  let x = (n | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}
/** The damage pulse (0.5 s): 1 at the tick, back to 0 in 0.25 s (the card's `pulse05`). */
export const conePulse = (t: number): number => (t < 0 ? 0 : Math.max(0, 1 - (t % 0.5) / 0.25) ** 2);
const easeOut = (x: number): number => {
  const c = x <= 0 ? 0 : x >= 1 ? 1 : x;
  return 1 - (1 - c) * (1 - c) * (1 - c);
};

/** The card's flame spots at full size (baked once per view: `splashR`), flat. */
export class ConeSpots {
  readonly n: number;
  readonly x: Float64Array;
  readonly y: Float64Array;
  readonly r: Float64Array;
  readonly th: Float64Array;
  readonly d: Float64Array;
  /** Spot indices weighted by fuel (flames gather where it is thick). */
  readonly pick: Uint16Array;
  constructor() {
    const blobs = splashR();
    this.n = blobs.length;
    this.x = new Float64Array(blobs.map((b) => b.x));
    this.y = new Float64Array(blobs.map((b) => b.y));
    this.r = new Float64Array(blobs.map((b) => b.r));
    this.th = new Float64Array(blobs.map((b) => b.th));
    this.d = new Float64Array(blobs.map((b) => b.d));
    const pick: number[] = [];
    blobs.forEach((b, i) => {
      const w = Math.max(1, Math.round(b.th * b.th * 9));
      for (let k = 0; k < w; k++) pick.push(i);
    });
    this.pick = new Uint16Array(pick);
  }
}

/** One frame's sprites (SoA, preallocated to `cap`). Positions and sizes in world metres. */
export class ConeDraw {
  n = 0;
  readonly layer: Uint8Array;
  /** Flame / soot frame index (`CONE_FLAME_FRAMES` / `CONE_SOOT_FRAMES`); unused for the others. */
  readonly frame: Uint8Array;
  /** The zone's slot in `MolotovFires.live` order (box sprites are per slot). */
  readonly slot: Uint8Array;
  readonly x: Float32Array;
  readonly y: Float32Array;
  /** Box sprites: the scale (k / BPXM, page px → m); others: display width and height (m). */
  readonly w: Float32Array;
  readonly h: Float32Array;
  readonly rot: Float32Array;
  readonly alpha: Float32Array;
  /** Box sprites: the clip in page px from the page's left (Infinity: none). */
  readonly clipPx: Float32Array;
  constructor(readonly cap: number) {
    this.layer = new Uint8Array(cap);
    this.frame = new Uint8Array(cap);
    this.slot = new Uint8Array(cap);
    this.x = new Float32Array(cap);
    this.y = new Float32Array(cap);
    this.w = new Float32Array(cap);
    this.h = new Float32Array(cap);
    this.rot = new Float32Array(cap);
    this.alpha = new Float32Array(cap);
    this.clipPx = new Float32Array(cap);
  }
  /** Counts by layer (tests, perf). */
  count(layer: ConeLayer): number {
    let c = 0;
    for (let i = 0; i < this.n; i++) if (this.layer[i] === layer) c++;
    return c;
  }
  private push(layer: ConeLayer, slot: number, frame: number, x: number, y: number, w: number, h: number, rot: number, a: number, clipPx: number): boolean {
    if (a <= 0.003 || this.n >= this.cap) return false;
    const i = this.n++;
    this.layer[i] = layer;
    this.slot[i] = slot;
    this.frame[i] = frame;
    this.x[i] = x;
    this.y[i] = y;
    this.w[i] = w;
    this.h[i] = h;
    this.rot[i] = rot;
    this.alpha[i] = a;
    this.clipPx[i] = clipPx;
    return true;
  }
  /** @internal the layout writes through this. */
  add(layer: ConeLayer, slot: number, frame: number, x: number, y: number, w: number, h: number, rot: number, a: number, clipPx = Infinity): boolean {
    return this.push(layer, slot, frame, x, y, w, h, rot, a, clipPx);
  }
}

/** Per-frame budget over all live zones (the caps hold whatever the number of zones). */
export interface ConeBudget {
  /** Flames / soot puffs per zone this frame. */
  flames: number;
  smoke: number;
  /** Zones laid out so far this frame with the full look (light pool, scorch under the fuel), and the most (`coneMaxFull`). */
  full: number;
  maxFull: number;
}

const rnd = new FxRand(1);
/** The zone being laid out (module state, not closures: no allocation per frame). */
let OX = 0;
let OY = 0;
let DX = 1;
let DY = 0;
const wx = (u: number, v: number): number => OX + u * DX - v * DY;
const wy = (u: number, v: number): number => OY + u * DY + v * DX;

/**
 * Adds zone `z` (live slot `slot`) at `nowS` to `out`. `low`: `?fx=low` (fewer flames and puffs, like the card).
 * The zone's frame: u along the throw from the impact, v across (u, v) → world (x + u·dir − v·dir⊥).
 */
export function layoutCone(z: Readonly<MolotovZoneDraw>, slot: number, nowS: number, spots: ConeSpots, budget: ConeBudget, out: ConeDraw): void {
  const cone = z.cone as MolotovConeShape | null;
  if (!cone) return;
  const age = nowS - z.startS;
  if (age < 0) return;
  const e = MolotovFires.envelope(z, nowS);
  const k = MolotovFires.scaleAt(z, nowS);
  const dx = z.dirX;
  const dy = z.dirY;
  const ox = z.x;
  const oy = z.y;
  const clip = z.clipM;
  const fl = fireFlicker(nowS, 0.7);
  const durS = z.endS - z.startS;
  OX = ox;
  OY = oy;
  DX = dx;
  DY = dy;
  // the five box textures, full size, scaled by k from the impact, cut at the clip (page px)
  const bx = wx(BOX_CU * k, BOX_CV * k);
  const by = wy(BOX_CU * k, BOX_CV * k);
  const s = k / BPXM;
  const clipPx = clip >= cone.reachEndM ? Infinity : (clip / k - BOX.x0) * BPXM;
  const burnt = Math.min(1, Math.max(0, (age - 0.3) / 3.4));
  const full = budget.full < budget.maxFull;
  if (full) budget.full++;
  if (full) out.add(ConeLayer.Scorch, slot, 0, bx, by, s, s, z.dir, 0.75 * burnt, clipPx);
  const wet = age < durS - MOLOTOV_FADE_S ? 0.9 : Math.max(0, 0.9 * e);
  out.add(ConeLayer.Fuel, slot, 0, bx, by, s, s, z.dir, wet * (1 - burnt * 0.4) * Math.min(1, age / 0.08), clipPx);
  if (e > 0) {
    const on0 = Math.min(1, age / 0.15);
    if (full) {
      out.add(ConeLayer.Heat, slot, 0, bx, by, s, s, z.dir, (0.18 + 0.05 * fl) * e * on0, clipPx);
      out.add(ConeLayer.Line, slot, 0, bx, by, s, s, z.dir, (0.22 + 0.2 * conePulse(age)) * e * on0, clipPx);
    } else out.add(ConeLayer.HeatLine, slot, 0, bx, by, s, s, z.dir, e * on0, clipPx);
    if (full) out.add(ConeLayer.Pool, slot, 0, bx, by, s, s, z.dir, 0.24 * fl * e * Math.min(1, age / 0.4), clipPx);
  }
  // the impact: glass shards thrown forward (never past the clip), the whoosh
  for (let i = 0; i < CONE_LOOK.shards; i++) {
    const a = (coneHash(i * 7 + 3) - 0.5) * 1.4;
    const land = 0.35 + coneHash(i * 11 + 5) * 1.1;
    const u = Math.min(1, age / 0.25);
    const d = land * easeOut(u);
    const su = Math.cos(a) * d;
    if (su > clip - 0.06) continue;
    const glint = e > 0 ? 0.75 + 0.25 * fireFlicker(nowS * 1.3, i) : 0.7;
    out.add(ConeLayer.Shard, slot, 0, wx(su, Math.sin(a) * d), wy(su, Math.sin(a) * d), 0.12, 0.06, z.dir + a + i * 2.1 + (u < 1 ? age * 20 : 5), glint * 0.7);
  }
  if (age < CONE_LOOK.whooshS) {
    const fade = 1 - age / CONE_LOOK.whooshS;
    out.add(ConeLayer.Glow, slot, 0, ox, oy, 2.4, 2.4, 0, 0.9 * fade);
    for (let i = 0; i < 4; i++) {
      const u = 0.15 + i * 0.12;
      if (u > clip) break;
      out.add(ConeLayer.Flame, slot, i, wx(u, (i - 1.5) * 0.15), wy(u, (i - 1.5) * 0.15), 0.6, 0.9, z.dir + Math.PI / 2 + (i - 1.5) * 0.5, 0.8 * fade);
    }
  }
  // the flames on the fuel
  if (e > 0) {
    const n = budget.flames;
    const rot0 = WIND_ANG + Math.PI / 2;
    const cut = 1 - e;
    // the wind in the zone's frame (the flames lean downwind in the world)
    const wu = WX * dx + WY * dy;
    const wv = WY * dx - WX * dy;
    for (let i = 0; i < n; i++) {
      const life = 0.4 + coneHash(i * 977 + 1) * 0.35;
      const ph = coneHash(i * 31 + 3) * life;
      const cyc = Math.floor((nowS + ph) / life);
      const fa = (nowS + ph - cyc * life) / life;
      rnd.seed(i * 7919 + cyc * 31 + z.id * 3);
      const b = spots.pick[Math.floor(rnd.next() * spots.pick.length)] as number;
      const bth = spots.th[b] as number;
      const lit = age - 0.05 - ((spots.d[b] as number) * k) / CONE_LOOK.burnMps;
      if (lit < 0 || bth < cut) continue;
      const drift = (fa * life * 0.35) / Math.max(0.3, k);
      const br = spots.r[b] as number;
      const fu = (spots.x[b] as number) + (rnd.next() - 0.5) * br + wu * drift;
      const fv = (spots.y[b] as number) + (rnd.next() - 0.5) * br + wv * drift;
      let size = (0.4 + 0.8 * bth) * (0.7 + 0.5 * rnd.next()) * Math.sin(Math.PI * Math.min(1, fa * 1.15)) ** 0.7 * Math.min(1, lit / 0.25) * (0.6 + 0.4 * e) * (0.55 + 0.45 * k);
      // metres to the zone's edge at this size, or to the clip, whichever is nearer
      const room = Math.min(-sdConeFull(cone, fu, fv) * k, clip - fu * k) - 0.05;
      if (size * 0.45 > room) size = Math.max(0, room / 0.45);
      if (size < 0.05) continue;
      const step = Math.min(5, 1 + Math.floor(fa * 4.5) + (bth < 0.4 ? 1 : 0));
      out.add(ConeLayer.Flame, slot, step * 4 + ((i + cyc) & 3), wx(fu * k, fv * k), wy(fu * k, fv * k), size * 0.75, size * 1.25, rot0 + (rnd.next() - 0.5) * 0.5, 0.75 * (1 - fa * 0.35));
    }
  }
  // thin soot downwind (may cross the edge)
  for (let i = 0; i < budget.smoke; i++) {
    const life = 2.6 + coneHash(i * 3 + 9) * 0.8;
    const ph = coneHash(i * 19 + 4) * life;
    const cyc = Math.floor((age + ph) / life);
    const born = cyc * life - ph;
    const sa = (age - born) / life;
    if (born < 0.3 || MolotovFires.envelope(z, z.startS + born) < 0.3) continue;
    rnd.seed(i * 211 + cyc * 7 + 5 + z.id);
    const b = spots.pick[Math.floor(rnd.next() * spots.pick.length)] as number;
    const kb = MolotovFires.scaleAt(z, z.startS + born);
    const su = Math.min((spots.x[b] as number) * kb, clip);
    const sv = (spots.y[b] as number) * kb;
    const dd = 0.9 + sa * life * 0.8;
    const sw = 0.6 + sa * 1.6;
    out.add(ConeLayer.Smoke, slot, Math.min(2, Math.floor(sa * 3)) * 3 + (i % 3), wx(su, sv) + WX * dd, wy(su, sv) + WY * dd - sa * 0.3, sw, sw, i + sa, Math.min(1, sa / 0.15) * 0.5 * (1 - sa) ** 1.5);
  }
}

/** The sprites a scorch mark left by ended zone `z` adds at `nowS` (its own pool; `endS` is when it was left). */
export function layoutScorch(z: Readonly<MolotovZoneDraw>, slot: number, nowS: number, out: ConeDraw): void {
  const cone = z.cone;
  if (!cone) return;
  const since = nowS - z.endS;
  if (since < 0 || since >= CONE_LOOK.scorchS) return;
  const k = z.k;
  const left = CONE_LOOK.scorchS - since;
  const a = CONE_LOOK.scorchAlpha * Math.min(1, Math.max(0, (z.endS - z.startS - 0.3) / 3.4)) * (left < CONE_LOOK.scorchFadeS ? left / CONE_LOOK.scorchFadeS : 1);
  const bx = z.x + BOX_CU * k * z.dirX - BOX_CV * k * z.dirY;
  const by = z.y + BOX_CU * k * z.dirY + BOX_CV * k * z.dirX;
  const s = k / BPXM;
  out.add(ConeLayer.Scorch, slot, 0, bx, by, s, s, z.dir, a, z.clipM >= cone.reachEndM ? Infinity : (z.clipM / k - BOX.x0) * BPXM);
}

/** The full-size box textures' span (m; tests). */
export const CONE_BOX_M = Object.freeze({ w: BOX_W_M, h: BOX_H_M, cu: BOX_CU, cv: BOX_CV });
