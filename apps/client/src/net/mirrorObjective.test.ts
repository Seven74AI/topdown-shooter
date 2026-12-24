import { describe, expect, it } from "vitest";
import { DOWNTOWN_MAP, OBJECTIVE_SOLID, OBJECTIVE_STATE, TICK_DT_S, addPlayer, createWorld, loadBalance, setInput, step, type World } from "@topdown/shared";
import { NEUTRAL_INPUT } from "@topdown/shared";
import { OBJECTIVE_REWARD, ObjectiveCue } from "../scenes/objectiveCue";
import { cratePrompt } from "../render/eventMarkers";
import { fakeState } from "./fakeRoom";
import { mirrorObjective } from "./mirrorObjective";
import { Predictor } from "./prediction";

const balance = loadBalance();
const truck = (over: object = {}) => ({ ...fakeState().objective, kind: 1, look: 1, state: OBJECTIVE_STATE.HELD, stateTick: 500, x: 2200, y: 1400, progress: 120, solid: OBJECTIVE_SOLID.BODY, openTick: 500, ...over });
const world = (): World => {
  const w = createWorld({ balance, seed: 1, map: DOWNTOWN_MAP });
  addPlayer(w, "p0", 22, 17);
  return w;
};

describe("Story 14.5: the side objective on the client", () => {
  it("copies the record, puts its boxes in the way, and takes them out when it has gone (or the server is older)", () => {
    const w = world();
    const before = w.obstacles.solids.length;
    mirrorObjective(w, truck());
    expect(w.objective).toMatchObject({ kind: 1, look: 1, state: OBJECTIVE_STATE.HELD, x: 22, y: 14, progress: 120, openTick: 500 });
    expect(w.obstacles.solids).toHaveLength(before + 1);
    const v = w.obstacles.version;
    mirrorObjective(w, truck({ progress: 121 }));
    expect(w.obstacles.version).toBe(v); // no work while nothing solid changes
    mirrorObjective(w, truck({ solid: 3 }));
    expect(w.obstacles.solids).toHaveLength(before + 2);
    mirrorObjective(w, truck({ state: OBJECTIVE_STATE.NONE, solid: 0 }));
    expect(w.obstacles.solids).toHaveLength(before);
    mirrorObjective(w, truck());
    mirrorObjective(w, undefined);
    expect(w.obstacles.solids).toHaveLength(before);
  });

  it("the Predictor stops at the truck exactly where the server does", () => {
    const server = world();
    mirrorObjective(server, truck());
    const p = new Predictor(balance, DOWNTOWN_MAP, "p0");
    p.syncObjective(truck());
    p.reconcile(0, 22, 17, "alive");
    for (let seq = 1; seq <= 60; seq++) {
      const input = { ...NEUTRAL_INPUT, seq, moveY: -1 };
      p.applyLocal(input);
      setInput(server, "p0", input);
      step(server, TICK_DT_S);
    }
    const s = server.players.get("p0")!;
    expect(s.y).toBeGreaterThan(15.4);
    expect(s.y).toBeLessThan(15.8);
    expect(p.y).toBeCloseTo(s.y, 9);
  });

  it("the status line: what it is, the seconds left, paused, the reward; nothing once it stands done or leaves", () => {
    const w = world();
    const cue = new ObjectiveCue();
    const at = (over: object, tick = 500): string => {
      w.tick = tick;
      mirrorObjective(w, truck(over));
      return cue.update(w);
    };
    expect(at({ state: OBJECTIVE_STATE.WAITING, progress: 0 })).toBe(""); // fading in
    expect(at({ state: OBJECTIVE_STATE.WAITING, progress: 0 }, 540)).toBe("Ammo truck: hold it for 30 s");
    expect(at({})).toBe("Ammo truck: 24 s left");
    expect(at({ state: OBJECTIVE_STATE.PAUSED })).toBe("Ammo truck: paused, 24 s left");
    expect(at({ state: OBJECTIVE_STATE.FINISHING, progress: 600 })).toBe(OBJECTIVE_REWARD.truck);
    expect(at({ state: OBJECTIVE_STATE.DONE, progress: 600 }, 900)).toBe("");
    expect(at({ state: OBJECTIVE_STATE.LEAVING })).toBe("");
  });

  it("standing on the Radio's crate shows what I lose, like the event's crate", () => {
    const w = world();
    const p = w.players.get("p0")!;
    const weapon = Object.keys(balance.weapons).indexOf(balance.events.supplyDrop.weapons[0] as string);
    const slot = (id: string) => ({ ...p.loadout.slots[0]!, weapon: id });
    p.loadout.slots = [slot("pistol"), slot("smg")] as typeof p.loadout.slots;
    mirrorObjective(w, truck({ kind: 2, look: 0, state: OBJECTIVE_STATE.DONE, dropPhase: 2, dropX: 2200, dropY: 1700, dropWeapon: weapon }));
    expect(cratePrompt(w, "p0")).toMatch(/^Replaces your /);
    p.y = 20;
    expect(cratePrompt(w, "p0")).toBe("");
  });
});
