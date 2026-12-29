import { describe, expect, it } from "vitest";
import { padSchema } from "./balanceSchema";
import { loadBalance } from "./balance";

/** Story 17.1 (re-review L-c, L-d): the controller numbers' own rules. */
describe("controls.pad schema", () => {
  it("the balance file: a trigger holds from 50 % and lets go under 40 %", () => {
    const p = loadBalance().controls.pad;
    expect([p.triggerHold, p.triggerRelease]).toEqual([0.5, 0.4]);
  });
  it("defaults parse; each dead zone must not exceed the fire threshold; the release must not exceed the hold", () => {
    expect(padSchema.safeParse({}).success).toBe(true);
    expect(padSchema.safeParse({ aimDeadZone: 0.4 }).success).toBe(false);
    expect(padSchema.safeParse({ moveDeadZone: 0.4 }).success).toBe(false); // L-d
    expect(padSchema.safeParse({ moveDeadZone: 0.35 }).success).toBe(true);
    expect(padSchema.safeParse({ triggerRelease: 0.6 }).success).toBe(false);
    expect(padSchema.safeParse({ triggerRelease: 0.5 }).success).toBe(true);
  });
});
