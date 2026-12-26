import { describe, expect, it } from "vitest";
import { loadBalance } from "../config/balance";
import { TICK_DT_S } from "../config/constants";
import { createWorld, step, type World } from "../core/world";
import { applyDecayStage } from "../decay/applyDecayStage";
import { masksForStage } from "../decay/masks.testkit";
import { DOWNTOWN_MAP } from "../map/downtown";
import { addPlayer } from "../player/player";
import { spawnZombie, zombieTypeOf } from "./zombiePool";
import { wideWedgeStats } from "./zombieAi";
import { ZOMBIE_STATE, type ZombieTypeId } from "./zombieTypes";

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

/** Runs until each body was at the player once (a Spitter: near enough to spit), who is held where they stand; the ones that never were. */
function neverThere(world: World, ids: readonly number[], seconds: number): string[] {
  const p = [...world.players.values()][0] as { x: number; y: number };
  const { x, y } = p;
  const z = world.zombies;
  const left = new Map(ids.map((id) => [id, zombieTypeOf(z, id)]));
  for (let t = 0; t < seconds / TICK_DT_S && left.size > 0; t++) {
    step(world, TICK_DT_S);
    p.x = x;
    p.y = y;
    for (const [id, type] of left) if (Math.hypot((z.x[id] as number) - x, (z.y[id] as number) - y) < (type === "spitter" ? 8 : 2.5)) left.delete(id);
  }
  return [...left].map(([id, type]) => `${type} at ${(z.x[id] as number).toFixed(1)}, ${(z.y[id] as number).toFixed(1)}`);
}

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
        const backs0 = wideWedgeStats.backs;
        expect(neverThere(world, ids, 90)).toEqual([]);
        if (wide !== "brute") expect(wideWedgeStats.backs, "the rule did it (a Brute alone among them gets out without)").toBeGreaterThan(backs0);
      });
    }
    it(`${wide}: the crowd between the police line and the car, stage 2`, () => {
      const { world, ids } = drop(2, 719, [30, 6], as(POLICE, wide));
      const backs0 = wideWedgeStats.backs;
      expect(neverThere(world, ids, 90)).toEqual([]);
      if (wide !== "brute") expect(wideWedgeStats.backs, "the rule did it").toBeGreaterThan(backs0);
    });
    it(`${wide}: alone at the sandbags' corner, the player on the other side`, () => {
      const { world, ids } = drop(3, maskWith(3, "curb_car_south") as number, [24, 28.5], [[wide, 25.6, 23.55]]);
      const wedged0 = wideWedgeStats.wedged;
      expect(reaches(world, ids[0] as number, 30)).toBe(true);
      if (wide === "riot") expect(wideWedgeStats.wedged, "the rule did it").toBeGreaterThan(wedged0);
    });
  }
  it("a lone Riot in a 1 m lane between parked cars, once the player steps aside", () => {
    const { world, ids } = drop(1, 0, [14, 31], [["riot", 14, 24]]);
    const id = ids[0] as number;
    const wedged0 = wideWedgeStats.wedged;
    for (let t = 0; t < 40 / TICK_DT_S && (world.zombies.y[id] as number) < 28.5; t++) step(world, TICK_DT_S);
    expect(world.zombies.y[id] as number).toBeGreaterThanOrEqual(28.5);
    const p = [...world.players.values()][0] as { x: number; y: number };
    p.x = 24;
    p.y = 28.5;
    expect(reaches(world, id, 30)).toBe(true);
    expect(wideWedgeStats.wedged, "the rule did it").toBeGreaterThan(wedged0);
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

  it("H1: a Bloater at the mouth of the 1 m lane a player stands in doesn't keep the crowd out", () => {
    for (const [x, y] of [[14, 28], [14.8, 27.75], [14.8, 28.25]] as const) {
      const walkers = Array.from({ length: 12 }, (_, k) => ["walker", 12.5 + (k % 4), 19 + Math.floor(k / 4) * 0.8] as const);
      const { world, ids } = drop(1, 0, [14, y], [["bloater", x, 21.5], ...walkers]);
      const p = [...world.players.values()][0] as { x: number; y: number };
      const backs0 = wideWedgeStats.backs;
      let touched = false;
      for (let t = 0; t < 60 / TICK_DT_S && !touched; t++) {
        step(world, TICK_DT_S);
        p.x = 14;
        p.y = y;
        touched = near(world, ids.slice(1), 14, y, 0.85) > 0;
      }
      expect(touched, `bloater ${x}, player ${y}`).toBe(true);
      expect(wideWedgeStats.backs - backs0).toBeLessThanOrEqual(balance.zombies.pathing.wideBackTries);
    }
  });

  it("H2: a Brute and a Riot in the sandbags' corner get out, and the crowd with them", () => {
    const { world, ids } = drop(3, maskWith(3, "curb_car_south") as number, [30.84, 12.46], [...as(SANDBAGS, "brute"), ["riot", 25.7, 25.1]]);
    const backs0 = wideWedgeStats.backs;
    expect(neverThere(world, ids, 90)).toEqual([]);
    expect(wideWedgeStats.backs, "the rule did it").toBeGreaterThan(backs0);
  });

  /** The sandbags' crowd, up to the tick its wide body backs out. */
  function backing(wide: ZombieTypeId): { world: World; ids: number[] } {
    const c = drop(3, maskWith(3, "curb_car_south") as number, [30.84, 12.46], as(SANDBAGS, wide));
    for (let t = 0; t < 20 / TICK_DT_S && c.world.pathing.progress.backTicks[c.ids[0] as number] === 0; t++) step(c.world, TICK_DT_S);
    expect(c.world.pathing.progress.backTicks[c.ids[0] as number], "liveness: it backs out").toBeGreaterThan(0);
    return c;
  }
  it.each([["bloater", ZOMBIE_STATE.SWELL], ["riot", ZOMBIE_STATE.WINDUP]] as const)("M2: a %s that stops to attack while it backs out stops backing out", (wide, state) => {
    const { world, ids } = backing(wide);
    const id = ids[0] as number;
    world.zombies.state[id] = state;
    world.zombies.attackCooldownTicks[id] = world.zombies.swellTicks[id] = 20;
    step(world, TICK_DT_S);
    expect(world.pathing.progress.backTicks[id]).toBe(0);
  });

  it("M1: who is in contact with a player, behind a wall or wide itself doesn't step away from it; who is free does", () => {
    // the same tick twice, with and without the back-out: only who steps away walks another way
    const ways = [true, false].map((backs) => {
      const { world, ids } = backing("bloater");
      const z = world.zombies;
      const b = ids[0] as number;
      const bx = z.x[b] as number;
      const by = z.y[b] as number;
      const p2 = addPlayer(world, "p1", bx - 1.7, by + 1.9);
      p2.hp = p2.maxHp = 1e9;
      const bodies = [
        spawnZombie(world, "walker", bx - 1.6, by + 0.4), // free
        spawnZombie(world, "walker", p2.x + p2.radiusM + 0.35, p2.y), // at the player, between the two
        spawnZombie(world, "walker", bx - 0.6, 22.1), // behind the sandbags
        spawnZombie(world, "riot", bx - 1, by + 1.5), // another wide one
      ];
      if (!backs) world.pathing.progress.backTicks[b] = 0;
      step(world, TICK_DT_S);
      return bodies.map((id) => `${(z.vx[id] as number).toFixed(4)},${(z.vy[id] as number).toFixed(4)}`);
    }) as [string[], string[]];
    expect(ways[0].map((v, i) => v !== ways[1][i])).toEqual([true, false, false, false]);
  });
});
