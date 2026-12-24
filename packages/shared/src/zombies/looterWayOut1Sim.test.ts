import { describe, expect, it } from "vitest";
import { DOWNTOWN_MAP } from "../map/downtown";
import { chase, chaseCities, seen } from "./looterWayOut.testkit";

describe("Story 15.3: a running Looter never runs on the spot (part 1 of 2)", () => {
  it("Downtown, every stage", () => {
    for (let stage = 1; stage <= 5; stage++) for (let k = 0; k < 8; k++) chase(DOWNTOWN_MAP, stage, stage * 100 + k);
  });
  for (let from = 0; from < 100; from += 20) it(`cities ${from} to ${from + 19}`, () => chaseCities(from, 20));
  it("they really ran", () => {
    expect(seen.runs).toBe(140);
    expect(seen.metres / seen.runs).toBeGreaterThan(30);
  });
});
