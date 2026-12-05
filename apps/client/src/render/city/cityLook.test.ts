import { describe, expect, it } from "vitest";
import { shopFlickerOn } from "./cityLook";
import { GLASS_BREAK } from "./downtownTake";

/** Story 9.2 (Q3, review L6, L7): when a broken shop front flickers. */
describe("shopFlickerOn (Q3)", () => {
  it("from the front's break stage until stage 4, power on, approved look only", () => {
    const row = (brk: number, power: boolean, look: boolean): boolean[] => [1, 2, 3, 4, 5].map((st) => shopFlickerOn(st, brk, !power, look));
    expect(row(2, true, true)).toEqual([false, true, true, false, false]);
    expect(row(3, true, true)).toEqual([false, false, true, false, false]);
    expect(row(2, false, true)).toEqual([false, false, false, false, false]); // a power-out: dark
    expect(row(2, true, false)).toEqual([false, false, false, false, false]); // today's look (fallback)
  });

  it("the fronts break where their window spawns open (corner shop, diner, offices at 2; apartments, kiosk at 3)", () => {
    expect(Object.fromEntries(Object.entries(GLASS_BREAK).map(([k, v]) => [k, v.stage]))).toEqual({ shopfront_corner_shop: 2, shopfront_diner: 2, shopfront_offices: 2, shopfront_gas_kiosk: 3, shopfront_apartments: 3 });
  });
});
