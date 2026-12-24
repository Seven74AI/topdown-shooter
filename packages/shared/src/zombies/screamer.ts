import type { World } from "../core/world";
import type { ScreamStats } from "../config/balanceSchema";
import type { PlayerState } from "../player/player";
import { ticksFor } from "../core/time";
import { shotLineClear } from "../combat/cover";
import { ZOMBIE_STATE, isRushState, isWindupState } from "./zombieTypes";
import { zombieTypeOf } from "./zombiePool";

/**
 * Story 14.3 (designer 2026-12-23): Screamers, the zombie to kill first.
 *
 * - A standing player within `scream.nearM` with no map cover in between (`shotLineClear`: a player behind a barricade
 *   counts) → it stops and warns: state WINDUP / RUSH_WINDUP (streamed, so a phone that joins or reconnects sees it), its
 *   own clock `spitTicks` (Screamers have no spit), `screamer.warned`.
 * - `windupS` later it screams (`screamer.screamed`), wherever the players are by then: every zombie within `radiusM`
 *   whose type `hearsScream` gets `boostTicks` = `boostS` (two screams refresh it, they never add up or run faster).
 * - It then stands `screamS` + `recoverS` (state SCREAM, streamed) and walks on; `cooldownS` runs from scream to scream.
 * - Dying during the warning cancels the scream: only a living Screamer's clock runs. A kill on the last warning tick
 *   counts, since weapons and the queued blasts run before this system.
 * - A bear trap or a slow doesn't stop the warning ("caught by the leg", 5.14). Brutes, Bloaters, Riot zombies, Runners,
 *   Screamers, stampede Runners and the Behemoth are not sped up.
 *
 * No randomness, no allocation per tick.
 */

/** Warnings, screams and zombies sped up so far (tests and logs; not read by the sim). */
export const screamerStats = { warnings: 0, screams: 0, boosted: 0 };

/** Ticks of the warning (`WINDUP`), or of the scream and the moment after it (`SCREAM`). */
const clockTicks = (s: Readonly<ScreamStats>, state: number): number => (state === ZOMBIE_STATE.SCREAM ? ticksFor(s.screamS) + ticksFor(s.recoverS) : ticksFor(s.windupS));

/**
 * How far a Screamer's warning or scream is: ticks since it began (0 on its first tick, the length − 1 on its last), or −1
 * when it does neither. The state says which. Works the same online: the horde record carries it (`isScreamClockTypeState`).
 */
export function screamElapsedTicks(world: World, id: number): number {
  const z = world.zombies;
  const state = z.state[id] as number;
  const s = isWindupState(state) || state === ZOMBIE_STATE.SCREAM ? world.balance.zombies.types[zombieTypeOf(z, id)]?.scream : undefined;
  return s ? clockTicks(s, state) - (z.spitTicks[id] as number) : -1;
}

/** The mirror's side of `screamElapsedTicks`: sets the Screamer's clock from the streamed ticks (its type and state must be set). */
export function setScreamElapsedTicks(world: World, id: number, elapsed: number): void {
  const z = world.zombies;
  const s = world.balance.zombies.types[zombieTypeOf(z, id)]?.scream;
  if (s) z.spitTicks[id] = Math.max(0, clockTicks(s, z.state[id] as number) - elapsed);
}

/**
 * Zombie `id` is one of the wave's last (FR30: marked on screen, sent to every phone), also while it screams: SCREAM says
 * nothing about the rush, so a screaming one counts when the rush has started and it belongs to the wave.
 */
export function isRushing(world: Readonly<World>, id: number): boolean {
  const z = world.zombies;
  const state = z.state[id] as number;
  return isRushState(state) || (state === ZOMBIE_STATE.SCREAM && world.waves.rushing && z.waveZombie[id] === 1);
}

/** `playerNear` scratch (a module-level callback: no closure per tick). */
const near = { world: null as World | null, x: 0, y: 0, r2: 0, found: false };
const checkNear = (p: PlayerState): void => {
  if (near.found || p.status !== "alive") return;
  const dx = p.x - near.x;
  const dy = p.y - near.y;
  if (dx * dx + dy * dy <= near.r2 && shotLineClear(near.world as World, near.x, near.y, p.x, p.y)) near.found = true;
};

/** A standing player is within `m` of (x, y) with no map cover in between. */
function playerNear(world: World, x: number, y: number, m: number): boolean {
  near.world = world;
  near.x = x;
  near.y = y;
  near.r2 = m * m;
  near.found = false;
  world.players.forEach(checkNear);
  near.world = null;
  return near.found;
}

/** Every living Screamer's warning, scream and cooldown, once per tick before the zombies move. */
export function updateScreamers(world: World): void {
  const z = world.zombies;
  const types = world.balance.zombies.types;
  for (let i = 0; i < z.aliveCount; i++) {
    const id = z.aliveIds[i] as number;
    const s = types[zombieTypeOf(z, id)]?.scream;
    if (s) screamerStep(world, id, s);
  }
}

function screamerStep(world: World, id: number, s: Readonly<ScreamStats>): void {
  const z = world.zombies;
  const state = z.state[id] as number;
  if ((z.spitTicks[id] as number) > 0) z.spitTicks[id] = (z.spitTicks[id] as number) - 1;
  if (z.spitTicks[id] !== 0) return;
  if (isWindupState(state)) {
    z.state[id] = ZOMBIE_STATE.SCREAM;
    z.spitTicks[id] = clockTicks(s, ZOMBIE_STATE.SCREAM);
    scream(world, id, s);
    return;
  }
  if (state === ZOMBIE_STATE.SCREAM) {
    // the wave's last rush may have started meanwhile (`waveDirector` leaves a screaming one alone)
    z.state[id] = isRushing(world, id) ? ZOMBIE_STATE.RUSH : ZOMBIE_STATE.CHASE;
    z.spitTicks[id] = ticksFor(s.cooldownS) - ticksFor(s.screamS) - ticksFor(s.recoverS) - ticksFor(s.windupS);
    return;
  }
  const x = z.x[id] as number;
  const y = z.y[id] as number;
  if (!playerNear(world, x, y, s.nearM)) return;
  z.state[id] = isRushState(state) ? ZOMBIE_STATE.RUSH_WINDUP : ZOMBIE_STATE.WINDUP;
  z.spitTicks[id] = ticksFor(s.windupS);
  screamerStats.warnings++;
  world.events.emit({ type: "screamer.warned", zombieId: id, x, y });
}

function scream(world: World, id: number, s: Readonly<ScreamStats>): void {
  const z = world.zombies;
  const types = world.balance.zombies.types;
  const x = z.x[id] as number;
  const y = z.y[id] as number;
  const ticks = ticksFor(s.boostS);
  let boosted = 0;
  for (let i = 0; i < z.aliveCount; i++) {
    const j = z.aliveIds[i] as number;
    if (z.state[j] === ZOMBIE_STATE.STAMPEDE || !types[zombieTypeOf(z, j)]?.hearsScream) continue;
    const dx = (z.x[j] as number) - x;
    const dy = (z.y[j] as number) - y;
    if (dx * dx + dy * dy > s.radiusM * s.radiusM) continue;
    z.boostTicks[j] = Math.max(z.boostTicks[j] as number, ticks);
    boosted++;
  }
  screamerStats.screams++;
  screamerStats.boosted += boosted;
  world.events.emit({ type: "screamer.screamed", zombieId: id, x, y, boosted });
}
