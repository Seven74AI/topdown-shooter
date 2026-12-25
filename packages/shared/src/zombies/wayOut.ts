import type { World } from "../core/world";
import type { StealStats } from "../config/balanceSchema";
import { ticksFor } from "../core/time";
import { segmentHitsBuildings } from "../buildings/collision";
import { currentDecayStage } from "../map/decayStage";
import type { SpawnPoint } from "../map/districtMap";
import type { PlayerState } from "../player/player";
import { isSpawnBuried } from "../waves/spawnPick";
import { FLOW_UNITS_PER_M, FLOW_UNREACHED, dropFleeField, flowCellAt, flowCellCenterX, flowCellCenterY, flowEdgeClosed, flowEdgePinch, flowNextCell, rasterizeBuildings, requestFleeField, type NavGrid } from "./flowField";

/**
 * Story 15.3: where a running Looter goes. The way out is the open spawn point farthest from every standing player among
 * those it can walk to (it breaks nothing: buildings are walls to it), chosen when it starts to run, and again, among those
 * at least twice as far as `nextWayOutM`, when it has nearly reached it: so it never runs on the spot. With no such point
 * (closed in) it goes to the spot farthest from the players and stands there, looking again every `lookAgainS`.
 *
 * The way there is one flow field of its own (`PathingState.flee`), built once per choice in the shared budget; the one
 * before is followed until it is ready. Before the first: straight away from the nearest player.
 *
 * While none runs, a sneaking one uses the same field to get round buildings (`sneakRound`): the horde's own field goes
 * through the walls the horde breaks, and there it would stand for good.
 */

export interface WayOut {
  /** The nav cell it runs to (−1: none yet). */
  cell: number;
  /** Closed in: `cell` is the farthest corner, not a way out. */
  cornered: boolean;
  /** The tick it may choose again. */
  lookTick: number;
  /** The last tick a sneaking Looter used it to get round a wall (`sneakRound`); −1: it is a running one's. */
  sneakTick: number;
  /** While it sneaks: the nav cell of whoever it goes to, and the version of the walls and buildings, when it last looked for its way. */
  toCell: number;
  walls: number;
}

export function createWayOut(): WayOut {
  return { cell: -1, cornered: false, lookTick: 0, sneakTick: -1, toCell: -1, walls: -1 };
}

/** Choices made so far (tests; not read by the sim). */
export const wayOutStats = { choices: 0, cornered: 0, sneaks: 0 };

const open = (nav: NavGrid, c: number): boolean => nav.wallAt[c] === 0 && nav.buildingAt[c] === 0;

/** The cell of (x, y), or, when that one is part wall or building, the nearest open one (2 rings) with nothing in between; −1: none. */
function openCellNear(world: Readonly<World>, x: number, y: number): number {
  const nav = world.pathing.nav;
  const here = flowCellAt(nav, x, y);
  if (open(nav, here)) return here;
  const { cols, rows } = nav;
  const cx = here % cols;
  const cy = (here - cx) / cols;
  let best = -1;
  let bestD2 = Infinity;
  for (let ny = Math.max(0, cy - 2); ny <= Math.min(rows - 1, cy + 2); ny++) {
    for (let nx = Math.max(0, cx - 2); nx <= Math.min(cols - 1, cx + 2); nx++) {
      const c = ny * cols + nx;
      if (!open(nav, c)) continue;
      const px = flowCellCenterX(nav, c);
      const py = flowCellCenterY(nav, c);
      const d2 = (px - x) * (px - x) + (py - y) * (py - y);
      if (d2 >= bestD2 || segmentHitsBuildings(world, x, y, px, py, 0)) continue;
      best = c;
      bestD2 = d2;
    }
  }
  return best;
}

/** Scratch: the squared distance from (x, y) to the nearest standing player (Infinity: nobody stands). */
const from = { x: 0, y: 0, d2: 0, px: 0, py: 0 };
const checkPlayer = (p: PlayerState): void => {
  if (p.status !== "alive") return;
  const d2 = (p.x - from.x) * (p.x - from.x) + (p.y - from.y) * (p.y - from.y);
  if (d2 >= from.d2) return;
  from.d2 = d2;
  from.px = p.x;
  from.py = p.y;
};
function playerD2(world: Readonly<World>, x: number, y: number): number {
  from.x = x;
  from.y = y;
  from.d2 = Infinity;
  world.players.forEach(checkPlayer);
  return from.d2;
}

/** Walking distance in cells from `start` over open ground into `pathing.farDist` (−1: can't get there). */
function walkFrom(world: Readonly<World>, start: number): number {
  const { nav, farDist: dist, farQueue: q } = world.pathing;
  const { cols, rows } = nav;
  dist.fill(-1);
  let head = 0;
  let tail = 0;
  q[tail++] = start;
  dist[start] = 0;
  while (head < tail) {
    const c = q[head++] as number;
    const cx = c % cols;
    for (let k = 0; k < 4; k++) {
      const n = k === 0 ? c + 1 : k === 1 ? c - 1 : k === 2 ? c + cols : c - cols;
      if ((k === 0 && cx === cols - 1) || (k === 1 && cx === 0) || n < 0 || n >= cols * rows) continue;
      if (dist[n] !== -1 || !open(nav, n) || flowEdgeClosed(nav, c, n) || flowEdgePinch(nav, c, n) !== 0) continue;
      dist[n] = (dist[c] as number) + 1;
      q[tail++] = n;
    }
  }
  return tail;
}

/** Chooses for a Looter at (x, y), at least `minWalkM` away, and has the field built. Closed in, it moves only for a corner clearly better than its own. */
function choose(world: World, x: number, y: number, minWalkM: number): void {
  const p = world.pathing;
  const nav = p.nav;
  if (nav.cells <= 1) return; // a World without pathing (client mirror, prediction)
  if (nav.version !== world.buildings.wallVersion) rasterizeBuildings(nav, world);
  const start = openCellNear(world, x, y);
  if (start < 0) return;
  const reached = walkFrom(world, start);
  const way = p.wayOut;
  const points = world.map.spawnPoints;
  const stage = currentDecayStage(world);
  let best = -1;
  let bestD2 = -1;
  for (let i = 0; i < points.length; i++) {
    const sp = points[i] as SpawnPoint & { minStage: number };
    if (sp.minStage > stage || isSpawnBuried(world, i)) continue;
    const c = openCellNear(world, sp.x, sp.y);
    if (c < 0 || (p.farDist[c] as number) < 0 || (p.farDist[c] as number) * nav.cellM < minWalkM) continue;
    const d2 = playerD2(world, sp.x, sp.y);
    if (d2 <= bestD2) continue;
    best = c;
    bestD2 = d2;
  }
  const cornered = best < 0;
  if (cornered) {
    for (let k = 0; k < reached; k++) {
      const c = p.farQueue[k] as number;
      const d2 = playerD2(world, flowCellCenterX(nav, c), flowCellCenterY(nav, c));
      if (d2 <= bestD2) continue;
      best = c;
      bestD2 = d2;
    }
    if (way.cornered && way.cell >= 0 && (p.farDist[way.cell] as number) >= 0) {
      const now = Math.sqrt(playerD2(world, flowCellCenterX(nav, way.cell), flowCellCenterY(nav, way.cell)));
      if (Math.sqrt(bestD2) <= now + BETTER_CORNER_M) return;
    }
    wayOutStats.cornered++;
  }
  wayOutStats.choices++;
  way.cornered = cornered;
  way.cell = best;
  requestFleeField(world, best);
}

/** A new corner must be this much farther from the players than the one it stands in (else it would fidget). */
const BETTER_CORNER_M = 1;

/** Looter `id` starts to run: its first way out (another one already running keeps its own: they share it). */
export function takeWayOut(world: World, id: number): void {
  const way = world.pathing.wayOut;
  if (way.sneakTick >= 0) forget(world); // that one leads to the players
  if (way.cell >= 0) return;
  way.lookTick = world.tick;
  choose(world, world.zombies.x[id] as number, world.zombies.y[id] as number, 0);
}

/** Each tick it runs: it chooses again when it is nearly there, or lost its way (a wall came or went), or stands in a corner. */
export function keepWayOut(world: World, id: number, s: Readonly<StealStats>): void {
  const p = world.pathing;
  const way = p.wayOut;
  if (p.fleeBuild || world.tick < way.lookTick) return;
  const x = world.zombies.x[id] as number;
  const y = world.zombies.y[id] as number;
  if (way.cell >= 0 && !way.cornered) {
    const here = openCellNear(world, x, y);
    const left = here < 0 ? FLOW_UNREACHED : (p.flee.front[here] as number);
    if (left < FLOW_UNREACHED && left > s.nextWayOutM * FLOW_UNITS_PER_M && flowNextCell(p.flee, p.nav, here) >= 0) return;
  }
  way.lookTick = world.tick + ticksFor(s.lookAgainS);
  choose(world, x, y, 2 * s.nextWayOutM);
}

function forget(world: World): void {
  const way = world.pathing.wayOut;
  way.cell = -1;
  way.cornered = false;
  way.sneakTick = -1;
  dropFleeField(world);
}

/** Nobody runs any more (a way round a wall stays while it is in use). */
export function dropWayOut(world: World): void {
  const way = world.pathing.wayOut;
  if (way.cell < 0 || (way.sneakTick >= 0 && world.tick - way.sneakTick <= 1)) return;
  forget(world);
}

/** `sneakRound`'s result: the point to walk to. */
export const roundTo = { x: 0, y: 0 };

/**
 * The way of a sneaking Looter at (x, y) to someone at (tx, ty) it has no clear line to, over open ground only: to the cell
 * nearest to them it can walk to, looked up again every `lookAgainS`. `start`: a building stands in the horde's way; from
 * then on it keeps to this way until its line is clear. False: not on such a way (or a Looter runs: the field is that one's).
 */
export function sneakRound(world: World, x: number, y: number, tx: number, ty: number, s: Readonly<StealStats>, start: boolean): boolean {
  const p = world.pathing;
  const { nav, wayOut: way } = p;
  if (nav.cells <= 1 || (way.cell >= 0 ? way.sneakTick < 0 : !start)) return false;
  if (way.cell < 0 || (!p.fleeBuild && world.tick >= way.lookTick)) {
    if (nav.version !== world.buildings.wallVersion) rasterizeBuildings(nav, world);
    const from = openCellNear(world, x, y);
    if (from < 0) return false;
    const toCell = flowCellAt(nav, tx, ty);
    const walls = world.obstacles.version * 4096 + world.buildings.wallVersion;
    way.lookTick = world.tick + ticksFor(s.lookAgainS);
    // they are where they were, no wall came or went, and its way still leads from here: the search would find the same
    if (way.cell < 0 || way.toCell !== toCell || way.walls !== walls || (p.flee.front[from] as number) >= FLOW_UNREACHED) {
      wayOutStats.sneaks++;
      const reached = walkFrom(world, from);
      let best = from;
      let bestD2 = Infinity;
      for (let k = 0; k < reached; k++) {
        const c = p.farQueue[k] as number;
        const dx = flowCellCenterX(nav, c) - tx;
        const dy = flowCellCenterY(nav, c) - ty;
        if (dx * dx + dy * dy >= bestD2) continue;
        best = c;
        bestD2 = dx * dx + dy * dy;
      }
      way.cell = best;
      way.toCell = toCell;
      way.walls = walls;
      requestFleeField(world, best);
    }
  }
  way.sneakTick = world.tick;
  const to = p.flee.sourceTick < 0 ? -1 : ahead(world, openCellNear(world, x, y), x, y);
  roundTo.x = to < 0 ? x : flowCellCenterX(nav, to); // not built yet: it waits
  roundTo.y = to < 0 ? y : flowCellCenterY(nav, to);
  return true;
}

/** The cell a few steps on from `here`, the open cell of (x, y), along the field; −1: the field doesn't reach it. */
function ahead(world: Readonly<World>, here: number, x: number, y: number): number {
  const { flee, nav } = world.pathing;
  if (here < 0 || (flee.front[here] as number) >= FLOW_UNREACHED) return -1;
  let to = here;
  if (here !== flowCellAt(nav, x, y)) return to; // back into the open first
  for (let k = 0; k < world.balance.zombies.pathing.lookaheadCells; k++) {
    const next = flowNextCell(flee, nav, to);
    if (next < 0) break;
    to = next;
  }
  return to;
}

/** `fleeSteer`'s result: the velocity of a running Looter. */
export const fleeVel = { x: 0, y: 0 };

/** It starts to round a player this far before it would touch them. */
const ROUND_M = 0.3;

/** Where a running Looter of `radiusM` at (x, y) goes this tick, at `mps`. */
export function fleeSteer(world: Readonly<World>, x: number, y: number, radiusM: number, mps: number): void {
  const { flee, nav, wayOut } = world.pathing;
  fleeVel.x = 0;
  fleeVel.y = 0;
  let dx = 0;
  let dy = 0;
  const here = flee.sourceTick < 0 ? -1 : openCellNear(world, x, y);
  const to = ahead(world, here, x, y);
  if (to >= 0) {
    if (to === wayOut.cell && here === to && here === flowCellAt(nav, x, y)) return; // it is there: it stands
    dx = flowCellCenterX(nav, to) - x;
    dy = flowCellCenterY(nav, to) - y;
  }
  const near = playerD2(world, x, y);
  if (to < 0) {
    if (near === Infinity) return;
    dx = x - from.px;
    dy = y - from.py;
  }
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d < 1e-4) return;
  dx /= d;
  dy /= d;
  // Someone stands in its way: round them at full speed, on the side it is already on (sliding along them it would crawl).
  const px = from.px - x;
  const py = from.py - y;
  const room = radiusM + world.balance.player.radiusM + ROUND_M;
  if (near < room * room && near > 1e-8 && dx * px + dy * py > 0) {
    const side = dx * py - dy * px > 0 ? 1 : -1;
    const k = side / Math.sqrt(near);
    dx = py * k;
    dy = -px * k;
  }
  fleeVel.x = dx * mps;
  fleeVel.y = dy * mps;
}
