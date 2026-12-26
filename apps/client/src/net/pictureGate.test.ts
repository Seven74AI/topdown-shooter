import { afterEach, describe, expect, it, vi } from "vitest";
import { pictureGate } from "./pictureGate";

describe("the background pictures (Story 16.8, AC 10)", () => {
  afterEach(() => pictureGate.open());
  it("start at once on a normal page", () => {
    const start = vi.fn();
    pictureGate.run(start);
    expect(start).toHaveBeenCalledTimes(1);
  });
  it("wait on a join link until the room is known, then start once", () => {
    const [first, second] = [vi.fn(), vi.fn()];
    pictureGate.hold();
    pictureGate.run(first);
    pictureGate.run(second); // the Boot scene started again
    expect(second).not.toHaveBeenCalled();
    pictureGate.open();
    pictureGate.open();
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });
});
