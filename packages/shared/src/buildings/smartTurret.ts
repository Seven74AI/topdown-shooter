import { bossBodyOn } from "../boss/bossState";
import { bulletLineClear } from "../combat/cover";
import { zombieCandidates as candidates } from "../combat/scratch";
import type { SmartTurretStats, TurretStats } from "../config/balanceSchema";
import { queryRadius } from "../core/spatialGrid";
import type { World } from "../core/world";
import type { PlayerState } from "../player/player";
import { shieldStops } from "../zombies/shield";
import { isZombieAlive, zombieTypeOf } from "../zombies/zombiePool";
import { isBerserkState, isFleeingState, isFrozenState, isGrabState, isWindupState } from "../zombies/zombieTypes";
import type { Building } from "./buildings";
import { distanceToBox } from "./collision";
import { GRID_STALE_MARGIN_M, MIN_AIM, leadAim } from "./turretAim";

/**
 * Story 14.6 (designer 2026-12-24): how a Smart turret (a type with a `turret.smart` block) picks its target. It asks
 * before every shot, so a better target is taken at the next one (at most 0.2 s later). Same range and line of sight
 * as the basic turret: the target's centre within `rangeM` and nothing that stops bullets in between. Like the basic
 * turret it sees in the dark and through fog.
 *
 * In this order (`SMART_PRIORITY`):
 * 0. a Grabber that has a player in its arms, or is closing them (Story 15.7);
 * 1. a Screamer that is warning, a Lineman (Story 15.6: once it is near, this turret is off), or one of the Chained that lost its
 *    partner (Story 15.8);
 * 2. a Spitter;
 * 3. a zombie attacking a player or this turret: it is winding up a swing (Brute, Riot zombie: only ever at a player), or
 *    it has hit within its last attack interval and is still at most `attackReachM` past touching a standing player or
 *    this turret. (A Bloater never hits: its swell can't be stopped, so it is an ordinary zombie.) One that is hitting a
 *    barricade or the survivor to escort isn't, unless it is also within `attackReachM` of touching the turret or a player;
 * 4. the nearest zombie, or the Behemoth when it is nearer (as for the basic turret);
 * 5. only when there is nothing else: the nearest Riot zombie whose shield would stop this turret's bullet;
 * 6. last of all a Stalker that stands frozen. One that runs is as urgent as a warning Screamer (Story 15.4).
 *
 * Within a priority the nearest wins, but the current target counts as `stickM` nearer, and an exact tie goes to the
 * current target, then to the lower pool slot. So two zombies at the same distance never make it swing to and fro.
 *
 * No randomness, no allocation.
 */
export const SMART_PRIORITY = { HOLDER: 0, SCREAMER: 1, SPITTER: 2, ATTACKER: 3, NEAREST: 4, SHIELDED: 5, FROZEN: 6, NONE: 7 } as const;

/** `Building.targetZombie`: nobody, or the Behemoth. */
export const NO_TARGET = -1;
export const BOSS_TARGET = -2;

/** The standing players this tick (rebuilt by `beginSmartTurrets`). */
const standing: PlayerState[] = [];
const collect = (p: PlayerState): void => {
  if (p.status === "alive") standing.push(p);
};

/** Once per tick, before the turrets. */
export function beginSmartTurrets(world: Readonly<World>): void {
  standing.length = 0;
  world.players.forEach(collect);
}

/** The turret shoots at nobody: whoever comes next is a new target. `targetTick` stays (when the last one was chosen). */
export function clearTarget(b: Building): void {
  b.targetZombie = NO_TARGET;
  b.targetGen = 0;
}

/** Zombie `id` is attacking a standing player or building `b` (see the top of the file). */
function attacks(world: Readonly<World>, id: number, b: Readonly<Building>, reachM: number): boolean {
  const z = world.zombies;
  const stats = world.balance.zombies.types[zombieTypeOf(z, id)];
  if (!stats) return false;
  if (stats.windupS > 0 && isWindupState(z.state[id] as number)) return true;
  if (z.attackCooldownTicks[id] === 0) return false;
  const x = z.x[id] as number;
  const y = z.y[id] as number;
  const reach = stats.radiusM + reachM;
  if (distanceToBox(x, y, b.minX, b.minY, b.maxX, b.maxY) <= reach) return true;
  for (let i = 0; i < standing.length; i++) {
    const p = standing[i] as PlayerState;
    const dx = p.x - x;
    const dy = p.y - y;
    if (dx * dx + dy * dy <= (reach + p.radiusM) * (reach + p.radiusM)) return true;
  }
  return false;
}

/** The priority of zombie `id` for turret `b` with its centre at (cx, cy). */
export function smartPriority(world: Readonly<World>, b: Readonly<Building>, t: Readonly<TurretStats>, smart: Readonly<SmartTurretStats>, id: number, cx: number, cy: number, dtS: number): number {
  return shielded(world, t, id, cx, cy, dtS) ? SMART_PRIORITY.SHIELDED : openPriority(world, b, smart, id);
}

/** Its priority if no shield is in the way. */
function openPriority(world: Readonly<World>, b: Readonly<Building>, smart: Readonly<SmartTurretStats>, id: number): number {
  const z = world.zombies;
  const stats = world.balance.zombies.types[zombieTypeOf(z, id)];
  if (stats?.stalk) return isFrozenState(z.state[id] as number) ? SMART_PRIORITY.FROZEN : SMART_PRIORITY.SCREAMER; // Story 15.4
  if (isGrabState(z.state[id] as number)) return SMART_PRIORITY.HOLDER; // Story 15.7: it holds a friend
  if (stats?.drain) return SMART_PRIORITY.SCREAMER; // Story 15.6: before it switches this turret off
  if (isBerserkState(z.state[id] as number)) return SMART_PRIORITY.SCREAMER; // Story 15.8: before it is there
  if (stats?.scream && isWindupState(z.state[id] as number)) return SMART_PRIORITY.SCREAMER;
  if (stats?.spit || isFleeingState(z.state[id] as number)) return SMART_PRIORITY.SPITTER; // Story 15.3: a Looter that runs, like a Spitter
  return attacks(world, id, b, smart.attackReachM) ? SMART_PRIORITY.ATTACKER : SMART_PRIORITY.NEAREST;
}

/** Its shield would stop this turret's bullet: the very direction the shot would fly in (the bullet leaves the muzzle along it). */
function shielded(world: Readonly<World>, t: Readonly<TurretStats>, id: number, cx: number, cy: number, dtS: number): boolean {
  const z = world.zombies;
  if (!world.balance.zombies.types[zombieTypeOf(z, id)]?.shield) return false;
  const aim = leadAim(t, cx, cy, z.x[id] as number, z.y[id] as number, z.prevX[id] as number, z.prevY[id] as number, dtS);
  return aim.lenM >= MIN_AIM && shieldStops(world, id, aim.x, aim.y, z.facing);
}

/** Turret `b`'s target now: a zombie slot, `BOSS_TARGET` or `NO_TARGET`. */
export function smartTarget(world: Readonly<World>, b: Readonly<Building>, t: Readonly<TurretStats>, smart: Readonly<SmartTurretStats>, cx: number, cy: number, dtS: number): number {
  const z = world.zombies;
  const r2 = t.rangeM * t.rangeM;
  let best: number = NO_TARGET;
  let bestRank: number = SMART_PRIORITY.NONE;
  let bestD = Infinity;
  let bestCurrent = false;
  const n = z.aliveCount === 0 ? 0 : queryRadius(world.zombieGrid, z.x, z.y, cx, cy, t.rangeM + GRID_STALE_MARGIN_M, candidates);
  for (let k = 0; k < n; k++) {
    const id = candidates[k] as number;
    if (!isZombieAlive(z, id)) continue;
    const x = z.x[id] as number;
    const y = z.y[id] as number;
    const d2 = (x - cx) * (x - cx) + (y - cy) * (y - cy);
    if (d2 > r2) continue;
    let rank = openPriority(world, b, smart, id);
    if (rank > bestRank) continue;
    const current = id === b.targetZombie && z.generation[id] === b.targetGen;
    const d = Math.sqrt(d2) - (current ? smart.stickM : 0);
    if (rank === bestRank && (d > bestD || (d === bestD && !current && (bestCurrent || id > best)))) continue;
    // Asked last: a shield only ever makes the priority worse, so a zombie that has lost already needs no check.
    if (shielded(world, t, id, cx, cy, dtS)) {
      if (bestRank < SMART_PRIORITY.SHIELDED) continue;
      if (bestRank === SMART_PRIORITY.SHIELDED && (d > bestD || (d === bestD && !current && (bestCurrent || id > best)))) continue;
      rank = SMART_PRIORITY.SHIELDED;
    }
    if (!bulletLineClear(world, cx, cy, x, y)) continue;
    best = id;
    bestRank = rank;
    bestD = d;
    bestCurrent = current;
  }
  const boss = world.boss;
  if (bossBodyOn(boss) && bestRank >= SMART_PRIORITY.NEAREST) {
    const d2 = (boss.x - cx) * (boss.x - cx) + (boss.y - cy) * (boss.y - cy);
    const d = Math.sqrt(d2) - (b.targetZombie === BOSS_TARGET ? smart.stickM : 0);
    if (d2 <= r2 && (bestRank > SMART_PRIORITY.NEAREST || d < bestD) && bulletLineClear(world, cx, cy, boss.x, boss.y)) best = BOSS_TARGET;
  }
  return best;
}
