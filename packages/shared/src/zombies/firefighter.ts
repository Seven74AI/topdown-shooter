import type { World } from "../core/world";
import type { ColdStats } from "../config/balanceSchema";
import { ticksFor } from "../core/time";
import { putOutFires } from "../decay/applyDecayStage";
import type { DecayState, FireRecord } from "../decay/decayState";
import { coneScaleAt, sdMolotovZone } from "../hazards/molotovCone";
import type { ZombiePool } from "./zombiePool";
import { zombieTypeOf } from "./zombiePool";

/**
 * Story 15.5 (Epic 15, designer 2026-12-24): Firefighters. Every fire gives way to the cold air round one, `cold.radiusM` from
 * its centre; bullets, blades, traps and blasts work on it as on any zombie.
 *
 * - **Zombies** whose centre is in the cold air (`inColdAir`; its own always is) take nothing from flame weapons, car fires
 *   and molotovs, and stop burning. Players and buildings are not protected from car fires and molotovs
 *   (the Behemoth needs no protection: they never hurt it, 6.5 D4).
 * - **A flame weapon's jet** ends where it meets the cold air, for everybody: who is behind it is spared too, and a flamer who
 *   stands in it burns nobody (choice 16, the same; `coldOnWay`, from the flamer's centre to the body's; the Behemoth: to the near side of its
 *   body, `flame.ts › flameOnBoss`; main session's choice 18, designer's review pending).
 * - **Molotov fires** that reach into it have at most `cold.dieS` left (`molotov.doused`).
 * - **Car fires** whose edge is in it go out `cold.dieS` later, for good (`fire.doused`; "burned out" in `decay.firesOut`,
 *   which is synced and saved). What has begun to go out goes out, also when the Firefighter dies meanwhile.
 *
 * It never goes looking for fire: its way avoids car fires like every zombie's. No randomness, no allocation per tick.
 */

/** Car fires and molotov fires put out so far (tests, sims and logs; not read by the sim). */
export const firefighterStats = { fires: 0, molotovs: 0 };

/** The living Firefighters: `coldCount` ids in `coldIds` (`ZombiePool`, or a rewound view with their places back then). */
interface ColdPlaces {
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly coldIds: Int32Array;
  readonly coldCount: number;
}

export function coldOf(world: Readonly<World>, id: number): Readonly<ColdStats> | undefined {
  return world.balance.zombies.types[zombieTypeOf(world.zombies, id)]?.cold;
}

/** Zombie `id` has come alive: kept in the pool's short list when it is a Firefighter (its type must be set). */
export function noteCold(world: World, id: number): void {
  const z = world.zombies;
  if (coldOf(world, id)) z.coldIds[z.coldCount++] = id;
}

/** Zombie `id` is no longer alive. */
export function forgetCold(z: ZombiePool, id: number): void {
  for (let k = 0; k < z.coldCount; k++) {
    if (z.coldIds[k] !== id) continue;
    z.coldIds[k] = z.coldIds[--z.coldCount] as number;
    return;
  }
}

/** (x, y) is in the cold air of a living Firefighter. `view`: the places a shooter saw (`combat/rewind.ts`); absent: now. */
export function inColdAir(world: Readonly<World>, x: number, y: number, view: ColdPlaces | null = null): boolean {
  const at = view ?? world.zombies;
  for (let k = 0; k < at.coldCount; k++) {
    const id = at.coldIds[k] as number;
    const r = coldOf(world, id)?.radiusM ?? 0;
    const dx = (at.x[id] as number) - x;
    const dy = (at.y[id] as number) - y;
    if (dx * dx + dy * dy < r * r) return true;
  }
  return false;
}

/** The straight way from (x0, y0) to (x1, y1) goes through the cold air of a living Firefighter, or starts or ends in it. `view` as `inColdAir`. */
export function coldOnWay(world: Readonly<World>, x0: number, y0: number, x1: number, y1: number, view: ColdPlaces | null = null): boolean {
  const at = view ?? world.zombies;
  const wx = x1 - x0;
  const wy = y1 - y0;
  const len2 = wx * wx + wy * wy;
  for (let k = 0; k < at.coldCount; k++) {
    const id = at.coldIds[k] as number;
    const r = coldOf(world, id)?.radiusM ?? 0;
    const cx = (at.x[id] as number) - x0;
    const cy = (at.y[id] as number) - y0;
    const t = len2 > 0 ? Math.min(1, Math.max(0, (cx * wx + cy * wy) / len2)) : 0; // the nearest point of the way
    const dx = cx - wx * t;
    const dy = cy - wy * t;
    if (dx * dx + dy * dy < r * r) return true;
  }
  return false;
}

/** Starts putting out every fire that reaches into the cold air (`decay/fire.ts › updateFires`, before the fire hurts anyone). */
export function douseFires(world: World): void {
  const z = world.zombies;
  for (let k = 0; k < z.coldCount; k++) {
    const id = z.coldIds[k] as number;
    const s = coldOf(world, id);
    if (!s) continue;
    const x = z.x[id] as number;
    const y = z.y[id] as number;
    const dieTicks = ticksFor(s.dieS);
    douseCars(world, x, y, s.radiusM, dieTicks);
    douseMolotovs(world, x, y, s.radiusM, dieTicks);
  }
}

function douseCars(world: World, x: number, y: number, r: number, dieTicks: number): void {
  const d = world.decay;
  for (let i = 0; i < d.fires.length; i++) {
    const f = d.fires[i] as FireRecord;
    const reach = r + f.radiusM;
    if (d.dyingTicks[f.index] !== 0 || (f.x - x) ** 2 + (f.y - y) ** 2 >= reach * reach) continue;
    d.dyingTicks[f.index] = dieTicks;
    firefighterStats.fires++;
    world.events.emit({ type: "fire.doused", index: f.index });
  }
}

function douseMolotovs(world: World, x: number, y: number, r: number, dieTicks: number): void {
  const m = world.molotovs;
  const a = m.areas;
  if (a.count === 0) return;
  for (let i = 0; i < a.capacity; i++) {
    const cone = m.cone[i];
    if (a.active[i] !== 1 || !cone || (a.ticksLeft[i] as number) <= dieTicks) continue;
    const dx = x - (a.x[i] as number);
    const dy = y - (a.y[i] as number);
    const ux = m.dirX[i] as number;
    const uy = m.dirY[i] as number;
    const size = coneScaleAt(cone, world.tick - (a.bornTick[i] as number));
    if (sdMolotovZone(cone, size, m.clipM[i] as number, dx * ux + dy * uy, dy * ux - dx * uy) >= r) continue;
    a.ticksLeft[i] = dieTicks;
    firefighterStats.molotovs++;
    world.events.emit({ type: "molotov.doused", zoneId: a.id[i] as number });
  }
}

/** The `firesOut` mask with the fires that are going out counted as out (a build start doesn't wait for them). */
export function firesOutSoon(d: Readonly<DecayState>): number {
  let out = d.firesOut;
  for (let i = 0; i < d.dyingTicks.length; i++) if (d.dyingTicks[i] !== 0) out |= 1 << i;
  return out >>> 0;
}

/** Counts the dying car fires down (after the damage pass); the ones at their end go out for good. */
export function ageDyingFires(world: World): void {
  const d = world.decay;
  let out = d.firesOut;
  for (let i = 0; i < d.dyingTicks.length; i++) {
    const t = d.dyingTicks[i] as number;
    if (t === 0) continue;
    d.dyingTicks[i] = t - 1;
    if (t === 1) out |= 1 << i;
  }
  putOutFires(world, out);
}
