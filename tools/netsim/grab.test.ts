import { describe, expect, it } from "vitest";
import { simulateGrabs, type GrabOptions } from "./grabSim";

/** Story 15.7: `?lag=150&loss=1` (150 ms each way, 1 % lost), four seeds of 50 holds: 200 grabs of a running player. */
const LINE: GrabOptions = { seed: 1, holds: 50, maxS: 1200, oneWayMs: 150, jitterHalfMs: 0, loss: { pct: 1, stallMs: 200 }, leaveMs: 120 };

const expectClean = (r: ReturnType<typeof simulateGrabs>, holds: number): void => {
  expect(r.ownHeld).toBeGreaterThanOrEqual(holds);
  expect(r.ownOut).toBeGreaterThan(5); // players who turned away in time are in it
  expect(r.serverHolds).toBe(r.ownHeld);
  expect(r.disagree).toBe(0);
  expect(r.over5cm).toBe(0);
  expect(r.startMaxM).toBeLessThan(0.05);
  expect(r.endMaxM).toBeLessThan(0.05);
  expect(r.endGapMm).toBeLessThan(1); // the same millimetre once every input is in
};

describe("Story 15.7: a hold on a slow line", () => {
  for (const seed of [1, 2, 3, 4]) {
    it(`50 grabs of a running player, no correction over 5 cm (seed ${seed})`, () => {
      const r = simulateGrabs({ ...LINE, seed });
      expectClean(r, 50);
      expect(r.unfair).toBeLessThanOrEqual(1); // out of reach as drawn, yet held
      expect(r.shortestS).toBeGreaterThan(4.8);
      expect(r.longestS).toBeLessThan(5.3);
    });
  }
  for (const loss of [false, true]) {
    it(`review M1: a line that gets slower while the arms open, 50 to 250 ms each way: still nobody is held who got out${loss ? " (1 % lost)" : ""}`, () => {
      const r = simulateGrabs({ ...LINE, oneWayMs: 50, growMs: 200, loss: { pct: loss ? 1 : 0, stallMs: 200 } });
      expect(r.ownHeld).toBeGreaterThanOrEqual(50);
      expect(r.ownOut).toBeGreaterThan(5);
      expect([r.serverHolds, r.disagree]).toEqual([r.ownHeld, 0]);
      expect(r.unfair).toBeLessThanOrEqual(1);
      expect(r.startMaxM).toBeLessThan(0.05);
      if (!loss) expect(r.over5cm).toBe(0); // (lost inputs on a line that jumps by 200 ms are skipped, Grabber or not)
    });
  }
  for (const seed of [1, 2]) {
    it(`a real drop and return in the middle of a hold (seed ${seed})`, () => {
      const r = simulateGrabs({ ...LINE, seed, holds: 40, drops: 0.6 });
      expect(r.drops).toBeGreaterThan(15);
      expectClean(r, 40);
    });
    it(`the Grabber killed in the middle of a hold, on a bad line (seed ${seed})`, () => {
      const r = simulateGrabs({ ...LINE, seed, holds: 40, kills: 0.6, loss: { pct: 5, stallMs: 200 } });
      expect(r.killed).toBeGreaterThan(15);
      expectClean(r, 40);
    });
  }
});
