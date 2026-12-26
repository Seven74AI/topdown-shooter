import { beforeEach, describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => [] as unknown[][]);
vi.mock("./placeholderSfx", () => ({ playSfxAt: (...a: unknown[]) => void calls.push(a), playSfx: (...a: unknown[]) => void calls.push(a) }));
import type { SimEvent, World } from "@topdown/shared";
import { PLAN } from "../render/newZombiePlan";
import { setTvSound } from "./ears";
import { epic14EventSound, epic14Frame, shoveGruntSound, shoveHitSound, twistSound } from "./epic14Sounds";

/** Epic 14's one-shot sounds: one cue per event, on the right one. */
const world = {} as World;
const lookOf = (_w: unknown, id: number, generation = 0): number => (id + generation) % 2;
const send = (e: unknown): void => epic14EventSound(e as SimEvent, world, "me", lookOf);
beforeEach(() => { calls.length = 0; });

describe("Epic 14: one cue per event", () => {
  it("the scream, in the voice of the Screamer's look; nothing at its warning (designer: no breath in); not one from long ago", () => {
    send({ type: "screamer.warned", zombieId: 4, x: 1, y: 2 });
    expect(calls).toEqual([]);
    send({ type: "screamer.screamed", zombieId: 4, x: 1, y: 2, boosted: 3 });
    send({ type: "screamer.screamed", zombieId: 5, x: 3, y: 4, boosted: 0, ageS: 0.4 });
    send({ type: "screamer.screamed", zombieId: 5, x: 3, y: 4, boosted: 0, ageS: 3 });
    expect(calls).toEqual([["zombie_screamer_scream", 1, 2, 0, 0, 0, 0], ["zombie_screamer_scream", 3, 4, 0, 0, 0, 1]]);
  });

  it("online the look is the event's own zombie's, whatever the slot holds here now", () => {
    send({ type: "screamer.screamed", zombieId: 4, generation: 1, x: 1, y: 2, boosted: 0 });
    send({ type: "zombie.shot_blocked", zombieId: 4, generation: 1, x: 1, y: 2, weapon: "pistol", sourceId: "me" });
    expect(calls.map((c) => c[6])).toEqual([1, 1]);
  });

  it("a bullet on the shield, a survivor's or a turret's, on that shield's metal", () => {
    send({ type: "zombie.shot_blocked", zombieId: 2, x: 1, y: 1, weapon: "pistol", sourceId: "me" });
    send({ type: "zombie.shot_blocked", zombieId: 3, x: 2, y: 2, weapon: "turret", sourceId: null, buildingId: 9 });
    send({ type: "zombie.shot_blocked", zombieId: 3, x: 2, y: 2, weapon: "pistol", sourceId: "me", ageS: 1.5 });
    expect(calls).toEqual([["zombie_shield_hit", 1, 1, 0, 0, 0, 0], ["zombie_shield_hit", 2, 2, 0, 0, 0, 1]]);
  });

  it("the shove: the grunt as he pulls in, the slam when the shield is fully out", () => {
    shoveGruntSound(5, 6, 1);
    shoveHitSound(5, 6, 1);
    const [grunt, hit] = calls as [unknown[], unknown[]];
    expect(grunt).toEqual(["zombie_riot_shove", 5, 6, 0, PLAN.riot.shove.windupS, 0, 1]);
    expect([hit[0], hit[6]]).toEqual(["zombie_riot_shove_hit", 1]);
    expect(hit[4]).toBeCloseTo(PLAN.riot.shove.hitS - PLAN.riot.shove.windupS, 6);
    expect(hit[4] as number).toBeGreaterThanOrEqual(0);
  });

  it("the bounty once on my screen, though every survivor is paid; no other money", () => {
    for (const playerId of ["me", "p2", "p3"]) send({ type: "money.earned", playerId, amount: 50, reason: "bounty" });
    send({ type: "money.earned", playerId: "me", amount: 5, reason: "kill" });
    send({ type: "money.earned", playerId: "me", amount: 50, reason: "bounty", ageS: 1.5 }); // a woken tab
    expect(calls).toEqual([["event_bounty_paid"]]);
  });

  it("Story 16.6: on a TV, where nobody is me, the bounty is asked for once a frame, whoever is told first", () => {
    setTvSound(true);
    for (const first of ["p2", "p3"]) {
      epic14Frame();
      for (const playerId of [first, "p1", "p4"]) send({ type: "money.earned", playerId, amount: 50, reason: "bounty" });
    }
    epic14Frame();
    send({ type: "money.earned", playerId: "p1", amount: 5, reason: "kill" });
    setTvSound(false);
    expect(calls).toEqual([["event_bounty_paid"], ["event_bounty_paid"]]);
  });

  it("the twist's bell with its banner", () => {
    twistSound();
    expect(calls).toEqual([["event_twist_announced"]]);
  });

  it("Story 14.6's hook: only a turret's shot marked `newTarget`, where it stands (NaN: its building is gone, silent)", () => {
    send({ type: "turret.fired", buildingId: 1, x: 7, y: 8, dirX: 1, dirY: 0 });
    expect(calls).toEqual([]);
    send({ type: "turret.fired", buildingId: 1, x: 7, y: 8, dirX: 1, dirY: 0, newTarget: true });
    send({ type: "turret.fired", buildingId: 1, x: Number.NaN, y: Number.NaN, dirX: 1, dirY: 0, newTarget: true });
    expect(calls).toEqual([["turret_smart_target", 7, 8]]);
  });
});
