import { describe, expect, it } from "vitest";
import type { StampedeLane } from "@topdown/shared";
import { ARROW_FADE_S, ARROW_FLARE_S, ARROW_LEN_M, newArrowLook, stampedeArrow } from "./stampedeArrow";

/** Story 9.20 (AC 2, EV-R; B2): the stampede arrow's geometry and clock. */
const W = 3; // events.json › stampede.warningS
const lane = (dir: StampedeLane["dir"]): StampedeLane =>
  dir === "e" || dir === "w" ? { name: "l", minX: 0, maxX: 40, minY: 10, maxY: 18, dir, minStage: 1, maxStage: 5 } : { name: "l", minX: 10, maxX: 18, minY: 0, maxY: 40, dir, minStage: 1, maxStage: 5 };

describe("Story 9.20: stampede arrow (EV-R)", () => {
  it.each([
    ["e", 1, 0, 0],
    ["w", -1, 0, Math.PI],
    ["s", 0, 1, Math.PI / 2],
    ["n", 0, -1, -Math.PI / 2],
  ] as const)("lane %s: the bar spans the lane's full width at its start edge, the arrow points the run's way, 6 m long", (dir, dx, dy, angle) => {
    const l = lane(dir);
    const a = stampedeArrow(l, 1, W, newArrowLook());
    expect(a.visible).toBe(true);
    expect(a.dx).toBe(dx);
    expect(a.dy).toBe(dy);
    expect(a.angle).toBeCloseTo(angle);
    expect(a.barLen).toBe(8); // the lane's full width (laneWidthM)
    // on the centre line, inside the lane at the start edge
    const alongX = dir === "e" || dir === "w";
    if (alongX) expect(a.barY).toBe(14);
    else expect(a.barX).toBe(14);
    const startEdge = dir === "e" ? l.minX : dir === "w" ? l.maxX : dir === "s" ? l.minY : l.maxY;
    const barAlong = alongX ? a.barX : a.barY;
    expect(Math.abs(barAlong - startEdge)).toBeLessThan(0.5);
    // B2: 6 m from the bar's centre to the tip, along the run
    expect(Math.hypot(a.tipX - a.barX, a.tipY - a.barY)).toBeCloseTo(ARROW_LEN_M);
    expect((a.tipX - a.barX) * dx + (a.tipY - a.barY) * dy).toBeCloseTo(ARROW_LEN_M);
  });

  it("the clock: the stem's lit front runs from the bar to the head over exactly warningS; the bar brightens 55 → 100 %", () => {
    const l = lane("e");
    const at = (t: number) => ({ ...stampedeArrow(l, t, W, newArrowLook()) });
    const s0 = at(0.15);
    const half = at(W / 2);
    const end = at(W - 1e-6);
    expect(s0.clock).toBeCloseTo(0.05);
    expect(half.clock).toBeCloseTo(0.5);
    expect(end.clock).toBeCloseTo(1, 5);
    expect(half.frontX - half.barX).toBeCloseTo(half.stemLen / 2);
    expect(end.frontX - end.barX).toBeCloseTo(end.stemLen, 4); // the front at the stem's end (the tip) at 3 s
    expect(s0.barA / end.barA).toBeCloseTo(0.55, 1);
    // the head: faint until the clock reaches it, full at 3 s
    expect(half.headA).toBeCloseTo(0.3);
    expect(end.headA).toBeCloseTo(1, 4);
    // the faint stem shows from the start (the arrow reads at once)
    expect(s0.stemFaintA).toBeGreaterThan(0.2);
  });

  it("the release: at warningS bar, stem and head flare together for 0.15 s, then everything is gone 0.3 s after", () => {
    const l = lane("s");
    const before = { ...stampedeArrow(l, W - 0.01, W, newArrowLook()) };
    const flare = { ...stampedeArrow(l, W, W, newArrowLook()) };
    expect(flare.barA).toBeGreaterThan(before.barA);
    expect(flare.stemLitA).toBeGreaterThan(before.stemLitA);
    expect(flare.headA).toBeGreaterThanOrEqual(before.headA);
    expect(flare.frontA).toBe(0); // the clock's front is done
    const late = stampedeArrow(l, W + ARROW_FLARE_S + 0.05, W, newArrowLook());
    expect(late.visible).toBe(true);
    expect(late.barA).toBeLessThan(flare.barA);
    expect(stampedeArrow(l, W + ARROW_FADE_S, W, newArrowLook()).visible).toBe(false);
    expect(stampedeArrow(l, -1, W, newArrowLook()).visible).toBe(false);
    expect(stampedeArrow(undefined, 1, W, newArrowLook()).visible).toBe(false);
  });

  it("B2: on a lane shorter than 7 m the arrow is the lane's length − 1 m, scaled whole", () => {
    const short: StampedeLane = { name: "s", minX: 0, maxX: 5, minY: 0, maxY: 8, dir: "e", minStage: 1, maxStage: 5 };
    const a = stampedeArrow(short, 1, W, newArrowLook());
    expect(a.tipX - a.barX).toBeCloseTo(4);
    expect(a.scale).toBeCloseTo(4 / 6);
    expect(a.tipX).toBeLessThanOrEqual(short.maxX);
  });
});
