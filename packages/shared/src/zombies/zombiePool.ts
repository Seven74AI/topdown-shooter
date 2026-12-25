import type { World } from "../core/world";
import { ZOMBIE_SLOT_HOLD_TICKS } from "../config/constants";

/** Story 5.4: flamer slots per body (one per player slot: MAX_PLAYERS). */
export const FLAME_SLOTS = 4;
import { ZOMBIE_STATE, ZOMBIE_TYPES, isLyingState, zombieTypeIndex, type ZombieTypeId } from "./zombieTypes";
import { onZombieKilled } from "./bloater";
import { BAG_SEATS, clearBag } from "./looter";
import { forgetCold, noteCold } from "./firefighter";
import { forgetDrain, noteDrain } from "./lineman";
import { forgetGrab } from "./grabber";
import { forgetPair } from "./chained";
import { spawnFacing } from "./shield";
import { placeAt, setBody } from "../bodies/bodies";

/**
 * Struct-of-arrays zombie storage (architecture › Entity Patterns). Pre-allocated: spawning and
 * killing never allocate. Freed slots wait ZOMBIE_SLOT_HOLD_TICKS before reuse and bump a
 * generation counter, so a new zombie is never mistaken for a dead one (Story 2.5).
 */
export interface ZombiePool {
  readonly capacity: number;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly prevX: Float32Array;
  readonly prevY: Float32Array;
  readonly hp: Float32Array;
  /** Ticks until this zombie can hit again (timers count ticks, architecture › Networking). */
  readonly attackCooldownTicks: Uint16Array;
  /** Index into ZOMBIE_TYPES. */
  readonly type: Uint8Array;
  /** ZOMBIE_STATE value; FREE when the slot is not in use. */
  readonly state: Uint8Array;
  /** 1 if the zombie belongs to the current wave's count (stampede/boss adds won't, later). */
  readonly waveZombie: Uint8Array;
  /** Incremented each time the slot is reused (wraps at 256). */
  readonly generation: Uint8Array;
  /**
   * Facing (`quantizeHeading`, 0–255) streamed by the server (Story 2.5). Only the client mirror
   * writes it; the simulation never reads or writes it, and `snapshotWorld` ignores it.
   */
  readonly heading: Uint8Array;
  /** Dense list of alive ids (iteration order); `aliveCount` entries are valid. */
  readonly aliveIds: Int32Array;
  /** Position of each alive id inside `aliveIds` (for O(1) swap-remove). */
  readonly alivePos: Int32Array;
  aliveCount: number;
  /** Slots never used yet: [nextUnused, capacity). */
  nextUnused: number;
  /** FIFO ring of freed slots with the tick they were freed (oldest at the head). */
  readonly freedIds: Int32Array;
  readonly freedAtTick: Int32Array;
  freedHead: number;
  freedCount: number;
  /** Story 4.8 review L4: ticks spent inside a fire since the last fire hit (the burn clock; 0 on spawn). */
  readonly fireTicks: Uint16Array;
  /** Story 5.6: a Spitter's windup countdown while winding up, else its cooldown to the next windup (ticks; 0 on spawn). Story 14.3: a Screamer's warning and cooldown, the same way. */
  readonly spitTicks: Uint16Array;
  /** Story 5.6: the player id a winding-up Spitter aims at (references, preallocated; null otherwise). */
  readonly spitTarget: (string | null)[];
  /** Story 5.8: a swelling Bloater's ticks until it bursts (0 = not swelling; reset on spawn). */
  readonly swellTicks: Uint8Array;
  /** Story 5.9: ticks spent on spike traps since the last spike hit (the per-body spike clock; 0 on spawn). */
  readonly trapTicks: Uint16Array;
  /** Story 5.9: this tick's trap slow in % (written by `updateTraps` before the zombies move; 0 off traps). */
  readonly slowPct: Uint8Array;
  /**
   * Story 14.3: movement ticks this zombie still runs at Runner speed after a scream (0 = its own speed; reset on spawn).
   * The horde record's "sped up" bit; on the client mirror 1/0 from that bit.
   */
  readonly boostTicks: Uint16Array;
  /** Story 14.4: where a shield points (radians in (−π, π]); kept only for types with a `shield`, 0 for the others. */
  readonly facing: Float32Array;
  /** Story 5.14: movement ticks a bear trap still holds this zombie for (0 = free; reset on spawn). */
  readonly holdTicks: Uint16Array;
  /**
   * Story 5.3: the last `KNOCK_MEMORY` shot ids (`ProjectilePool.shotId`) that knocked this zombie
   * back, a ring per slot at `[id × KNOCK_MEMORY, …)` written at `knockHead[id]` (once per shot, F5;
   * review M1: several players' shots can be in flight at once, so one remembered id is not enough).
   * All 0 on spawn.
   */
  readonly knockShot: Uint32Array;
  readonly knockHead: Uint8Array;
  /**
   * Story 5.4 (FR-C): per (zombie, flamer slot) flame clock at `[id × FLAME_SLOTS + slot]`: ticks
   * (mod the pulse) this zombie has spent in that flamer's cone (0 = the next tick in it pulses).
   * Kept while outside the cone; 0 on spawn and at every build start.
   */
  readonly flameClock: Uint8Array;
  /**
   * Story 5.4 (FR-G): the ignite — ticks of burning left (0 = not burning; the horde record's
   * "burning" bit, and on the client mirror 1/0 from that bit), the burn's own pulse clock, the
   * flamer slot credited (255 = none), its weapon index and the damage per ignite pulse. 0 on spawn.
   */
  readonly igniteTicks: Uint8Array;
  readonly igniteClock: Uint8Array;
  readonly igniterSlot: Uint8Array;
  readonly igniteWeapon: Uint8Array;
  readonly igniteDamage: Float32Array;
  /**
   * Story 6.8: car-alarm lure — ticks this zombie still walks to the sounding car (0 = not lured).
   * Set by the alarm for every zombie within the pull radius, counted down by the AI, cleared when
   * the alarm ends; 0 on spawn.
   */
  readonly lureTicks: Uint16Array;
  /** Story 6.8 (F7): a stampede Runner's hit mask — bit s = it already hit the player in slot s. 0 on spawn. */
  readonly stampedeHit: Uint8Array;
  /** Story 6.8 (D7): a stampede Runner's progress along its lane at `stampedeTick` (the stuck check). */
  readonly stampedeAnchor: Float32Array;
  readonly stampedeTick: Int32Array;
  /** Story 15.2: what a lying Sleeper can still take, and the ticks until it forgets the last hit (0: not hurt). 0 for every other zombie. */
  readonly lieHp: Float32Array;
  readonly lieTicks: Uint16Array;
  /** The place (`world.bodies`) a Sleeper lay down at, kept while it gets up beside it (−1: none). */
  readonly liePlace: Int8Array;
  /** Story 15.2: the lying Sleepers at the last `rebuildZombieGrid` (the grid leaves them out). Scratch, not simulation state. */
  readonly lyingIds: Int32Array;
  /**
   * Story 15.3: a Looter's bag, `BAG_SEATS` entries per slot: whose money (a player id, null: free) and how much; what
   * players who left for good had in it (nobody's now); and the ticks its STEALING picture still lasts. 0 on spawn.
   */
  readonly bagOwner: (string | null)[];
  readonly bagAmount: Uint16Array;
  readonly bagLost: Uint16Array;
  readonly stealTicks: Uint8Array;
  lyingCount: number;
  /** Story 15.5: the living Firefighters (`coldCount` ids): fire asks only them, and nobody when there is none. Derived from the alive ones. */
  readonly coldIds: Int32Array;
  coldCount: number;
  /** Story 15.6: the living Linemen, the same way (`drainCount` ids). */
  readonly drainIds: Int32Array;
  drainCount: number;
  /** Scratch velocities for the AI (computed for all zombies first, then applied). */
  readonly vx: Float32Array;
  readonly vy: Float32Array;
}

/**
 * Story 5.3 review M1: knocking shots remembered per zombie. A knockback shot's pellets live ≤ 2
 * ticks and one player fires at most one such shot at a time, so at most one shot per player (4)
 * can still be in flight when another hits: 4 ids always cover them.
 */
export const KNOCK_MEMORY = 4;

/** Story 5.3: shot `shotId` already knocked zombie `id` back. */
export function knockedBy(pool: ZombiePool, id: number, shotId: number): boolean {
  const base = id * KNOCK_MEMORY;
  for (let k = 0; k < KNOCK_MEMORY; k++) if (pool.knockShot[base + k] === shotId) return true;
  return false;
}

/** Story 5.3: remembers that shot `shotId` knocked zombie `id` back (the oldest of the ring is forgotten). */
export function rememberKnock(pool: ZombiePool, id: number, shotId: number): void {
  const h = pool.knockHead[id] as number;
  pool.knockShot[id * KNOCK_MEMORY + h] = shotId;
  pool.knockHead[id] = (h + 1) % KNOCK_MEMORY;
}

export function createZombiePool(capacity: number): ZombiePool {
  return {
    capacity,
    x: new Float32Array(capacity),
    y: new Float32Array(capacity),
    prevX: new Float32Array(capacity),
    prevY: new Float32Array(capacity),
    hp: new Float32Array(capacity),
    attackCooldownTicks: new Uint16Array(capacity),
    fireTicks: new Uint16Array(capacity),
    spitTicks: new Uint16Array(capacity), // Story 5.6
    spitTarget: new Array<string | null>(capacity).fill(null),
    swellTicks: new Uint8Array(capacity), // Story 5.8
    trapTicks: new Uint16Array(capacity),
    slowPct: new Uint8Array(capacity),
    holdTicks: new Uint16Array(capacity), // Story 5.14
    boostTicks: new Uint16Array(capacity), // Story 14.3
    facing: new Float32Array(capacity), // Story 14.4
    knockShot: new Uint32Array(capacity * KNOCK_MEMORY), // Story 5.3
    knockHead: new Uint8Array(capacity),
    flameClock: new Uint8Array(capacity * FLAME_SLOTS), // Story 5.4
    igniteTicks: new Uint8Array(capacity),
    igniteClock: new Uint8Array(capacity),
    igniterSlot: new Uint8Array(capacity).fill(255),
    igniteWeapon: new Uint8Array(capacity),
    igniteDamage: new Float32Array(capacity),
    type: new Uint8Array(capacity),
    state: new Uint8Array(capacity),
    generation: new Uint8Array(capacity),
    heading: new Uint8Array(capacity),
    waveZombie: new Uint8Array(capacity),
    aliveIds: new Int32Array(capacity),
    alivePos: new Int32Array(capacity).fill(-1),
    aliveCount: 0,
    nextUnused: 0,
    freedIds: new Int32Array(capacity),
    freedAtTick: new Int32Array(capacity),
    freedHead: 0,
    freedCount: 0,
    lureTicks: new Uint16Array(capacity), // Story 6.8
    stampedeHit: new Uint8Array(capacity),
    stampedeAnchor: new Float32Array(capacity),
    stampedeTick: new Int32Array(capacity),
    lieHp: new Float32Array(capacity), // Story 15.2
    lieTicks: new Uint16Array(capacity),
    liePlace: new Int8Array(capacity).fill(-1),
    lyingIds: new Int32Array(capacity),
    lyingCount: 0,
    bagOwner: new Array<string | null>(capacity * BAG_SEATS).fill(null), // Story 15.3
    bagAmount: new Uint16Array(capacity * BAG_SEATS),
    bagLost: new Uint16Array(capacity),
    stealTicks: new Uint8Array(capacity),
    coldIds: new Int32Array(capacity), // Story 15.5
    coldCount: 0,
    drainIds: new Int32Array(capacity), // Story 15.6
    drainCount: 0,
    vx: new Float32Array(capacity),
    vy: new Float32Array(capacity),
  };
}

function takeSlot(pool: ZombiePool, tick: number): number {
  if (pool.freedCount > 0) {
    const head = pool.freedHead;
    if (tick - (pool.freedAtTick[head] as number) >= ZOMBIE_SLOT_HOLD_TICKS) {
      const id = pool.freedIds[head] as number;
      pool.freedHead = (head + 1) % pool.capacity;
      pool.freedCount--;
      pool.generation[id] = ((pool.generation[id] as number) + 1) & 0xff;
      return id;
    }
  }
  if (pool.nextUnused < pool.capacity) return pool.nextUnused++;
  return -1; // every slot is alive or still held
}

/** Story 15.8: `n` zombies could spawn now. */
export function hasFreeSlots(pool: Readonly<ZombiePool>, tick: number, n: number): boolean {
  let free = pool.capacity - pool.nextUnused;
  for (let k = 0; k < pool.freedCount && free < n; k++) {
    if (tick - (pool.freedAtTick[(pool.freedHead + k) % pool.capacity] as number) < ZOMBIE_SLOT_HOLD_TICKS) break;
    free++;
  }
  return free >= n;
}

/** Spawns a zombie at (x, y) with stats from balance. Returns its pool id, or -1 if the pool is full. */
export function spawnZombie(world: World, type: ZombieTypeId, x: number, y: number, waveZombie = false): number {
  const pool = world.zombies;
  const id = takeSlot(pool, world.tick);
  if (id < 0) return -1;
  const stats = world.balance.zombies.types[type];
  if (!stats) throw new Error(`spawnZombie: no balance for zombie type ${type}`);
  pool.x[id] = x;
  pool.y[id] = y;
  pool.prevX[id] = x;
  pool.prevY[id] = y;
  pool.hp[id] = stats.hp * world.waves.hpMult; // Story 6.12 (F2, D-B): endless HP growth, once at spawn (1 outside endless)
  pool.attackCooldownTicks[id] = 0;
  pool.fireTicks[id] = 0; // Story 4.8: a reused slot starts with a cold burn clock
  pool.spitTicks[id] = 0; // Story 5.6: ready to wind up
  pool.spitTarget[id] = null;
  pool.swellTicks[id] = 0; // Story 5.8: a new Bloater is not swelling
  pool.trapTicks[id] = 0; // Story 5.9: and a cold spike clock, at full speed
  pool.slowPct[id] = 0;
  pool.holdTicks[id] = 0; // Story 5.14: not held by a bear trap
  pool.boostTicks[id] = 0; // Story 14.3: at its own speed
  pool.facing[id] = stats.shield || stats.dog ? spawnFacing(world, x, y) : 0; // Story 14.4; Story 15.8: the dog
  pool.knockShot.fill(0, id * KNOCK_MEMORY, id * KNOCK_MEMORY + KNOCK_MEMORY); // Story 5.3: no shot has knocked a new zombie yet
  pool.knockHead[id] = 0;
  pool.flameClock.fill(0, id * FLAME_SLOTS, id * FLAME_SLOTS + FLAME_SLOTS); // Story 5.4: cold flame clocks, not burning
  pool.igniteTicks[id] = 0;
  pool.igniteClock[id] = 0;
  pool.igniterSlot[id] = 255;
  pool.igniteWeapon[id] = 0;
  pool.igniteDamage[id] = 0;
  pool.lureTicks[id] = 0; // Story 6.8: not lured, no stampede record
  pool.stampedeHit[id] = 0;
  pool.stampedeAnchor[id] = 0;
  pool.stampedeTick[id] = 0;
  pool.lieHp[id] = 0; // Story 15.2: not a lying Sleeper
  pool.lieTicks[id] = 0;
  pool.liePlace[id] = -1;
  clearBag(world, id); // Story 15.3: nothing stolen
  pool.stealTicks[id] = 0;
  pool.type[id] = zombieTypeIndex(type);
  pool.state[id] = ZOMBIE_STATE.CHASE;
  pool.waveZombie[id] = waveZombie ? 1 : 0;
  pool.vx[id] = 0;
  pool.vy[id] = 0;
  world.economy.damagerCount[id] = 0; // Story 3.2: a reused slot starts with no assist credit
  pool.alivePos[id] = pool.aliveCount;
  pool.aliveIds[pool.aliveCount++] = id;
  noteCold(world, id); // Story 15.5
  noteDrain(world, id); // Story 15.6
  return id;
}

export function isZombieAlive(pool: ZombiePool, id: number): boolean {
  return id >= 0 && id < pool.capacity && (pool.alivePos[id] as number) >= 0;
}

/** Story 15.2: a Sleeper taken off the map while it lies leaves its body where it lay. */
function leaveBody(world: World, id: number): void {
  const pool = world.zombies;
  if (isLyingState(pool.state[id] as number)) setBody(world.bodies, placeAt(world.bodies, pool.x[id] as number, pool.y[id] as number), true);
}

/**
 * Kills a zombie, frees its slot (held before reuse) and emits `zombie.killed`. Story 3.6:
 * `buildingId` > 0 = killed by that building (a turret; `killerId` is its owner).
 */
export function killZombie(world: World, id: number, killerId: string | null, weapon: string, buildingId = 0): void {
  const pool = world.zombies;
  if (!isZombieAlive(pool, id)) return;
  leaveBody(world, id);
  const pos = pool.alivePos[id] as number;
  const last = pool.aliveIds[pool.aliveCount - 1] as number;
  pool.aliveIds[pos] = last;
  pool.alivePos[last] = pos;
  pool.aliveCount--;
  pool.alivePos[id] = -1;
  forgetCold(pool, id); // Story 15.5: fire works again at once
  forgetDrain(pool, id); // Story 15.6
  forgetGrab(world, id); // Story 15.7: whoever it held is free
  forgetPair(world, id, true); // Story 15.8: its partner goes berserk
  pool.state[id] = ZOMBIE_STATE.FREE;
  const tail = (pool.freedHead + pool.freedCount) % pool.capacity;
  pool.freedIds[tail] = id;
  pool.freedAtTick[tail] = world.tick;
  pool.freedCount++;
  const x = pool.x[id] as number;
  const y = pool.y[id] as number;
  if (buildingId > 0) world.events.emit({ type: "zombie.killed", zombieId: id, killerId, x, y, weapon, buildingId });
  else world.events.emit({ type: "zombie.killed", zombieId: id, killerId, x, y, weapon });
  // Story 5.8 (FR-B): a Bloater that dies, from any cause, bursts where it died (one hook, no
  // listener: the order is deterministic). Removal without dying (`clearZombies`) never gets here.
  onZombieKilled(world, id, x, y, killerId, buildingId, weapon);
}

/**
 * Story 6.8: takes a zombie off the map without it dying — no `zombie.killed`, no reward, no Bloater
 * burst (a stampede Runner that ran off the far edge). Its slot is held like a killed one's.
 */
export function removeZombie(world: World, id: number): void {
  const pool = world.zombies;
  if (!isZombieAlive(pool, id)) return;
  leaveBody(world, id);
  const pos = pool.alivePos[id] as number;
  const last = pool.aliveIds[pool.aliveCount - 1] as number;
  pool.aliveIds[pos] = last;
  pool.alivePos[last] = pos;
  pool.aliveCount--;
  pool.alivePos[id] = -1;
  forgetCold(pool, id); // Story 15.5: fire works again at once
  forgetDrain(pool, id); // Story 15.6
  forgetGrab(world, id); // Story 15.7: whoever it held is free
  forgetPair(world, id, false); // Story 15.8: its partner walks on alone
  pool.state[id] = ZOMBIE_STATE.FREE;
  const tail = (pool.freedHead + pool.freedCount) % pool.capacity;
  pool.freedIds[tail] = id;
  pool.freedAtTick[tail] = world.tick;
  pool.freedCount++;
  world.economy.damagerCount[id] = 0;
}

/** Balance id of a zombie's type. */
export function zombieTypeOf(pool: ZombiePool, id: number): ZombieTypeId {
  return ZOMBIE_TYPES[pool.type[id] as number] as ZombieTypeId;
}
