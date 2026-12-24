import { describe, expect, it } from "vitest";
import { createFogRadii, createWorld, fogRadiiOf, loadBalance, type RunStateView } from "@topdown/shared";
import { mirrorSpecialEvent } from "./mirrorEvent";

const view = (o: object): RunStateView => ({ eventKind: 255, wave: 4, ...o }) as unknown as RunStateView;

describe("Story 14.1: the mirror's twist", () => {
  it("copies the twist and the marked Brute, so the fog shows online too; an older server has neither", () => {
    const w = createWorld({ balance: loadBalance(), seed: 1 });
    w.run.phase = "wave";
    w.waves.number = 4;
    mirrorSpecialEvent(w, view({ twist: 1, bountyZombie: 65535 }));
    expect([w.twists.current, w.twists.bountyId]).toEqual([1, -1]);
    expect(fogRadiiOf(w, createFogRadii()).radiusM).toBe(w.balance.waves.twists.fog.radiusM);
    mirrorSpecialEvent(w, view({ twist: 4, bountyZombie: 0 }));
    expect([w.twists.current, w.twists.bountyId]).toEqual([4, 0]);
    mirrorSpecialEvent(w, view({}));
    expect([w.twists.current, w.twists.bountyId]).toEqual([0, -1]);
  });
});
