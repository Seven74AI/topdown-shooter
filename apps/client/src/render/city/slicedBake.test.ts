import { describe, expect, it } from "vitest";
import { SlicedBake } from "./slicedBake";

/** Story 9.2 review M3: the sliced stage bake runs its steps in order, in frame budgets, and only says "done" at the end. */
describe("SlicedBake", () => {
  function* steps(log: number[], n: number): Generator<void, void, void> {
    for (let i = 0; i < n; i++) {
      log.push(i);
      yield;
    }
  }

  it("runs the steps in order across frames within the budget; done (swap) only after the last step", () => {
    const log: number[] = [];
    const b = new SlicedBake();
    let t = 0;
    const now = (): number => t;
    let flushes = 0;
    const flush = (): void => {
      flushes++;
      t += 1; // each step + its raster costs 1 ms
    };
    b.start({ key: 7, steps: steps(log, 10) });
    expect(b.active).toBe(true);
    expect(b.key).toBe(7);
    const frames: boolean[] = [];
    while (b.active) frames.push(b.pump(4, now, flush));
    expect(log).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]); // drawing order kept
    expect(frames.slice(0, -1).every((d) => !d)).toBe(true); // no swap before the last step
    expect(frames[frames.length - 1]).toBe(true);
    expect(frames.length).toBe(3); // 4 + 4 + 2 steps (+ the end)
    expect(b.maxSliceMs).toBeLessThanOrEqual(4);
    expect(flushes).toBe(11); // one after every step, and after the end
    expect(b.key).toBe(-1);
  });

  it("a replaced or cancelled job never reports done", () => {
    const log: number[] = [];
    const b = new SlicedBake();
    let t = 0;
    const flush = (): void => void (t += 1);
    b.start({ key: 1, steps: steps(log, 10) });
    expect(b.pump(2, () => t, flush)).toBe(false);
    b.start({ key: 2, steps: steps(log, 1) }); // the stage changed again meanwhile
    expect(b.key).toBe(2);
    b.cancel();
    expect(b.pump(2, () => t, flush)).toBe(false);
    expect(b.active).toBe(false);
  });
});
