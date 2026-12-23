import { describe, expect, it } from "vitest";
import { TWIST_KINDS, loadBalance, type World } from "@topdown/shared";
import { TWIST_HOLD_MS, TWIST_TITLE, TwistCue, bannerShowing, twistRule } from "./twistCue";

const world = (phase: string, number: number, current: number): World => ({ twists: { current }, run: { phase }, waves: { number } }) as unknown as World;

describe("Story 14.1: the twist's words", () => {
  it("announces once per build phase, after the banner before it, and keeps a short line through the wave", () => {
    const c = new TwistCue();
    const T = TWIST_HOLD_MS;
    expect(c.update(world("build", 3, 1), false, 0)).toBeNull(); // too early: "Wave 3 cleared" is still on its way
    expect(c.line).toBe("Next: FOG");
    expect(c.update(world("build", 3, 1), true, T)).toBeNull();
    expect(c.update(world("build", 3, 1), false, T + 1500)).toBe("fog");
    expect(c.update(world("build", 3, 1), false, T + 1600)).toBeNull();
    expect(c.update(world("wave", 4, 1), false, 9000)).toBeNull();
    expect(c.line).toBe("FOG");
    c.update(world("build", 4, 0), false, 20000);
    expect(c.line).toBe("");
    c.update(world("wave", 5, 0), false, 21000);
    expect(c.update(world("build", 5, 4), false, 30000)).toBeNull();
    expect(c.update(world("build", 5, 4), false, 30000 + T)).toBe("bounty");
    c.reset();
    c.update(world("build", 3, 1), false, 40000);
    expect(c.update(world("build", 3, 1), false, 40000 + T)).toBe("fog"); // a new run
  });

  it("online: the wave's end banner comes up to 250 ms after the state; the twist's still shows in full after it", () => {
    const c = new TwistCue();
    const m = { bannerText: "", bannerAtMs: 0, bannerShowMs: 0 };
    c.update(world("wave", 5, 0), false, 0);
    const shown: string[] = [];
    for (let now = 1000; now < 5000; now += 16) {
      if (m.bannerText === "" && now >= 1250) Object.assign(m, { bannerText: "Wave 5 cleared", bannerAtMs: now });
      const k = c.update(world("build", 5, 2), bannerShowing(m, now, 1500), now);
      if (k) {
        shown.push(k);
        expect(now).toBeGreaterThanOrEqual(1250 + 1500);
        Object.assign(m, { bannerText: TWIST_TITLE[k], bannerAtMs: now, bannerShowMs: 2500 });
      }
    }
    expect(shown).toEqual(["sprint"]);
  });

  it("in the wave: shown once to who missed it in the build phase", () => {
    const c = new TwistCue();
    c.update(world("build", 5, 2), true, 0); // "Wave 5 cleared" still shows when everyone is Ready
    expect(c.update(world("wave", 6, 2), true, 900)).toBeNull(); // "Wave 6"
    expect(c.update(world("wave", 6, 2), false, 2500)).toBe("sprint");
    expect(c.wave).toBe(6);
    expect(c.update(world("wave", 6, 2), false, 9000)).toBeNull();
  });

  it("the words give the balance's numbers", () => {
    const b = loadBalance();
    const t = b.waves.twists;
    expect(Object.keys(TWIST_TITLE).sort()).toEqual([...TWIST_KINDS].sort());
    expect(twistRule("fog", b)).toContain(`${t.fog.radiusM} m`);
    expect(twistRule("bounty", b)).toContain(`$${t.bounty.reward}`);
    expect(twistRule("sprint", b)).toBe("50% are Runners · 30% fewer zombies");
  });

  it("knows when a banner still shows", () => {
    const m = { bannerText: "Wave 5 cleared", bannerAtMs: 1000, bannerShowMs: 0 };
    expect(bannerShowing(m, 2400, 1500)).toBe(true);
    expect(bannerShowing(m, 2600, 1500)).toBe(false);
    expect(bannerShowing({ ...m, bannerText: "" }, 1100, 1500)).toBe(false);
    expect(bannerShowing({ ...m, bannerShowMs: 3000 }, 3900, 1500)).toBe(true);
  });
});
