import { BOSS_ATTACK, BOSS_STATE } from "@topdown/shared";
import { describe, expect, it } from "vitest";
import { warnProgress } from "./bossWarnLook";

/** Review M1 / L7 (Story 9.21): the P1-G warning progress (the HUD time bar and the steady display). */
describe("Story 9.21 review M1 / L7: the warning's progress", () => {
  it("M1: a throw counts through its flight (RECOVER) to the impact, the bar full on the impact", () => {
    // lift 20 ticks (TELEGRAPH), flight 16 ticks (RECOVER), hitTick = the impact
    expect(warnProgress(BOSS_STATE.TELEGRAPH, BOSS_ATTACK.THROW, 110, 100, 136)).toBeCloseTo(10 / 36);
    expect(warnProgress(BOSS_STATE.RECOVER, BOSS_ATTACK.THROW, 128, 100, 136)).toBeCloseTo(28 / 36);
    expect(warnProgress(BOSS_STATE.RECOVER, BOSS_ATTACK.THROW, 136, 100, 136)).toBe(1);
    expect(warnProgress(BOSS_STATE.RECOVER, BOSS_ATTACK.THROW, 137, 100, 136)).toBe(-1); // landed: the warning is over
  });

  it("a slam or a charge is a warning only while TELEGRAPH; nothing without a clock", () => {
    expect(warnProgress(BOSS_STATE.TELEGRAPH, BOSS_ATTACK.SLAM, 112, 100, 124)).toBeCloseTo(0.5);
    expect(warnProgress(BOSS_STATE.RECOVER, BOSS_ATTACK.SLAM, 112, 100, 124)).toBe(-1);
    expect(warnProgress(BOSS_STATE.RUSH, BOSS_ATTACK.CHARGE, 125, 100, 120)).toBe(-1);
    expect(warnProgress(BOSS_STATE.TELEGRAPH, BOSS_ATTACK.SLAM, Number.NaN, 100, 124)).toBe(-1);
    expect(warnProgress(BOSS_STATE.WALK, BOSS_ATTACK.NONE, 112, 0, 0)).toBe(-1);
  });

  it("L7: under lag (still TELEGRAPH past the hit and its fade) the bar stays full, never snaps to empty", () => {
    expect(warnProgress(BOSS_STATE.TELEGRAPH, BOSS_ATTACK.SLAM, 124 + 10, 100, 124)).toBe(1);
    expect(warnProgress(BOSS_STATE.TELEGRAPH, BOSS_ATTACK.CHARGE, 99, 100, 120)).toBe(0);
  });
});
