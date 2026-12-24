import type { SimEvent } from "../core/simEvents";
import type { Systems } from "../core/systems";
import { createWorld, type World } from "../core/world";
import { balance, tickN } from "../events/testEvents";
import type { DistrictMap } from "../map/districtMap";
import { DOWNTOWN_MAP } from "../map/downtown";
import { addPlayer } from "../player/player";
import { startBuild, startWave } from "../run/runStateMachine";
import type { ObjectiveKind } from "./objectiveState";

/** Story 14.5 test helpers: a real run at the start of wave `wave`, whose objective is the given one; no zombies come, waves end by hand. */
export function objectiveWorld(kind: ObjectiveKind, opts: { look?: number; wave?: number; seed?: number; players?: readonly [number, number][]; map?: DistrictMap; systems?: Partial<Systems>; prepare?: (w: World) => void } = {}): { world: World; events: SimEvent[] } {
  const world = createWorld({ balance, seed: opts.seed ?? 11, map: opts.map ?? DOWNTOWN_MAP, systems: { waves: () => {}, ...opts.systems } });
  (opts.players ?? [[44, 10]]).forEach(([x, y], i) => addPlayer(world, `p${i}`, x, y));
  const events: SimEvent[] = [];
  world.events.subscribe((e) => events.push(e));
  world.debug.objective = { kind, look: opts.look ?? 0, wave: opts.wave ?? 4 };
  world.debug.events = [];
  world.debug.cast = []; // Story 15.2: Sleepers would lie in the streets from the wave's start, spawns or not
  startBuild(world);
  tickN(world, 1);
  world.special.count = 0;
  world.twists.byWave.fill(0);
  opts.prepare?.(world);
  world.waves.number = (opts.wave ?? 4) - 1;
  world.waves.paused = true;
  startWave(world);
  tickN(world, 1);
  return { world, events };
}

export const ticks = (s: number): number => Math.round(s * 20);

/** Puts p0 (or `id`) in the ring, clear of the prop. */
export function intoRing(world: World, id = "p0"): void {
  const p = world.players.get(id);
  if (!p) throw new Error(id);
  p.x = world.objective.x;
  p.y = world.objective.y + 3;
}
export function away(world: World, id = "p0"): void {
  const p = world.players.get(id);
  if (!p) throw new Error(id);
  p.x = 44;
  p.y = 10;
}
/** From its first tick to finished: p0 in the ring all the time. */
export function finish(world: World): void {
  tickN(world, ticks(balance.objectives.appearS));
  intoRing(world);
  tickN(world, ticks(30));
}
