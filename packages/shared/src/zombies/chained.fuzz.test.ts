import { describe, expect, it } from "vitest";
import { loadBalance } from "../config/balance";
import { stuckRun, type StuckCase } from "./chainedStuck.testkit";

/**
 * Story 15.8: the pair never gets stuck. 200 random cities with random forts, every third one with one of the two in a bear trap,
 * every third with barricades put all round one of them on its way (never in the game: building is for build phases). They must come
 * to a player, then, rushing, both reach one; never more than the line's length apart, never in a wall. Where they don't get there, the same two must not get there without their line either (walls dropped on
 * a walking body can wedge any zombie).
 */
const balance = loadBalance();
const KINDS: readonly StuckCase[] = ["plain", "trap", "shut"];
const CITIES = 200;
const PER_TEST = 10;

describe("Story 15.8: a pair on 200 cities with forts", () => {
  for (let from = 1; from <= CITIES; from += PER_TEST)
    it(`cities ${from} to ${from + PER_TEST - 1}`, () => {
      let came = 0;
      for (let seed = from; seed < from + PER_TEST; seed++) {
        const kind = KINDS[seed % 3] as StuckCase;
        const r = stuckRun(balance, seed, kind);
        const label = `city ${seed}, ${kind}: ${JSON.stringify(r)}`;
        expect(r.farM, label).toBeLessThanOrEqual(balance.zombies.types.chained!.tie!.lengthM + 0.002);
        expect(r.bad, label).toBeNull();
        if (r.reachS >= 0 && r.bothS >= 0) came++;
        else {
          expect(kind, label).toBe("shut");
          const alone = stuckRun(balance, seed, kind, false);
          expect(alone.reachS < 0 || alone.bothS < 0, `${label}; untied: ${JSON.stringify(alone)}`).toBe(true);
        }
      }
      expect(came).toBeGreaterThanOrEqual(PER_TEST - 1);
    });

  // Each needs one of the rules for a pair that is cut off: without it these stay where they are (untied they arrive).
  it.each([
    [141, "getting nowhere counts as cut off"],
    [199, "side by side and getting nowhere: as Walkers do"],
    [1037, "whoever waits comes along on the line"],
    [1130, "the one behind doesn't get on: the other comes to it"],
    [1130, "the same on a rope", "chained"],
  ] as const)("city %i, shut in: %s", (seed, _why, second?: "chained") => {
    const r = stuckRun(balance, seed, "shut", true, undefined, second);
    expect(r.reachS, JSON.stringify(r)).toBeGreaterThan(0);
    expect(r.bothS, JSON.stringify(r)).toBeGreaterThanOrEqual(0);
  });
});
