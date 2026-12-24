import { createRng } from "../core/rng";
import { streamSeed } from "../core/seedStreams";
import { ticksFor } from "../core/time";
import type { World } from "../core/world";
import { claimCrate, openCrate, trackCrate } from "../events/supplyDrop";
import { DROP_PHASE } from "./objectiveState";

/**
 * Story 14.5 (R1): the Radio's supply drop: a normal one (the flare, the landing, the 1 s claim, a level II weapon of
 * `events.json › supplyDrop`), 2.4 m below the radio, from the first tick of the next wave until that wave ends. It has its
 * own record, so it never takes the place of that wave's special event: a wave with its own supply drop has two crates.
 */
export function updateRadioDrop(world: World): void {
  const d = world.objective.drop;
  if (d.wave === 0) return;
  const n = world.waves.number;
  if (n < d.wave) return;
  if (n > d.wave || world.run.phase !== "wave") {
    endRadioDrop(world); // G8: nobody took it
    return;
  }
  if (d.phase === DROP_PHASE.NONE) {
    if (!openCrate(world, d, createRng(streamSeed(world.seed, "objective_drop")))) {
      d.wave = 0;
      return;
    }
    setPhase(world, DROP_PHASE.FLARE, null);
  }
  if (d.phase === DROP_PHASE.FLARE) {
    trackCrate(world, d, d.x, d.y);
    if (world.tick - d.phaseTick < ticksFor(world.balance.events.supplyDrop.flareS)) return;
    setPhase(world, DROP_PHASE.LANDED, null);
  }
  if (claimCrate(world, d, d.x, d.y)) endRadioDrop(world);
}

function setPhase(world: World, phase: number, playerId: string | null): void {
  const d = world.objective.drop;
  d.phase = phase;
  d.phaseTick = world.tick;
  world.events.emit({ type: "objective.drop", phase, x: d.x, y: d.y, playerId });
}

/** Taken, or its wave is over. */
export function endRadioDrop(world: World): void {
  const d = world.objective.drop;
  d.wave = 0;
  if (d.phase === DROP_PHASE.NONE) return;
  setPhase(world, DROP_PHASE.NONE, d.takenBy);
  d.weapon = -1;
  d.claimSlot = -1;
  d.claimTicks = 0;
}
