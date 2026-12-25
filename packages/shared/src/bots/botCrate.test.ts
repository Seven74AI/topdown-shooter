/** PR #94 review M1 / L1: a bot never lets a crate leave it with fire only, not even when it swaps weapons during the claim. */
import { describe, expect, it } from "vitest";
import { loadBalance } from "../config/balance";
import { TICK_DT_S } from "../config/constants";
import { setLoadout } from "../combat/loadout";
import { weaponIds } from "../combat/weapons";
import { setInput, step } from "../core/world";
import { EVENT_PHASE } from "../events/eventState";
import { eventWorld, startNext, tickN } from "../events/testEvents";
import { NEUTRAL_INPUT } from "../net/input";
import { DROP_PHASE } from "../objectives/objectiveState";
import type { PlayerState } from "../player/player";
import { botConfigOf, botInput, botViewFromWorld, createBotView } from "./botPolicy";

/** A landed gas-torch crate and bot p0 `off` metres beside its middle; `radio`: the Radio's crate instead of the event's. */
function crate(slots: [string, string], active: 0 | 1, radio: boolean, off = 0) {
  const { world } = eventWorld({ seed: 11, players: [[24, 16]], systems: { zombies: () => {} } });
  const b = world.balance;
  const a = world.special.active;
  let d = world.special.supplyDrop;
  let at: { x: number; y: number } = a;
  if (radio) {
    d = world.objective.drop;
    world.objective.drop.phase = DROP_PHASE.LANDED;
    world.objective.drop.x = 24;
    world.objective.drop.y = 16;
    at = world.objective.drop;
  } else {
    startNext(world, "supply_drop");
    tickN(world, 1 + Math.round(b.events.supplyDrop.flareS / TICK_DT_S));
    expect(a.phase).toBe(EVENT_PHASE.LANDED);
  }
  d.weapon = weaponIds(b).indexOf("gas_torch");
  d.level = 2;
  const p = world.players.get("p0") as PlayerState;
  setLoadout(b, p.loadout, slots);
  p.loadout.active = active;
  p.x = at.x + off;
  p.y = at.y;
  const view = createBotView();
  const look = () => {
    botViewFromWorld(world, "p0", view);
    return view;
  };
  return { world, p, d, at, look };
}
const held = (p: PlayerState) => p.loadout.slots.map((s) => s?.weapon);

for (const radio of [false, true]) {
  describe(radio ? "the Radio's crate" : "the event's crate", () => {
    it("a bot goes for a second flame weapon only with its first one in hand", () => {
      expect(crate(["smg", "flamethrower"], 1, radio).look().errandStop).toBe(true);
      expect(crate(["smg", "shotgun"], 0, radio).look().errandStop).toBe(true);
      expect(crate(["smg", "flamethrower"], 1, radio, -5).look().errandX).toBeCloseTo(5);
      const no = crate(["smg", "flamethrower"], 0, radio, -5).look();
      expect([no.errandX, no.errandY, no.errandStop]).toEqual([0, 0, false]);
    });

    it("on it with the wrong weapon in hand it steps off, away from the middle", () => {
      for (const [off, x] of [[0, 1], [0.4, 0.4], [-0.4, -0.4]] as const) {
        const v = crate(["smg", "flamethrower"], 0, radio, off).look();
        expect(v.errandStop).toBe(false);
        expect(v.errandX).toBeCloseTo(x);
      }
    });

    it("one that carries that weapon as good already just stays: the crate can't be taken", () => {
      const c = crate(["smg", "gas_torch"], 0, radio);
      c.d.level = 1;
      expect([c.look().errandX, c.look().errandStop]).toEqual([0, false]);
    });
  });
}

it("it swaps to its gun at any moment of the claim: it leaves, and keeps the gun", () => {
  const run = (bot: boolean, swapAt: number, off = 0): PlayerState => {
    const { world, p, look } = crate(["smg", "flamethrower"], 1, false, off);
    const cfg = botConfigOf(world.balance);
    const input = { ...NEUTRAL_INPUT };
    for (let t = 1; t <= 60 && world.special.supplyDrop.takenBy === null; t++) {
      if (bot) botInput(look(), cfg, t, input);
      input.seq = t;
      input.swap = t === swapAt;
      setInput(world, "p0", input);
      step(world, TICK_DT_S);
    }
    return p;
  };
  expect(held(run(false, 5))).toEqual(["gas_torch", "flamethrower"]); // who stands still gets it
  const taken = Math.round(loadBalance().events.supplyDrop.takeS / TICK_DT_S);
  for (const off of [0, 0.2, 0.29]) for (let t = 1; t < taken; t++) expect(held(run(true, t, off)), `swap at ${t}, ${off} m`).toContain("smg");
});
