import type { DogStats } from "../config/balanceSchema";
import { ticksFor } from "../core/time";
import type { World } from "../core/world";
import { segmentCircleT } from "../math/sweep";
import { moveZombieSwept } from "../combat/damage";
import { lyingHitT } from "./sleeper";
import { zombieTypeOf } from "./zombiePool";
import { ZOMBIE_STATE, zombieTypeIndex } from "./zombieTypes";

/**
 * Story 15.8, part B (Epic 15, designer 2026-12-24): the dog on the leash, the other half of an owner's pair (`chained.ts` has the
 * rules of the pair; everything there holds for it too).
 *
 * - **Long body:** a bullet meets 15.2's capsule, `lengthM` from nose to rump, along the way the dog points (`pool.facing`, kept
 *   here, sent exactly to the phones, rewound with its place). Everything else goes by its circle, as for every zombie.
 * - **The howl:** its owner dies → it turns to the nearest standing player (`turnS`), then hops `hopM` straight back (`hopS`), and
 *   howls until it runs. A wall behind it stops the hop; in a bear trap it stays where it is.
 *
 * No randomness, no allocation.
 */
export const DOG = zombieTypeIndex("chained_dog");

/** Less than this in a tick is no step: it keeps pointing where it did (as `hordeEncoder.ts` does for every zombie). */
const STEP_M = 1e-4;

export function dogStatsOf(world: Readonly<World>): Readonly<DogStats> | undefined {
  return world.balance.zombies.types.chained_dog?.dog;
}

/** The first t ∈ [0, 1] at which a bullet going (x0, y0) → (x1, y1) meets zombie `id` standing at (x, y), pointing along `facing`, or −1. */
export function bulletMeets(world: Readonly<World>, id: number, x0: number, y0: number, x1: number, y1: number, x: number, y: number, facing: number): number {
  const stats = world.balance.zombies.types[zombieTypeOf(world.zombies, id)];
  const r = stats?.radiusM ?? 0;
  const long = stats?.dog;
  return long ? lyingHitT(x0, y0, x1, y1, x, y, facing, long.lengthM / 2 - r, r) : segmentCircleT(x0, y0, x1, y1, x, y, r);
}

/** After everything has moved: each dog points the way it went. In its howl it points where `howl` turned it. */
export function pointDogs(world: World): void {
  const z = world.zombies;
  for (let i = 0; i < z.aliveCount; i++) {
    const id = z.aliveIds[i] as number;
    if (z.type[id] !== DOG || z.state[id] === ZOMBIE_STATE.BERSERK_WINDUP) continue;
    const dx = (z.x[id] as number) - (z.prevX[id] as number);
    const dy = (z.y[id] as number) - (z.prevY[id] as number);
    if (dx * dx + dy * dy > STEP_M * STEP_M) z.facing[id] = Math.atan2(dy, dx);
  }
}

/** Tick `t` (from 0) of the howl of dog `id`; `px, py`: whom it will run at. */
export function howl(world: World, id: number, t: number, px: number, py: number): void {
  const s = dogStatsOf(world);
  if (!s) return;
  const z = world.zombies;
  const turn = ticksFor(s.turnS);
  const f = z.facing[id] as number;
  if (t < turn) {
    const by = Math.atan2(py - (z.y[id] as number), px - (z.x[id] as number)) - f;
    z.facing[id] = f + Math.atan2(Math.sin(by), Math.cos(by)) / (turn - t);
    return;
  }
  const hop = ticksFor(s.hopS);
  if (t >= turn + hop || (z.holdTicks[id] as number) > 0) return;
  moveZombieSwept(world, id, -Math.cos(f), -Math.sin(f), s.hopM / hop);
}
