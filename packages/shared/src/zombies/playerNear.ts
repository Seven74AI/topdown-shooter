import type { World } from "../core/world";
import type { PlayerState } from "../player/player";
import { shotLineClear } from "../combat/cover";

/** Scratch (a module-level callback: no closure per tick). */
const near = { world: null as World | null, x: 0, y: 0, r2: 0, found: false };
const checkNear = (p: PlayerState): void => {
  if (near.found || p.status !== "alive") return;
  const dx = p.x - near.x;
  const dy = p.y - near.y;
  if (dx * dx + dy * dy <= near.r2 && shotLineClear(near.world as World, near.x, near.y, p.x, p.y)) near.found = true;
};

/** A standing player is within `m` of (x, y) with no map cover in between (Screamers 14.3, Sleepers 15.2). */
export function playerNear(world: World, x: number, y: number, m: number): boolean {
  near.world = world;
  near.x = x;
  near.y = y;
  near.r2 = m * m;
  near.found = false;
  world.players.forEach(checkNear);
  near.world = null;
  return near.found;
}
