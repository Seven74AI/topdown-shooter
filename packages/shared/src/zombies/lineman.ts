import { isMachine, type Building } from "../buildings/buildings";
import { ticksFor } from "../core/time";
import type { World } from "../core/world";
import type { DrainStats } from "../config/balanceSchema";
import { isZombieAlive, zombieTypeOf, type ZombiePool } from "./zombiePool";

/**
 * Story 15.6 (Epic 15, designer 2026-12-24): Linemen. Every machine (a building type that shoots or gives light: auto-turrets,
 * Smart turrets, floodlights) whose centre is within `drain.radiusM` of a living Lineman's centre is off, through walls too:
 * it doesn't aim, shoot or give light. Med stations, traps and mines keep working.
 *
 * One clock per machine (`Building.off`, null: it is on): full (`drain.offS`) while a Lineman is in reach, counted down
 * otherwise, and at its end the machine is back. So a machine always stays off that long after the last one in reach died or
 * left, and at the edge of the circle it can't flicker. He feeds only while a wave runs, but the clocks run on after it: in the
 * build phase, the next wave, the vote and the extraction alike (designer 2026-12-25, choice 24 B: "They still wait the 2
 * seconds, same as in the middle of a wave"). Only the results switch everything on at once (`allMachinesOn`: nothing steps
 * there). A save made while one is off keeps its clock (`plainBuilding`), and it runs on after the restore.
 *
 * It never looks for machines: its way is a Walker's. No randomness; nothing is allocated but the clock of a machine that goes off.
 */

export function drainOf(world: Readonly<World>, id: number): Readonly<DrainStats> | undefined {
  return world.balance.zombies.types[zombieTypeOf(world.zombies, id)]?.drain;
}

/** Zombie `id` has come alive: kept in the pool's short list when it is a Lineman (its type must be set). */
export function noteDrain(world: World, id: number): void {
  const z = world.zombies;
  if (drainOf(world, id)) z.drainIds[z.drainCount++] = id;
}

/** Zombie `id` is no longer alive. */
export function forgetDrain(z: ZombiePool, id: number): void {
  for (let k = 0; k < z.drainCount; k++) {
    if (z.drainIds[k] !== id) continue;
    z.drainIds[k] = z.drainIds[--z.drainCount] as number;
    return;
  }
}

/** The nearest living Lineman that has (x, y) in its reach, or -1 (a tie: the lower slot). */
export function drainerNear(world: Readonly<World>, x: number, y: number): number {
  const z = world.zombies;
  let best = -1;
  let bestD2 = Infinity;
  for (let k = 0; k < z.drainCount; k++) {
    const id = z.drainIds[k] as number;
    const r = drainOf(world, id)?.radiusM ?? 0;
    const d2 = ((z.x[id] as number) - x) ** 2 + ((z.y[id] as number) - y) ** 2;
    if (d2 > r * r || d2 > bestD2 || (d2 === bestD2 && id > best)) continue;
    best = id;
    bestD2 = d2;
  }
  return best;
}

/** Once a tick: which machines are off. Before the turrets (`buildingSystem.ts`); in the vote and the extraction, where the buildings stand still, from `updateRun`. */
export function updateLinemen(world: World): void {
  const z = world.zombies;
  const s = world.buildings;
  const feeds = z.drainCount > 0 && world.run.phase === "wave";
  if (!feeds && !s.someOff) return;
  let some = false;
  for (let i = 0; i < s.list.length; i++) {
    const b = s.list[i] as Building;
    if (!b.off && !feeds) continue;
    if (!isMachine(world.balance, b.type)) continue;
    const by = feeds ? drainerNear(world, (b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2) : -1;
    if (by >= 0) {
      const ticks = ticksFor(drainOf(world, by)?.offS ?? 0);
      if (b.off) {
        b.off.ticks = ticks;
        b.off.by = by;
        b.off.gen = z.generation[by] as number;
        b.off.x = z.x[by] as number;
        b.off.y = z.y[by] as number;
      } else {
        b.off = { ticks, by, gen: z.generation[by] as number, x: z.x[by] as number, y: z.y[by] as number };
        s.powerVersion++;
        world.events.emit({ type: "machine.off", buildingId: b.id, zombieId: by, x: b.off.x, y: b.off.y });
      }
    } else if (b.off && --b.off.ticks <= 0) switchOn(world, b);
    if (b.off) some = true;
  }
  s.someOff = some;
}

/** Machine `b` is back: `machine.on` from where its Lineman is now, or where it last was in reach. */
function switchOn(world: World, b: Building): void {
  const o = b.off;
  if (!o) return;
  const z = world.zombies;
  const lives = isZombieAlive(z, o.by) && z.generation[o.by] === o.gen;
  b.off = null;
  world.buildings.powerVersion++;
  world.events.emit({ type: "machine.on", buildingId: b.id, x: lives ? (z.x[o.by] as number) : o.x, y: lives ? (z.y[o.by] as number) : o.y });
}

/** The run is over (`runStateMachine.ts › endRun`): every machine works. */
export function allMachinesOn(world: World): void {
  const s = world.buildings;
  if (!s.someOff) return;
  for (let i = 0; i < s.list.length; i++) switchOn(world, s.list[i] as Building);
  s.someOff = false;
}
