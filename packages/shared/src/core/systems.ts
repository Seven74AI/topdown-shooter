import type { World } from "./world";
import { predictPlayers, updatePlayers } from "../player/movement";
import { updateZombies } from "../zombies/zombieAi";
import { updateCombat } from "../combat/firing";
import { updateRun } from "../run/runStateMachine";
import { updateEconomy } from "../economy/economy";
import { updateBuildings } from "../buildings/buildingSystem";
import { updateFires } from "../decay/fire";
import { updateAcid, updateSpits } from "../zombies/spit";
import { processBlasts, updateGas } from "../zombies/bloater";
import { updateBoss } from "../boss/behemoth";
import { settlePair, sweepPlayers } from "../zombies/chained";
import { pointDogs } from "../zombies/chainedDog";
import { updateSpecialEvents } from "../events/specialEvents";
import { updateLootBag } from "../loot/lootBag";

/**
 * Story 5.8: queued Bloater blasts run first and the gas last (`zombies/bloater.ts`).
 * Story 5.6: the `zombies` slot: the AI (Spitters wind up and release spits in pass 1), then the
 * globs in flight (`updateSpits`), then the acid puddles' damage and lifetime (`updateAcid`).
 * Server and solo only (never predicted: HP is server truth).
 */
export const updateZombieSlot: SystemFn = (world, dtS) => {
  processBlasts(world); // Story 5.8: queued Bloater blasts first (this tick's deaths, last tick's chain links)
  updateZombies(world, dtS);
  updateSpits(world);
  updateAcid(world);
  updateGas(world); // Story 5.8: the gas slow and the clouds' lifetime
};

/** Story 15.8: then the Chained's line, once nobody moves its two ends any more, sweeps the players. */
export const updateBossSlot: SystemFn = (world, dtS) => {
  updateBoss(world, dtS);
  settlePair(world);
  sweepPlayers(world);
  pointDogs(world);
};

/** Fixed system order per tick (architecture › Communication Patterns). Never reorder. */
export const SYSTEM_ORDER = [
  "input",
  "player",
  "buildings",
  "combat",
  "zombies",
  "boss",
  "waves",
  "specialEvents",
  "economy",
  "decayTimers",
  "loot", // Story 7.12: last, so every kill of the tick (fire pulses too) is counted before delivery
] as const;

export type SystemName = (typeof SYSTEM_ORDER)[number];
export type SystemFn = (world: World, dtS: number) => void;
export type Systems = Record<SystemName, SystemFn>;

const noop: SystemFn = () => {};

/**
 * Copies the latest input of every player into `world.inputs` for this tick.
 * A player who sent nothing new keeps their last input (dropped packets), but edge-triggered
 * flags (`swap`, `consumable`) only count on the first tick a given `seq` is applied,
 * so a repeated sample never swaps twice.
 */
export const applyInputs: SystemFn = (world) => {
  world.inputs.clear();
  for (const [id, input] of world.pendingInputs) {
    const repeated = world.lastAppliedSeq.get(id) === input.seq;
    world.lastAppliedSeq.set(id, input.seq);
    if (repeated && (input.swap || input.consumable)) {
      world.inputs.set(id, { ...input, swap: false, consumable: false });
    } else {
      world.inputs.set(id, input);
    }
  }
};

/**
 * Default systems. Later stories replace a no-op with their real system
 * (e.g. Story 1.3 sets `player: updatePlayers`).
 */
export const DEFAULT_SYSTEMS: Systems = {
  input: applyInputs,
  player: updatePlayers,
  // Story 3.4: placement happens between ticks (`placeBuilding`) and collision inside the player and
  // zombie systems. Story 3.5: the flow field advances here (zombies attack buildings in their own
  // system, after the push-out); Story 3.6 adds turrets.
  buildings: updateBuildings,
  combat: updateCombat,
  zombies: updateZombieSlot, // Story 5.6: + spits and acid puddles
  boss: updateBossSlot, // Story 6.5: the Behemoth (server and solo; never predicted)
  waves: updateRun, // Story 3.1: the run state machine (build countdown, then the wave director)
  specialEvents: updateSpecialEvents, // Story 6.8: the special events (server and solo; never predicted)
  economy: updateEconomy,
  decayTimers: updateFires, // Story 4.8: the car fires' damage pulse
  loot: updateLootBag, // Story 7.12: the surprise bag (server and solo; the client draws the room's record)
};

/**
 * Every system a no-op (Story 2.4): the networked client's mirror world is written from server
 * state and never simulated. Story 2.6 builds its prediction systems on top of it.
 */
export const NO_SYSTEMS: Systems = {
  input: noop,
  player: noop,
  buildings: noop,
  combat: noop,
  zombies: noop,
  boss: noop,
  waves: noop,
  specialEvents: noop,
  economy: noop,
  decayTimers: noop,
  loot: noop,
};

/**
 * Client prediction (Story 2.6, ADR-01): only input and movement run, the very functions the
 * server runs, so a predicted player ends exactly where the server puts it. Combat, zombies and
 * waves are never predicted, nor the downed/revive rules (the predictor takes status from the
 * server; Story 2.8 review).
 */
export const PREDICTION_SYSTEMS: Systems = { ...NO_SYSTEMS, input: applyInputs, player: predictPlayers };
