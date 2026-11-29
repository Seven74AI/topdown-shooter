import { describe, expect, it } from "vitest";
import { moreText, overflowsEnd, rowsBelow } from "./scrollCue";

describe("Story 9.7g scroll cues (MF5 / MF6)", () => {
  it("counts the rows not fully shown above the list's visible bottom (1 px tolerance)", () => {
    expect(rowsBelow(300, [100, 200, 300, 300.9, 302, 400])).toBe(2);
    expect(rowsBelow(300, [])).toBe(0);
    expect(rowsBelow(300, [301.5, 1000, 1057])).toBe(3);
  });
  it("sees more content past the end only when it is really there", () => {
    expect(overflowsEnd(0, 200, 600)).toBe(true);
    expect(overflowsEnd(400, 200, 600)).toBe(false);
    expect(overflowsEnd(399.5, 200, 600)).toBe(false); // fractional layout
    expect(overflowsEnd(0, 200, 200)).toBe(false);
  });
  it("words the chip", () => expect(moreText(25)).toBe("▾ 25 more"));
});
