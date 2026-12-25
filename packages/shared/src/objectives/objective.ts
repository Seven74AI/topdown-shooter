import { isLyingState } from "../zombies/zombieTypes";
import { isBossWave } from "../boss/bossState";
import type { WeaponSlot } from "../combat/loadout";
import { TICK_DT_S } from "../config/constants";
import { createRng } from "../core/rng";
import { streamSeed } from "../core/seedStreams";
import { ticksFor } from "../core/time";
import type { World } from "../core/world";
import { relocateBodies } from "../decay/decaySystem";
import { refreshBlackout } from "../decay/lightState";
import { EVENT_NONE, type ScheduleEntry } from "../events/eventState";
import { moveLootBagOut } from "../loot/lootBag";
import type { MapBox } from "../map/districtMap";
import { isGrabbed } from "../player/grab";
import type { PlayerState } from "../player/player";
import { boxBlocked } from "../player/freeSpot";
import { zombieTypeOf } from "../zombies/zombiePool";
import { OBJECTIVE_BOX, applyObjectiveSolids } from "./objectiveSolids";
import { OBJECTIVE_KINDS, OBJECTIVE_SOLID, OBJECTIVE_STATE, type ObjectiveKind } from "./objectiveState";
import { placeObjective } from "./placement";
import { inObjectiveRing, looksOf, objectiveHoldTicks, objectiveKind, objectiveLook, objectiveStateTicks, objectiveUsable, type PropBox } from "./props";
import { endRadioDrop, updateRadioDrop } from "./radioDrop";

/**
 * Story 14.5: the run's side objective (Generator, Ammo truck or Radio). Server and solo only, at the end of the
 * `specialEvents` slot of `SYSTEM_ORDER`, in build phases and waves.
 *
 * - Drawn once, right after the run's events and twists, from its own generator (`streamSeed(seed, "objective")`): no
 *   other stream moves. One prop, one of its looks, one wave of `objectives.json › waves` without a special event (the
 *   Double event twist's included) and before the run's last wave. No such wave: no objective.
 * - It appears when its wave starts (`placement.ts`); no place then: the next wave without an event; none left: no objective.
 * - Anyone on their feet in the ring holds it: one tick of progress per tick, however many they are. Nobody: it pauses,
 *   and never goes back. When its wave ends it goes on only while somebody stays in the ring, and until the next wave
 *   starts at the latest (J9). Not used, it leaves and costs nothing.
 * - The reward comes on the first tick of FINISHING. Generator: `lights` (its wave keeps the streetlights,
 *   `refreshBlackout`). Ammo truck: a level for everybody (`giveTruckLevels`). Radio: a supply drop (`radioDrop.ts`).
 * - Then it stands until its time is over: the truck to its wave's end, the radio to the next wave's, the Generator to
 *   the end of the wave it lights. It is a solid box like a parked car all that time: event spots avoid it (`nearObjective`),
 *   a stampede runs round it and it is gone before the Behemoth comes (`clearForBoss`).
 */

/** Wave `wave` has no special event (scheduled, second, or forced) and is one the objective may come in. */
export function objectiveWaveFree(world: Readonly<World>, wave: number): boolean {
  if (world.run.endless || wave >= world.balance.waves.runWaves || !world.balance.objectives.waves.includes(wave) || bossComesIn(world, wave)) return false;
  const s = world.special;
  for (let i = 0; i < s.count; i++) if ((s.schedule[i] as ScheduleEntry).wave === wave) return false;
  return s.extra.kind === EVENT_NONE || s.extra.wave !== wave;
}

/** The run's draw (once, after `drawTwists`). A dev `debug.objective` is played as given. */
export function drawObjective(world: World): void {
  const o = world.objective;
  o.drawn = true;
  o.kind = -1;
  o.wave = 0;
  const cfg = world.balance.objectives;
  const dev = world.debug.objective;
  if (dev !== null) {
    o.kind = OBJECTIVE_KINDS.indexOf(dev.kind as ObjectiveKind);
    o.look = o.kind < 0 ? 0 : Math.min(Math.max(0, dev.look), looksOf(cfg, OBJECTIVE_KINDS[o.kind] as ObjectiveKind).length - 1);
    o.wave = o.kind < 0 ? 0 : dev.wave;
    return;
  }
  if (cfg.perRun <= 0) return;
  const rng = createRng(streamSeed(world.seed, "objective"));
  // every number is drawn, whatever the run's events: the same seed keeps its prop when only its events differ
  const kind = rng.int(0, OBJECTIVE_KINDS.length - 1);
  const look = rng.int(0, looksOf(cfg, OBJECTIVE_KINDS[kind] as ObjectiveKind).length - 1);
  const free = [...new Set(cfg.waves)].filter((w) => objectiveWaveFree(world, w)).sort((a, b) => a - b);
  if (free.length === 0) return;
  o.kind = kind;
  o.look = look;
  o.wave = free[rng.int(0, free.length - 1)] as number;
}

/** The next wave after `wave` it may come in (0: none left). */
function nextWave(world: Readonly<World>, wave: number): number {
  for (let w = wave + 1; w < world.balance.waves.runWaves; w++) if (objectiveWaveFree(world, w)) return w;
  return 0;
}

export function updateObjective(world: World): void {
  const phase = world.run.phase;
  if (phase !== "build" && phase !== "wave") return;
  const o = world.objective;
  updateRadioDrop(world);
  if (o.state === OBJECTIVE_STATE.NONE) {
    if (o.wave > 0) tryPlace(world);
    return;
  }
  updateState(world);
  updateSolid(world);
}

/** Its wave has started: put it down, or wait for the next wave that can have it. */
function tryPlace(world: World): void {
  const o = world.objective;
  const n = world.waves.number;
  if (n < o.wave) return;
  const kind = objectiveKind(o);
  const look = objectiveLook(world);
  if (kind === null || look === null) {
    o.wave = 0;
    return;
  }
  // a dev draw stands where it is told to, in any wave
  const dev = world.debug.objective;
  const allowed = n === o.wave && world.run.phase === "wave" && !bossComesIn(world, n) && (dev !== null || objectiveWaveFree(world, n));
  if (!allowed || !placeObjective(world, kind, look, n, o)) {
    o.wave = nextWave(world, Math.max(n, o.wave));
    return;
  }
  o.progress = 0;
  o.openTick = -1;
  setState(world, OBJECTIVE_STATE.WAITING);
}
let standing = false;
let ringWorld: Readonly<World> | null = null;
const checkRing = (p: PlayerState): void => {
  if (p.status === "alive" && ringWorld !== null && inObjectiveRing(ringWorld, p.x, p.y)) standing = true;
};
/** J7: any survivor on their feet with their middle in the ring (no allocation). */
export function objectiveRingHeld(world: Readonly<World>): boolean {
  standing = false;
  ringWorld = world;
  world.players.forEach(checkRing);
  ringWorld = null;
  return standing;
}

function setState(world: World, state: number): void {
  const o = world.objective;
  o.state = state;
  o.stateTick = world.tick;
  world.events.emit({ type: "objective.changed", kind: OBJECTIVE_KINDS[o.kind] as ObjectiveKind, look: o.look, state, x: o.x, y: o.y });
}

function updateState(world: World): void {
  const o = world.objective;
  const cfg = world.balance.objectives;
  const S = OBJECTIVE_STATE;
  const inWave = world.run.phase === "wave" && world.waves.number === o.wave;
  if (o.state === S.LEAVING) {
    if (objectiveStateTicks(world) < ticksFor(cfg.leaveS)) return;
    o.wave = 0;
    setState(world, S.NONE);
    return;
  }
  if (o.state === S.FINISHING && objectiveStateTicks(world) >= ticksFor(cfg.finishS)) setState(world, S.DONE);
  if (o.state === S.FINISHING) return;
  if (o.state === S.DONE) {
    if (timeIsOver(world)) setState(world, S.LEAVING);
    return;
  }
  const held = objectiveRingHeld(world);
  if (!inWave && (!held || world.run.phase === "wave")) {
    setState(world, S.LEAVING); // J9, J10
    return;
  }
  if (!objectiveUsable(world)) return; // still fading in
  if (!held) {
    if (o.state === S.HELD) setState(world, S.PAUSED);
    return;
  }
  if (o.state !== S.HELD) {
    if (o.openTick < 0) o.openTick = world.tick;
    setState(world, S.HELD);
  }
  o.progress++;
  if (o.progress < objectiveHoldTicks(world)) return;
  giveReward(world);
  setState(world, S.FINISHING);
}

/** The wave a finished prop stands through is over (G1, T4, R3). */
function timeIsOver(world: Readonly<World>): boolean {
  const o = world.objective;
  const kind = objectiveKind(o);
  const last = kind === "generator" ? world.balance.objectives.generator.lightsWave : kind === "radio" ? o.wave + 1 : o.wave;
  const n = world.waves.number;
  return n > last || (n === last && world.run.phase !== "wave");
}

function giveReward(world: World): void {
  const o = world.objective;
  const kind = objectiveKind(o);
  if (kind === "generator") {
    o.lights = true;
    refreshBlackout(world); // finished in the break before its wave: the streets are lit at once
  } else if (kind === "truck") {
    for (const p of world.players.values()) giveTruckLevels(world, p);
    for (const h of world.heldPlayers.values()) giveTruckLevels(world, h.player);
  } else if (kind === "radio") {
    const at = world.balance.objectives.radio.dropAt;
    o.drop.wave = o.wave + 1;
    o.drop.x = o.x + at[0];
    o.drop.y = o.y + at[1];
  }
}

/**
 * T1: the weapon in hand goes up; at the top level, the other one; both there: nothing. Downed, out and held players too, and
 * the room's remembered seats (`RunRoom`; `tell` false: they are in nobody's World, so no event names them).
 */
export function giveTruckLevels(world: World, p: PlayerState, tell = true): void {
  const max = world.balance.shop.upgrades.maxLevel;
  const lo = p.loadout;
  for (let i = 0; i < world.balance.objectives.truck.levels; i++) {
    let slot = lo.active;
    if ((lo.slots[slot]?.level ?? max) >= max) slot = slot === 0 ? 1 : 0;
    const s: WeaponSlot | null = lo.slots[slot];
    if (!s || s.level >= max) return;
    s.level++;
    if (tell) world.events.emit({ type: "weapon.upgraded", playerId: p.id, weapon: s.weapon, slot, level: s.level });
  }
}

const newBoxes: MapBox[] = [];
/** J3, J10, T2: what is solid now; whoever stands in a box about to be solid is walked out of it first. */
function updateSolid(world: World): void {
  const o = world.objective;
  const cfg = world.balance.objectives;
  const S = OBJECTIVE_STATE;
  const look = objectiveLook(world);
  let mask = 0;
  if (look !== null && o.state !== S.NONE) {
    const t = objectiveStateTicks(world);
    const push = ticksFor(cfg.pushS);
    if (o.state === S.LEAVING) mask = t < ticksFor(cfg.leaveSolidS) ? o.solid : 0;
    else {
      const appear = ticksFor(cfg.appearS);
      if (o.state !== S.WAITING || t >= appear) mask |= OBJECTIVE_SOLID.BODY;
      else if (t >= appear - push) pushOut(world, look.body);
      if (look.opens && o.openTick >= 0) {
        if (world.tick - o.openTick >= push) mask |= OBJECTIVE_SOLID.OPENS;
        else pushOut(world, look.opens);
      }
    }
  }
  if (mask === o.solid) return;
  const added = mask & ~o.solid;
  o.solid = mask;
  applyObjectiveSolids(world);
  if (added === 0) return;
  // whoever could not be walked out of the new boxes in time; nobody else on the map is touched (review HIGH-1)
  newBoxes.length = 0;
  for (const b of world.obstacles.objective.solids) if ((added & (b.name === OBJECTIVE_BOX ? OBJECTIVE_SOLID.BODY : OBJECTIVE_SOLID.OPENS)) !== 0) newBoxes.push(b);
  relocateBodies(world, newBoxes);
  moveLootBagOut(world, newBoxes);
}

const exit = { x: 0, y: 0 };
/**
 * One tick of the shortest way out of `box` for a body of radius `r` at (x, y), at `pushMps`, into `exit`; false: it is out,
 * or every side is blocked (then `relocateBodies` finds it a place).
 */
function stepOut(world: Readonly<World>, box: PropBox, x: number, y: number, r: number): boolean {
  const o = world.objective;
  const minX = o.x + box[0] - r;
  const minY = o.y + box[1] - r;
  const maxX = o.x + box[2] + r;
  const maxY = o.y + box[3] + r;
  if (x <= minX || x >= maxX || y <= minY || y >= maxY) return false;
  let best = Infinity;
  let dx = 0;
  let dy = 0;
  for (let side = 0; side < 4; side++) {
    const d = side === 0 ? x - minX : side === 1 ? maxX - x : side === 2 ? y - minY : maxY - y;
    if (d >= best) continue;
    const sx = side === 0 ? -1 : side === 1 ? 1 : 0;
    const sy = side === 2 ? -1 : side === 3 ? 1 : 0;
    if (boxBlocked(world, x + sx * d, y + sy * d, r)) continue;
    best = d;
    dx = sx;
    dy = sy;
  }
  if (best === Infinity) return false;
  const step = Math.min(best, world.balance.objectives.pushMps * TICK_DT_S);
  exit.x = x + dx * step;
  exit.y = y + dy * step;
  return !boxBlocked(world, exit.x, exit.y, r);
}

let pushWorld: World | null = null;
let pushBox: PropBox = [0, 0, 0, 0];
const pushPlayer = (p: PlayerState): void => {
  if (pushWorld === null || p.status === "out" || isGrabbed(p) || !stepOut(pushWorld, pushBox, p.x, p.y, p.radiusM)) return;
  p.x = exit.x;
  p.y = exit.y;
};
function pushOut(world: World, box: PropBox): void {
  pushWorld = world;
  pushBox = box;
  world.players.forEach(pushPlayer);
  pushWorld = null;
  const z = world.zombies;
  for (let i = 0; i < z.aliveCount; i++) {
    const id = z.aliveIds[i] as number;
    if (isLyingState(z.state[id] as number)) continue; // Story 15.2
    const r = world.balance.zombies.types[zombieTypeOf(z, id)]?.radiusM ?? 0;
    if (!stepOut(world, box, z.x[id] as number, z.y[id] as number, r)) continue;
    z.x[id] = exit.x;
    z.y[id] = exit.y;
  }
}

/**
 * The run's last wave is over (the vote opens): whatever still stands goes at once, so nothing is in the helicopter's way.
 * Never in the real run (everything has left by wave 9's end); a shorter run (tests, a changed balance) needs it.
 */
export function endObjective(world: World): void {
  world.objective.wave = 0;
  endRadioDrop(world);
  removeProp(world);
}

/**
 * The Behemoth's wave starts (`startWave`, the only way into a wave): whatever still stands goes at once, before it can arrive.
 * Downtown's props have no room for it beside them (`place.loosePassM`). In a real run the last one is already leaving: this
 * matters when the break is skipped in its last half second, and for the dev boss waves.
 */
export function clearForBoss(world: World): void {
  if (bossComesIn(world, world.waves.number)) removeProp(world);
}
const bossComesIn = (world: Readonly<World>, wave: number): boolean => isBossWave(world.balance, wave, world.run.endless, world.debug.bossWaves);

function removeProp(world: World): void {
  const o = world.objective;
  if (o.state === OBJECTIVE_STATE.NONE) return;
  o.wave = 0; // it had its turn: never put down a second time (a Radio's crate has its own wave)
  setState(world, OBJECTIVE_STATE.NONE);
  o.solid = 0;
  applyObjectiveSolids(world);
}
