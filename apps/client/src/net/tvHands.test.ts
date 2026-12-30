import { GHOST_TIMEOUT_MS } from "@topdown/shared";
import { describe, expect, it } from "vitest";
import { TvHands } from "./tvHands";

describe("TvHands (Story 16.7 / 17.4): what the TV shows of each seat's hands", () => {
  it("keeps the latest per slot, forgets a seat that stopped showing, clears a slot", () => {
    let now = 0;
    const h = new TvHands(() => now);
    expect(h.live(1)).toBeNull();
    h.show(1, 0, 40, 41, 2, 1, 0);
    expect(h.live(1)).toMatchObject({ typeIdx: 0, gx: 40, gy: 41, rot: 2, look: 1, id: 0 });
    h.show(9, 0, 1, 1, 0, 0, 0); // no such slot
    h.show(1, -1, 0, 0, 0, 0, 77); // empty hands, by a building
    expect(h.live(1)).toMatchObject({ typeIdx: -1, id: 77 });
    now = GHOST_TIMEOUT_MS + 1;
    expect(h.live(1)).toBeNull();
    h.show(1, -1, 0, 0, 0, 0, 0);
    expect(h.live(1)).toBeNull();
    h.show(2, 0, 1, 1, 0, 0, 0);
    h.clearSlot(2);
    expect(h.live(2)).toBeNull();
  });

  it("a refused Place is told once", () => {
    const h = new TvHands(() => 0);
    h.refuse(2);
    h.refuse(7);
    expect(h.takeRefused()).toBe(4);
    expect(h.takeRefused()).toBe(0);
  });
});
