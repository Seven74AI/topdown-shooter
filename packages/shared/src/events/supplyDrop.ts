import { ticksFor } from "../core/time";
import type { Rng } from "../core/rng";
import type { World } from "../core/world";
import type { EventSpot } from "../map/districtMap";
import type { PlayerState } from "../player/player";
import { stageForWave } from "../decay/decayState";
import { boxOrFireBlocked } from "../player/freeSpot";
import { weaponIds } from "../combat/weapons";
import { crateRefusal, giveCrateWeapon } from "../economy/shop";
import { EVENT_PHASE, type SupplyDropState } from "./eventState";
import { nearObjective } from "../objectives/props";
import { centre, setEventPhase, teamCentre, type EventModule } from "./common";

/**
 * Story 6.9 (FR40, D6–D12, SD2 + SD3): the supply drop.
 *
 * - Gate (F9): at least one `crate` spot (6.8's `map.eventSpots`) open at the stage.
 * - Spot (D12, stream `events`): among the open crate spots ≥ `minFromTeamM` (12 m) from the team
 *   centre whose `spotClearM` circle is free of boxes, buildings and burning fire; none → the
 *   farthest free open spot. Weapon (D7, stream `events`, equal chances) from `supplyDrop.weapons`
 *   at `level` (II).
 * - FLARE 5 s (G5: the marker already shows the weapon) → LANDED (takeable) → TAKEN (the event ends)
 *   or the wave ends (G8: untaken = lost; it vanishes at the build start).
 * - Taking it (G6, DD5): the claim is one player's (`claimSlot`, `claimTicks`); the claimant keeps it
 *   while standing with its centre within `takeRadiusM` (0.8 m); otherwise the claim resets and the
 *   first standing player in range (slot order) starts at 1. A player who already carries the weapon
 *   at `level` or higher can't claim (G7). At `ticksFor(takeS)` (20 ticks) → `giveCrateWeapon`.
 * - Never holds the wave (the wave's end takes it away).
 *
 * Story 14.5: the crate itself (`openCrate`, `trackCrate`, `claimCrate`) works on any crate record: the Radio's own drop
 * (`objectives/radioDrop.ts`) uses the same rules. This event's crate never lands on a standing prop or on the Radio's place.
 */

/** Free of boxes, buildings and fire, and (Story 14.5) clear of the side objective's prop and landing place. */
const spotFree = (world: Readonly<World>, s: EventSpot, r: number): boolean => !boxOrFireBlocked(world, s.x, s.y, r) && !nearObjective(world, s.x, s.y, r + world.balance.objectives.buildClearM);

const spotOpen = (s: EventSpot, stage: number): boolean => s.kind === "crate" && s.minStage <= stage;

function countSpots(world: Readonly<World>, stage: number): number {
  const spots = world.map.eventSpots;
  let n = 0;
  for (let i = 0; i < spots.length; i++) if (spotOpen(spots[i] as EventSpot, stage)) n++;
  return n;
}

/** D12: the landing spot (reads `centre`); null when no open spot is free. Stream `events` only. */
export function pickCrateSpot(world: World): EventSpot | null {
  const spots = world.map.eventSpots;
  const cfg = world.balance.events.supplyDrop;
  const stage = world.decay.stage;
  const min2 = cfg.minFromTeamM * cfg.minFromTeamM;
  let inRange = 0;
  let farthest: EventSpot | null = null;
  let farthestD2 = -1;
  for (let i = 0; i < spots.length; i++) {
    const s = spots[i] as EventSpot;
    if (!spotOpen(s, stage) || !spotFree(world, s, cfg.spotClearM)) continue;
    const dx = s.x - centre.x;
    const dy = s.y - centre.y;
    const d2 = dx * dx + dy * dy;
    if (d2 >= min2) inRange++;
    if (d2 > farthestD2) {
      farthestD2 = d2;
      farthest = s;
    }
  }
  if (inRange === 0) return farthest;
  let k = world.streams.events.int(0, inRange - 1);
  for (let i = 0; i < spots.length; i++) {
    const s = spots[i] as EventSpot;
    if (!spotOpen(s, stage) || !spotFree(world, s, cfg.spotClearM)) continue;
    const dx = s.x - centre.x;
    const dy = s.y - centre.y;
    if (dx * dx + dy * dy < min2) continue;
    if (k-- === 0) return s;
  }
  return null; // unreachable
}

/** The player in slot `slot` of the player slot table, or undefined. */
function playerInSlot(world: Readonly<World>, slot: number): PlayerState | undefined {
  const id = slot >= 0 ? world.flameSlots[slot] : null;
  return id ? world.players.get(id) : undefined;
}

/** G6/G7: `p` may hold the claim on crate `d` at (x, y) this tick. */
function canClaim(world: Readonly<World>, d: Readonly<SupplyDropState>, p: PlayerState | undefined, x: number, y: number, r2: number): p is PlayerState {
  if (!p || p.status !== "alive") return false;
  const dx = p.x - x;
  const dy = p.y - y;
  if (dx * dx + dy * dy > r2) return false;
  const weapon = weaponIds(world.balance)[d.weapon];
  return weapon !== undefined && crateRefusal(p.loadout, weapon, d.level) === null;
}

/**
 * Review M1 ("first on it keeps the claim"): every FLARE and LANDED tick, the tick each player slot
 * stepped on the crate's spot and has stood there since (−1: not on it / can't claim). The landing
 * claim then goes to the earliest arrival, not the lowest slot.
 */
export function trackCrate(world: World, d: SupplyDropState, x: number, y: number): void {
  const r = world.balance.events.supplyDrop.takeRadiusM;
  for (let s = 0; s < d.onSince.length; s++) {
    if (canClaim(world, d, playerInSlot(world, s), x, y, r * r)) {
      if ((d.onSince[s] as number) < 0) d.onSince[s] = world.tick;
    } else d.onSince[s] = -1;
  }
}

/** One LANDED tick of crate `d` at (x, y): the claim (G6); true when it was taken this tick (by `d.takenBy`). */
export function claimCrate(world: World, d: SupplyDropState, x: number, y: number): boolean {
  const cfg = world.balance.events.supplyDrop;
  trackCrate(world, d, x, y);
  let holder = d.claimSlot >= 0 && (d.onSince[d.claimSlot] as number) >= 0 ? playerInSlot(world, d.claimSlot) : undefined;
  if (holder) {
    d.claimTicks++;
  } else {
    d.claimSlot = -1;
    d.claimTicks = 0;
    // the earliest arrival still on it (ties: slot order)
    let best = -1;
    for (let s = 0; s < d.onSince.length; s++) {
      const t = d.onSince[s] as number;
      if (t >= 0 && (best < 0 || t < (d.onSince[best] as number))) best = s;
    }
    if (best >= 0) {
      d.claimSlot = best;
      d.claimTicks = 1;
      holder = playerInSlot(world, best);
    }
  }
  if (!holder || d.claimTicks < ticksFor(cfg.takeS)) return false;
  const weapon = weaponIds(world.balance)[d.weapon] as string;
  if (giveCrateWeapon(world, holder.id, weapon, d.level) < 0) return false;
  d.takenBy = holder.id;
  return true;
}

/** A fresh crate: its weapon (D7, one of `supplyDrop.weapons` drawn from `rng`) and nobody on it. False: no such weapon. */
export function openCrate(world: World, d: SupplyDropState, rng: Rng): boolean {
  const cfg = world.balance.events.supplyDrop;
  d.weapon = weaponIds(world.balance).indexOf(cfg.weapons[rng.int(0, cfg.weapons.length - 1)] as string);
  d.level = cfg.level;
  d.claimSlot = -1;
  d.claimTicks = 0;
  d.takenBy = null;
  d.onSince.fill(-1);
  return d.weapon >= 0;
}

export const supplyDropModule: EventModule = {
  kind: "supply_drop",
  fits(world, wave) {
    const stage = world.run.phase === "wave" && world.waves.number === wave ? world.decay.stage : stageForWave(world.balance, wave, world.debug.decayStageByWave);
    return countSpots(world, stage) > 0;
  },
  start(world) {
    if (!teamCentre(world)) return false;
    const spot = pickCrateSpot(world);
    if (!spot) return false;
    const ok = openCrate(world, world.special.supplyDrop, world.streams.events);
    const a = world.special.active;
    a.x = spot.x;
    a.y = spot.y;
    a.phase = EVENT_PHASE.FLARE;
    return ok;
  },
  update(world) {
    const a = world.special.active;
    const d = world.special.supplyDrop;
    if (a.phase === EVENT_PHASE.FLARE) {
      trackCrate(world, d, a.x, a.y); // review M1: who was on the spot first, before it lands
      if (world.tick - a.phaseTick < ticksFor(world.balance.events.supplyDrop.flareS)) return null;
      setEventPhase(world, EVENT_PHASE.LANDED, null);
    }
    if (a.phase === EVENT_PHASE.LANDED) {
      if (!claimCrate(world, d, a.x, a.y)) return null;
      world.special.log.cratesTaken++;
      setEventPhase(world, EVENT_PHASE.TAKEN, d.takenBy);
    }
    return "done";
  },
  end(world) {
    const d = world.special.supplyDrop;
    d.weapon = -1;
    d.claimSlot = -1;
    d.claimTicks = 0;
  },
  holdsWave() {
    return false; // G8: the wave's end takes it away
  },
};
