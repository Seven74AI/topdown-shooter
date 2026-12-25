/** Story 15.5: the cold air an online phone knows is the one its mirror World has: from the horde's records, each frame anew. */
import { ZOMBIE_STATE, ZOMBIE_TYPES, createWorld, inColdAir, loadBalance, packTypeState, wireState, zombieNetId, type ZombieTypeId } from "@topdown/shared";
import { describe, expect, it } from "vitest";
import { HordeSample } from "./hordeBuffer";
import { mirrorZombies } from "./mirrorZombies";

describe("Story 15.5: the mirror's cold air", () => {
  it("round each Firefighter of this frame's records, never a Walker, and gone with them", () => {
    const world = createWorld({ balance: loadBalance(), seed: 1, systems: {} });
    const frame = (...zs: [ZombieTypeId, number][]): void => {
      const s = new HordeSample();
      for (const [type, x] of zs) {
        s.netId[s.count] = zombieNetId(s.count + 3, 1);
        s.x[s.count] = x;
        s.y[s.count] = 16;
        s.typeState[s.count++] = packTypeState(ZOMBIE_TYPES.indexOf(type), wireState(ZOMBIE_STATE.CHASE, false));
      }
      mirrorZombies(s, world);
    };
    const cold = (): boolean[] => [10, 20, 30].map((x) => inColdAir(world, x, 16));
    frame(["walker", 10], ["firefighter", 20], ["firefighter", 30]);
    expect([cold(), world.zombies.coldCount]).toEqual([[false, true, true], 2]);
    for (let i = 0; i < 5; i++) frame(["firefighter", 10], ["walker", 20]);
    expect([cold(), world.zombies.coldCount]).toEqual([[true, false, false], 1]);
    frame();
    expect([cold(), world.zombies.coldCount]).toEqual([[false, false, false], 0]);
  });
});
