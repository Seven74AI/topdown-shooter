import type { World } from "../core/world";
import { zombieTypeIndex } from "../zombies/zombieTypes";

const SLEEPER_INDEX = zombieTypeIndex("sleeper");

/**
 * How many of the wave's Sleepers were laid down at its start (`waveDirector.ts › layDownSleepers`). They haven't come from
 * anywhere, so nothing that waits for a share of the wave to come counts them (designer 2026-12-25, choice 4 B: "Don't count
 * Sleepers there"). A dev wave mix lays none down.
 */
export function laidDown(world: Readonly<World>): number {
  return world.debug.waveMix?.length ? 0 : (world.waves.typeSpawned[SLEEPER_INDEX] as number);
}

/** `at` of the wave's zombies have come (spawns, never alive zombies), or all that come at all. */
export function haveCome(world: Readonly<World>, at: number): boolean {
  const w = world.waves;
  const laid = laidDown(world);
  return w.size - w.queued - laid >= Math.min(at, w.size - laid);
}
