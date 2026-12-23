import { describe, expect, it } from "vitest";
import { TWIST_KINDS, loadBalance, type World } from "@topdown/shared";
import { TWIST_TEXT, TwistCue, bannerShowing } from "./twistCue";

const world = (phase: string, number: number, current: number): World => ({ twists: { current }, run: { phase }, waves: { number } }) as unknown as World;

describe("Story 14.1: the twist's words", () => {
  it("announces once per build phase, after the banner before it, and keeps a line through the wave", () => {
    const c = new TwistCue();
    expect(c.update(world("build", 3, 1), true)).toBeNull();
    expect(c.line).toBe("Next wave: FOG · You can only see 10 m");
    expect(c.update(world("build", 3, 1), false)).toBe("fog");
    expect(c.update(world("build", 3, 1), false)).toBeNull();
    expect(c.update(world("wave", 4, 1), false)).toBeNull();
    expect(c.line).toBe("FOG · You can only see 10 m");
    c.update(world("build", 4, 0), false);
    expect(c.line).toBe("");
    expect(c.update(world("build", 5, 4), false)).toBe("bounty");
    c.reset();
    expect(c.update(world("build", 3, 1), false)).toBe("fog"); // a new run
  });

  it("the words give the balance's numbers", () => {
    const t = loadBalance().waves.twists;
    expect(Object.keys(TWIST_TEXT).sort()).toEqual([...TWIST_KINDS].sort());
    expect(TWIST_TEXT.fog.rule).toContain(`${t.fog.radiusM} m`);
    expect(TWIST_TEXT.bounty.rule).toContain(`$${t.bounty.reward}`);
    expect(t.sprint.runnerShare).toBe(0.5);
  });

  it("knows when a banner still shows", () => {
    const m = { bannerText: "Wave 5 cleared", bannerAtMs: 1000, bannerShowMs: 0 };
    expect(bannerShowing(m, 2400, 1500)).toBe(true);
    expect(bannerShowing(m, 2600, 1500)).toBe(false);
    expect(bannerShowing({ ...m, bannerText: "" }, 1100, 1500)).toBe(false);
    expect(bannerShowing({ ...m, bannerShowMs: 3000 }, 3900, 1500)).toBe(true);
  });
});
