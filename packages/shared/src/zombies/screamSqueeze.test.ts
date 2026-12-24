import { describe, expect, it } from "vitest";
import { addBuildingAt } from "../buildings/buildings";
import { circleHitsBuilding } from "../buildings/collision";
import { segmentBoxEntryT } from "../combat/cover";
import { loadBalance } from "../config/balance";
import { TICK_DT_S } from "../config/constants";
import { createRng } from "../core/rng";
import { createWorld, step } from "../core/world";
import { addPlayer } from "../player/player";
import { spawnZombie } from "./zombiePool";
import type { ZombieTypeId } from "./zombieTypes";

/**
 * Story 14.3: the crowd round a player in a nook of three barricades, as `knockback.fuzz.test.ts` layout 16 had it at tick
 * 1,872: type, x, y, ticks left of the scream's speed. Zombies at scream speed press so hard that the player's body shoved
 * the Runner at (22.85, 13.79) 1.1 m sideways in one tick, past the end of the barricade and through its corner.
 */
const CROWD: readonly (readonly [type: ZombieTypeId, x: number, y: number, boostTicks: number])[] = [
  ["runner", 22.848516, 13.467816, 0],
  ["walker", 22.802021, 12.392759, 1],
  ["crawler", 24.85, 14.74712, 1],
  ["walker", 23.51582, 14.602052, 1],
  ["runner", 21.791561, 14.746202, 0],
  ["walker", 20.334274, 15.054677, 1],
  ["walker", 22.138163, 15.65, 1],
  ["crawler", 23.542196, 14.211046, 1],
  ["runner", 23.213917, 15.65, 0],
  ["walker", 23.17024, 14.9106, 1],
  ["walker", 21.466673, 15.15, 1],
  ["runner", 23.222054, 14.297172, 0],
  ["walker", 21.985178, 15.154322, 1],
  ["crawler", 22.633327, 15.489706, 1],
  ["runner", 20.970137, 14.35, 0],
  ["walker", 22.715389, 15.65, 1],
  ["crawler", 20.485064, 14.378762, 1],
  ["walker", 23.65, 15.65, 1],
  ["runner", 22.85, 13.786053, 0],
  ["walker", 23.298183, 12.018437, 1],
  ["walker", 23.65, 14.996374, 1],
  ["runner", 20.907198, 14.997115, 0],
  ["walker", 22.030508, 12.429176, 1],
  ["walker", 21.469835, 14.580653, 1],
  ["runner", 22.635698, 15.237622, 0],
  ["walker", 24.786161, 13.988308, 1],
  ["walker", 24.180199, 14.15, 1],
  ["runner", 21.880445, 13.15, 0],
  ["walker", 24.585512, 13.371841, 1],
  ["crawler", 23.65, 15.396179, 1],
  ["runner", 23.924555, 13.056594, 0],
  ["walker", 21.345831, 12.835155, 1],
  ["walker", 24.010668, 13.753689, 1],
  ["runner", 22.491091, 11.811446, 0],
  ["crawler", 20.65, 15.709912, 1],
  ["walker", 21.467789, 14.35, 1],
  ["walker", 24.516634, 12.667725, 1],
  ["runner", 23.881498, 12.373442, 0],
  ["walker", 23.260719, 12.853459, 1],
  ["crawler", 22.004547, 14.35, 1],
  ["walker", 21.85, 15.681277, 1],
  ["runner", 20.15, 13.732831, 0],
  ["walker", 22.492685, 12.971633, 1],
  ["runner", 23.368441, 13.545121, 0],
];
const BARRICADES = [[44, 32, 0], [48, 29, 1], [41, 27, 0]] as const;
const balance = loadBalance();

/** One tick from the crowd, each body up to `jitterM` off its spot: how many centres went through a barricade, how many bodies moved. */
function squeeze(seed: number, jitterM: number): { through: number; moved: number } {
  const w = createWorld({ balance, seed, systems: { waves: () => {} } });
  w.debug.godMode = true;
  addPlayer(w, "p0", 22.5, 14.5);
  for (const [gx, gy, rot] of BARRICADES) addBuildingAt(w, { id: w.buildings.nextId, type: "wood_barricade", ownerId: "p0", gx, gy, rot, hp: 1e6 });
  const rng = createRng(seed * 31);
  const z = w.zombies;
  for (const [type, x0, y0, ticks] of CROWD) {
    const x = x0 + rng.range(-jitterM, jitterM);
    const y = y0 + rng.range(-jitterM, jitterM);
    const inWall = circleHitsBuilding(w, x, y, 0.35);
    const id = spawnZombie(w, type, inWall ? x0 : x, inWall ? y0 : y);
    z.boostTicks[id] = ticks;
  }
  const from = Array.from({ length: z.aliveCount }, (_, i) => z.aliveIds[i] as number).map((id) => ({ id, x: z.x[id] as number, y: z.y[id] as number }));
  step(w, TICK_DT_S);
  let through = 0;
  let moved = 0;
  for (const f of from) {
    const dx = (z.x[f.id] as number) - f.x;
    const dy = (z.y[f.id] as number) - f.y;
    if (dx !== 0 || dy !== 0) moved++;
    for (const b of w.buildings.list) if (segmentBoxEntryT(f.x, f.y, dx, dy, b.minX, b.minY, b.maxX, b.maxY) >= 0) through++;
  }
  return { through, moved };
}

describe("Story 14.3: a crowd at scream speed never squeezes a zombie through a wall", () => {
  it.each([[0, 1], [0.02, 300], [0.08, 300]])("bodies up to %d m off their spots, %i crowds", (jitterM, crowds) => {
    let through = 0;
    for (let seed = 1; seed <= crowds; seed++) {
      const r = squeeze(seed, jitterM);
      through += r.through;
      expect(r.moved).toBeGreaterThan(CROWD.length / 2); // the crowd really pressed
    }
    expect(through).toBe(0);
  });
});
