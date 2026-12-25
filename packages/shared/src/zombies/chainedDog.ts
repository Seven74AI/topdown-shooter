import type { DogStats } from "../config/balanceSchema";
import { TICK_DT_S } from "../config/constants";
import { ticksFor } from "../core/time";
import type { World } from "../core/world";
import { segmentCircleT } from "../math/sweep";
import { nearestStanding } from "./chained";
import { lyingHitT } from "./sleeper";
import { zombieTypeOf } from "./zombiePool";
import { ZOMBIE_STATE, zombieTypeIndex } from "./zombieTypes";

/**
 * Story 15.8, part B (Epic 15, designer 2026-12-24): the dog on the leash, the other half of an owner's pair (`chained.ts` has the
 * rules of the pair; everything there holds for it too).
 *
 * - **Long body:** a bullet meets 15.2's capsule, `lengthM` from nose to rump, along the way the dog points (`pool.facing`, kept
 *   here, sent exactly to the phones, rewound with its place). Everything else goes by its circle, as for every zombie.
 * - **The howl:** its owner dies → it turns to the nearest standing player (`turnS`), braces where it stands and howls until it
 *   runs (no hop back: designer 2026-12-25, choice 34B).
 *
 * No randomness, no allocation.
 */
export const DOG = zombieTypeIndex("chained_dog");

/** Touching a player, as the bite counts it (`zombieAi.ts`). */
const CONTACT_EPS_M = 0.02;
/** Rounding of its fastest step. */
const PUSH_EPS_M = 1e-6;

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

/**
 * After everything has moved: each dog turns to the way it went, by no more than its step allows (a radian per `turnM`), so that
 * jostling doesn't swing its long body about. It doesn't turn by a step that is longer than it can walk (a bat, a pellet, the leash)
 * or that isn't the way it wants to go (a player walks into it). Berserk and at a player, it turns to whom it bites. In its howl it
 * points where `howl` turned it.
 */
export function pointDogs(world: World): void {
  const s = dogStatsOf(world);
  if (!s) return;
  const z = world.zombies;
  const { types, crowd } = world.balance.zombies;
  const farM = crowd.maxSpeedFactor * TICK_DT_S;
  for (let i = 0; i < z.aliveCount; i++) {
    const id = z.aliveIds[i] as number;
    if (z.type[id] !== DOG || z.state[id] === ZOMBIE_STATE.BERSERK_WINDUP) continue;
    let dx = (z.x[id] as number) - (z.prevX[id] as number);
    let dy = (z.y[id] as number) - (z.prevY[id] as number);
    let stepM = Math.sqrt(dx * dx + dy * dy);
    const berserk = z.state[id] === ZOMBIE_STATE.BERSERK;
    const mps = (berserk ? types.chained?.tie?.berserkMps : types.chained_dog?.speedMps) ?? 0;
    const p = berserk ? nearestStanding(world, z.x[id] as number, z.y[id] as number) : null;
    const px = p ? p.x - (z.x[id] as number) : 0;
    const py = p ? p.y - (z.y[id] as number) : 0;
    if (p && Math.sqrt(px * px + py * py) <= (types.chained_dog?.radiusM ?? 0) + p.radiusM + CONTACT_EPS_M) {
      dx = px;
      dy = py;
      stepM = mps * TICK_DT_S; // as fast as it turns when it runs
    } else if (stepM === 0 || stepM > mps * farM + PUSH_EPS_M || dx * (z.vx[id] as number) + dy * (z.vy[id] as number) <= 0) continue;
    const f = z.facing[id] as number;
    const by = Math.atan2(dy, dx) - f;
    const most = stepM / s.turnM;
    z.facing[id] = f + Math.max(-most, Math.min(most, Math.atan2(Math.sin(by), Math.cos(by))));
  }
}

/** Tick `t` (from 0) of the howl of dog `id`; `px, py`: whom it will run at. */
export function howl(world: World, id: number, t: number, px: number, py: number): void {
  const s = dogStatsOf(world);
  if (!s) return;
  const z = world.zombies;
  const turn = ticksFor(s.turnS);
  if (t >= turn) return;
  const f = z.facing[id] as number;
  const by = Math.atan2(py - (z.y[id] as number), px - (z.x[id] as number)) - f;
  z.facing[id] = f + Math.atan2(Math.sin(by), Math.cos(by)) / (turn - t);
}
