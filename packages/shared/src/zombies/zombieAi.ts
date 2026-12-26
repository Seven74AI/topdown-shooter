import { ticksFor } from "../core/time";
import { queryRadius } from "../core/spatialGrid";
import type { SystemFn } from "../core/systems";
import type { World } from "../core/world";
import { isGodFor } from "../core/god";
import type { PlayerState } from "../player/player";
import { damagePlayerBy } from "../combat/damage";
import { slowPlayer } from "../player/slow";
import type { ShieldStats, ZombieTypeStats } from "../config/balanceSchema";
import { zombieTypeOf } from "./zombiePool";
import { PUSH_ESCAPED, PUSH_STUCK, bodyFitsAlong, distanceToBox, hasObstacles, pushOutOfBuildings, pushed, segmentHitsBuildings } from "../buildings/collision";
import { buildingById, damageBuilding, type Building } from "../buildings/buildings";
import { FLOW_CELL_M, ZOMBIE_POOL_CAPACITY } from "../config/constants";
import { FLOW_UNREACHED, LURE_READY, flowCellAt, flowCellCenterX, flowCellCenterY, flowNearestReachedCell, flowNextCell, flowSharedMaxAgeTicks, flowStepBuilding, inFlankCone, isWideType, wideGapRing, type FlowField, type NavGrid, type ZombieProgress } from "./flowField";
import { ZOMBIE_STATE, ZOMBIE_TYPES, isFleeingState, isFrozenState, isGrabState, isGrabberBusyState, isLyingState, isRushState, isWindupState } from "./zombieTypes";
import { knockPlayer } from "../player/knockback";
import { meleeLineClear, segmentBoxEntryT } from "../combat/cover";
import { segmentHitsFire } from "../decay/fire";
import { collectStanding, spitterStep } from "./spit";
import { updateMines } from "../buildings/mine";
import { catchOnBearTraps } from "../buildings/bearTrap";
import { BLOATER_SWELL_WEAPON, burstBurntSwells, startSwell, tickSwell } from "./bloater";
import { killZombie } from "./zombiePool";
import { updateScreamers } from "./screamer";
import { rebuildZombieGrid, updateSleepers } from "./sleeper";
import { updateGrabbers } from "./grabber";
import { berserkStats, holdPair, leashPair, pairGoal, partnerOf, updateChained } from "./chained";
import { updateLooters } from "./looter";
import { updateStalkers } from "./stalker";
import { fleeSteer, fleeVel, roundTo, sneakRound } from "./wayOut";
import { facesSpot, turnShield } from "./shield";
import { stampedeContact, stampedeSteer, stampedeVel } from "../events/stampede";
import { damageSurvivor, survivorTarget, survivorWanted } from "../events/survivor";
import type { SurvivorState } from "../events/eventState";
import type { MapBox } from "../map/districtMap";

/** Neighbours considered per zombie (scratch buffer, never allocated per tick). */
const MAX_NEIGHBOURS = 64;
const neighbours = new Int32Array(MAX_NEIGHBOURS);
/** Below this distance two zombies count as coincident and are pushed along a fixed axis. */
const COINCIDENT_M = 1e-4;
/** Contact tolerance: a zombie resting against a player still counts as touching. */
const CONTACT_EPS_M = 0.02;
/** Story 14.3: a body this little into a wall still counts as clear of it (Float32 rounding against a face; as `FROM_INSIDE_EPS_M`). */
const START_CLEAR_EPS_M = 1e-3;
/** Story 14.4: a body that moved less than this in a tick stands still. */
const STILL_EPS_M = 1e-3;
/** A wide body resting against a wall may walk along it (Float32 rounding against the face). */
const WALK_EPS_M = 0.01;
/** Extra query distance for the overlap pass: zombies moved ≤ ~0.1 m since the grid was built. */
const OVERLAP_QUERY_MARGIN_M = 0.25;
/** Overlap-resolution passes per tick (more = firmer crowd, more cost). */
const OVERLAP_ITERATIONS = 2;
/**
 * Story 3.5: the line-of-sight test grows buildings by the zombie's radius plus this, so a zombie
 * resting against a wall (exactly one radius away after the push-out) counts as blocked by it.
 */
const LOS_MARGIN_M = 0.05;
/** Story 3.5: per zombie slot, the building its next field cell belongs to (0: none); written in pass 1, read in pass 4. */
const targetBuilding = new Int32Array(ZOMBIE_POOL_CAPACITY);
/** Story 3.5 review H1: 1 when the zombie followed the field this tick (pass 1 → pass 4). */
const fieldMode = new Uint8Array(ZOMBIE_POOL_CAPACITY);
/** Story 5.8: Bloaters whose swell burnt out in pass 4 (they burst after the pass, in this order). */
const swellDone = new Int32Array(ZOMBIE_POOL_CAPACITY);
/**
 * `steerByField` result (synchronous, one record). Story 6.13: `fieldEnd` — on a wide grid, the field
 * gave no next cell (the body stands at the field's end or in a grown wall cell with no reached cell
 * leading on); read only by `wideStall`. `offGrid`: a wide body stands in a grown wall cell; `atEnd`: its own way ends
 * where it stands, so it has nowhere to back out to; both read only by `wideWedge`.
 */
const steer = { x: 0, y: 0, fieldEnd: false, offGrid: false, atEnd: false };
/** Wide bodies backing out of a gap this tick (`wideWedge`), listed before pass 1. */
const backers = new Int32Array(ZOMBIE_POOL_CAPACITY);
let backerCount = 0;
/** 1: it backs out this tick (`collectBackers`), the same for every pass. */
const backing = new Uint8Array(ZOMBIE_POOL_CAPACITY);
/**
 * Story 6.10 (S3, DD2): what a zombie chases — a standing player or the survivor NPC (not a player:
 * it joins only this list, the chase seeding and the Spitters' list). Both have x, y, radiusM, status.
 */
type ChaseTarget = PlayerState | SurvivorState;
/** Story 6.13: a stuck wide body walking up to its building counts as getting closer when this much nearer than its closest yet (per tick). */
const STUCK_CLOSING_M = 0.01;
/**
 * Story 10.3 (deferred-work D13): each type's body radius by type index (`pool.type`), filled once at the top of
 * `updateZombies` from the balance. The six type objects have different shapes, so reading `types[t].radiusM` in the
 * per-pair loops was a megamorphic load of a double field, which V8 answers with a fresh boxed number every time
 * (~6.5 MB per 10 s with 150 zombies). Same values, so the same positions and digests.
 */
const typeRadius = new Float64Array(ZOMBIE_TYPES.length);

function fillTypeRadius(world: World): void {
  const types = world.balance.zombies.types;
  for (let t = 0; t < ZOMBIE_TYPES.length; t++) typeRadius[t] = types[ZOMBIE_TYPES[t] as (typeof ZOMBIE_TYPES)[number]]?.radiusM ?? 0;
}

/** Alive players this tick, rebuilt at the top of the system (no iterator allocation per zombie); then the survivor. */
const alivePlayers: ChaseTarget[] = [];
/** How many of `alivePlayers` are players (the survivor, when alive, is the last entry). */
let playerTargets = 0;
/** This tick's survivor target (null: none), compared by reference. */
let npc: SurvivorState | null = null;
let npcWorld: World | null = null;

function collectAlivePlayers(world: World): void {
  alivePlayers.length = 0;
  world.players.forEach((p) => {
    if (p.status === "alive") alivePlayers.push(p);
  });
  playerTargets = alivePlayers.length;
  npc = survivorTarget(world); // Story 6.10 (S3): with no survivor the list is exactly as before
  npcWorld = world;
  if (npc) alivePlayers.push(npc);
}

/** Nearest alive target to (x, y), or null. Ties keep the first player in insertion order (the survivor last). */
function nearestAlivePlayer(x: number, y: number): ChaseTarget | null {
  let best: ChaseTarget | null = null;
  let bestD2 = Infinity;
  for (let i = 0; i < alivePlayers.length; i++) {
    const p = alivePlayers[i] as ChaseTarget;
    if (p.status !== "alive") continue; // may go down mid-tick
    const dx = p.x - x;
    const dy = p.y - y;
    const d2 = dx * dx + dy * dy;
    if (p === npc && !survivorWanted(npcWorld as World, p, d2)) continue; // decision 6.10 B1: a waiting survivor only within 5 m
    if (d2 < bestD2) {
      bestD2 = d2;
      best = p;
    }
  }
  return best;
}

/** Story 15.3: the nearest standing player, the survivor left out (a Looter follows money). The list holds only who stands, and nobody goes down while it is read. */
function nearestPlayer(x: number, y: number): PlayerState | null {
  let best: PlayerState | null = null;
  let bestD2 = Infinity;
  for (let i = 0; i < playerTargets; i++) {
    const p = alivePlayers[i] as PlayerState;
    const d2 = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d2 >= bestD2) continue;
    bestD2 = d2;
    best = p;
  }
  return best;
}

/** Story 14.4: the nearest alive target in front of zombie `id`'s shield, or null: the only one its shove can land on. */
function nearestInFront(world: World, id: number, x: number, y: number, shield: Readonly<ShieldStats>): ChaseTarget | null {
  let best: ChaseTarget | null = null;
  let bestD2 = Infinity;
  for (let i = 0; i < alivePlayers.length; i++) {
    const p = alivePlayers[i] as ChaseTarget;
    if (p.status !== "alive") continue;
    const dx = p.x - x;
    const dy = p.y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 >= bestD2 || (p === npc && !survivorWanted(world, p, d2)) || !facesSpot(world, id, dx, dy, shield)) continue;
    bestD2 = d2;
    best = p;
  }
  return best;
}

/**
 * Story 14.3: a zombie that stands and does its own thing: winding up a swing, warning or screaming. It neither walks nor
 * hits anything meanwhile, not even a wall it touches while a bear trap holds it (review L1). Story 15.2: nor a Sleeper getting up. Story 15.4: nor a frozen Stalker.
 */
function isBusy(stats: Readonly<ZombieTypeStats>, state: number): boolean {
  if (isGrabberBusyState(state) || state === ZOMBIE_STATE.BERSERK_WINDUP) return true; // Story 15.7; Story 15.8: rearing up
  return state === ZOMBIE_STATE.SCREAM || state === ZOMBIE_STATE.RISING || isFrozenState(state) || ((stats.windupS > 0 || stats.scream !== undefined || stats.grab !== undefined) && isWindupState(state));
}

/** Story 6.8 (F5): a standing player's centre is within `m` of (x, y). */
function standingWithin(x: number, y: number, m: number): boolean {
  const m2 = m * m;
  for (let i = 0; i < playerTargets; i++) {
    const p = alivePlayers[i] as PlayerState;
    if (p.status !== "alive") continue;
    const dx = p.x - x;
    const dy = p.y - y;
    if (dx * dx + dy * dy <= m2) return true;
  }
  return false;
}

/**
 * Story 6.8 (F5, DD3): a lured zombie's velocity into `steer`: by the lure field (the wide one for a
 * wide body) round cover to the car — never a straight line through it — and, once at the car (a seed
 * cell) or before the field is built, straight at its centre (the car's own box stops it: it crowds round).
 */
function lureSteer(world: World, id: number, x: number, y: number, speedMps: number): void {
  const pa = world.pathing;
  const car = world.special.carAlarm;
  const wide = isWideType(world, world.zombies.type[id] as number);
  let tx = (car.minX + car.maxX) / 2;
  let ty = (car.minY + car.maxY) / 2;
  if (steerByField(world, wide ? pa.lureWide : pa.lure, wide ? pa.wide : pa.nav, x, y, id)) {
    fieldMode[id] = 1;
    tx = steer.x;
    ty = steer.y;
  }
  const dx = tx - x;
  const dy = ty - y;
  const d = Math.sqrt(dx * dx + dy * dy);
  steer.x = d > COINCIDENT_M ? (dx / d) * speedMps : 0;
  steer.y = d > COINCIDENT_M ? (dy / d) * speedMps : 0;
}

/** One zombie hit: damage, and the type's bite slow (Story 3.9: Crawlers). Story 5.7: the knockback (Brutes; never when the hit downs, F3). */
function damagePlayer(world: World, t: ChaseTarget, stats: Readonly<ZombieTypeStats>, sourceZombieId: number): void {
  const damage = berserkStats(world, sourceZombieId)?.berserkDamage ?? stats.damage; // Story 15.8
  if (t === npc) {
    damageSurvivor(world, damage); // Story 6.10 (S3): its normal damage; no slow, no knock, no downed state
    return;
  }
  const p = t as PlayerState;
  if (p.status !== "alive" || isGodFor(world, p) || p.protectTicks > 0) return; // god mode: dev cheat / ?stress (Story 1.11)
  if (stats.biteSlowPct > 0) slowPlayer(p, stats.biteSlowPct, ticksFor(stats.biteSlowS));
  // Story 5.4: the one player-damage path (full damage: a zombie is no player's source). At 0 HP it
  // downs the player (Story 2.8: down, not dead; zombies then ignore them).
  damagePlayerBy(world, p, damage, "zombie", null, sourceZombieId);
  if (p.status === "alive" && stats.hitKnockbackM > 0) {
    knockPlayer(p, world.zombies.x[sourceZombieId] as number, world.zombies.y[sourceZombieId] as number, stats);
    bruteStats.knocks++;
  }
}

/** Story 5.7: Brute swings so far (tests and logs; not read by the sim). */
export const bruteStats = { windups: 0, hits: 0, misses: 0, knocks: 0, buildingHits: 0 };

/** Story 6.13: times the wide-body stall net fired (tests and logs; not read by the sim). */
export const wideStallStats = { fired: 0 };

/**
 * Story 3.5: where a zombie at (x, y) whose straight line is blocked steers: the centre of the cell
 * `lookaheadCells` steps down the flow field, stopping before a building cell. When the very next
 * cell belongs to a building, that building becomes the zombie's target (it attacks it on contact)
 * and the zombie steers at the nearest point of its box (straight at the face: never along it into
 * the gap between two buildings). False when there is no field there yet (then it walks straight).
 */
function steerByField(world: World, field: FlowField, nav: NavGrid, x: number, y: number, id: number, narrow: FlowField | null = null): boolean {
  steer.fieldEnd = false;
  steer.offGrid = false;
  steer.atEnd = false;
  if (field.sourceTick < 0) return false;
  let here = flowCellAt(nav, x, y);
  if (nav.inflateM > 0) {
    // Story 5.7: a wide body standing in a grown wall cell (no field there) steers from the best
    // reached cell next to it.
    const rings = world.balance.zombies.pathing.wideSteerRings;
    let near = flowNearestReachedCell(field, nav, here, rings); // review L4
    if (near !== here) {
      if (near >= 0 && isWedged(world, id) && !wideCanWalkTo(world, nav, id, x, y, near)) near = nearestWalkableCell(world, field, nav, id, x, y, here, rings);
      steer.offGrid = true;
    }
    if (near < 0) {
      // No cell of its grid it can walk to (a lane as wide as itself): once wedged, the way of the narrow bodies, which it fits so far.
      const led = narrow !== null && isWedged(world, id) && steerByField(world, narrow, world.pathing.nav, x, y, id);
      steer.offGrid = true;
      steer.fieldEnd = true; // Story 6.13
      return led;
    }
    if (near !== here) {
      const next = flowNextCell(field, nav, near);
      steer.fieldEnd = next < 0; // Story 6.13: steered back onto the field's end (the M1 shuttle)
      steer.atEnd = next < 0;
      const to = next >= 0 && flowStepBuilding(nav, near, next) === 0 && (!isWedged(world, id) || wideCanWalkTo(world, nav, id, x, y, next)) ? next : near;
      steer.x = flowCellCenterX(nav, to);
      steer.y = flowCellCenterY(nav, to);
      return true;
    }
    here = near;
  }
  const first = flowNextCell(field, nav, here);
  if (first < 0) {
    steer.atEnd = true;
    steer.fieldEnd = nav.inflateM > 0; // Story 6.13: at the wide field's end (a seed cell) with the line still blocked
    return false;
  }
  // The building on the next cell, or at a gap too narrow for a body between here and there (review H1).
  const bid = flowStepBuilding(nav, here, first);
  let last = first;
  if (bid !== 0) {
    const b = buildingById(world, bid);
    if (b) {
      targetBuilding[id] = bid;
      steer.x = Math.min(b.maxX, Math.max(b.minX, x));
      steer.y = Math.min(b.maxY, Math.max(b.minY, y));
      return true;
    }
  } else {
    const look = world.balance.zombies.pathing.lookaheadCells;
    for (let k = 1; k < look; k++) {
      const next = flowNextCell(field, nav, last);
      if (next < 0 || flowStepBuilding(nav, last, next) !== 0) break;
      last = next;
    }
  }
  steer.x = flowCellCenterX(nav, last);
  steer.y = flowCellCenterY(nav, last);
  return true;
}

/** A wide body at (x, y) can walk straight to the centre of `cell`: never a cell on the other side of a gap it doesn't fit through. */
function wideCanWalkTo(world: World, nav: NavGrid, id: number, x: number, y: number, cell: number): boolean {
  return bodyFitsAlong(world, x, y, flowCellCenterX(nav, cell), flowCellCenterY(nav, cell), (typeRadius[world.zombies.type[id] as number] ?? 0) - WALK_EPS_M);
}

/** `flowNearestReachedCell` among the cells it can walk straight to (-1: none). Only asked when the first pick is not one. */
function nearestWalkableCell(world: World, f: FlowField, nav: NavGrid, id: number, x: number, y: number, cell: number, rings: number): number {
  const { cols, rows } = nav;
  const cx = cell % cols;
  const cy = (cell - cx) / cols;
  for (let r = 1; r <= rings; r++) {
    let best = -1;
    let bestCost = FLOW_UNREACHED;
    for (let ny = Math.max(0, cy - r); ny <= Math.min(rows - 1, cy + r); ny++) {
      for (let nx = Math.max(0, cx - r); nx <= Math.min(cols - 1, cx + r); nx++) {
        const c = ny * cols + nx;
        const v = f.front[c] as number;
        if (v < bestCost && wideCanWalkTo(world, nav, id, x, y, c)) {
          bestCost = v;
          best = c;
        }
      }
    }
    if (best >= 0) return best;
  }
  return -1;
}

/** Times a wide body was found wedged, and started to back out (tests and logs; not read by the sim). */
export const wideWedgeStats = { wedged: 0, backs: 0 };

const FREE = 0;
const QUEUED = 1;
const HELD = 2;
/**
 * Who keeps a wide body at (x, y) from going along (dx, dy). QUEUED: another wide one stands before it, on the same way: it waits
 * for its turn, the first one is the wedged one. HELD: narrow bodies crowd it, whose way may lead through the gap it plugs.
 */
function wideHeldBy(world: World, id: number, x: number, y: number, dx: number, dy: number): number {
  const pool = world.zombies;
  const rz = typeRadius[pool.type[id] as number] ?? 0;
  const near = Math.max(world.balance.zombies.crowd.separationRadiusM, rz * 2 + CONTACT_EPS_M);
  const count = queryRadius(world.zombieGrid, pool.x, pool.y, x, y, near, neighbours);
  let by = FREE;
  for (let k = 0; k < count; k++) {
    const j = neighbours[k] as number;
    if (j === id) continue;
    if (!isWideType(world, pool.type[j] as number)) by = HELD;
    else if (((pool.x[j] as number) - x) * dx + ((pool.y[j] as number) - y) * dy > 0) return QUEUED;
  }
  return by;
}

/** The narrow bodies' way from (x, y) goes against (dx, dy): they lead a wide one there into a gap it wants out of. */
function waysPart(world: World, x: number, y: number, dx: number, dy: number): boolean {
  const nav = world.pathing.nav;
  const f = world.pathing.chase;
  if (f.sourceTick < 0) return false;
  const next = flowNextCell(f, nav, flowCellAt(nav, x, y));
  return next >= 0 && (flowCellCenterX(nav, next) - x) * dx + (flowCellCenterY(nav, next) - y) * dy < 0;
}

/**
 * A wide body that stands still for `wideWedgeS` off its grid is wedged: it plugs a gap, and the others, whose way leads through it,
 * push it back in for ever, or it presses towards a cell it can't get to. From then on, until it is on its grid again, it heads only for
 * cells it can walk to, and held in by narrow bodies, it first backs out: for `wideBackS` the crowd can't move it and those near
 * step away (`giveWay`). On its grid (they hold it at the gap's edge) only after `wideStuckS`
 * and where their way goes against its own: in any crowd it is held for a moment. `wideBackTries` times
 * within `wideGiveWayM`, then never again there: it does as without this rule, so it can't keep a crowd off for good.
 * Not where its own way ends (the mouth of a lane the player stands in), while it waits behind another wide body, hits a building or has just hit someone. True: its record is kept.
 */
function wideWedge(world: World, id: number, x: number, y: number, dx: number, dy: number): boolean {
  const pr = world.pathing.progress;
  if (id >= pr.wedgeTicks.length || targetBuilding[id] !== 0 || pr.stuck[id] !== 0 || (world.zombies.attackCooldownTicks[id] as number) > 0) return false;
  const gen = world.zombies.generation[id] as number;
  const pa = world.balance.zombies.pathing;
  if (pr.wedgeGen[id] !== gen) {
    pr.wedgeGen[id] = gen;
    pr.wedgeTicks[id] = 0;
    pr.backTicks[id] = 0;
    pr.wedged[id] = 0;
    pr.backs[id] = 0;
  }
  if ((pr.backTicks[id] as number) > 0) {
    pr.backTicks[id] = (pr.backTicks[id] as number) - 1; // to its end, also on its grid again: a step out, and they would push it back in
    return true;
  }
  if (!steer.offGrid) pr.wedged[id] = 0;
  const mx = x - (pr.wedgeX[id] as number);
  const my = y - (pr.wedgeY[id] as number);
  if (pr.wedgeTicks[id] === 0 || mx * mx + my * my >= pa.wideStuckProgressM * pa.wideStuckProgressM) {
    pr.wedgeX[id] = x;
    pr.wedgeY[id] = y;
    pr.wedgeTicks[id] = 1;
    return true;
  }
  if ((pr.wedgeTicks[id] as number) < ticksFor(steer.offGrid ? pa.wideWedgeS : pa.wideStuckS)) {
    pr.wedgeTicks[id] = (pr.wedgeTicks[id] as number) + 1;
    return true;
  }
  pr.wedgeTicks[id] = 0;
  const by = wideHeldBy(world, id, x, y, dx, dy);
  if (by === QUEUED || (by === HELD && steer.atEnd) || (!steer.offGrid && (by !== HELD || !waysPart(world, x, y, dx, dy)))) return true;
  if (by === HELD) {
    const bx = x - (pr.backX[id] as number);
    const by0 = y - (pr.backY[id] as number);
    if (pr.backs[id] === 0 || bx * bx + by0 * by0 > pa.wideGiveWayM * pa.wideGiveWayM) {
      pr.backs[id] = 0;
      pr.backX[id] = x;
      pr.backY[id] = y;
    }
    if ((pr.backs[id] as number) >= pa.wideBackTries) {
      pr.wedged[id] = 0;
      return true;
    }
    pr.backs[id] = (pr.backs[id] as number) + 1;
    pr.backTicks[id] = ticksFor(pa.wideBackS);
    wideWedgeStats.backs++;
  }
  pr.wedged[id] = 1;
  wideWedgeStats.wedged++;
  return true;
}

/** Its record but for the count of its back-outs, which only another place or another body clears. */
function wideWedgeClear(world: World, id: number): void {
  const pr = world.pathing.progress;
  if (id >= pr.wedgeTicks.length || (pr.wedgeTicks[id] === 0 && pr.backTicks[id] === 0 && pr.wedged[id] === 0)) return;
  pr.wedgeTicks[id] = 0;
  pr.backTicks[id] = 0;
  pr.wedged[id] = 0;
}

const isWedged = (world: World, id: number): boolean => world.pathing.progress.wedged[id] === 1 && world.pathing.progress.wedgeGen[id] === world.zombies.generation[id];

const isBackingOut = (world: World, id: number): boolean => (world.pathing.progress.backTicks[id] as number) > 0 && world.pathing.progress.wedgeGen[id] === world.zombies.generation[id];

/** Lists who backs out, from the last tick's records, so pass 1 doesn't depend on its order. */
function collectBackers(world: World): void {
  for (let k = 0; k < backerCount; k++) backing[backers[k] as number] = 0;
  backerCount = 0;
  if (!world.pathing.wideActive) return;
  const pool = world.zombies;
  for (let i = 0; i < pool.aliveCount; i++) {
    const id = pool.aliveIds[i] as number;
    if (!isBackingOut(world, id)) continue;
    backers[backerCount++] = id;
    backing[id] = 1;
  }
}

const touches = (x: number, y: number, r: number, t: { readonly x: number; readonly y: number; readonly radiusM: number }): boolean => Math.hypot(t.x - x, t.y - y) <= r + t.radiusM + CONTACT_EPS_M;

/** `giveWay`'s result: the direction away from the nearest body backing out. */
const away = { x: 0, y: 0 };
function giveWay(world: World, x: number, y: number): boolean {
  const pool = world.zombies;
  let best = world.balance.zombies.pathing.wideGiveWayM;
  let found = false;
  for (let k = 0; k < backerCount; k++) {
    const b = backers[k] as number;
    const dx = x - (pool.x[b] as number);
    const dy = y - (pool.y[b] as number);
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d >= best || d < COINCIDENT_M || segmentHitsBuildings(world, pool.x[b] as number, pool.y[b] as number, x, y, 0)) continue; // no wall between them
    best = d;
    away.x = dx / d;
    away.y = dy / d;
    found = true;
  }
  return found;
}

/**
 * Zombies walk straight at the nearest alive player while no building is in the way, and follow
 * the flow field (Story 3.5, `flowField.ts`) when one is; they push each other apart (separation on
 * a 2 m spatial grid), stop when touching a player and hit once per attack interval. A zombie whose
 * next field cell is a building and who touches it hits the building instead (same damage and
 * interval). Velocities are computed for every zombie first, then applied, so the result doesn't
 * depend on iteration order.
 */
export const updateZombies: SystemFn = (world, dtS) => {
  updateSleepers(world); // Story 15.2: before the grid, which leaves the lying ones out
  updateLooters(world); // Story 15.3: here too, as one may be gone by now
  const pool = world.zombies;
  const n = pool.aliveCount;
  const ids = pool.aliveIds;
  const crowd = world.balance.zombies.crowd;
  const { widthM, heightM } = world.map;
  holdPair(world); // Story 15.8: what was hit or shoved since is still on its line

  for (let i = 0; i < n; i++) {
    const id = ids[i] as number;
    pool.prevX[id] = pool.x[id] as number;
    pool.prevY[id] = pool.y[id] as number;
  }
  rebuildZombieGrid(world);
  fillTypeRadius(world); // D13: the radius table of pass 2 and `resolveOverlaps`
  collectAlivePlayers(world);
  collectStanding(world); // Story 5.6: the Spitters' target list
  // Story 4.1: map solids count like buildings for the line of sight and the push-out (never attacked).
  const hasBuildings = hasObstacles(world);
  const hasFires = world.decay.fires.length > 0; // Story 4.8
  const flank = world.balance.zombies.flank;
  const flankMaxAge = flowSharedMaxAgeTicks(world);
  const maxFlankTicks = ticksFor(flank.maxFlankS);
  // Story 14.3: warnings and screams before anyone moves, so a scream speeds everyone up on the same tick (never by loop order).
  updateScreamers(world);
  updateStalkers(world); // Story 15.4: a look stops it before it steps or hits this tick
  updateGrabbers(world); // Story 15.7: here too, before anyone moves
  updateChained(world); // Story 15.8: and where the two on the line go
  const boostMps = world.balance.zombies.types.runner?.speedMps ?? 0;
  collectBackers(world);

  // Pass 1: desired velocity + separation, from positions at the start of the tick.
  for (let i = 0; i < n; i++) {
    const id = ids[i] as number;
    const stats = world.balance.zombies.types[zombieTypeOf(pool, id)];
    if (!stats) continue;
    if (isLyingState(pool.state[id] as number)) {
      pool.vx[id] = 0; // Story 15.2: it lies there; everyone walks over it
      pool.vy[id] = 0;
      continue;
    }
    const x = pool.x[id] as number;
    const y = pool.y[id] as number;
    let vx = 0;
    let vy = 0;
    // Story 5.9: a spike trap's slow this tick (written by `updateTraps` in the buildings slot; 0 off traps).
    let baseMps = stats.speedMps;
    if ((pool.boostTicks[id] as number) > 0) {
      // Story 14.3: Runner speed after a scream (never slower than its own); a trap still slows it. Its ticks run while it is held or stands too.
      pool.boostTicks[id] = (pool.boostTicks[id] as number) - 1;
      baseMps = Math.max(baseMps, boostMps);
    }
    const flees = isFleeingState(pool.state[id] as number); // Story 15.3: a Looter with its bag
    if (flees && stats.steal) baseMps = stats.steal.runMps;
    const berserk = berserkStats(world, id); // Story 15.8
    if (berserk) baseMps = berserk.berserkMps;
    const speedMps = (baseMps * (100 - (pool.slowPct[id] as number))) / 100;

    targetBuilding[id] = 0;
    fieldMode[id] = 0;
    // Story 5.7 (F1): a Brute winding up a swing stands still (no walking, no soft push; the hard
    // overlap pass can still shove it). Story 5.6: a Spitter in range with a clear line stands
    // (winds up / cools down); else it walks.
    // Story 5.8 (FR-A, D8): a swelling Bloater stands still too.
    // Story 14.3: so does a warning or screaming Screamer. Story 14.4: a Riot zombie pulling back to shove, its shield still turning.
    // Story 15.4 (designer's choice 15): a Stalker runs on while its arms open, up to its contact with the player (pass 4).
    const runsOn = stats.stalk !== undefined && isWindupState(pool.state[id] as number);
    if ((isBusy(stats, pool.state[id] as number) && !runsOn) || pool.state[id] === ZOMBIE_STATE.SWELL) {
      pool.vx[id] = 0;
      pool.vy[id] = 0;
      if (stats.shield) turnToTarget(world, id, x, y, stats.shield, dtS);
      wideWedgeClear(world, id); // it attacks or swells: nobody waits for it
      continue;
    }
    // Story 6.8 (F6): a stampede Runner runs its lane (no target, no field, no flanking).
    const stampede = pool.state[id] === ZOMBIE_STATE.STAMPEDE;
    // Story 6.8 (F5): a lured zombie walks to the sounding car — unless a standing player is within
    // `distractBreakM` (then it goes for them as usual); a Spitter's windup still plays to its end.
    let lureWalk = false;
    if (!stampede && (pool.lureTicks[id] as number) > 0) {
      pool.lureTicks[id] = (pool.lureTicks[id] as number) - 1;
      // Review L7: only once both lure fields are built (≈ 0.7 s after arming); until then it keeps
      // chasing by the chase field, so a car shot at once never sends zombies straight into the bus.
      lureWalk = world.pathing.lureBuild === LURE_READY && !isRushState(pool.state[id] as number) && !flees && !standingWithin(x, y, world.balance.events.carAlarm.distractBreakM);
      const tied = lureWalk ? partnerOf(world, id) : -1; // Story 15.8: a player near one of the two is near both
      if (tied >= 0) lureWalk = !standingWithin(pool.x[tied] as number, pool.y[tied] as number, world.balance.events.carAlarm.distractBreakM);
    }
    const holds = !stampede && !(lureWalk && !isWindupState(pool.state[id] as number)) && stats.spit !== undefined && spitterStep(world, id, stats.radiusM, stats.spit);
    // Story 5.14 (AC 3): held in a bear trap's jaws: no walking, no soft push (a Spitter still spits: above).
    if ((pool.holdTicks[id] as number) > 0) {
      pool.vx[id] = 0;
      pool.vy[id] = 0;
      if (stats.shield) turnToTarget(world, id, x, y, stats.shield, dtS); // Story 14.4: caught by the leg, it still turns
      wideWedgeClear(world, id); // caught while it backs out: nobody waits for it
      continue;
    }
    if (stampede) {
      stampedeSteer(world, x, y, stats.radiusM, (world.balance.events.stampede.speedMps * (100 - (pool.slowPct[id] as number))) / 100);
      vx = stampedeVel.x;
      vy = stampedeVel.y;
    } else if (lureWalk && !holds) {
      lureSteer(world, id, x, y, speedMps);
      vx = steer.x;
      vy = steer.y;
      if (stats.shield) turnShield(world, id, vx, vy, stats.shield, dtS);
    } else if (flees && stats.steal) {
      fleeSteer(world, x, y, stats.radiusM, speedMps, stats.steal.roundM);
      vx = fleeVel.x;
      vy = fleeVel.y;
    }
    // Story 15.3: a Looter sneaks up to the players only (never a survivor), and stops short of them.
    const goal = lureWalk ? null : pairGoal(world, id); // Story 15.8: one of two on a line
    const target = holds || stampede || lureWalk || flees ? null : goal ? goal : stats.steal || stats.grab ? nearestPlayer(x, y) : nearestAlivePlayer(x, y);
    const standOff = stats.steal ? stats.steal.standOffM : 0;
    let wedgeCounted = false; // `wideWedge` ran this tick (else its record is cleared below)
    let wideCounted = false; // Story 6.13: `wideStall` ran this tick (else its record is cleared below)
    if (target) {
      let dx = target.x - x;
      let dy = target.y - y;
      let d = Math.sqrt(dx * dx + dy * dy);
      if (d > stats.radiusM + target.radiusM && d > COINCIDENT_M && d > standOff) {
        const mps = standOff > 0 || goal ? Math.min(speedMps, (d - standOff) / dtS) : speedMps; // Story 15.3: its last step ends at that distance; Story 15.8: or on the spot
        // Story 4.8: a line through a fire zone counts as blocked too (fire is a flow cost: follow the field).
        const blocked =
          (hasBuildings && segmentHitsBuildings(world, x, y, target.x, target.y, stats.radiusM + LOS_MARGIN_M)) ||
          (hasFires && segmentHitsFire(world, x, y, target.x, target.y, stats.radiusM));
        let steered = false;
        // Story 3.8: a Runner flanks: in front of its target (or blocked) it follows the flank field,
        // which keeps off every player's front cone; close in, outside the cone with a clear line,
        // rushing (FR30) or with no fresh flank field it goes as a Walker.
        // Review H1: flanking is time-limited: after `flank.maxFlankS` spent not closing in, it commits.
        if (
          stats.flanks &&
          !isRushState(pool.state[id] as number) &&
          d > flank.directWithinM &&
          !flankTimeSpent(world, id, d, speedMps * dtS * flank.closingSpeedFrac, maxFlankTicks) &&
          (blocked || (target !== npc && inFlankCone(world, target as PlayerState, x, y))) // 6.10: no aim, no cone
        ) {
          const f = world.pathing.flank;
          if (f.sourceTick >= 0 && world.tick - f.sourceTick <= flankMaxAge) steered = steerByField(world, f, world.pathing.nav, x, y, id);
        }
        // Story 3.5: a building in the way → follow the flow field (straight again once the line is clear).
        // Story 5.7 (D1): a wide body follows the wide chase field on the wide grid.
        if (!steered && blocked) {
          const pa = world.pathing;
          if (isWideType(world, pool.type[id] as number)) {
            steered = steerByField(world, pa.wideChase, pa.wide, x, y, id, pa.chase);
            wedgeCounted = wideWedge(world, id, x, y, (steered ? steer.x : target.x) - x, (steered ? steer.y : target.y) - y);
            // Story 6.13 (6.8 review M1): stuck at the wide field's end → go for the barricade.
            if (wideStall(world, id, x, y, stats.radiusM, target, steer.fieldEnd)) steered = true;
            wideCounted = true;
          } else if (stats.steal && sneakRound(world, x, y, target.x, target.y, stats.steal, false)) {
            steered = true; // Story 15.3: on its way round a wall
            steer.x = roundTo.x;
            steer.y = roundTo.y;
          } else if (goal?.toPartner) {
            steered = steerByField(world, pa.pair, pa.nav, x, y, id); // Story 15.8: round the wall between them (not built yet: straight)
          } else {
            steered = steerByField(world, pa.chase, pa.nav, x, y, id);
            // Story 15.3: the horde would break its way through here; a Looter breaks nothing and goes round.
            if (stats.steal && targetBuilding[id] !== 0 && sneakRound(world, x, y, target.x, target.y, stats.steal, true)) {
              steer.x = roundTo.x;
              steer.y = roundTo.y;
            }
          }
        }
        if (steered) {
          fieldMode[id] = 1; // review H1: either field (chase or flank) counts for the stuck safety net
          dx = steer.x - x;
          dy = steer.y - y;
          d = Math.sqrt(dx * dx + dy * dy);
        }
        if (d > COINCIDENT_M) {
          vx = (dx / d) * mps;
          vy = (dy / d) * mps;
        }
      }
      if (stats.shield) turnShield(world, id, dx, dy, stats.shield, dtS); // Story 14.4: toward its way (or the player it touches)
    }
    if (!wideCounted) wideStallClear(world, id); // Story 6.13: no-op unless a record is running
    if (!wedgeCounted) wideWedgeClear(world, id);
    const backs = backing[id] === 1;
    // Who has something of its own to do stays at it: at a player or a building, lured, a Looter, a Stalker's reach, the Chained, a rush.
    if (
      backerCount > 0 && !backs && !stampede && !holds && !flees && !lureWalk && !runsOn && !goal && !stats.steal && !isRushState(pool.state[id] as number) &&
      targetBuilding[id] === 0 && (pool.attackCooldownTicks[id] as number) === 0 && !isWideType(world, pool.type[id] as number) &&
      !(target && touches(x, y, stats.radiusM, target)) && giveWay(world, x, y)
    ) {
      vx = away.x * speedMps;
      vy = away.y * speedMps;
    }

    const r = crowd.separationRadiusM;
    const count = queryRadius(world.zombieGrid, pool.x, pool.y, x, y, r, neighbours);
    let px = 0;
    let py = 0;
    for (let k = 0; k < count; k++) {
      const j = neighbours[k] as number;
      if (j === id) continue;
      const ox = x - (pool.x[j] as number);
      const oy = y - (pool.y[j] as number);
      const d = Math.sqrt(ox * ox + oy * oy);
      const w = (r - d) / r;
      if (d < COINCIDENT_M) {
        // Deterministic split: the lower id goes one way, the higher the other.
        const s = id < j ? 1 : -1;
        if ((id + j) % 2 === 0) px += s * w;
        else py += s * w;
      } else {
        px += (ox / d) * w;
        py += (oy / d) * w;
      }
    }
    if (!backs) { // the crowd doesn't push it back into the gap
      vx += px * crowd.separationStrength;
      vy += py * crowd.separationStrength;
    }

    const maxSpeed = speedMps * crowd.maxSpeedFactor;
    const speed = Math.sqrt(vx * vx + vy * vy);
    if (speed > maxSpeed) {
      vx = (vx / speed) * maxSpeed;
      vy = (vy / speed) * maxSpeed;
    }
    pool.vx[id] = vx;
    pool.vy[id] = vy;
  }

  leashPair(world, dtS); // Story 15.8: the one in front waits

  // Pass 2: move and clamp to the map.
  for (let i = 0; i < n; i++) {
    const id = ids[i] as number;
    if (isLyingState(pool.state[id] as number)) continue; // Story 15.2: not even the clamp may move it
    const rz = typeRadius[pool.type[id] as number] ?? 0;
    pool.x[id] = Math.min(widthM - rz, Math.max(rz, (pool.x[id] as number) + (pool.vx[id] as number) * dtS));
    pool.y[id] = Math.min(heightM - rz, Math.max(rz, (pool.y[id] as number) + (pool.vy[id] as number) * dtS));
  }

  // Pass 3: zombies never stay overlapped (hard rule on top of the soft separation).
  for (let it = 0; it < OVERLAP_ITERATIONS; it++) resolveOverlaps(world);

  // Pass 4: keep out of players (last, so the crowd wraps around them) and attack; then out of
  // buildings, and hit the target building when touching it (Story 3.5).
  let swellDoneCount = 0;
  for (let i = 0; i < n; i++) {
    const id = ids[i] as number;
    const stats = world.balance.zombies.types[zombieTypeOf(pool, id)];
    if (!stats) continue;
    if (isLyingState(pool.state[id] as number)) continue; // Story 15.2: nobody pushes it, it touches nobody
    const rz = stats.radiusM;
    let x = pool.x[id] as number;
    let y = pool.y[id] as number;

    if ((pool.attackCooldownTicks[id] as number) > 0) pool.attackCooldownTicks[id] = (pool.attackCooldownTicks[id] as number) - 1;

    // Story 5.7 (F1, D2): a melee windup on this body's own clock (`spitTicks`: Brutes have no spit).
    const windup = stats.windupS > 0 && isWindupState(pool.state[id] as number);
    if (windup) {
      const left = (pool.spitTicks[id] as number) - 1;
      pool.spitTicks[id] = Math.max(0, left);
      if (left <= 0) resolveSwing(world, id, x, y, stats);
    }

    // Story 5.8 (FR-A): a swelling Bloater's fuse burns on its own clock (not on the tick it started).
    const ex = stats.explodes;
    const swelling = ex !== undefined && pool.state[id] === ZOMBIE_STATE.SWELL;
    if (swelling && tickSwell(world, id)) swellDone[swellDoneCount++] = id;

    // Story 5.14 (AC 3): a held zombie isn't moved by a player body or a push-out; its hold burns
    // one tick per movement tick (it still attacks below).
    const inJaws = (pool.holdTicks[id] as number) > 0;
    const held = inJaws || pool.state[id] === ZOMBIE_STATE.RISING || isFrozenState(pool.state[id] as number) || isGrabState(pool.state[id] as number); // Story 15.2: getting up, it stays where it lay; Story 15.4: frozen, where it stands; Story 15.7: so does a Grabber behind the player it holds
    if (inJaws) pool.holdTicks[id] = (pool.holdTicks[id] as number) - 1;
    // Story 6.8 (F7): a stampede Runner hits each standing player it touches once, on its own mask; never bites or swings.
    const stampede = pool.state[id] === ZOMBIE_STATE.STAMPEDE;
    if (stampede) stampedeContact(world, id, x, y, rz, CONTACT_EPS_M);
    const target = nearestAlivePlayer(x, y);
    if (target) {
      const contact = rz + target.radiusM;
      let dx = x - target.x;
      let dy = y - target.y;
      let d = Math.sqrt(dx * dx + dy * dy);
      if (d < contact && held) {
        d = contact; // in contact for the attack, but the jaws keep it where it is
      } else if (d < contact) {
        if (d < COINCIDENT_M) {
          dx = 1;
          dy = 0;
          d = 1;
        }
        x = target.x + (dx / d) * contact;
        y = target.y + (dy / d) * contact;
        d = contact;
      }
      // Story 5.7 review M1: a target in a slot narrower than the Brute is wound up on from the
      // slot's mouth, inside the long gap reach, with a clear line.
      const gapSwing =
        !stampede &&
        stats.gapReachM > 0 && d > contact + CONTACT_EPS_M && d < stats.gapReachM - stats.swingToleranceM && pool.attackCooldownTicks[id] === 0 && !windup && swingReachFor(world, stats, target) === stats.gapReachM && meleeLineClear(world, x, y, target.x, target.y);
      if (gapSwing && !isWindupState(pool.state[id] as number)) startWindup(world, id, stats);
      if (stampede) {
        // Story 6.8: pushed out of the player above, the hit is `stampedeContact`'s (no shove, D5).
      } else if (stats.steal || stats.grab) {
        // Story 15.3: a Looter hurts nobody. Story 15.7: a Grabber only by holding (`updateGrabbers`).
      } else if (ex !== undefined) {
        // Story 5.8 (FR-A): a Bloater never bites: touching a standing player starts its swell.
        if (!swelling && d <= contact + CONTACT_EPS_M) startSwell(world, id, ex);
      } else if (d <= contact + CONTACT_EPS_M && pool.attackCooldownTicks[id] === 0 && !isBusy(stats, pool.state[id] as number)) {
        // Story 14.3: a Screamer doesn't claw while it warns or screams.
        if (stats.windupS > 0) {
          // Story 5.7 (F1): touch → stand and wind up; the hit is decided at its end (`resolveSwing`).
          // Story 14.4 (designer 2026-12-24): a Riot zombie shoves only someone in front of its shield; at its back it just turns to them.
          if (!stats.shield || facesSpot(world, id, target.x - x, target.y - y, stats.shield)) startWindup(world, id, stats);
        } else {
          pool.attackCooldownTicks[id] = ticksFor(stats.attackIntervalS);
          damagePlayer(world, target, stats, id);
          if (stats.flanks) resetFlankTime(world, id); // review H1: it bit: a new commitment starts
        }
      }
    }
    let pushStuck = false;
    if (held) {
      // Story 5.14: pinned where it was caught (a legal spot: floor; nothing solid is placed mid-wave).
    } else if (hasBuildings) {
      // Story 3.4: buildings (and the map edge) have the last word: they slide along, never pass a
      // slot narrower than their body, and a zombie shoved into a box by a player leaves on the side
      // it came from (its position at the start of the tick, outside every box; review H1, M1).
      const fromX = pool.prevX[id] as number;
      const fromY = pool.prevY[id] as number;
      const push = pushOutOfBuildings(world, x, y, rz, fromX, fromY, true, true); // fix bloater-car-corner: escape an illegal start
      pushStuck = push === PUSH_STUCK;
      x = pushed.x;
      y = pushed.y;
      // Story 14.3: a crowd at scream speed squeezed between a player and a wall can be shoved past the wall's end in one
      // tick; the push-out only looks at where it lands. A way through a wall: it stays (and doesn't take the wall as its target: it isn't stuck, only shoved).
      if (push !== PUSH_ESCAPED && (x - fromX) * (x - fromX) + (y - fromY) * (y - fromY) > rz * rz && centreCrossesWall(world, fromX, fromY, x, y, rz)) {
        x = fromX;
        y = fromY;
      }
    } else {
      x = Math.min(widthM - rz, Math.max(rz, x));
      y = Math.min(heightM - rz, Math.max(rz, y));
    }
    pool.x[id] = x;
    pool.y[id] = y;

    // Story 3.5: blocked by a building and touching it → hit it (a player in contact went first:
    // that hit set the cooldown). At 0 HP `damageBuilding` removes it and emits building.destroyed.
    let bid = targetBuilding[id] as number;
    // Review L1 (5.14, "caught by the leg, not stunned"): a held zombie hits a wall building it touches
    // (a barricade or turret in reach) at its normal rate (a Brute ×3); floor buildings are never hit.
    if (held && bid === 0 && hasBuildings && !stampede) bid = touchingBuilding(world, x, y, rz + CONTACT_EPS_M); // Story 6.8 (D5): Runners never hit buildings
    // Review H1 safety net: following the field but the push-out can't place it (wedged against
    // buildings) → the building it touches is the target, whatever the field says. Re-review: the
    // "no progress for stuckTicks" trigger was dropped — in a crowd, zombies held back by other
    // zombies looked stuck and smashed walls and turrets they could walk around (60 Walkers
    // destroyed a 4 m wall in the open). Pinch-aware fields alone resolved 324/324 fuzz layouts.
    if (bid === 0 && fieldMode[id] === 1 && hasBuildings && pushStuck) {
      bid = touchingBuilding(world, x, y, rz + CONTACT_EPS_M);
    }
    // Story 14.4: a wide body under 0.5 m (the Riot zombie) rests inside the wide grid's grown cells, where the field can name a
    // building BEHIND the wall it leans on: standing still with that one out of reach, it hits the wall it touches.
    if (bid !== 0 && rz < FLOW_CELL_M && isWideType(world, pool.type[id] as number) && Math.abs(x - (pool.prevX[id] as number)) + Math.abs(y - (pool.prevY[id] as number)) < STILL_EPS_M) {
      const b = buildingById(world, bid);
      if (b && distanceToBox(x, y, b.minX, b.minY, b.maxX, b.maxY) > rz + CONTACT_EPS_M) bid = touchingBuilding(world, x, y, rz + CONTACT_EPS_M) || bid;
    }
    if (stats.steal) bid = 0; // Story 15.3: nor does it break anything
    if (bid !== 0 && ex !== undefined) {
      // Story 5.8: a Bloater blocked by a building it touches swells there (its blast hits the wall: D3).
      const b = buildingById(world, bid);
      if (b && pool.state[id] !== ZOMBIE_STATE.SWELL && distanceToBox(x, y, b.minX, b.minY, b.maxX, b.maxY) <= rz + CONTACT_EPS_M) startSwell(world, id, ex);
    } else if (bid !== 0 && pool.attackCooldownTicks[id] === 0 && !isBusy(stats, pool.state[id] as number)) {
      const b = buildingById(world, bid);
      // Story 12.2 review L1: the fly-out horde hurts nothing — no building hit during the extraction.
      if (b && world.run.phase !== "extract" && distanceToBox(x, y, b.minX, b.minY, b.maxX, b.maxY) <= rz + CONTACT_EPS_M) {
        pool.attackCooldownTicks[id] = ticksFor(stats.attackIntervalS);
        // Story 5.7 (F5): Brutes hit buildings 3× (no windup on buildings).
        damageBuilding(world, b, (berserkStats(world, id)?.berserkDamage ?? stats.damage) * stats.buildingDamageMult); // Story 15.8
        if (stats.buildingDamageMult > 1) bruteStats.buildingHits++;
      }
    }
  }
  // Story 5.8 (FR-A, D6): burnt-out swells burst now, exactly `swellS` after they started, in pass
  // order (after the loop: a blast's kills must not disturb the alive list mid-pass).
  for (let k = 0; k < swellDoneCount; k++) killZombie(world, swellDone[k] as number, null, BLOATER_SWELL_WEAPON);
  if (swellDoneCount > 0) burstBurntSwells(world); // review L2: swells killed by an earlier swell's blast this tick
  // Story 5.9 review L1 (F7 "same tick"): mines check their trigger again on the bodies' new
  // positions, so a zombie that walks into a trigger circle sets the mine off this tick (the
  // buildings-slot pass before combat catches bodies that were already there: never twice).
  updateMines(world);
  catchOnBearTraps(world); // Story 5.14: the same rule for bear-trap plates (catch on the new positions)
};

/**
 * Story 14.3: a body's centre going straight from (x0, y0) to (x1, y1) passes through a map solid or a wall building. False
 * when the body starts overlapping one (dev spawns: it is on its way out, never held in there). Two spots a body radius r clear of a box are at least r·√2 apart when
 * the line between them cuts it, so the caller asks only for moves longer than r (rare: no cost on a normal tick).
 */
function centreCrossesWall(world: World, x0: number, y0: number, x1: number, y1: number, r: number): boolean {
  const solids = world.obstacles.solids;
  const list = world.buildings.list;
  let crosses = false;
  for (let i = 0; i < solids.length + list.length; i++) {
    const wall = i < solids.length;
    const b = (wall ? solids[i] : list[i - solids.length]) as MapBox | Building;
    if (!wall && !(b as Building).solid) continue; // Story 5.9: walls only
    if (distanceToBox(x0, y0, b.minX, b.minY, b.maxX, b.maxY) < r - START_CLEAR_EPS_M) return false;
    if (segmentBoxEntryT(x0, y0, x1 - x0, y1 - y0, b.minX, b.minY, b.maxX, b.maxY) >= 0) crosses = true;
  }
  return crosses;
}

/** Story 14.4: a shield whose bearer stands (held, pulling back) turns toward the nearest standing player (none: it stays). */
function turnToTarget(world: World, id: number, x: number, y: number, shield: Readonly<ShieldStats>, dtS: number): void {
  const t = nearestAlivePlayer(x, y);
  if (t) turnShield(world, id, t.x - x, t.y - y, shield, dtS);
}

/** Story 5.7: a zombie of a windup type touches a standing player with its attack ready: it winds up (state + its own clock). */
function startWindup(world: World, id: number, stats: Readonly<ZombieTypeStats>): void {
  const pool = world.zombies;
  pool.state[id] = isRushState(pool.state[id] as number) ? ZOMBIE_STATE.RUSH_WINDUP : ZOMBIE_STATE.WINDUP;
  pool.spitTicks[id] = Math.max(1, ticksFor(stats.windupS));
  bruteStats.windups++;
}

/**
 * Story 5.7: the swing's reach (centre to centre) on player p: contact + `swingReachM`, or, when p
 * stands in a slot narrower than the Brute (review M1: the wide field is seeded from the slot's
 * mouth, `wideGapRing` ≥ 2), the long `gapReachM`.
 */
function swingReachFor(world: World, stats: Readonly<ZombieTypeStats>, p: ChaseTarget): number {
  const normal = stats.radiusM + p.radiusM + stats.swingReachM;
  if (stats.gapReachM <= normal || !stats.wideBody) return normal;
  return wideGapRing(world, p.x, p.y) >= 2 ? stats.gapReachM : normal;
}

/**
 * Story 5.7 (F1): the end of a windup. The swing lands on the nearest standing player whose centre
 * is closer than its reach (`swingReachFor`) minus `swingToleranceM` (review L1: a body exactly
 * `swingReachM` out — a step back, or the axe's 0.3 m knock during the windup — is always missed),
 * with a clear line (`meleeLineClear`: never through a wall, car or barricade); the attack interval
 * runs either way.
 */
function resolveSwing(world: World, id: number, x: number, y: number, stats: Readonly<ZombieTypeStats>): void {
  const pool = world.zombies;
  pool.state[id] = isRushState(pool.state[id] as number) ? ZOMBIE_STATE.RUSH : ZOMBIE_STATE.CHASE;
  pool.attackCooldownTicks[id] = ticksFor(stats.attackIntervalS);
  const p = stats.shield ? nearestInFront(world, id, x, y, stats.shield) : nearestAlivePlayer(x, y); // Story 14.4: out of its front arc by now: a miss
  if (p) {
    const dx = p.x - x;
    const dy = p.y - y;
    const reach = swingReachFor(world, stats, p) - stats.swingToleranceM;
    if (dx * dx + dy * dy < reach * reach && meleeLineClear(world, x, y, p.x, p.y)) {
      bruteStats.hits++;
      damagePlayer(world, p, stats, id);
      return;
    }
  }
  bruteStats.misses++;
}

/**
 * Id of the nearest WALL building within `reach` of (x, y) (ties: the lower id), or 0: the stuck
 * safety net's target. Exported for Story 5.9's floor test (zombies never attack a trap or a mine).
 */
export function touchingBuilding(world: World, x: number, y: number, reach: number): number {
  const list = world.buildings.list;
  let best = 0;
  let bestD = reach;
  for (let i = 0; i < list.length; i++) {
    const b = list[i] as Building;
    if (!b.solid) continue; // Story 5.9: zombies never attack floor (traps, mines)
    const d = distanceToBox(x, y, b.minX, b.minY, b.maxX, b.maxY);
    if (d <= bestD && (best === 0 || d < bestD)) {
      best = b.id;
      bestD = d;
    }
  }
  return best;
}

/**
 * Story 6.13 (6.8 review M1): the wide-body stall net. A wide body (Brute, Bloater) can reach the end
 * of its wide field without reaching anyone: the field is seeded round a player standing where the
 * body can't go (a slot or a 0.5 m diagonal gap between barricades), so the mouth is a seed cell with
 * no next cell; it walks straight, the push-out stops it against the cover and the field steers it
 * back: it shuttles in place forever, touching map cover at most, so the H1 net (a push-out wedged
 * against buildings) never fires and a Bloater never swells.
 *
 * Only while the wide field gave it no next cell (`fieldEnd`) and its line to `target` (a player or,
 * Story 6.10, the survivor; only its position is read) is blocked (the caller's branch), it counts
 * ticks with less than `wideStuckProgressM` from its anchor; after `wideStuckS` it is stuck. Its
 * target is then the wall building within `wideStuckReachM` NEAREST ITS BODY (review H1: nearest the
 * player could pick a floodlight inside the box it can never touch; ties: nearest `target`, then the
 * lower id), and it steers straight at the nearest point of that box; pass 4 attacks it on contact (a
 * Bloater swells there). A body in a crowd on an ordinary field cell (5.7/3.5 review: crowds look
 * stuck) never counts: the field gives it a next cell. True when it overrides `steer` this tick.
 *
 * While stuck (the record: `stuckBuilding`; `ticks` = ticks it neither touched it nor got
 * `STUCK_CLOSING_M` closer to it than `stuckDist`, its closest yet; `stuckOpen` =
 * ticks in a row the field gave a next cell; `anchorX/Y` = where `target` stood when it fired), it
 * leaves the stuck state when the building is gone, when its line clears or it loses its target
 * (`wideStallClear`), when the field has given it a way round for `wideStuckS` (review L1: a wall fell,
 * a path opened), or when `target` moved more than `wideStuckReachM` from where it was (L1: the
 * campers left). It gives up a building it hasn't touched for `wideStuckS` (review H1: unreachable)
 * and excludes it (`stuckSkip`) when it picks again. Allocation-free; writes only the wide body's own
 * progress record.
 */
function wideStall(world: World, id: number, x: number, y: number, rz: number, target: Readonly<{ x: number; y: number }>, fieldEnd: boolean): boolean {
  const pr = world.pathing.progress;
  if (id >= pr.ticks.length) return false; // a World without pathing
  const gen = world.zombies.generation[id] as number;
  if (pr.gen[id] !== gen) {
    pr.gen[id] = gen; // a reused slot starts over
    resetWideStall(pr, id);
  }
  const pa = world.balance.zombies.pathing;
  const limit = ticksFor(pa.wideStuckS);
  if (pr.stuck[id] !== 0) {
    const b = buildingById(world, pr.stuckBuilding[id] as number);
    const open = fieldEnd ? 0 : (pr.stuckOpen[id] as number) + 1;
    pr.stuckOpen[id] = open;
    const tx = target.x - (pr.anchorX[id] as number);
    const ty = target.y - (pr.anchorY[id] as number);
    if (!b || !b.solid || open >= limit || tx * tx + ty * ty > pa.wideStuckReachM * pa.wideStuckReachM) {
      // Broken or sold, a way round opened, or the target left: the field takes over again.
      resetWideStall(pr, id);
      return false;
    }
    const d = distanceToBox(x, y, b.minX, b.minY, b.maxX, b.maxY);
    const closer = d < (pr.stuckDist[id] as number) - STUCK_CLOSING_M;
    if (closer) pr.stuckDist[id] = d;
    if (d <= rz + CONTACT_EPS_M || closer) {
      pr.ticks[id] = 0; // touching it (pass 4 attacks it), or still walking up to it
    } else if ((pr.ticks[id] as number) + 1 >= limit) {
      // Review H1: it can't reach this one (a building inside the box, behind cover): give it up,
      // exclude it and pick again from here at once (it is still stuck by the rule above).
      const skip = b.id;
      resetWideStall(pr, id);
      pr.stuckSkip[id] = skip;
      return pickStuckBuilding(world, pr, id, x, y, target, pa.wideStuckReachM);
    } else {
      pr.ticks[id] = (pr.ticks[id] as number) + 1;
    }
    return steerAtBuilding(id, b, x, y);
  }
  if (!fieldEnd) {
    if (pr.ticks[id] !== 0) pr.ticks[id] = 0;
    return false;
  }
  const dx = x - (pr.anchorX[id] as number);
  const dy = y - (pr.anchorY[id] as number);
  if (pr.ticks[id] === 0 || dx * dx + dy * dy >= pa.wideStuckProgressM * pa.wideStuckProgressM) {
    pr.anchorX[id] = x;
    pr.anchorY[id] = y;
    pr.ticks[id] = 1;
    return false;
  }
  const t = pr.ticks[id] as number;
  if (t < limit) {
    pr.ticks[id] = t + 1;
    return false;
  }
  return pickStuckBuilding(world, pr, id, x, y, target, pa.wideStuckReachM);
}

/**
 * Story 6.13: the stuck body's target — the wall building within `reach` nearest its body (ties:
 * nearest `target`, then the lower id), never `stuckSkip`. Found: the record turns stuck and the body
 * steers at it (true). None (shut out by map cover only, review L3): the count starts over, so the
 * list is scanned once per `wideStuckS`, not every tick (false).
 */
function pickStuckBuilding(world: World, pr: ZombieProgress, id: number, x: number, y: number, target: Readonly<{ x: number; y: number }>, reach: number): boolean {
  const list = world.buildings.list;
  const skip = pr.stuckSkip[id] as number;
  let best: Building | null = null;
  let bestD = Infinity;
  let bestT = Infinity;
  for (let i = 0; i < list.length; i++) {
    const b = list[i] as Building;
    if (!b.solid || b.id === skip) continue;
    const d = distanceToBox(x, y, b.minX, b.minY, b.maxX, b.maxY);
    if (d > reach || d > bestD) continue;
    const dt = distanceToBox(target.x, target.y, b.minX, b.minY, b.maxX, b.maxY);
    if (d < bestD || dt < bestT || (dt === bestT && best !== null && b.id < best.id)) {
      best = b;
      bestD = d;
      bestT = dt;
    }
  }
  if (!best) {
    pr.ticks[id] = 0;
    return false;
  }
  pr.stuck[id] = 1;
  pr.stuckBuilding[id] = best.id;
  pr.ticks[id] = 0;
  pr.stuckOpen[id] = 0;
  pr.stuckDist[id] = bestD;
  pr.anchorX[id] = target.x;
  pr.anchorY[id] = target.y;
  wideStallStats.fired++;
  return steerAtBuilding(id, best, x, y);
}

/** Story 6.13: the wide-body stall record of slot `id` back to "not counting, not stuck" (the skip too). */
function resetWideStall(pr: ZombieProgress, id: number): void {
  pr.ticks[id] = 0;
  pr.stuck[id] = 0;
  pr.stuckBuilding[id] = 0;
  pr.stuckOpen[id] = 0;
  pr.stuckSkip[id] = 0;
}

/** Story 6.13: `b` is the zombie's target this tick; steer at the nearest point of its box (as `steerByField`'s building branch). */
function steerAtBuilding(id: number, b: Building, x: number, y: number): boolean {
  targetBuilding[id] = b.id;
  steer.x = Math.min(b.maxX, Math.max(b.minX, x));
  steer.y = Math.min(b.maxY, Math.max(b.minY, y));
  return true;
}

/** Story 6.13: the wide body didn't run `wideStall` this tick (line clear, no target, …): its record restarts. */
function wideStallClear(world: World, id: number): void {
  const pr = world.pathing.progress;
  if (id >= pr.ticks.length || (pr.ticks[id] === 0 && pr.stuck[id] === 0 && pr.stuckSkip[id] === 0)) return;
  resetWideStall(pr, id);
}

/**
 * 3.8 review H1: a flanker's time budget. Counts the ticks it gets closer to its target by less than
 * `minClosingM` (circling the cone's rim, or held up); true once `maxTicks` are spent — then it goes
 * straight in (Walker rule) until it bites (`resetFlankTime`) or dies (a new generation starts over).
 * Only called while it is eligible to flank (not rushing, farther than `directWithinM`).
 */
function flankTimeSpent(world: World, id: number, d: number, minClosingM: number, maxTicks: number): boolean {
  const pr = world.pathing.progress;
  if (id >= pr.flankTicks.length) return false; // a World without pathing
  const gen = world.zombies.generation[id] as number;
  if (pr.flankGen[id] !== gen) {
    pr.flankGen[id] = gen;
    pr.flankTicks[id] = 0;
    pr.flankLastD[id] = d;
    return false;
  }
  let t = pr.flankTicks[id] as number;
  const closed = (pr.flankLastD[id] as number) - d;
  pr.flankLastD[id] = d;
  if (t >= maxTicks) return true;
  if (closed < minClosingM) {
    t++;
    pr.flankTicks[id] = t;
  }
  return t >= maxTicks;
}

function resetFlankTime(world: World, id: number): void {
  const pr = world.pathing.progress;
  if (id >= pr.flankTicks.length) return;
  pr.flankGen[id] = world.zombies.generation[id] as number;
  pr.flankTicks[id] = 0;
  pr.flankLastD[id] = 0;
}


/**
 * Hard rule on top of the soft separation: two zombies never stay overlapped. Each overlapping pair
 * (handled once: by the bigger body, equal bodies by the lower id) is pushed apart, the overlap
 * split by body area (Story 5.7; equal bodies: half each), then clamped to the map.
 * The soft push alone loses against the pressure of a big crowd chasing one player.
 */
function resolveOverlaps(world: World): void {
  const pool = world.zombies;
  const ids = pool.aliveIds;
  const n = pool.aliveCount;
  const { widthM, heightM } = world.map;
  for (let i = 0; i < n; i++) {
    const id = ids[i] as number;
    if (isLyingState(pool.state[id] as number)) continue; // Story 15.2
    const ri = typeRadius[pool.type[id] as number] ?? 0; // D13 (filled by `updateZombies`, the only caller)
    const qr = ri * 2 + OVERLAP_QUERY_MARGIN_M;
    const count = queryRadius(world.zombieGrid, pool.x, pool.y, pool.x[id] as number, pool.y[id] as number, qr, neighbours);
    for (let k = 0; k < count; k++) {
      const j = neighbours[k] as number;
      const rj = typeRadius[pool.type[j] as number] ?? 0;
      // Each pair once: by the bigger body (its query reaches the smaller one; Story 5.7), equal
      // bodies by the lower id (as before).
      if (rj > ri || (rj === ri && j <= id)) continue;
      const ox = (pool.x[id] as number) - (pool.x[j] as number);
      const oy = (pool.y[id] as number) - (pool.y[j] as number);
      const d = Math.sqrt(ox * ox + oy * oy);
      const overlap = ri + rj - d;
      if (overlap <= 0) continue;
      let ux: number;
      let uy: number;
      if (d < COINCIDENT_M) {
        ux = (id + j) % 2 === 0 ? 1 : 0;
        uy = 1 - ux;
      } else {
        ux = ox / d;
        uy = oy / d;
      }
      // Story 5.7 (F4): split by body area — i moves rj² / (ri² + rj²) of the overlap (equal radii: ½ each, as before).
      let hi = overlap / 2;
      let hj = hi;
      // Story 5.8 (FR-A): a swelling Bloater is not pushed by the crowd: the other body moves it all.
      // Story 5.14 (AC 3): nor is a zombie held in a bear trap (two pinned bodies: neither moves).
      // Story 15.2: nor a Sleeper getting up. Story 15.4: nor a frozen Stalker.
      const fi = pool.state[id] === ZOMBIE_STATE.SWELL || pool.state[id] === ZOMBIE_STATE.RISING || isFrozenState(pool.state[id] as number) || (pool.holdTicks[id] as number) > 0 || isGrabState(pool.state[id] as number) || backing[id] === 1; // Story 15.7
      const fj = pool.state[j] === ZOMBIE_STATE.SWELL || pool.state[j] === ZOMBIE_STATE.RISING || isFrozenState(pool.state[j] as number) || (pool.holdTicks[j] as number) > 0 || isGrabState(pool.state[j] as number) || backing[j] === 1;
      if (fi && fj && !(backing[id] === 1 && backing[j] === 1)) { // two that back out push each other as ever
        hi = 0;
        hj = 0;
      } else if (fi !== fj) {
        hi = fi ? 0 : overlap;
        hj = overlap - hi;
      } else if (ri !== rj) {
        const ai = ri * ri;
        const aj = rj * rj;
        hi = (overlap * aj) / (ai + aj);
        hj = overlap - hi;
      }
      pool.x[id] = Math.min(widthM - ri, Math.max(ri, (pool.x[id] as number) + ux * hi));
      pool.y[id] = Math.min(heightM - ri, Math.max(ri, (pool.y[id] as number) + uy * hi));
      pool.x[j] = Math.min(widthM - rj, Math.max(rj, (pool.x[j] as number) - ux * hj));
      pool.y[j] = Math.min(heightM - rj, Math.max(rj, (pool.y[j] as number) - uy * hj));
    }
  }
}
