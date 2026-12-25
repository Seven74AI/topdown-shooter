import type { World } from "../core/world";
import type { StealStats } from "../config/balanceSchema";
import { ticksFor } from "../core/time";
import { dropWayOut, keepWayOut, takeWayOut } from "./wayOut";
import { removeZombie, zombieTypeOf } from "./zombiePool";
import { ZOMBIE_STATE, isFleeingState } from "./zombieTypes";

/**
 * Story 15.3 (Epic 15, designer 2026-12-24): Looters. One a wave; it never attacks, it takes your money and runs.
 *
 * - **Sneaks** (CHASE) to `standOffM` from the nearest standing player (`zombieAi.ts`).
 * - **Steals:** what a kill within `reachM` of it would have paid goes into its bag (`economy.ts › payKill`, the one
 *   place kills are paid, with `thiefNear`, `bagShare` and `stole`), up to `bagMax`. The bag remembers whose it was, per player id. STEALING is a picture only.
 * - **Runs** (FLEEING) when the bag is full, `runAfterS` after the first theft or with the wave's last ones; it can still
 *   steal on the way while the bag has room. `wayOut.ts` says where to. `goneS` later it is gone, with the money.
 * - **Killed:** everyone gets back what was theirs (`economy.ts › returnBag`), whoever or whatever killed it.
 *
 * Its one clock is `spitTicks` (a Looter has no spit): sneaking, the ticks until it runs (0: nothing stolen yet); running,
 * the ticks until it is gone. No randomness, no allocation per tick.
 */

/** Players whose money one bag can hold: one entry each (a run has 4 seats; a leaver's entry is freed at once). */
export const BAG_SEATS = 4;

/** Thefts, starts, escapes and bags brought back so far (tests, sims and logs; not read by the sim). */
export const looterStats = { thefts: 0, stolen: 0, runs: 0, escaped: 0, lost: 0, returned: 0 };

/** What the clients are told of the Looter (`RunState.cast`): for who joins while it runs. The mirror has the same record. */
export interface LooterState {
  /** Whole seconds until it is gone, rounded up (0: none runs). */
  left: number;
  /** Dollars in its bag. */
  bag: number;
}

export function createLooterState(): LooterState {
  return { left: 0, bag: 0 };
}

export function stealOf(world: Readonly<World>, id: number): Readonly<StealStats> | undefined {
  return world.balance.zombies.types[zombieTypeOf(world.zombies, id)]?.steal;
}

// ───────────────────────────── The bag ─────────────────────────────

/** Dollars in Looter `id`'s bag. */
export function bagTotal(world: Readonly<World>, id: number): number {
  const z = world.zombies;
  let sum = z.bagLost[id] as number;
  for (let k = id * BAG_SEATS; k < (id + 1) * BAG_SEATS; k++) sum += z.bagAmount[k] as number;
  return sum;
}

/** The living Looter within reach of (x, y) that has room for more, the nearest one, or −1. */
export function thiefNear(world: Readonly<World>, x: number, y: number): number {
  const z = world.zombies;
  let best = -1;
  let bestD2 = Infinity;
  for (let i = 0; i < z.aliveCount; i++) {
    const id = z.aliveIds[i] as number;
    const s = stealOf(world, id);
    if (!s) continue;
    const dx = (z.x[id] as number) - x;
    const dy = (z.y[id] as number) - y;
    const d2 = dx * dx + dy * dy;
    if (d2 > s.reachM * s.reachM || d2 >= bestD2 || bagTotal(world, id) >= s.bagMax) continue;
    best = id;
    bestD2 = d2;
  }
  return best;
}

/** Puts up to `amount` of `playerId`'s dollars into `thief`'s bag; returns how many went in. */
export function bagShare(world: World, thief: number, playerId: string, amount: number): number {
  const s = stealOf(world, thief);
  if (!s || !(amount > 0)) return 0;
  const take = Math.min(amount, s.bagMax - bagTotal(world, thief));
  if (take <= 0) return 0;
  const z = world.zombies;
  let free = -1;
  for (let k = thief * BAG_SEATS; k < (thief + 1) * BAG_SEATS; k++) {
    if (z.bagOwner[k] === playerId) {
      z.bagAmount[k] = (z.bagAmount[k] as number) + take;
      return take;
    }
    if (free < 0 && z.bagOwner[k] === null) free = k;
  }
  if (free < 0) return 0;
  z.bagOwner[free] = playerId;
  z.bagAmount[free] = take;
  return take;
}

/** `amount` dollars of the kill at (x, y) just went into `thief`'s bag: its clock starts, or a full bag sends it off. */
export function stole(world: World, thief: number, x: number, y: number, amount: number): void {
  const s = stealOf(world, thief);
  if (!s) return;
  const z = world.zombies;
  looterStats.thefts++;
  looterStats.stolen += amount;
  world.events.emit({ type: "looter.stole", zombieId: thief, x, y, amount });
  if (bagTotal(world, thief) >= s.bagMax) startRun(world, thief);
  else if (!isFleeingState(z.state[thief] as number)) {
    if (z.spitTicks[thief] === 0) z.spitTicks[thief] = ticksFor(s.runAfterS);
    z.state[thief] = ZOMBIE_STATE.STEALING;
    z.stealTicks[thief] = ticksFor(s.stealS);
  }
  tell(world, thief);
}

/** Empties Looter `id`'s bag without paying anyone. */
export function clearBag(world: World, id: number): void {
  const z = world.zombies;
  z.bagLost[id] = 0;
  for (let k = id * BAG_SEATS; k < (id + 1) * BAG_SEATS; k++) {
    z.bagOwner[k] = null;
    z.bagAmount[k] = 0;
  }
}

/** Player `playerId` left the run for good: what a Looter has of theirs is nobody's now (a new player with that id never gets it). */
export function forgetBagShares(world: World, playerId: string): void {
  const z = world.zombies;
  for (let i = 0; i < z.aliveCount; i++) {
    const id = z.aliveIds[i] as number;
    for (let k = id * BAG_SEATS; k < (id + 1) * BAG_SEATS; k++) {
      if (z.bagOwner[k] !== playerId) continue;
      z.bagLost[id] = (z.bagLost[id] as number) + (z.bagAmount[k] as number);
      z.bagOwner[k] = null;
      z.bagAmount[k] = 0;
    }
  }
}

// ───────────────────────────── Running ─────────────────────────────

/** Off it goes with what it has (once: one that runs already goes on). */
export function startRun(world: World, id: number): void {
  const z = world.zombies;
  const s = stealOf(world, id);
  if (!s || isFleeingState(z.state[id] as number)) return;
  z.state[id] = ZOMBIE_STATE.FLEEING;
  z.spitTicks[id] = ticksFor(s.goneS);
  z.stealTicks[id] = 0;
  z.lureTicks[id] = 0;
  looterStats.runs++;
  takeWayOut(world, id, s);
}

/** Its time is up: gone with the money. It didn't die: no pay, no kill, no blood. */
function escape(world: World, id: number): void {
  const z = world.zombies;
  const amount = bagTotal(world, id);
  looterStats.escaped++;
  looterStats.lost += amount;
  world.events.emit({ type: "looter.escaped", zombieId: id, x: z.x[id] as number, y: z.y[id] as number, amount });
  clearBag(world, id);
  removeZombie(world, id);
}

/** What the clients are told (`LooterState`). */
function tell(world: World, id: number): void {
  const z = world.zombies;
  world.looter.left = isFleeingState(z.state[id] as number) ? Math.ceil((z.spitTicks[id] as number) / ticksFor(1)) : 0;
  world.looter.bag = bagTotal(world, id);
}

/** Every living Looter's clocks, once per tick before the zombies move (it may take one off the map). */
export function updateLooters(world: World): void {
  const z = world.zombies;
  world.looter.left = 0;
  world.looter.bag = 0;
  let runs = false;
  for (let i = z.aliveCount - 1; i >= 0; i--) {
    const id = z.aliveIds[i] as number;
    const s = stealOf(world, id);
    if (!s) continue;
    const clock = z.spitTicks[id] as number;
    if (clock > 0) z.spitTicks[id] = clock - 1;
    if (isFleeingState(z.state[id] as number)) {
      if (clock <= 1) {
        escape(world, id);
        continue;
      }
      keepWayOut(world, id, s);
      runs = true;
    } else {
      const steal = z.stealTicks[id] as number;
      if (steal > 0) z.stealTicks[id] = steal - 1;
      if (steal === 1) z.state[id] = ZOMBIE_STATE.CHASE;
      if (clock === 1 || world.waves.rushing) {
        startRun(world, id);
        runs = true;
      }
    }
    tell(world, id);
  }
  if (!runs) dropWayOut(world);
}
