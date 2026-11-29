import { describe, expect, it } from "vitest";
import { stakesParts, voteStakesLine } from "./EvacVote";

describe("Story 9.7g: the vote's stakes line keeps its words, the amounts split out for amber", () => {
  it("splits on the Supplies amounts only, and joins back to the same line", () => {
    const line = voteStakesLine({ extract: 100, perEndlessWave: 20 } as never);
    const parts = stakesParts(line);
    expect(parts.join("")).toBe(line);
    expect(parts.filter((_, i) => i % 2 === 1)).toEqual(["+100", "+20"]);
  });
});
