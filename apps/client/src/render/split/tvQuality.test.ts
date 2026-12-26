import { loadBalance } from "@topdown/shared";
import { describe, expect, it } from "vitest";
import { TvQuality } from "./tvQuality";

const tv = loadBalance().controls.tv;
/** Draws `s` seconds at `fps`; how many times something changed. */
function run(q: TvQuality, clock: { ms: number }, s: number, fps: number, counts = true): number {
  let changes = 0;
  for (let i = 0; i < Math.round(s * fps); i++) if (q.frame((clock.ms += 1000 / fps), counts)) changes++;
  return changes;
}

describe("Story 16.5 (AC 8): the TV's own quality", () => {
  it("steps down one at a time while too slow, then straight lines, once", () => {
    const q = new TvQuality(tv, 2);
    const c = { ms: 0 };
    expect(run(q, c, tv.slowWindowS + 0.5, 20)).toBe(1);
    expect([q.step, q.straight]).toEqual([1, false]);
    run(q, c, tv.slowWindowS + 0.5, 20);
    expect([q.step, q.straight]).toEqual([2, false]);
    run(q, c, tv.slowWindowS + 0.5, 20);
    expect([q.step, q.straight]).toEqual([2, true]);
    expect(run(q, c, 60, 20)).toBe(0);
  });

  it("steps back up after a quick while, but the straight lines stay for the run", () => {
    const q = new TvQuality(tv, 2);
    const c = { ms: 0 };
    run(q, c, 3 * tv.slowWindowS + 1, 20);
    expect([q.step, q.straight]).toEqual([2, true]);
    run(q, c, tv.fastHoldS + 1, 60);
    expect(q.step).toBe(1);
    run(q, c, tv.fastHoldS + 1, 60);
    expect([q.step, q.straight]).toEqual([0, true]);
    expect(run(q, c, 100, 60)).toBe(0);
  });

  it("a step up that proves too much waits twice as long the next time", () => {
    const q = new TvQuality(tv, 2);
    const c = { ms: 0 };
    run(q, c, tv.slowWindowS + 0.5, 20);
    run(q, c, tv.fastHoldS + 1, 60);
    expect(q.step).toBe(0);
    run(q, c, 2 * tv.slowWindowS, 20); // (the first window still has quick frames in it)
    expect(q.step).toBe(1);
    run(q, c, tv.fastHoldS + 1, 60);
    expect(q.step).toBe(1);
    run(q, c, tv.fastHoldS + tv.slowWindowS, 60);
    expect(q.step).toBe(0);
  });

  it("slow after a long quick while is seen within two windows; a step up that held is not held against it", () => {
    const q = new TvQuality(tv, 2);
    const c = { ms: 0 };
    run(q, c, tv.slowWindowS + 0.5, 20);
    run(q, c, tv.fastHoldS * 0.9, 60);
    expect(q.step).toBe(1);
    run(q, c, 2 * tv.slowWindowS, 20);
    expect(q.step).toBe(2);
    run(q, c, 2 * (tv.fastHoldS + tv.slowWindowS), 60);
    expect(q.step).toBe(0);
    run(q, c, tv.fastHoldS + tv.slowWindowS, 60); // quick for as long again
    run(q, c, 2 * tv.slowWindowS, 20);
    expect(q.step).toBeGreaterThan(0);
    const down = q.step;
    run(q, c, tv.fastHoldS + tv.slowWindowS, 60);
    expect(q.step).toBe(down - 1); // after one wait, not two
  });

  it("in between it stays; a stopped page, a menu or a hidden tab never counts as slow", () => {
    const q = new TvQuality(tv, 2);
    const c = { ms: 0 };
    expect(run(q, c, 60, 40)).toBe(0);
    expect(run(q, c, 60, 10, false)).toBe(0);
    for (let i = 0; i < 30; i++) expect(q.frame((c.ms += 5000), true)).toBe(false);
    expect(q.step).toBe(0);
  });

  it("a computer whose phone check already used every step goes straight at once", () => {
    const q = new TvQuality(tv, 0);
    run(q, { ms: 0 }, tv.slowWindowS + 0.5, 20);
    expect([q.step, q.straight]).toEqual([0, true]);
  });

  it.each([23.976, 24, 25, 29.97, 30])("review M2: a display of %f Hz is not a slow computer", (hz) => {
    for (const jitter of [0, 2]) {
      const q = new TvQuality(tv, 2);
      let r = 1;
      let changes = 0;
      for (let i = 0; i < 120 * hz; i++) {
        r = (r * 48271) % 2147483647;
        // now and then a picture is missed
        const at = i + Math.floor(i / 97);
        if (q.frame(100 + (at * 1000) / hz + (r / 2147483647) * jitter, true)) changes++;
      }
      expect([changes, q.step, q.straight]).toEqual([0, 0, false]);
    }
  });

  it.each([49.95, 50, 60])("review M2: on a display of %f Hz it finds its way back up", (hz) => {
    const q = new TvQuality(tv, 2);
    const c = { ms: 0 };
    run(q, c, tv.slowWindowS + 0.5, 20);
    expect(q.step).toBe(1);
    let r = 1;
    const t0 = c.ms;
    for (let i = 1; i < (tv.fastHoldS + 2 * tv.slowWindowS) * hz; i++) {
      r = (r * 48271) % 2147483647;
      q.frame(t0 + (i * 1000) / hz + (r / 2147483647) * 2, true);
    }
    expect(q.step).toBe(0);
  });

  it.each([24, 25, 26])("review M2: a computer that manages only %i a second on a 60 Hz display is slow", (fps) => {
    const q = new TvQuality(tv, 2);
    for (let i = 0; i < 4 * tv.slowWindowS * fps; i++) q.frame(100 + (Math.ceil((i * 60) / fps) * 1000) / 60, true);
    expect([q.step, q.straight]).toEqual([2, true]);
  });
});
