import type { World } from "../core/world";
import type { StalkStats } from "../config/balanceSchema";
import type { PlayerState } from "../player/player";
import { bulletLineClear } from "../combat/cover";
import { ticksFor } from "../core/time";
import { DEG_TO_RAD } from "../math/vec";
import { isRushing } from "./screamer";
import { ZOMBIE_STATE, isFrozenState } from "./zombieTypes";
import { zombieTypeOf } from "./zombiePool";

/**
 * Story 15.4 (designer 2026-12-24): Stalkers, the zombie somebody has to keep watching.
 *
 * - **Watched** = a standing player within `stalk.watchM` has it at most `watchHalfDeg` either side of where they aim, and a
 *   bullet could fly from them to it (`bulletLineClear`: a barricade, a wall or a car hides it, or it could be held where
 *   nobody can shoot it and the wave would never end). Turrets, downed and held players and the survivor to escort don't watch.
 *   Darkness and fog change nothing.
 * - Watched it is frozen: state FROZEN, or FROZEN_NEAR (hands up) when the nearest standing player was within `nearM` as it
 *   froze; the picture never changes while it stays frozen. It doesn't walk, hit or get pushed; bullets hurt it.
 * - It stays frozen `lingerS` after the last look (its own clock `spitTicks`: a Stalker has no spit).
 * - Not watched it is an ordinary zombie, fast, with a windup (`windupS`: the arms open, 0.55 s: long enough for a slow line,
 *   `tools/netsim/stalker.test.ts`). It runs on meanwhile, up to touching the player (designer's choice 15): running away
 *   doesn't save anyone, turning round does. A look during the windup stops the blow, on its very last tick too: this runs
 *   before the zombies move and hit. The next one starts from zero.
 *
 * No randomness, no allocation per tick.
 */

/** Freezes and blows a look stopped so far (tests and logs; not read by the sim). */
export const stalkerStats = { freezes: 0, stopped: 0 };

/** Scratch (a module-level callback: no closure per tick). */
const look = { world: null as World | null, x: 0, y: 0, watch2: 0, cosHalf: 0, near2: 0, seen: false, near: false };
const checkLook = (p: PlayerState): void => {
  if (p.status !== "alive") return;
  const dx = look.x - p.x;
  const dy = look.y - p.y;
  const d2 = dx * dx + dy * dy;
  if (d2 < look.near2) look.near = true;
  if (look.seen || d2 > look.watch2) return;
  if (dx * p.facingX + dy * p.facingY < Math.sqrt(d2) * look.cosHalf) return;
  if (bulletLineClear(look.world as World, p.x, p.y, look.x, look.y)) look.seen = true;
};

/** Somebody watches (x, y) (`look.near`: and a standing player is within `nearM` of it). */
function watched(world: World, x: number, y: number, s: Readonly<StalkStats>): boolean {
  look.world = world;
  look.x = x;
  look.y = y;
  look.watch2 = s.watchM * s.watchM;
  look.cosHalf = Math.cos(s.watchHalfDeg * DEG_TO_RAD);
  look.near2 = s.nearM * s.nearM;
  look.seen = false;
  look.near = false;
  world.players.forEach(checkLook);
  look.world = null;
  return look.seen;
}

/** Every living Stalker's look, once per tick before the zombies move. */
export function updateStalkers(world: World): void {
  const z = world.zombies;
  const types = world.balance.zombies.types;
  for (let i = 0; i < z.aliveCount; i++) {
    const id = z.aliveIds[i] as number;
    const s = types[zombieTypeOf(z, id)]?.stalk;
    if (s) stalkerStep(world, id, s);
  }
}

function stalkerStep(world: World, id: number, s: Readonly<StalkStats>): void {
  const z = world.zombies;
  const state = z.state[id] as number;
  const frozen = isFrozenState(state);
  if (watched(world, z.x[id] as number, z.y[id] as number, s)) {
    if (!frozen) {
      if (state === ZOMBIE_STATE.WINDUP || state === ZOMBIE_STATE.RUSH_WINDUP) stalkerStats.stopped++;
      stalkerStats.freezes++;
      z.state[id] = look.near ? ZOMBIE_STATE.FROZEN_NEAR : ZOMBIE_STATE.FROZEN;
    }
    z.spitTicks[id] = ticksFor(s.lingerS);
    return;
  }
  if (!frozen) return;
  if ((z.spitTicks[id] as number) > 0) {
    z.spitTicks[id] = (z.spitTicks[id] as number) - 1;
    return;
  }
  // the wave's last rush may have started meanwhile (`waveDirector` leaves a frozen one alone)
  z.state[id] = isRushing(world, id) ? ZOMBIE_STATE.RUSH : ZOMBIE_STATE.CHASE;
}
