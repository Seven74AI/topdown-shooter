import type { World } from "../core/world";
import type { ShieldStats } from "../config/balanceSchema";
import type { PlayerState } from "../player/player";
import { DEG_TO_RAD } from "../math/vec";
import { zombieTypeOf } from "./zombiePool";

/**
 * Story 14.4 (designer 2026-12-23): the Riot zombie's shield.
 *
 * - A bullet (a player's or a turret's, any pellet) flying at the front `shield.arcDeg`, centred on `pool.facing`, stops
 *   at the shield: no damage, no push, nothing behind it is hit even by a piercing round, and `zombie.shot_blocked`
 *   instead of `zombie.hit`. Only the bullet's direction counts, so the rule is the same at any distance.
 * - Everything else ignores it: melee, flames and burning, blasts, traps, fire zones (they never come through here).
 * - The shield turns toward the zombie's way (straight at its target, or along the flow field) at `turnDegPerS`, also while it pulls
 *   back to shove, so one player circling close outruns it, and it can only cover one of two players on different sides.
 * - Its shove starts on, and lands on, only someone inside that same arc: beside or behind it a player is safe.
 * - Online a shot meets the shield where the shooter saw it pointing (Story 2.12's rewind).
 *
 * No randomness, no allocation per tick.
 */

/** Bullets stopped so far (tests and logs; not read by the sim). */
export const shieldStats = { blocked: 0 };

/** Zombie `id`'s shield, pointing along `facing[id]`, stops a bullet flying along the unit (dirX, dirY). */
export function shieldStops(world: Readonly<World>, id: number, dirX: number, dirY: number, facing: Float32Array): boolean {
  const shield = world.balance.zombies.types[zombieTypeOf(world.zombies, id)]?.shield;
  if (!shield) return false;
  const f = facing[id] as number;
  return -(dirX * Math.cos(f) + dirY * Math.sin(f)) >= Math.cos((shield.arcDeg / 2) * DEG_TO_RAD);
}

/** The spot (dx, dy) away from zombie `id` lies in front of its shield: inside the same arc that stops bullets (its shove reaches only there). */
export function facesSpot(world: Readonly<World>, id: number, dx: number, dy: number, shield: Readonly<ShieldStats>): boolean {
  const f = world.zombies.facing[id] as number;
  return dx * Math.cos(f) + dy * Math.sin(f) >= Math.sqrt(dx * dx + dy * dy) * Math.cos((shield.arcDeg / 2) * DEG_TO_RAD);
}

/**
 * For the bots: which way round a shield at (zx, zy) pointing along `facing` the player at (px, py) gets past it (+1 / −1 =
 * turning toward +y from +x / the other way), or 0 when they already stand more than `marginDeg` outside its front arc.
 */
export function wayRoundShield(arcDeg: number, facing: number, zx: number, zy: number, px: number, py: number, marginDeg: number): number {
  const off = wrap(wrap(Math.atan2(py - zy, px - zx) - facing)); // an online heading is in [0, 2π)
  if (Math.abs(off) > (arcDeg / 2 + marginDeg) * DEG_TO_RAD) return 0;
  return off >= 0 ? 1 : -1;
}

/** Tells the clients that zombie `id`'s shield stopped a bullet, at the edge of its body the bullet came from. */
export function blockShot(world: World, id: number, dirX: number, dirY: number, weapon: string, sourceId: string | null, buildingId: number): void {
  const z = world.zombies;
  const r = world.balance.zombies.types[zombieTypeOf(z, id)]?.radiusM ?? 0;
  const x = (z.x[id] as number) - dirX * r;
  const y = (z.y[id] as number) - dirY * r;
  shieldStats.blocked++;
  if (buildingId > 0) world.events.emit({ type: "zombie.shot_blocked", zombieId: id, x, y, dirX, dirY, weapon, sourceId: null, buildingId });
  else world.events.emit({ type: "zombie.shot_blocked", zombieId: id, x, y, dirX, dirY, weapon, sourceId });
}

/** Turns zombie `id`'s shield toward (dx, dy), the short way round, at most one tick's worth. */
export function turnShield(world: World, id: number, dx: number, dy: number, shield: Readonly<ShieldStats>, dtS: number): void {
  if (dx === 0 && dy === 0) return;
  const facing = world.zombies.facing;
  const f = facing[id] as number;
  const max = shield.turnDegPerS * DEG_TO_RAD * dtS;
  const next = f + Math.min(max, Math.max(-max, wrap(Math.atan2(dy, dx) - f)));
  facing[id] = wrap(next);
}

/** An angle less than two turns off, one turn nearer to (−π, π]. */
function wrap(a: number): number {
  return a > Math.PI ? a - 2 * Math.PI : a <= -Math.PI ? a + 2 * Math.PI : a;
}

/** `spawnFacing` scratch (a module-level callback). */
const spawnAt = { x: 0, y: 0, d2: 0, dx: 0, dy: 0 };
const nearest = (p: PlayerState): void => {
  if (p.status !== "alive") return;
  const dx = p.x - spawnAt.x;
  const dy = p.y - spawnAt.y;
  const d2 = dx * dx + dy * dy;
  if (d2 >= spawnAt.d2) return;
  spawnAt.d2 = d2;
  spawnAt.dx = dx;
  spawnAt.dy = dy;
};

/** A new shield points at the nearest standing player (none: at the middle of the map). */
export function spawnFacing(world: Readonly<World>, x: number, y: number): number {
  spawnAt.x = x;
  spawnAt.y = y;
  spawnAt.d2 = Infinity;
  spawnAt.dx = world.map.widthM / 2 - x;
  spawnAt.dy = world.map.heightM / 2 - y;
  world.players.forEach(nearest);
  return Math.atan2(spawnAt.dy, spawnAt.dx);
}
