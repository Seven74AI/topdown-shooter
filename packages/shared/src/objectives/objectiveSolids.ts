import type { World } from "../core/world";
import type { MapBox } from "../map/districtMap";
import { fillObstacles } from "../map/obstacles";
import { setNavWalls } from "../zombies/flowField";
import { OBJECTIVE_SOLID, OBJECTIVE_STATE } from "./objectiveState";
import { objectiveKind, objectiveLook, type PropBox } from "./props";

/** The names of the prop's boxes in `world.obstacles.solids` (the build ghost's reason). */
export const OBJECTIVE_BOX = "objective_prop";
export const OBJECTIVE_OPENS_BOX = "objective_crates";

const boxAt = (name: string, b: PropBox, x: number, y: number): MapBox => Object.freeze({ name, minX: x + b[0], minY: y + b[1], maxX: x + b[2], maxY: y + b[3] });

/**
 * Story 14.5 (J3, J4): THE shared apply of the prop's solid boxes, the same on the server, in solo, in the client's mirror
 * and in its Predictor: brings `world.obstacles` (bodies, bullets, placement, every blast's shelter) and the three nav grids'
 * walls to `world.objective.solid`. True when something changed. A few times per run; a compare of numbers otherwise.
 * Bodies standing in a new box are the caller's (`objective.ts`; the client moves nobody).
 */
export function applyObjectiveSolids(world: World): boolean {
  const o = world.objective;
  const obs = world.obstacles;
  const mask = o.state === OBJECTIVE_STATE.NONE ? 0 : o.solid;
  if (mask === obs.objective.mask && (mask === 0 || (o.x === obs.objective.x && o.y === obs.objective.y && o.kind === obs.objective.kind && o.look === obs.objective.look))) return false;
  const at = obs.objective;
  at.mask = mask;
  at.x = o.x;
  at.y = o.y;
  at.kind = o.kind;
  at.look = o.look;
  at.solids.length = 0;
  at.shotBlockers.length = 0;
  const look = objectiveLook(world);
  const kind = objectiveKind(o);
  if (look !== null && kind !== null) {
    if ((mask & OBJECTIVE_SOLID.BODY) !== 0) at.solids.push(boxAt(OBJECTIVE_BOX, look.body, o.x, o.y));
    if ((mask & OBJECTIVE_SOLID.OPENS) !== 0 && look.opens) at.solids.push(boxAt(OBJECTIVE_OPENS_BOX, look.opens, o.x, o.y));
    if (world.balance.objectives[kind].stopsShots) for (const b of at.solids) at.shotBlockers.push(b);
  }
  fillObstacles(obs, world.map, obs.stage, obs.variants);
  obs.version++;
  const p = world.pathing;
  setNavWalls(p.nav, obs.solids);
  setNavWalls(p.wide, obs.solids);
  setNavWalls(p.boss, obs.solids);
  // as a decay stage does: a Brute's or the Behemoth's field of the old walls is dropped (they walk straight until a fresh one)
  p.wideChase.sourceTick = -1;
  p.wideChase.building = false;
  p.bossChase.sourceTick = -1;
  p.bossChase.building = false;
  return true;
}
