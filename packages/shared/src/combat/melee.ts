import type { MeleeStats } from "../config/balanceSchema";
import { queryRadius } from "../core/spatialGrid";
import type { World } from "../core/world";
import { circleOverlapsSector } from "../math/sector";
import { DEG_TO_RAD } from "../math/vec";
import type { PlayerState } from "../player/player";
import { isZombieAlive, zombieTypeOf } from "../zombies/zombiePool";
import { applyLyingDamage, lyingInArc } from "../zombies/sleeper";
import { maxZombieRadius } from "../zombies/zombieTypes";
import { applyKnockback, applyZombieDamage, applyZombieDamageQuiet, knockbackShare, knockbacks } from "./damage";
import { zombieCandidates as candidates } from "./scratch";
import { meleeLineClear } from "./cover";
import type { WeaponId } from "./weapons";
import type { ZombieView } from "./rewind";
import { bossBodyOn } from "../boss/bossState";
import { applyBossDamage, bossInArc } from "../boss/bossDamage";

const MIN_DIST = 1e-6;

/**
 * One instant melee swing (FR14, Story 1.9) from the player's center along the unit aim (dirX, dirY):
 * emits `melee.swung`, then damages every live zombie whose body overlaps the arc
 * (`stats.rangeM` to the zombie's edge, `stats.arcDeg` wide) through `applyZombieDamage`, so the
 * flash, pushback and kill events are the ones guns use. Each zombie is pushed straight away from
 * the player. No aim assist. Requires the zombie grid to be current. Returns hits.
 * Story 5.2 (designer, review round; replaces 1.9's "melee ignores cover"): a zombie in the arc is
 * hit only when the line from the wielder's centre to its centre is clear (`meleeLineClear`: walls,
 * cars, the bus, buildings and wall buildings block; barriers, sandbags, traps and mines don't).
 * Story 2.12: with a `view`, the arc is tested against those (rewound) positions; the damage and
 * the pushback (away from the player, along the rewound direction) go to the present zombie.
 *
 * Story 5.2: a weapon with `knockbackM` > 0 (the Fire Axe) then knocks each zombie it hit and
 * didn't kill back along the same direction through the shared swept `applyKnockback` (stops at
 * the first face; once per zombie per swing: each candidate is visited once). A `quietHits` weapon
 * (the Chainsaw, 10 swings/s) sends no `zombie.hit` per zombie (`applyZombieDamageQuiet`), and its
 * `melee.swung` (emitted after the hits) carries the hit count for the client's sparks.
 * Story 5.1: `damage` per zombie hit is the caller's `weaponDamage(balance, weapon, slot.level)`
 * (an axe swing and every Chainsaw tick).
 */
export function swingMelee(
  world: World,
  p: PlayerState,
  weapon: WeaponId,
  stats: MeleeStats,
  damage: number,
  dirX: number,
  dirY: number,
  view: ZombieView | null = null,
): number {
  const ox = p.x;
  const oy = p.y;
  const reach = stats.rangeM;
  const half = (stats.arcDeg / 2) * DEG_TO_RAD;
  const cosH = Math.cos(half);
  const sinH = Math.sin(half);
  const quiet = stats.quietHits;
  if (!quiet) world.events.emit({ type: "melee.swung", playerId: p.id, weapon, x: ox, y: oy, dirX, dirY, arcDeg: stats.arcDeg, rangeM: reach });
  const knock = stats.knockbackM;

  const z = world.zombies;
  const xs = view ? view.x : z.x;
  const ys = view ? view.y : z.y;
  const count = queryRadius(view ? view.grid : world.zombieGrid, xs, ys, ox, oy, reach + maxZombieRadius(world.balance), candidates);
  let hits = 0;
  for (let k = 0; k < count; k++) {
    const id = candidates[k] as number;
    // The grid was built at the start of combat: skip zombies killed earlier this tick.
    if (!isZombieAlive(z, id)) continue;
    const r = world.balance.zombies.types[zombieTypeOf(z, id)]?.radiusM ?? 0;
    const cx = xs[id] as number;
    const cy = ys[id] as number;
    if (!circleOverlapsSector(cx, cy, r, ox, oy, dirX, dirY, reach, cosH, sinH)) continue;
    if (!meleeLineClear(world, ox, oy, cx, cy)) continue; // Story 5.2: no hit through a wall
    const vx = cx - ox;
    const vy = cy - oy;
    const d = Math.sqrt(vx * vx + vy * vy);
    const px = d > MIN_DIST ? vx / d : dirX;
    const py = d > MIN_DIST ? vy / d : dirY;
    const died = quiet
      ? applyZombieDamageQuiet(world, id, damage, px, py, stats.hitPushbackM, p.id, weapon)
      : applyZombieDamage(world, id, damage, px, py, stats.hitPushbackM, p.id, weapon);
    if (knock > 0 && !died) {
      knockbacks.applied++;
      if (applyKnockback(world, id, px, py, knock) < knock * knockbackShare(world, id) - 1e-9) knockbacks.stopped++;
    }
    hits++;
  }
  // Story 15.2: lying Sleepers in the arc: damage and nothing else (no hit count, no push), so the swing gives nothing away.
  const lying = view ?? z;
  for (let k = 0; k < lying.lyingCount; k++) {
    const id = lying.lyingIds[k] as number;
    if (isZombieAlive(z, id) && lyingInArc(world, id, view, ox, oy, dirX, dirY, reach, cosH, sinH, meleeLineClear)) applyLyingDamage(world, id, damage, p.id, weapon);
  }
  // Story 6.5 (D4): the Behemoth's body in the arc (its 2 m circle), through the same line rule (no hit
  // through a wall or barricade to its centre). The present body (melee hits are instant); no pushback.
  if (bossBodyOn(world.boss) && bossInArc(world, ox, oy, dirX, dirY, reach, cosH, sinH) && meleeLineClear(world, ox, oy, world.boss.x, world.boss.y)) {
    if (applyBossDamage(world, damage, p.id, weapon) > 0) hits++;
  }
  if (quiet) world.events.emit({ type: "melee.swung", playerId: p.id, weapon, x: ox, y: oy, dirX, dirY, arcDeg: stats.arcDeg, rangeM: reach, hits });
  return hits;
}

