import { describe, expect, it } from "vitest";
import { createWorld, loadBalance, setForcedBlackout } from "@topdown/shared";
import { rainAlphaFor, weatherDropCount } from "./rainLook";
import rainSrc from "./RainView.ts?raw";
import { RAIN_DEPTH, WET_DEPTH } from "./RainView";

describe("Story 6.3 rain in a blackout (D7)", () => {
  it("the rain is dimmed to 35 % (decay.json › blackout.rainK) in a blackout, full otherwise", () => {
    const w = createWorld({ balance: loadBalance(), seed: 1, systems: { waves: () => {} } });
    expect(w.balance.decay.blackout.rainK).toBe(0.35);
    expect(rainAlphaFor(w, 0.28)).toBe(0.28);
    setForcedBlackout(w, 5);
    expect(rainAlphaFor(w, 0.28)).toBeCloseTo(0.28 * 0.35, 12);
  });

  it("re-review: the factors come from decay.json (rainK, hazardAboveDarkPct), not literals", async () => {
    const { bundledBalanceFiles } = await import("@topdown/shared");
    const { hazardGhostFor } = await import("./rainLook");
    const raw = bundledBalanceFiles() as unknown as { decay: { blackout: Record<string, number> } };
    raw.decay.blackout.rainK = 0.5;
    raw.decay.blackout.hazardAboveDarkPct = 25;
    const w = createWorld({ balance: loadBalance(raw as never), seed: 1, systems: { waves: () => {} } });
    expect(hazardGhostFor(w)).toBe(0);
    setForcedBlackout(w, 10);
    expect(rainAlphaFor(w, 0.2)).toBeCloseTo(0.1, 12);
    expect(hazardGhostFor(w)).toBeCloseTo(0.25, 12);
  });
});

describe("Story 9.20 rain (AC 6, 7)", () => {
  it("?fx=low halves the rain drops (it was ignored) as it halves the ash", () => {
    expect(weatherDropCount(false, 1, 1, 16, 9, 0.4, 128, 40, false)).toBe(58);
    expect(weatherDropCount(false, 1, 1, 16, 9, 0.4, 128, 40, true)).toBe(29);
    expect(weatherDropCount(false, 3, 1, 40, 30, 0.4, 128, 40, true)).toBe(128); // still capped by the pool
  });

  it("?fx=low halves the hits too (RainView: 16 × level × the setting × 0.5)", () => {
    expect(rainSrc).toMatch(/Math\.round\(this\.maxHits \* Math\.min\(1, level \* rk\) \* \(this\.lowFx \? 0\.5 : 1\)\)/);
  });

  it("B1: the rain sits at street level, under every hazard and body, over the street and the wet patches", () => {
    // the depths the rain must stay under (the story's depth map; Story 9.17's fire ring included)
    const under = { fireRing: 1.5, acidPuddle: 1.55, globShadow: 1.56, bileSplat: 1.58, bossDecal: 1.6, barricades: 3, zombies: 5, gas: 6.6, gasRing: 6.7, players: 10, glob: 11.5, darkness: 11.7 };
    for (const [what, d] of Object.entries(under)) expect(RAIN_DEPTH, what).toBeLessThan(d);
    const over = { street: 0, wet: WET_DEPTH, scorch: 0.95, blood: 1 };
    for (const [what, d] of Object.entries(over)) expect(RAIN_DEPTH, what).toBeGreaterThan(d);
    expect(WET_DEPTH).toBeGreaterThan(0);
    expect(RAIN_DEPTH).toBe(1.45);
  });
});
