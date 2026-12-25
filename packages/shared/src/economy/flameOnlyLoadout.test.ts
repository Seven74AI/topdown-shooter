import { describe, expect, it } from "vitest";
import { bundledBalanceFiles, loadBalance } from "../config/balance";
import { flameSlotOnly, flameWeapons, setLoadout } from "../combat/loadout";
import { createWorld } from "../core/world";
import { addPlayer } from "../player/player";
import { startBuild } from "../run/runStateMachine";
import { crateOutcome, giveCrateWeapon, type CrateOutcome } from "./shop";
import { buyForced } from "./shopCards.testkit";

/**
 * Story 15.5, choice 14 (designer 2026-12-25, B: "Yes, leave the shop as it is"): a player may own two flame weapons and nothing
 * else, though fire can't hurt a Firefighter. A bot doesn't do that to itself (`botShop.test.ts`).
 */
const balance = loadBalance(bundledBalanceFiles());
const FLAMES = flameWeapons(balance);

function ready() {
  const world = createWorld({ balance, seed: 1, systems: { waves: () => {} } });
  const p = addPlayer(world, "p0", 5, 5);
  startBuild(world);
  p.wallet = 99999;
  return { world, p, slots: () => p.loadout.slots.map((s) => s?.weapon) };
}

describe("a second flame weapon goes where the player says", () => {
  it("bought: into the slot chosen, either one; and like any other weapon it asks for one", () => {
    const { world, p, slots } = ready();
    setLoadout(balance, p.loadout, ["pistol", "flamethrower"]);
    expect(buyForced(world, "p0", "gas_torch", null)).toMatchObject({ ok: false, error: "slot_required" });
    expect(buyForced(world, "p0", "gas_torch", 0)).toMatchObject({ ok: true, value: { slot: 0 } });
    expect(slots()).toEqual(["gas_torch", "flamethrower"]);
    setLoadout(balance, p.loadout, ["pistol", "flamethrower"]);
    expect(buyForced(world, "p0", "gas_torch", 1)).toMatchObject({ ok: true, value: { slot: 1 } });
    expect(slots()).toEqual(["pistol", "gas_torch"]);
  });
  it("from the crate: it replaces the weapon in hand, and the crate's line says that one", () => {
    const { world, p, slots } = ready();
    const out: CrateOutcome = { slot: -1, how: "refused" };
    for (const [active, after] of [[0, ["gas_torch", "flamethrower"]], [1, ["smg", "gas_torch"]]] as const) {
      setLoadout(balance, p.loadout, ["smg", "flamethrower"]);
      p.loadout.active = active;
      expect(crateOutcome(p.loadout, "gas_torch", 2, out)).toEqual({ slot: active, how: "replace" });
      expect(giveCrateWeapon(world, "p0", "gas_torch", 2)).toBe(active);
      expect(slots()).toEqual(after);
    }
  });
});

it("the bots' rule names the first flame weapon's slot, and only when the other slot holds something else", () => {
  expect([...FLAMES].sort()).toEqual(["flamethrower", "gas_torch"]);
  expect(flameSlotOnly(FLAMES, "flamethrower", "smg", "gas_torch")).toBe(0);
  expect(flameSlotOnly(FLAMES, "smg", "flamethrower", "gas_torch")).toBe(1);
  for (const [a, b, w] of [["pistol", null, "gas_torch"], ["flamethrower", null, "gas_torch"], ["pistol", "smg", "gas_torch"], ["flamethrower", "smg", "shotgun"], ["flamethrower", "gas_torch", "smg"]] as const) expect(flameSlotOnly(FLAMES, a, b, w)).toBeNull();
});
