import type { World } from "../core/world";
import type { SleepStats } from "../config/balanceSchema";
import type { BodyState } from "../bodies/bodies";
import { MAX_BODIES, ensureBodies, hasBody, placeAt, setBody } from "../bodies/bodies";
import { circleHitsAnything, circleHitsBuilding } from "../buildings/collision";
import { segmentBoxEntryT } from "../combat/cover";
import type { ZombieView } from "../combat/rewind";
import type { WeaponId } from "../combat/weapons";
import { ZOMBIE_POOL_CAPACITY } from "../config/constants";
import { createRng } from "../core/rng";
import { streamSeed } from "../core/seedStreams";
import { rebuildGrid } from "../core/spatialGrid";
import { ticksFor } from "../core/time";
import { relocateZombie } from "../decay/decaySystem";
import { recordDamager } from "../economy/economy";
import { circleOverlapsSector } from "../math/sector";
import { segmentCircleT } from "../math/sweep";
import type { PlayerState } from "../player/player";
import { playerNear } from "./playerNear";
import { isZombieAlive, killZombie, spawnZombie } from "./zombiePool";
import { ZOMBIE_STATE, isLyingState, zombieTypeIndex } from "./zombieTypes";

/**
 * Story 15.2 (Epic 15, designer 2026-12-24): Sleepers. A few of the run's still bodies (`bodies/`) get up.
 *
 * - **Lying (`layDown`, at the wave's start):** a Sleeper takes the place of a body, exactly (LYING). Nothing it does or
 *   that is done to it may show: it isn't in `world.zombieGrid` (`rebuildZombieGrid`), so nothing that asks the grid
 *   (separation, aim assist, turrets, the boss) ever finds it, and every loop over `aliveIds` skips it (`isLyingState`).
 * - **Shots:** only the weapons ask for it, through the capsule below (`lyingShotT`, `lyingInArc`, `lyingDistance`). A hit
 *   goes to its lying HP (`applyLyingDamage`): no `zombie.hit`, no push, no pierce used, no burning. `lieForgetS` after
 *   the last hit it is whole again. A shot that saw it lying (a rewound view) counts that way even if it has got up since.
 * - **Waking (`updateSleepers`, before anyone moves):** a standing player within `wakeM` with no map cover in between: it
 *   gets up for `riseS` (RISING, on `spitTicks`: it stands, hits nothing, and is shot like any zombie, by its walking HP),
 *   then walks. When only lying ones are left of a wave, they all get up (`wakeLastSleepers`), so every wave ends.
 *
 * Bodies and Sleepers draw from their own streams (`bodies`, `bodies:<wave>`): no other draw moves. No allocation per tick.
 */

/** Laid down, woken and killed so far (tests, sims and logs; not read by the sim). */
export const sleeperStats = { laid: 0, woken: 0, wokenLast: 0, killedLying: 0 };

const SLEEPER = zombieTypeIndex("sleeper");

export function sleepOf(world: Readonly<World>): Readonly<SleepStats> | undefined {
  return world.balance.zombies.types.sleeper?.sleep;
}

// ───────────────────────────── The grid without them ─────────────────────────────

const gridIds = new Int32Array(ZOMBIE_POOL_CAPACITY);

/** `world.zombieGrid` over every zombie but the lying ones, which go into the pool's own short list (`lyingIds`). */
export function rebuildZombieGrid(world: World): void {
  const z = world.zombies;
  let n = 0;
  z.lyingCount = 0;
  for (let i = 0; i < z.aliveCount; i++) {
    const id = z.aliveIds[i] as number;
    if (isLyingState(z.state[id] as number)) z.lyingIds[z.lyingCount++] = id;
    else gridIds[n++] = id;
  }
  rebuildGrid(world.zombieGrid, gridIds, n, z.x, z.y);
}

// ───────────────────────────── The lying body's shape ─────────────────────────────

/** Half the capsule's core: `lengthM` counts the round ends. */
const halfCore = (s: Readonly<SleepStats>): number => s.lengthM / 2 - s.lieRadiusM;

/** The first t ∈ [0, 1] at which the segment touches the capsule lying at (x, y) along `rot` (0: it starts inside), or −1. */
export function lyingHitT(x0: number, y0: number, x1: number, y1: number, x: number, y: number, rot: number, half: number, r: number): number {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  // In the body's own frame: the core runs from (−half, 0) to (half, 0).
  const ax = (x0 - x) * c + (y0 - y) * s;
  const ay = (y0 - y) * c - (x0 - x) * s;
  const bx = (x1 - x) * c + (y1 - y) * s;
  const by = (y1 - y) * c - (x1 - x) * s;
  let t = segmentBoxEntryT(ax, ay, bx - ax, by - ay, -half, -r, half, r);
  const a = segmentCircleT(ax, ay, bx, by, -half, 0, r);
  const b = segmentCircleT(ax, ay, bx, by, half, 0, r);
  if (a >= 0 && (t < 0 || a < t)) t = a;
  if (b >= 0 && (t < 0 || b < t)) t = b;
  return t;
}

/** Zombie `id`'s place, by where `view` (or the pool) has it lying. */
function placeOf(world: Readonly<World>, id: number, view: Readonly<ZombieView> | null): number {
  const at = view ?? world.zombies;
  return placeAt(world.bodies, at.x[id] as number, at.y[id] as number);
}

/** Where along (x0, y0) → (x1, y1) a shot meets lying Sleeper `id`, or −1. */
export function lyingShotT(world: Readonly<World>, id: number, view: Readonly<ZombieView> | null, x0: number, y0: number, x1: number, y1: number): number {
  const s = sleepOf(world);
  const i = placeOf(world, id, view);
  if (!s || i < 0) return -1;
  const b = world.bodies;
  return lyingHitT(x0, y0, x1, y1, b.x[i] as number, b.y[i] as number, b.rot[i] as number, halfCore(s), s.lieRadiusM);
}

/** `lyingNear` result: the point of the body's core nearest to the asked one. */
export const lyingPoint = { x: 0, y: 0 };

/** How far (x, y) is from lying Sleeper `id`'s body (negative: inside it); the nearest point of its core goes into `lyingPoint`. */
export function lyingDistance(world: Readonly<World>, id: number, view: Readonly<ZombieView> | null, x: number, y: number): number {
  const s = sleepOf(world);
  const i = placeOf(world, id, view);
  if (!s || i < 0) return Infinity;
  const b = world.bodies;
  const c = Math.cos(b.rot[i] as number);
  const n = Math.sin(b.rot[i] as number);
  const h = halfCore(s);
  const u = Math.max(-h, Math.min(h, (x - (b.x[i] as number)) * c + (y - (b.y[i] as number)) * n));
  lyingPoint.x = (b.x[i] as number) + u * c;
  lyingPoint.y = (b.y[i] as number) + u * n;
  return Math.sqrt((x - lyingPoint.x) ** 2 + (y - lyingPoint.y) ** 2) - s.lieRadiusM;
}

/** Spots along the core that stand in for the whole body where an area is asked for (a swing, a cone, a fire): under 1 cm off. */
export const LYING_SPOTS = 9;

/** Spot `k` of lying Sleeper `id`'s core into `lyingPoint`; false when it lies nowhere. */
export function lyingSpot(world: Readonly<World>, id: number, view: Readonly<ZombieView> | null, k: number): boolean {
  const s = sleepOf(world);
  const i = placeOf(world, id, view);
  if (!s || i < 0) return false;
  const b = world.bodies;
  const u = halfCore(s) * ((2 * k) / (LYING_SPOTS - 1) - 1);
  lyingPoint.x = (b.x[i] as number) + u * Math.cos(b.rot[i] as number);
  lyingPoint.y = (b.y[i] as number) + u * Math.sin(b.rot[i] as number);
  return true;
}

/** Any part of lying Sleeper `id` is in the sector (`circleOverlapsSector`'s arguments), with a line `clear` to that part. */
export function lyingInArc(world: World, id: number, view: Readonly<ZombieView> | null, ox: number, oy: number, dirX: number, dirY: number, reachM: number, cosH: number, sinH: number, clear: (w: World, x0: number, y0: number, x1: number, y1: number) => boolean): boolean {
  const s = sleepOf(world);
  if (!s) return false;
  for (let k = 0; k < LYING_SPOTS; k++) {
    if (!lyingSpot(world, id, view, k)) return false;
    if (circleOverlapsSector(lyingPoint.x, lyingPoint.y, s.lieRadiusM, ox, oy, dirX, dirY, reachM, cosH, sinH) && clear(world, ox, oy, lyingPoint.x, lyingPoint.y)) return true;
  }
  return false;
}

// ───────────────────────────── Hits ─────────────────────────────

/**
 * A hit on a Sleeper that lies (or lay when the shooter saw it): off its lying HP, with nothing sent. Returns true when it
 * died, which pays like any kill; the body stays where it lay, also when it was getting up by now (maybe beside that place).
 */
export function applyLyingDamage(world: World, id: number, amount: number, killerId: string | null, weapon: WeaponId, buildingId = 0): boolean {
  const z = world.zombies;
  const s = sleepOf(world);
  if (!s || !isZombieAlive(z, id)) return false;
  z.lieHp[id] = (z.lieHp[id] as number) - amount;
  z.lieTicks[id] = ticksFor(s.lieForgetS);
  if (killerId !== null && buildingId === 0) recordDamager(world, id, killerId);
  if ((z.lieHp[id] as number) > 0) return false;
  sleeperStats.killedLying++;
  setBody(world.bodies, z.liePlace[id] as number, true);
  killZombie(world, id, killerId, weapon, buildingId);
  return true;
}

// ───────────────────────────── Lying down ─────────────────────────────

const eligible = new Uint8Array(MAX_BODIES);

const scan = { x: 0, y: 0, r2: 0, near: false };
const checkStanding = (p: PlayerState): void => {
  if (p.status === "alive" && (p.x - scan.x) ** 2 + (p.y - scan.y) ** 2 < scan.r2) scan.near = true;
};

/** Something solid or a player's building stands on place `i`: it can't get up there. */
function covered(world: World, b: Readonly<BodyState>, i: number, s: Readonly<SleepStats>): boolean {
  const c = Math.cos(b.rot[i] as number);
  const n = Math.sin(b.rot[i] as number);
  const h = halfCore(s);
  for (let k = -1; k <= 1; k++) {
    if (circleHitsAnything(world, (b.x[i] as number) + k * h * c, (b.y[i] as number) + k * h * n, s.lieRadiusM)) return true;
  }
  return false;
}

/**
 * The wave's start: `count` of the bodies that lie in the streets become Sleepers, picked by the wave's own stream, each
 * exactly where its body lay. Never one within `pickMinPlayerM` of a standing player or under something built. Returns how
 * many there was room for.
 */
export function layDown(world: World, wave: number, count: number): number {
  const s = sleepOf(world);
  if (!s || count <= 0) return 0;
  ensureBodies(world);
  const b = world.bodies;
  let n = 0;
  scan.r2 = s.pickMinPlayerM * s.pickMinPlayerM;
  for (let i = 0; i < b.count; i++) {
    if (!hasBody(b, i)) continue;
    scan.x = b.x[i] as number;
    scan.y = b.y[i] as number;
    scan.near = false;
    world.players.forEach(checkStanding);
    if (!scan.near && !covered(world, b, i, s)) eligible[n++] = i;
  }
  const rng = createRng(streamSeed(world.seed, `bodies:${wave}`));
  let laid = 0;
  while (laid < count && n > 0) {
    const k = rng.int(0, n - 1);
    const i = eligible[k] as number;
    eligible[k] = eligible[--n] as number;
    const id = spawnZombie(world, "sleeper", b.x[i] as number, b.y[i] as number, true);
    if (id < 0) break; // the pool is full
    const z = world.zombies;
    z.state[id] = ZOMBIE_STATE.LYING;
    z.lieHp[id] = s.lieHp * world.waves.hpMult;
    z.liePlace[id] = i;
    setBody(b, i, false);
    laid++;
  }
  sleeperStats.laid += laid;
  return laid;
}

// ───────────────────────────── Getting up ─────────────────────────────

function wake(world: World, id: number, s: Readonly<SleepStats>): void {
  const z = world.zombies;
  const r = world.balance.zombies.types.sleeper?.radiusM ?? 0;
  // Something came to stand on it: beside it. With no room there it is gone while it still lies, so its body stays.
  if (circleHitsBuilding(world, z.x[id] as number, z.y[id] as number, r) && relocateZombie(world, id) !== 0) return;
  z.state[id] = ZOMBIE_STATE.RISING;
  z.spitTicks[id] = ticksFor(s.riseS);
  sleeperStats.woken++;
}

/** Every Sleeper's clocks, once per tick before the zombies move: the hits it forgets, who comes near, and its getting up. */
export function updateSleepers(world: World): void {
  const s = sleepOf(world);
  if (!s) return;
  const z = world.zombies;
  // From the end: one covered with no free spot near is removed (swap-remove).
  for (let i = z.aliveCount - 1; i >= 0; i--) {
    const id = z.aliveIds[i] as number;
    if (z.type[id] !== SLEEPER) continue;
    const state = z.state[id] as number;
    if (state === ZOMBIE_STATE.RISING) {
      z.spitTicks[id] = Math.max(0, (z.spitTicks[id] as number) - 1);
      if (z.spitTicks[id] !== 0) continue;
      z.state[id] = world.waves.rushing && z.waveZombie[id] === 1 ? ZOMBIE_STATE.RUSH : ZOMBIE_STATE.CHASE;
      z.lieHp[id] = 0;
      z.lieTicks[id] = 0;
      continue;
    }
    if (!isLyingState(state)) continue;
    const left = z.lieTicks[id] as number;
    if (left > 0) z.lieTicks[id] = left - 1;
    if (left === 1) {
      z.lieHp[id] = s.lieHp * world.waves.hpMult;
      world.economy.damagerCount[id] = 0; // forgotten: nobody assisted
    }
    if (playerNear(world, z.x[id] as number, z.y[id] as number, s.wakeM)) wake(world, id, s);
  }
}

/** The wave's Sleepers that lie. */
export function lyingInWave(world: Readonly<World>): number {
  const z = world.zombies;
  let n = 0;
  for (let i = 0; i < z.aliveCount; i++) {
    const id = z.aliveIds[i] as number;
    if (z.waveZombie[id] === 1 && isLyingState(z.state[id] as number)) n++;
  }
  return n;
}

/** Only lying Sleepers are left of the wave (the caller checks that nothing is queued): they all get up. Returns whether they did. */
export function wakeLastSleepers(world: World): boolean {
  const s = sleepOf(world);
  if (!s) return false;
  const z = world.zombies;
  let any = false;
  for (let i = 0; i < z.aliveCount; i++) {
    const id = z.aliveIds[i] as number;
    if (z.waveZombie[id] !== 1) continue;
    if (!isLyingState(z.state[id] as number)) return false;
    any = true;
  }
  if (!any) return false;
  for (let i = z.aliveCount - 1; i >= 0; i--) {
    const id = z.aliveIds[i] as number;
    if (z.waveZombie[id] !== 1) continue;
    wake(world, id, s);
    sleeperStats.wokenLast++;
  }
  return true;
}
