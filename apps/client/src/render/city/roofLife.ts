import { DOWNTOWN_MAP, type DistrictMap } from "@topdown/shared";
import { FX_WIND } from "../fx/fxKitCore";
import type { Dressing } from "./dressing";
import { rng } from "./drawCity";
import { LIGHT_DIR, nightAt } from "./palette";
import { VENT_R, fanOf, type Rect, type RoofLayout } from "./roofLayout";

/**
 * Story 9.24: living rooftops, the pure part (no Phaser): which chimneys stand where, which fans turn and which vents
 * steam at a stage, and where every puff is at a time. Ported from the approved page `docs/art/roofs/src/roofs.ts`
 * (CH-A + CH-C, SM-A, FN-A, 1–4 steaming vents per roof): the page's numbers are the look.
 *
 * DESIGN BRIEF: one driving idea, "the roofs tell you who still has power, and who is still alive". Fans and steam run
 * on the building's electricity and die with it; the two chimneys burn wood, so they don't need it; smoke and steam
 * lean with the street's one wind; nothing glows and nothing is a signal.
 *
 * What every player must see alike (the chimneys, the steaming vents, which fans stopped) comes from the map and the
 * run seed only. The animation's phase is each phone's own clock.
 */
const TAU = Math.PI * 2;

/** The page's hash (0–1). */
export const roofHash = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const windLen = Math.hypot(FX_WIND.x, FX_WIND.y);
/** The street's wind, as a unit vector. */
export const WX = FX_WIND.x / windLen;
export const WY = FX_WIND.y / windLen;

/* ------------------------------------------------------------------------------------------------ puffs */
export interface Plume {
  /** Puffs alive at once, how long one lives (s), how far it drifts (m), its size at birth and at the end (m). */
  readonly n: number;
  readonly life: number;
  readonly reach: number;
  readonly size0: number;
  readonly size1: number;
}
/** SM-A, thin stove smoke. */
export const SMOKE: Plume = { n: 11, life: 4.4, reach: 3, size0: 0.24, size1: 1.05 };
export const SMOKE_ALPHA = 0.62;
/** The soft shadow under the smoke: half the puffs, this much of their alpha. */
export const SMOKE_SHADOW_K = 0.26;
export const SMOKE_SHADOWS = Math.ceil(SMOKE.n / 2);
/** Rain knocks the smoke down. */
const RAIN_REACH_K = 0.75;
export const STEAM: Plume = { n: 7, life: 2, reach: 0.9, size0: 0.14, size1: 0.62 };
export const smokeReachK = (stage: number): number => (nightAt(stage).rain >= 1 ? RAIN_REACH_K : 1);
/** The vent breathes: about 3 s of steam, then a rest (its puffs' alpha at time `t`). */
export const steamAlpha = (t: number, seed: number): number => 0.2 + 0.5 * (0.5 + 0.5 * Math.sin(t * 0.9 + seed * 2.1));

/** How far a puff strays sideways, per metre drifted: the shared gust (±1) and its own lean (±0.5). */
const GUST_SIDE = 0.16 * 0.75;
const LEAN_SIDE = 0.3 * 0.75;
/** The gust every plume shares: a slow sideways sway, −1…1. */
const gust = (t: number): number => 0.6 * Math.sin(t * 0.55) + 0.4 * Math.sin(t * 1.27 + 1.9);
/** It climbs first, then the wind takes it (share of the reach). */
const drift = (u: number): number => 0.25 * u + 0.75 * u ** 1.35;
const sizeAt = (p: Plume, u: number, h2: number): number => p.size0 + (p.size1 - p.size0) * u ** 0.8 * (0.85 + 0.3 * h2);
/** How high the smoke has risen above its shadow (m along the light). */
const lift = (u: number): number => 0.12 + 0.35 * u;

export interface Puff {
  x: number;
  y: number;
  size: number;
  alpha: number;
  rot: number;
  /** Which of the three puff pictures. */
  pic: number;
  /** The shadow's place. */
  sx: number;
  sy: number;
}
export const newPuff = (): Puff => ({ x: 0, y: 0, size: 0, alpha: 0, rot: 0, pic: 0, sx: 0, sy: 0 });
/** The number of the newest puff born by time `t`. */
export const newestPuff = (p: Plume, t: number): number => Math.floor(t / (p.life / p.n));
/** When puff `k` is born. */
export const puffBorn = (p: Plume, k: number): number => k * (p.life / p.n);
/**
 * Puff `k` of a plume leaving (ox, oy) at time `t`: a pure function of time (one is born every life / n, drifts with
 * the wind, grows and fades). False: it isn't alive. Writes `out`.
 */
export function puffAt(p: Plume, reachK: number, ox: number, oy: number, t: number, k: number, seed: number, out: Puff): boolean {
  const age = t - puffBorn(p, k);
  const u = age / p.life;
  if (u < 0 || u >= 1) return false;
  const h1 = roofHash(k * 1.7 + seed);
  const h2 = roofHash(k * 5.1 + seed * 3);
  const d = p.reach * reachK * drift(u);
  const side = (gust(t - age * 0.5) * GUST_SIDE + (h1 - 0.5) * LEAN_SIDE) * d;
  out.x = ox + WX * d - WY * side;
  out.y = oy + WY * d + WX * side;
  out.size = sizeAt(p, u, h2);
  out.alpha = Math.min(1, u * 9) * (1 - u) ** 0.85 * (0.75 + 0.25 * h1);
  out.rot = (h2 - 0.5) * 0.9 + (h1 - 0.5) * 0.5 * u;
  out.pic = ((k % 3) + 3) % 3;
  out.sx = out.x + LIGHT_DIR.x * lift(u);
  out.sy = out.y + LIGHT_DIR.y * lift(u);
  return true;
}

/** How far a plume (and its shadow) can ever reach from its mouth, on each side (m). */
export interface Reach {
  readonly left: number;
  readonly up: number;
  readonly right: number;
  readonly down: number;
}
export function plumeReach(p: Plume, shadow: boolean): Reach {
  let left = 0;
  let up = 0;
  let right = 0;
  let down = 0;
  for (let i = 0; i <= 100; i++) {
    const u = i / 100;
    const d = p.reach * drift(u);
    const side = (GUST_SIDE + LEAN_SIDE / 2) * d;
    const half = sizeAt(p, u, 1) / 2;
    const l = shadow ? lift(u) : 0;
    left = Math.max(left, half - WX * d + WY * side);
    up = Math.max(up, half - WY * d + WX * side);
    right = Math.max(right, half + WX * d + WY * side + LIGHT_DIR.x * l);
    down = Math.max(down, half + WY * d + WX * side + LIGHT_DIR.y * l);
  }
  return { left, up, right, down };
}
export const SMOKE_REACH = plumeReach(SMOKE, true);
export const STEAM_REACH = plumeReach(STEAM, false);
/** Whether everything that leaves (x, y) stays over the roof `b`, at its largest (rain only shortens it). */
export const staysOver = (b: Rect, x: number, y: number, r: Reach): boolean => x - r.left >= b.x && y - r.up >= b.y && x + r.right <= b.x + b.w && y + r.down <= b.y + b.h;

/* ------------------------------------------------------------------------------------------------ chimneys */
export type StackKind = "long" | "short";
/** One chimney: its centre (m) and the roof it stands on. */
export interface RoofStack {
  readonly kind: StackKind;
  readonly roof: string;
  readonly x: number;
  readonly y: number;
}
/**
 * The two brick stacks: CH-C (long, four pots) and CH-A (short, two pots). Size, where its smoke leaves (from the centre), the
 * stage its fire goes out (6: never), the page's seeds (bricks, smoke) and its clock's offset.
 */
export const STACKS: Readonly<Record<StackKind, { w: number; h: number; mouthX: number; outAt: number; brickSeed: number; smokeSeed: number; clock: number }>> = {
  long: { w: 1.9, h: 0.78, mouthX: 0.2, outAt: 6, brickSeed: 5, smokeSeed: 11, clock: 40 },
  short: { w: 1.18, h: 0.78, mouthX: 0.27, outAt: 4, brickSeed: 12, smokeSeed: 42, clock: 47.3 },
};
export const stackLit = (kind: StackKind, stage: number): boolean => stage < STACKS[kind].outAt;

/** Downtown's two (D1): the long one on the apartments, the short one on the diner. */
const DOWNTOWN_STACKS: readonly RoofStack[] = [
  { kind: "long", roof: "nw_apartments", x: 12.15 + 0.3, y: 2.75 },
  { kind: "short", roof: "sw_diner", x: 1.2, y: 24.1 },
];
/** The lead flashing round a stack, and the clear deck kept round that (m). */
const FLASHING_M = 0.07;
const CLEAR_M = 0.12;
/** A caved corner's deck sags this much further out than the hole. */
const SAG_K = 1.25;
const GRID_M = 0.25;

/** Everything a stack must not touch on a roof. */
export function roofObstacles(l: RoofLayout, d: Dressing): Rect[] {
  const out: Rect[] = [...l.units, ...l.skylights];
  if (l.plant) out.push(l.plant);
  if (l.sign) out.push(l.sign);
  if (l.tank) out.push({ x: l.tank.x - l.tank.r, y: l.tank.y - l.tank.r, w: 2 * l.tank.r, h: 2 * l.tank.r });
  for (const v of l.vents) out.push({ x: v.x - VENT_R, y: v.y - VENT_R, w: 2 * VENT_R, h: 2 * VENT_R });
  for (const { poly } of d.ruinedRoofs) {
    const xs = poly.filter((_, i) => i % 2 === 0);
    const ys = poly.filter((_, i) => i % 2 === 1);
    const cx = xs.reduce((a, b) => a + b, 0) / xs.length;
    const cy = ys.reduce((a, b) => a + b, 0) / ys.length;
    const x0 = cx + (Math.min(...xs) - cx) * SAG_K;
    const y0 = cy + (Math.min(...ys) - cy) * SAG_K;
    out.push({ x: x0, y: y0, w: cx + (Math.max(...xs) - cx) * SAG_K - x0, h: cy + (Math.max(...ys) - cy) * SAG_K - y0 });
  }
  return out;
}
/** Whether a stack centred at (x, y) stands clear of everything on its roof, with all its smoke over that roof. */
export function stackFits(kind: StackKind, l: RoofLayout, obstacles: readonly Rect[], x: number, y: number): boolean {
  const s = STACKS[kind];
  const hw = s.w / 2 + FLASHING_M + CLEAR_M;
  const hh = s.h / 2 + FLASHING_M + CLEAR_M;
  const { box: b, parapet: p } = l;
  if (x - hw < b.x + p || y - hh < b.y + p || x + hw > b.x + b.w - p || y + hh > b.y + b.h - p) return false;
  if (!staysOver(b, x + s.mouthX, y, SMOKE_REACH)) return false;
  return !obstacles.some((o) => x - hw < o.x + o.w && x + hw > o.x && y - hh < o.y + o.h && y + hh > o.y);
}
/**
 * The map's chimneys: Downtown's fixed two; in a generated city at most two, from the map alone (its version is the
 * seed): the long one on the largest roof that fits it, the short one on the largest other. No fit, no chimney. None on
 * the gas kiosk (a 1990s box) or on corrugated steel. Its own random stream: the dressing's is untouched.
 */
export function stacksOf(map: DistrictMap, d: Dressing, roofs: Iterable<RoofLayout>): readonly RoofStack[] {
  if (map === DOWNTOWN_MAP) return DOWNTOWN_STACKS;
  const R = rng(`roof_stacks_${map.version}`);
  const free = [...roofs]
    .filter((l) => l.name !== "gas_kiosk" && d.roofFeature[l.name] !== "metal")
    .map((l) => ({ l, obstacles: roofObstacles(l, d) }))
    .sort((a, b) => b.l.box.w * b.l.box.h - a.l.box.w * a.l.box.h || (a.l.name < b.l.name ? -1 : 1));
  const out: RoofStack[] = [];
  for (const kind of ["long", "short"] as const) {
    for (const { l, obstacles } of free) {
      if (out.some((s) => s.roof === l.name)) continue;
      const spots: [number, number][] = [];
      for (let y = l.box.y + GRID_M; y < l.box.y + l.box.h; y += GRID_M) for (let x = l.box.x + GRID_M; x < l.box.x + l.box.w; x += GRID_M) if (stackFits(kind, l, obstacles, x, y)) spots.push([x, y]);
      const at = spots[Math.floor(R() * spots.length)];
      if (!at) continue;
      out.push({ kind, roof: l.name, x: at[0], y: at[1] });
      break;
    }
  }
  return out;
}

/* ------------------------------------------------------------------------------------------------ fans */
export interface RoofFan {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly roof: string;
  /** 0–1 within its roof: a fan with rank ≥ the stage's share has stopped, so every roof loses its fans evenly. */
  rank: number;
  readonly seed: number;
  /** The blades' angle at the start, and the full speed (rad/s). */
  readonly rest: number;
  readonly speed: number;
}
/** FN-A: the share of a roof's fans that still turns, per stage. */
export const FAN_SHARE = [1, 0.75, 0.5, 0.25, 0] as const;
/** The brown-out: from this stage the last fans labour (slower, and the speed sags and catches). */
const SAG_STAGE = 3;
const SAG_SPEED_K = 0.6;

export function fansOf(roofs: Iterable<RoofLayout>): RoofFan[] {
  const out: RoofFan[] = [];
  for (const l of roofs) {
    const own = l.units.map((u, i): RoofFan => {
      const seed = out.length + i + 1;
      return { ...fanOf(u), roof: l.name, rank: 0, seed, rest: roofHash(seed * 3.3) * TAU, speed: (0.7 + 0.5 * roofHash(seed * 7.1)) * TAU };
    });
    out.push(...own);
    [...own].sort((a, b) => roofHash(a.seed) - roofHash(b.seed)).forEach((f, i) => (f.rank = i / own.length));
  }
  return out;
}
export const fanTurns = (f: RoofFan, stage: number): boolean => f.rank < (FAN_SHARE[stage - 1] ?? 0);
/** The speed (rad/s) of a turning fan at time `t` (the page's angle, differentiated: always forward). */
export function fanSpeed(f: RoofFan, stage: number, t: number): number {
  if (stage < SAG_STAGE) return f.speed;
  return f.speed * SAG_SPEED_K + 0.55 * 1.7 * Math.cos(t * 1.7 + f.seed) + 0.25 * 4.3 * Math.cos(t * 4.3 + f.seed * 2);
}

/* ------------------------------------------------------------------------------------------------ steam */
export interface SteamVent {
  readonly x: number;
  readonly y: number;
  readonly roof: string;
  /** 0–1 over the whole city: a vent with rank ≥ the stage's share has gone cold. */
  readonly rank: number;
  readonly seed: number;
}
export const STEAM_SHARE = [1, 1, 0.6, 0.4, 0] as const;
/**
 * The steaming vents of a run: 1 to 4 per roof (D2), from the run's seed, so every player sees the same. Only vents
 * whose steam stays over their own roof can be chosen (a vent by the far parapet would puff over the street).
 */
export function steamVentsOf(roofs: Iterable<RoofLayout>, runSeed: number): SteamVent[] {
  const picked: { x: number; y: number; roof: string }[] = [];
  for (const l of roofs) {
    const R = rng(`roof_steam_${runSeed}_${l.name}`);
    const own = l.vents.filter((v) => staysOver(l.box, v.x, v.y, STEAM_REACH));
    const n = Math.min(own.length, 1 + Math.floor(R() * 4));
    for (let i = 0; i < n; i++) picked.push({ ...(own.splice(Math.floor(R() * own.length), 1)[0] as { x: number; y: number }), roof: l.name });
  }
  // the order they go cold in
  const R = rng(`roof_steam_${runSeed}`);
  const order = picked.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(R() * (i + 1));
    [order[i], order[j]] = [order[j] as number, order[i] as number];
  }
  return picked.map((v, i) => ({ ...v, rank: (order[i] as number) / picked.length, seed: i + 1 }));
}
export const ventSteams = (v: SteamVent, stage: number): boolean => v.rank < (STEAM_SHARE[stage - 1] ?? 0);

/* ------------------------------------------------------------------------------------------------ caved corners */
/** Whether a disc (m) lies on a roof corner that has caved in by `stage` (the painter draws the holes from stage 4). */
export function onCavedCorner(d: Dressing, stage: number, x: number, y: number, r: number): boolean {
  if (stage < 4) return false;
  for (const { poly, stage: at } of d.ruinedRoofs) {
    if (at > stage) continue;
    let inside = false;
    const n = poly.length / 2;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const ax = poly[i * 2] as number;
      const ay = poly[i * 2 + 1] as number;
      const bx = poly[j * 2] as number;
      const by = poly[j * 2 + 1] as number;
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
      const k = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
      if (Math.hypot(ax + (bx - ax) * k - x, ay + (by - ay) * k - y) < r) return true;
    }
    if (inside) return true;
  }
  return false;
}
