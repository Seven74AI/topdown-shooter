import { describe, expect, it } from "vitest";
import { castMask, createFogRadii, createWorld, ensureBodies, fogRadiiOf, loadBalance, type RunStateView } from "@topdown/shared";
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

describe("Story 15.3: the mirror's Looter", () => {
  it("copies the seconds left and the bag, and forgets them; an older server has neither", () => {
    const w = createWorld({ balance: loadBalance(), seed: 1 });
    const cast = { coming: 0, types: 0, bodies: 0 };
    mirrorSpecialEvent(w, view({ cast: { ...cast, looterLeft: 7, looterBag: 45 } }));
    expect(w.looter).toEqual({ left: 7, bag: 45 });
    mirrorSpecialEvent(w, view({ cast: { ...cast, looterLeft: 0, looterBag: 0 } }));
    expect(w.looter).toEqual({ left: 0, bag: 0 });
    mirrorSpecialEvent(w, view({ cast: { ...cast, looterLeft: 7, looterBag: 45 } }));
    mirrorSpecialEvent(w, view({}));
    expect(w.looter).toEqual({ left: 0, bag: 0 });
  });
});

describe("Story 15.2: the mirror's bodies and cast", () => {
  it("the places come from the run's seed, not the mirror's own; the mask is the server's; nothing before the run", () => {
    const server = createWorld({ balance: loadBalance(), seed: 77 });
    ensureBodies(server);
    const w = createWorld({ balance: loadBalance(), seed: 0 });
    mirrorSpecialEvent(w, view({ phase: "lobby", runSeed: 77, cast: { coming: 0, types: 0, bodies: 0 } }));
    expect(w.bodies.placed).toBe(false);
    mirrorSpecialEvent(w, view({ phase: "wave", runSeed: 77, cast: { coming: 0, types: 0b110000000, bodies: 0b101 } }));
    expect([w.bodies.count, w.bodies.mask, castMask(w)]).toEqual([server.bodies.count, 0b101, 0b110000000]);
    for (const k of ["x", "y", "rot", "look"] as const) expect(Array.from(w.bodies[k])).toEqual(Array.from(server.bodies[k]));
  });
  it("review low 5: 0 is a run's seed like any other", () => {
    const server = createWorld({ balance: loadBalance(), seed: 0 });
    ensureBodies(server);
    const w = createWorld({ balance: loadBalance(), seed: 5 });
    mirrorSpecialEvent(w, view({ phase: "build", runSeed: 0, cast: { coming: 0, types: 0, bodies: server.bodies.mask } }));
    expect([w.bodies.mask, Array.from(w.bodies.x)]).toEqual([server.bodies.mask, Array.from(server.bodies.x)]);
  });
});
