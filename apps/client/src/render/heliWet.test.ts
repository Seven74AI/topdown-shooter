import { describe, expect, it } from "vitest";
import { HeliWet } from "./heliWet";

/** Story 9.2 (Q5, re-review R1-L1): the beam-in-the-rain answer follows the stage and the wave (endless). */
describe("HeliWet", () => {
  it("re-review R1-L1: at stage 5 in endless, the answer changes with the wave's Collapse style (CO3 ash: no rain)", () => {
    const w = new HeliWet();
    let ash = false;
    let asked = 0;
    const isAsh = (): boolean => (asked++, ash);
    const rain = (): number => 1;
    expect(w.get(5, 10, null, rain, isAsh, true)).toBe(true);
    ash = true; // wave 11 rotates to CO3
    expect(w.get(5, 10, null, rain, isAsh, true)).toBe(true); // same wave: cached
    expect(w.get(5, 11, null, rain, isAsh, true)).toBe(false);
    ash = false;
    expect(w.get(5, 15, null, rain, isAsh, true)).toBe(true); // wave 15's evac: worked out again, not wave 10's answer
    expect(asked).toBe(3);
  });

  it("no rain at the stage, or the Rain setting off: no beam; reset works it out again", () => {
    const w = new HeliWet();
    expect(w.get(2, 3, null, () => 0, () => false, true)).toBe(false);
    expect(w.get(3, 5, null, () => 1, () => false, false)).toBe(false);
    expect(w.get(3, 5, null, () => 1, () => false, true)).toBe(true);
    let asked = 0;
    w.reset();
    w.get(3, 5, null, () => 1, () => (asked++, false), true);
    expect(asked).toBe(1);
  });
});
