import { describe, expect, it } from "vitest";
import { SD, SD_RIM, TH, TH_RIM, WARN_BLOOM_M, headPoolRadius, ringSegBox, sparkAt, tickAngle, type RingSegSpec, type SparkLook } from "./bossWarnLook";

/**
 * Review M2 (Story 9.21, the designer's rule: each warning keeps its size): no additive light of a warning reaches past
 * its edge (slam 4.5 m, throw 3 m) by more than the 0.3 m bloom — rim, ticks, head, its pool, sparks. Only the 0.15 s
 * release flares are wider (the hit itself).
 */
describe("Story 9.21 review M2: the warning light stays inside its edge + 0.3 m", () => {
  it("is a 0.3 m bloom", () => expect(WARN_BLOOM_M).toBe(0.3));

  it("the head's red pool (2 m slam / 1.7 m throw) and the head stay inside R + 0.3 m", () => {
    for (const [R, headM, poolM] of [
      [SD_RIM.R, SD.headM, SD.headPoolM],
      [TH_RIM.R, TH.headM, TH.headPoolM],
    ] as const) {
      expect(headPoolRadius(R, poolM) + poolM / 2).toBeLessThanOrEqual(R + WARN_BLOOM_M + 1e-9);
      expect(R - SD.headInM + headM / 2).toBeLessThanOrEqual(R + WARN_BLOOM_M + 1e-9);
      expect(headPoolRadius(R, poolM)).toBeLessThanOrEqual(R - SD.headInM); // never outside the head
    }
  });

  it("the rims' bloom has faded out (< 3 %) by R + 0.3 m (ringSegment's outer gaussian), its texture ends by R + 0.35 m", () => {
    for (const s of [SD_RIM, TH_RIM] as RingSegSpec[]) {
      const b = ringSegBox(s);
      expect(b.x0 + b.w).toBeLessThanOrEqual(s.R + 0.35 + 1e-9);
      const at = (dr: number): number => Math.exp(-Math.pow(dr / (s.outM * 0.45), 2)) * 0.75 + Math.exp(-Math.pow(dr / (s.core * 0.5), 2));
      expect(at(WARN_BLOOM_M)).toBeLessThan(0.03);
    }
  });

  it("ticks and sparks lie inside R", () => {
    const k = SD_RIM.R / 252;
    for (const R of [SD_RIM.R, TH_RIM.R]) {
      for (const major of [true, false]) {
        const r = R - (SD.insetPx + (major ? SD.insetMajorPx : SD.insetMinorPx)) * k;
        const L = major ? SD.majorM : SD.minorM;
        // a tick lies along the radius (rotated by its angle), half its length outward
        expect(r + L / 2).toBeLessThanOrEqual(R + 1e-9);
      }
      expect(tickAngle(0, 48)).toBeCloseTo(-Math.PI / 2);
      const s: SparkLook = { d: 0, a: 0, alpha: 0, len: 0 };
      for (let i = 0; i < 100; i++) for (let t = 0; t < 3; t += 0.29) expect(sparkAt(i, t, R, 2, 0.5, 1, s).d).toBeLessThanOrEqual(R); // its head; the streak trails inward
    }
  });
});
