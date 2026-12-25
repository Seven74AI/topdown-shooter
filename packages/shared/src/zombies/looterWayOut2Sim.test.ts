import { describe, expect, it } from "vitest";
import { chaseCities, seen } from "./looterWayOut.testkit";

describe("Story 15.3: a running Looter never runs on the spot (part 2 of 2)", () => {
  for (let from = 100; from < 200; from += 20) it(`cities ${from} to ${from + 19}`, () => chaseCities(from, 20));
  it("they really ran", () => {
    expect(seen.runs).toBe(100);
    expect(seen.metres / seen.runs).toBeGreaterThan(30);
  });
});
