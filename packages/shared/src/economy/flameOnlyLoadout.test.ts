import { describe, expect, it } from "vitest";
import { bundledBalanceFiles, loadBalance } from "../config/balance";
import { createSlot, flameSlotOnly, flameWeapons, setLoadout } from "../combat/loadout";
import { weaponIds } from "../combat/weapons";
import { createWorld } from "../core/world";
import { addPlayer } from "../player/player";
import { startBuild } from "../run/runStateMachine";
import { crateOutcome, giveCrateWeapon, owns, type CrateOutcome } from "./shop";
import { buyForced } from "./shopCards.testkit";

/**
 * Story 15.5 (main session's choice 14, designer's review pending): fire can't hurt a Firefighter, so nobody ends up with flame weapons only: a second
 * flame weapon always replaces the first. Every way to get a weapon in a run (a shop card, the supply crate) over every loadout.
 */
const balance = loadBalance(bundledBalanceFiles());
const ALL = weaponIds(balance);
const FLAMES = flameWeapons(balance);
const flame = (w: string | undefined): boolean => w !== undefined && FLAMES.includes(w);

function ready() {
  const world = createWorld({ balance, seed: 1, systems: { waves: () => {} } });
  const p = addPlayer(world, "p0", 5, 5);
  startBuild(world);
  p.wallet = 99999;
  return { world, p };
}
type P = ReturnType<typeof ready>["p"];
const slots = (p: P): (string | undefined)[] => p.loadout.slots.map((s) => s?.weapon);

describe("Story 15.5: a second flame weapon replaces the first", () => {
  it("there are two, and the rule asks for the first one's slot only then", () => {
    expect([...FLAMES].sort()).toEqual(["flamethrower", "gas_torch"]);
    expect(flameSlotOnly(FLAMES, "flamethrower", "smg", "gas_torch")).toBe(0);
    expect(flameSlotOnly(FLAMES, "smg", "flamethrower", "gas_torch")).toBe(1);
    for (const [a, b, w] of [["pistol", null, "gas_torch"], ["flamethrower", null, "gas_torch"], ["pistol", "smg", "gas_torch"], ["flamethrower", "smg", "shotgun"], ["flamethrower", "gas_torch", "smg"]] as const) expect(flameSlotOnly(FLAMES, a, b, w)).toBeNull();
  });
  it("every weapon bought or taken, over every pair, either slot asked for, either in hand: never flame weapons only; every other case goes where it always did", () => {
    const { world, p } = ready();
    const out: CrateOutcome = { slot: -1, how: "refused" };
    let forced = 0;
    let free = 0;
    for (const a of ALL)
      for (const b of [...ALL, null]) {
        if (a === b || (flame(a) && (b === null || flame(b)))) continue; // (no way to have those now)
        for (const w of ALL) {
          for (const pick of [0, 1] as const) {
            const only = b !== null && flame(w) && flame(a) !== flame(b) ? (flame(a) ? 0 : 1) : null;
            for (const way of ["card", "crate"] as const) {
              setLoadout(balance, p.loadout, [a, b]);
              if (way === "crate") p.loadout.active = b === null ? 0 : pick;
              if (owns(p.loadout, w) || (way === "card" && w === "pistol")) continue; // (the pistol is no card)
              const want = b === null ? 1 : (only ?? pick);
              if (way === "card") {
                const r = buyForced(world, "p0", w, pick);
                expect(r.ok && r.value.slot, `${a} + ${b}: buys ${w} for ${pick}`).toBe(want);
              } else {
                expect(crateOutcome(balance, p.loadout, w, 2, out).slot).toBe(want); // (what the crate's line says I lose)
                expect(giveCrateWeapon(world, "p0", w, 2), `${a} + ${b}: takes ${w}, ${pick} in hand`).toBe(want);
                expect(p.loadout.active).toBe(b === null ? 0 : pick);
              }
              expect(slots(p)[want]).toBe(w);
              expect(slots(p)[1 - want]).toBe(want === 0 ? b : a);
              expect(slots(p).every(flame), `${a} + ${b}, then ${w}`).toBe(false);
              if (only !== null && only !== pick) forced++;
              else free++;
            }
          }
          p.wallet = 99999;
        }
      }
    expect(forced).toBeGreaterThan(20);
    expect(free).toBeGreaterThan(1000);
  });
  it("the replaced one is gone like any replaced weapon: the new one full and at I (bought) or II (crate), no refund", () => {
    const { world, p } = ready();
    setLoadout(balance, p.loadout, ["pistol", "flamethrower"], [1, 3]);
    p.loadout.slots[1]!.ammo = 1;
    expect(buyForced(world, "p0", "gas_torch", 0).ok).toBe(true);
    expect(p.loadout.slots[1]).toEqual(createSlot(balance, "gas_torch"));
    expect(p.wallet).toBe(99999 - balance.weapons.gas_torch!.price);
    expect(giveCrateWeapon(world, "p0", "flamethrower", 2)).toBe(1);
    expect(p.loadout.slots[1]).toEqual({ ...createSlot(balance, "flamethrower"), level: 2 });
  });
  it("bought without a slot named: a second flame weapon needs none (control: another weapon asks)", () => {
    const { world, p } = ready();
    setLoadout(balance, p.loadout, ["smg", "flamethrower"]);
    expect(buyForced(world, "p0", "shotgun", null)).toMatchObject({ ok: false, error: "slot_required" });
    expect(buyForced(world, "p0", "gas_torch", null)).toMatchObject({ ok: true, value: { slot: 1 } });
  });
  it("the crate with another weapon in hand: a swap goes on; the flame weapon in hand: it is cancelled, as before", () => {
    const { world, p } = ready();
    for (const [active, left] of [[0, 3], [1, 0]] as const) {
      setLoadout(balance, p.loadout, ["smg", "flamethrower"]);
      p.loadout.active = active;
      p.loadout.swapTicks = 3;
      expect(giveCrateWeapon(world, "p0", "gas_torch", 2)).toBe(1);
      expect([p.loadout.active, p.loadout.swapTicks]).toEqual([active, left]);
    }
  });
  it("a saved run with two flame weapons keeps them; its next weapon may replace either", () => {
    const { world, p } = ready();
    for (const slot of [0, 1] as const) {
      setLoadout(balance, p.loadout, ["flamethrower", "gas_torch"]);
      expect(buyForced(world, "p0", "smg", slot)).toMatchObject({ ok: true, value: { slot } });
      expect(slots(p).filter(flame)).toHaveLength(1);
    }
  });
});
