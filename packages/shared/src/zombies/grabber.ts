import { damagePlayerBy } from "../combat/damage";
import { meleeLineClear } from "../combat/cover";
import type { GrabStats } from "../config/balanceSchema";
import { hasObstacles, pushOutOfBuildings, pushed } from "../buildings/collision";
import { ticksFor } from "../core/time";
import type { World } from "../core/world";
import { GRAB, clearGrab, endGrabAt, grabStatsOf, inGrabReach, isGrabbed, offerGrab } from "../player/grab";
import type { PlayerState } from "../player/player";
import { isRushing } from "./screamer";
import { zombieTypeOf } from "./zombiePool";
import { ZOMBIE_STATE, isRushState, isWindupState } from "./zombieTypes";

/**
 * Story 15.7 (Epic 15, designer 2026-12-24): Grabbers. They only grab players (a barricade in the way they hit).
 *
 * - A standing player it may take within `grab.reachM`, no wall in between → WINDUP / RUSH_WINDUP: it stops, turns to them
 *   and opens its arms for `openS`; it looks that way until it is done.
 * - Then its arms snatch at the nearest such player in its front half: SNATCH. Whether they are caught is decided by what
 *   that player sees (`player/grab.ts`). Nobody there, or they got out: SLIP, helpless for `slipS`.
 * - HOLD: from `holdM` behind the player (caught by the leg in a bear trap it can't step, and holds from where it is),
 *   `hurt` HP every `hurtEveryS`, for `holdS`; `aloneS` once nobody else stands (never less than already served). Then SLIP.
 * - Its death frees the player when they see it, and hurts them no more from that tick.
 *
 * A player in or near a hold (`grabPhase`), just out of one (before `grabSafeTick`) or spawn-protected can't be taken, so two never
 * hold the same one. Its clock is `spitTicks` (Grabbers have no spit), the player `spitTarget`. No randomness, no allocation.
 */

/** So far (tests and sims; not read by the sim). */
export const grabberStats = { warnings: 0, snatches: 0, holds: 0, missed: 0, hits: 0 };

export function grabOf(world: Readonly<World>, id: number): Readonly<GrabStats> | undefined {
  return world.balance.zombies.types[zombieTypeOf(world.zombies, id)]?.grab;
}

const mayTake = (p: Readonly<PlayerState>, tick: number): boolean => p.status === "alive" && p.grabPhase === GRAB.NONE && p.grabSafeTick <= tick && p.protectTicks === 0;

/** The search in progress (one record: no closure per tick). */
const reach = { world: null as World | null, x: 0, y: 0, fx: 0, fy: 0, m: 0, tick: 0, best: null as PlayerState | null, bestD2: 0 };
const look = (p: PlayerState): void => {
  if (!mayTake(p, reach.tick) || !inGrabReach(reach.world as World, reach.x, reach.y, reach.fx, reach.fy, p.x, p.y, reach.m)) return;
  const d2 = (p.x - reach.x) ** 2 + (p.y - reach.y) ** 2;
  if (d2 > reach.bestD2 || (d2 === reach.bestD2 && reach.best !== null && p.id > reach.best.id)) return;
  reach.best = p;
  reach.bestD2 = d2;
};

/** Whom arms that are open at (x, y) along (fx, fy) would catch at tick `tick` (the warning's ring), or null. */
export function grabTarget(world: Readonly<World>, x: number, y: number, fx: number, fy: number, tick: number): PlayerState | null {
  const g = grabStatsOf(world.balance);
  return g ? takeable(world as World, x, y, fx, fy, g.reachM, tick) : null;
}
/** The nearest player a Grabber at (x, y) may take within `m`, in front of it along (fx, fy) (0, 0: all round), or null. A tie: the lower id. */
function takeable(world: World, x: number, y: number, fx: number, fy: number, m: number, tick = world.tick): PlayerState | null {
  reach.world = world;
  reach.x = x;
  reach.y = y;
  reach.fx = fx;
  reach.fy = fy;
  reach.m = m;
  reach.tick = tick;
  reach.best = null;
  reach.bestD2 = Infinity;
  world.players.forEach(look);
  const best = reach.best;
  reach.world = null;
  reach.best = null;
  return best;
}

const others = { of: "", stand: false };
const countOther = (p: PlayerState): void => {
  if (p.id !== others.of && p.status === "alive") others.stand = true;
};
/** Somebody else stands who could come and help. */
function friendStands(world: Readonly<World>, id: string): boolean {
  others.of = id;
  others.stand = false;
  world.players.forEach(countOther);
  return others.stand;
}

let hurtWorld: World | null = null;
/** One tick of a player's hold: the health it costs, only while its Grabber lives, never more than the hold is long. */
const hurtHeld = (p: PlayerState): void => {
  const world = hurtWorld as World;
  const g = grabStatsOf(world.balance);
  if (!g || !isGrabbed(p) || !p.grabHurts) return;
  if (p.grabServed >= p.grabEndTick - p.grabTick - ticksFor(g.closeS)) return;
  p.grabServed++;
  if (p.grabServed % ticksFor(g.hurtEveryS) !== 0) return;
  grabberStats.hits++;
  damagePlayerBy(world, p, g.hurt, "zombie", null, p.grabBy);
};

/** Every living Grabber, once per tick before the zombies move; then what the holds cost. */
export function updateGrabbers(world: World): void {
  const z = world.zombies;
  for (let i = 0; i < z.aliveCount; i++) {
    const id = z.aliveIds[i] as number;
    const g = grabOf(world, id);
    if (g) grabberStep(world, id, g);
  }
  hurtWorld = world;
  world.players.forEach(hurtHeld);
  hurtWorld = null;
}

function grabberStep(world: World, id: number, g: Readonly<GrabStats>): void {
  const z = world.zombies;
  const state = z.state[id] as number;
  const x = z.x[id] as number;
  const y = z.y[id] as number;
  if (state === ZOMBIE_STATE.SNATCH || state === ZOMBIE_STATE.HOLD) {
    const p = world.players.get(z.spitTarget[id] ?? "");
    if (!p || p.grabPhase === GRAB.NONE || p.grabBy !== id) {
      if (state === ZOMBIE_STATE.SNATCH) grabberStats.missed++;
      slip(world, id, g);
      return;
    }
    const closed = p.grabTick + ticksFor(g.closeS);
    if (!friendStands(world, p.id)) endGrabAt(p, Math.max(closed + ticksFor(g.aloneS), world.tick + 1));
    if (state === ZOMBIE_STATE.SNATCH && isGrabbed(p)) {
      z.state[id] = ZOMBIE_STATE.HOLD;
      grabberStats.holds++;
      stepBehind(world, id, p, g);
    }
    if (p.grabEndTick <= world.tick + 1) slip(world, id, g);
    return;
  }
  if (isWindupState(state) || state === ZOMBIE_STATE.SLIP) {
    const left = (z.spitTicks[id] as number) - 1;
    z.spitTicks[id] = Math.max(0, left);
    if (left > 0) return;
    if (state === ZOMBIE_STATE.SLIP) z.state[id] = isRushing(world, id) ? ZOMBIE_STATE.RUSH : ZOMBIE_STATE.CHASE;
    else snatch(world, id, x, y, g);
    return;
  }
  const p = takeable(world, x, y, 0, 0, g.reachM);
  if (!p) return;
  z.state[id] = isRushState(state) ? ZOMBIE_STATE.RUSH_WINDUP : ZOMBIE_STATE.WINDUP;
  z.spitTicks[id] = ticksFor(g.openS);
  z.facing[id] = Math.atan2(p.y - y, p.x - x);
  grabberStats.warnings++;
}

/** The arms are open: they snatch. What this tick does is on the screens at the next one. */
function snatch(world: World, id: number, x: number, y: number, g: Readonly<GrabStats>): void {
  const z = world.zombies;
  const fx = Math.cos(z.facing[id] as number);
  const fy = Math.sin(z.facing[id] as number);
  const p = takeable(world, x, y, fx, fy, g.reachM);
  if (!p) {
    grabberStats.missed++;
    slip(world, id, g);
    return;
  }
  const tick = world.tick + 1;
  offerGrab(p, id, x, y, fx, fy, tick, tick + ticksFor(g.closeS) + ticksFor(g.holdS));
  if (!friendStands(world, p.id)) endGrabAt(p, tick + ticksFor(g.closeS) + ticksFor(g.aloneS));
  z.state[id] = ZOMBIE_STATE.SNATCH;
  z.spitTarget[id] = p.id;
  grabberStats.snatches++;
}

/** Missed, or it lets go: helpless. */
function slip(world: World, id: number, g: Readonly<GrabStats>): void {
  const z = world.zombies;
  z.state[id] = ZOMBIE_STATE.SLIP;
  z.spitTicks[id] = ticksFor(g.slipS);
  z.spitTarget[id] = null;
}

/** It steps up behind the player it holds (unless a bear trap has its leg, or a wall is there). */
function stepBehind(world: World, id: number, p: Readonly<PlayerState>, g: Readonly<GrabStats>): void {
  const z = world.zombies;
  const len = Math.sqrt(p.grabDx * p.grabDx + p.grabDy * p.grabDy);
  if (len <= 0) return;
  const dx = p.grabDx / len;
  const dy = p.grabDy / len;
  z.facing[id] = Math.atan2(dy, dx);
  if ((z.holdTicks[id] as number) > 0) return;
  stepTo(world, id, p, dx, dy, g);
  z.prevX[id] = z.x[id] as number; // no speed: a turret would aim ahead of it
  z.prevY[id] = z.y[id] as number;
}
function stepTo(world: World, id: number, p: Readonly<PlayerState>, dx: number, dy: number, g: Readonly<GrabStats>): void {
  const z = world.zombies;
  const x = z.x[id] as number;
  const y = z.y[id] as number;
  const tx = p.x - dx * g.holdM;
  const ty = p.y - dy * g.holdM;
  if (!meleeLineClear(world, x, y, tx, ty)) return;
  const r = world.balance.zombies.types[zombieTypeOf(z, id)]?.radiusM ?? 0;
  if (hasObstacles(world)) {
    pushOutOfBuildings(world, tx, ty, r, x, y, true, true);
    z.x[id] = pushed.x;
    z.y[id] = pushed.y;
    return;
  }
  z.x[id] = Math.min(world.map.widthM - r, Math.max(r, tx));
  z.y[id] = Math.min(world.map.heightM - r, Math.max(r, ty));
}

let freeing = -1;
let freeTick = 0;
const freeFrom = (p: PlayerState): void => {
  if (p.grabPhase === GRAB.NONE || p.grabBy !== freeing) return;
  p.grabHurts = false;
  endGrabAt(p, freeTick);
};

/** Zombie `id` is gone (killed or taken off the map): whoever it held is free once they see it. */
export function forgetGrab(world: World, id: number): void {
  if (!grabOf(world, id)) return;
  freeing = id;
  freeTick = world.tick + 1;
  world.players.forEach(freeFrom);
}

const release = (p: PlayerState): void => {
  if (p.grabPhase === GRAB.NONE) return clearGrab(p); // (the 3 s)
  p.grabHurts = false;
  endGrabAt(p, freeTick);
};

/** A build phase begins: every hold hurts no more and ends when its player sees this tick (at once would pull them back). */
export function releaseGrabs(world: World): void {
  freeTick = world.tick + 1;
  world.players.forEach(release);
}

/** No Grabber has anybody any more (a vote, the extraction, the end of the run). */
export function clearGrabs(world: World): void {
  world.players.forEach(clearGrab);
}
