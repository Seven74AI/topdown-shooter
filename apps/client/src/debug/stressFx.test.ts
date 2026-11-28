import { describe, expect, it } from "vitest";
import { DOWNTOWN_MAP, TICK_DT_S, activeSlot, addPlayer, createWorld, loadBalance, step, type SimEvent } from "@topdown/shared";
import { STRESS_FX_BOTS, StressFxBots, setupStressWorld, toughenStressZombies, viewAround } from "./stressScenario";
import { parseUrlOptions } from "./urlOptions";

/** Story 9.6 (AC 6): `?stressfx=1`, the effects benchmark: two bots hold the Flamethrower and the Grenade Launcher on the crowd. */
const balance = loadBalance();

describe("Story 9.6: ?stressfx=1", () => {
  it("parses only with ?stress (release-safe like it)", () => {
    expect(parseUrlOptions("?stress=150&stressstage=3&stressfx=1", false)).toMatchObject({ stress: 150, stressStage: 3, stressFx: true });
    expect(parseUrlOptions("?stressfx=1", false).stressFx).toBe(false);
    expect(parseUrlOptions("?stress=150&stressfx=0", false).stressFx).toBe(false);
    expect(parseUrlOptions("?stress=150", false).stressFx).toBe(false);
  });

  it("the bots fire their flames and grenades at the crowd through the run, and the crowd stays whole", () => {
    const world = createWorld({ balance, seed: 9, map: DOWNTOWN_MAP });
    const cx = world.map.widthM / 2;
    const cy = world.map.heightM / 2;
    addPlayer(world, "p0", cx, cy, {});
    const bots = new StressFxBots(world, cx, cy);
    expect(bots.ids).toEqual(STRESS_FX_BOTS.map(([id]) => id));
    for (const [id, weapon] of STRESS_FX_BOTS) expect(activeSlot((world.players.get(id) as NonNullable<ReturnType<typeof world.players.get>>).loadout).weapon).toBe(weapon);
    const view = viewAround(world.map, cx, cy, 844 / 36, 390 / 36, { x: 0, y: 0, w: 0, h: 0 });
    expect(setupStressWorld(world, 150, view, cx, cy)).toBe(150);
    toughenStressZombies(world);
    const kinds = new Map<string, number>();
    const by = new Map<string, number>();
    world.events.subscribe((e: SimEvent) => {
      kinds.set(e.type, (kinds.get(e.type) ?? 0) + 1);
      const owner = (e as { playerId?: string; ownerId?: string }).playerId ?? (e as { ownerId?: string }).ownerId;
      if (owner) by.set(owner, (by.get(owner) ?? 0) + 1);
    });
    for (let t = 0; t < 20 * 20; t++) {
      expect(bots.drive(world)).toBe(2);
      step(world, TICK_DT_S);
    }
    // something really happened (AGENTS.md §3): both bots' weapons fired, and nothing died
    // (20 s: the flame stream starts again after each refuel, the grenades keep landing)
    const seen = JSON.stringify([...kinds]);
    expect(kinds.get("weapon.flame_started") ?? 0, seen).toBeGreaterThanOrEqual(2);
    expect(kinds.get("explosion.happened") ?? 0, seen).toBeGreaterThanOrEqual(10);
    expect(by.get("stress_fx_flame") ?? 0, seen).toBeGreaterThan(0);
    expect(by.get("stress_fx_launcher") ?? 0, seen).toBeGreaterThan(0);
    expect(world.zombies.aliveCount).toBe(150);
  });
});
