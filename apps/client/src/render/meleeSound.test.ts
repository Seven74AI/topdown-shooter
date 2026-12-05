import { describe, expect, it } from "vitest";
import { MeleeSoundGate } from "./meleeSound";
import { CRAWLER_GROAN, GroanCues, WALKER_GROAN } from "./groanCue";

describe("Story 9.10: a Machete / Fire Axe hit plays alone", () => {
  it("a swing that hit → the hit sound only; a miss → the swing; another player's hit doesn't count; the Chainsaw has no swing sound", () => {
    const played: string[] = [];
    const g = new MeleeSoundGate((n) => played.push(n));
    g.swung("machete");
    g.hitBy("p0", "p0", "machete");
    g.flush();
    g.swung("machete");
    g.hitBy("p1", "p0", "machete");
    g.flush();
    g.swung("fire_axe");
    g.hitBy("p0", "p0", "fire_axe");
    g.flush();
    g.swung("chainsaw");
    g.flush();
    expect(played).toEqual(["weapon_machete_hit", "weapon_machete_swing", "weapon_axe_hit"]);
  });
  it("review M1: a predicted hit (a zombie in the arc, online before my server zombie.hit arrives) plays the hit alone", () => {
    const played: string[] = [];
    const g = new MeleeSoundGate((n) => played.push(n));
    g.swung("machete", true);
    g.flush();
    g.hitBy("p0", "p0", "machete"); // the server's hit, frames later: nothing more
    g.flush();
    g.swung("fire_axe", false);
    g.flush();
    expect(played).toEqual(["weapon_machete_hit", "weapon_axe_swing"]);
  });
  it("two swings in one frame: the first sounds when the second starts", () => {
    const played: string[] = [];
    const g = new MeleeSoundGate((n) => played.push(n));
    g.swung("machete");
    g.swung("machete");
    g.hitBy("p0", "p0", "machete");
    g.flush();
    expect(played).toEqual(["weapon_machete_swing", "weapon_machete_hit"]);
  });
});

describe("Story 9.10: walker / crawler groans", () => {
  it("first groan within its first window, then every min–max seconds; a new zombie in the slot starts over", () => {
    const c = new GroanCues(4);
    expect(c.check(0, 1, 0, WALKER_GROAN)).toBe(false); // first seen: scheduled
    let first = -1;
    for (let t = 0; t <= WALKER_GROAN.firstMaxS + 0.01; t += 0.01) if (c.check(0, 1, t, WALKER_GROAN)) { first = t; break; }
    expect(first).toBeGreaterThanOrEqual(0);
    let next = -1;
    for (let t = first + 0.01; t < first + 20; t += 0.01) if (c.check(0, 1, t, WALKER_GROAN)) { next = t; break; }
    expect(next - first).toBeGreaterThanOrEqual(WALKER_GROAN.minS - 0.011);
    expect(next - first).toBeLessThanOrEqual(WALKER_GROAN.maxS + 0.011);
    expect(c.check(0, 2, next + 0.01, CRAWLER_GROAN)).toBe(false); // a new zombie: rescheduled, not instant
  });
});

describe("Story 9.10 designer S2 a: groans heard while hidden", () => {
  it("a drawn zombie always; a hidden one (fog / blackout) only within 12 m of the listener; never without a listener", async () => {
    const { setListener, clearListener, UNSEEN_HEARING_M } = await import("../audio/recordedSfx");
    const { groanHeard } = await import("./groanCue");
    clearListener();
    expect(groanHeard(0, 1, 0)).toBe(false);
    setListener(0, 0);
    expect(UNSEEN_HEARING_M).toBe(12);
    expect(groanHeard(0.3, 40, 0)).toBe(true);
    expect(groanHeard(0, 11.9, 0)).toBe(true);
    expect(groanHeard(0, 12.1, 0)).toBe(false);
    clearListener();
  });
});
