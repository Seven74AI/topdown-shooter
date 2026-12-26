import { describe, expect, it } from "vitest";
import { loadBalance } from "../config/balance";
import { TICK_DT_S } from "../config/constants";
import { createWorld, step, type World } from "../core/world";
import { applyDecayStage } from "../decay/applyDecayStage";
import { masksForStage } from "../decay/masks.testkit";
import { DOWNTOWN_MAP } from "../map/downtown";
import { addPlayer } from "../player/player";
import { spawnZombie } from "./zombiePool";
import type { ZombieTypeId } from "./zombieTypes";

/**
 * A wide body (Brute, Bloater, Riot) in a gap it doesn't fit through, on Downtown as it is (found in Story 15.8: a wave that never
 * ended). Alone it pressed against a wall towards a cell it couldn't reach; in a crowd the others, whose way leads through the
 * hole, pushed it back in for ever. Before the fix 10 of the 16 gap cases failed (all but the Brute's and the lone Bloater's).
 */
const balance = loadBalance();
type Drop = readonly (readonly [ZombieTypeId, number, number])[];
const WIDE = ["bloater", "riot", "brute"] as const;

function drop(stage: number, mask: number, player: readonly [number, number], bodies: Drop): { world: World; ids: number[] } {
  const world = createWorld({ balance, seed: 1, map: DOWNTOWN_MAP, systems: { waves: () => {} } });
  world.decay.variants = mask;
  applyDecayStage(world, stage, mask);
  world.run.phase = "wave";
  const p = addPlayer(world, "p0", player[0], player[1]);
  p.hp = p.maxHp = 1e9;
  return { world, ids: bodies.map(([t, x, y]) => spawnZombie(world, t, x, y)) };
}
const maskWith = (stage: number, name: string): number | undefined => masksForStage(DOWNTOWN_MAP, stage).find((m) => drop(stage, m, [24, 16], []).world.obstacles.solids.some((s) => s.name === name));
function run(world: World, seconds: number): void {
  for (let t = 0; t < seconds / TICK_DT_S; t++) step(world, TICK_DT_S);
}
/** Runs until body `id` stands at the player (a Brute knocks them away after that); false: never. */
function reaches(world: World, id: number, seconds: number): boolean {
  const p = [...world.players.values()][0] as { x: number; y: number };
  for (let t = 0; t < seconds / TICK_DT_S; t++) {
    step(world, TICK_DT_S);
    if (Math.hypot((world.zombies.x[id] as number) - p.x, (world.zombies.y[id] as number) - p.y) < 1.2) return true;
  }
  return false;
}
const near = (world: World, ids: readonly number[], x: number, y: number, m: number): number => ids.filter((id) => Math.hypot((world.zombies.x[id] as number) - x, (world.zombies.y[id] as number) - y) < m).length;

const SANDBAGS: Drop = [
  ["bloater", 25.5, 24], ["spitter", 25.638, 25.563], ["walker", 24.844, 25.975], ["walker", 24.118, 25.483], ["walker", 23.934, 23.85],
  ["walker", 24.917, 24.469], ["walker", 25.65, 24.758], ["spitter", 24.754, 23.85], ["crawler", 24.116, 24.654], ["walker", 24.899, 25.169],
];
const POLICE: Drop = [["bloater", 15.14, 21.34], ["walker", 15.15, 20.49], ["walker", 14.42, 20.83], ["crawler", 14.35, 21.65]];
const as = (d: Drop, wide: ZombieTypeId): Drop => d.map(([t, x, y]) => [t === "bloater" ? wide : t, x, y]);

describe("a wide body in a gap it doesn't fit through gets out, and the crowd with it", () => {
  for (const wide of WIDE) {
    for (const stage of [3, 4, 5]) {
      it(`${wide}, stage ${stage}: the crowd between the sandbags and the car at the south curb`, () => {
        const mask = maskWith(stage, "curb_car_south");
        expect(mask).toBeDefined();
        const { world, ids } = drop(stage, mask as number, [30.84, 12.46], as(SANDBAGS, wide));
        expect(near(world, ids, 25, 25, 3)).toBe(10);
        run(world, 40);
        expect(near(world, ids, 25, 25, 3)).toBe(0);
      });
    }
    it(`${wide}: the crowd between the police line and the car, stage 2`, () => {
      const { world, ids } = drop(2, 719, [30, 6], as(POLICE, wide));
      run(world, 40);
      expect(near(world, ids, 15, 21, 2.5)).toBe(0);
    });
    it(`${wide}: alone at the sandbags' corner, the player on the other side`, () => {
      const { world, ids } = drop(3, maskWith(3, "curb_car_south") as number, [24, 28.5], [[wide, 25.6, 23.55]]);
      expect(reaches(world, ids[0] as number, 30)).toBe(true);
    });
  }
  it("a lone Riot in a 1 m lane between parked cars, once the player steps aside", () => {
    const { world, ids } = drop(1, 0, [14, 31], [["riot", 14, 24]]);
    const id = ids[0] as number;
    for (let t = 0; t < 40 / TICK_DT_S && (world.zombies.y[id] as number) < 28.5; t++) step(world, TICK_DT_S);
    expect(world.zombies.y[id] as number).toBeGreaterThanOrEqual(28.5);
    const p = [...world.players.values()][0] as { x: number; y: number };
    p.x = 24;
    p.y = 28.5;
    expect(reaches(world, id, 30)).toBe(true);
  });

  it("caught in a bear trap while it backs out: it stops backing out, so nobody keeps away from it for the whole hold", () => {
    const { world, ids } = drop(3, maskWith(3, "curb_car_south") as number, [30.84, 12.46], SANDBAGS);
    const id = ids[0] as number;
    const backs = world.pathing.progress.backTicks;
    for (let t = 0; t < 20 / TICK_DT_S && backs[id] === 0; t++) step(world, TICK_DT_S);
    expect(backs[id], "liveness: it backs out").toBeGreaterThan(0);
    world.zombies.holdTicks[id] = 100;
    step(world, TICK_DT_S);
    expect(world.zombies.holdTicks[id]).toBeGreaterThan(0);
    expect(backs[id]).toBe(0);
  });
});
