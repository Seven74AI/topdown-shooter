import { describe, expect, it } from "vitest";
import { CHIP_LIFE_S, DustFalls, SOUND_LATE_S, FALL_BIG, FALL_CHIPS, FALL_CHIPS_LOW, PUFF_LIFE_S, type ChipLook, type PuffLook } from "./dustFalls";
import { mulberry32 } from "./ruinsArt";
import { FX_WIND } from "../fx/fxKitCore";

/** Story 9.20 (AC 3, RD-G; B4): the Ruins' falls — chips first, dust only from a landing, the sound on the landing. */
const DT = 1 / 60;
const chip: ChipLook = { x: 0, y: 0, size: 0, alpha: 0, sx: 0, sy: 0, sSize: 0, sAlpha: 0 };
const puff: PuffLook = { x: 0, y: 0, w: 0, h: 0, alpha: 0 };
const puffsShown = (f: DustFalls): number => {
  let n = 0;
  for (let i = 0; i < f.maxPuffs; i++) if (f.puff(i, puff)) n++;
  return n;
};
const chipsShown = (f: DustFalls): number => {
  let n = 0;
  for (let i = 0; i < f.maxChips; i++) if (f.chip(i, chip)) n++;
  return n;
};
/** The earliest a big chip of the fall lands (s from the spawn). */
function firstLanding(f: DustFalls): number {
  let t = Infinity;
  for (let i = 0; i < f.maxChips; i++) if (f.cLive[i] && f.cBig[i]) t = Math.min(t, (f.cFall[i] as number) - (f.cAge[i] as number));
  return t;
}

describe("Story 9.20: DustFalls (RD-G)", () => {
  it("a fall is 3 big + 5 small chips; no dust before a big chip lands, then 3 puffs where they hit", () => {
    const f = new DustFalls(40, 60, mulberry32(7));
    f.spawn(10, 5, 0);
    let live = 0;
    for (let i = 0; i < f.maxChips; i++) live += f.cLive[i] as number;
    expect(live).toBe(FALL_CHIPS);
    let big = 0;
    for (let i = 0; i < f.maxChips; i++) big += f.cLive[i] && f.cBig[i] ? 1 : 0;
    expect(big).toBe(FALL_BIG);
    // the chips fall from above their landing point (accelerating), the dust waits
    f.step(0.05, () => {});
    expect(chipsShown(f)).toBeGreaterThan(0);
    expect(puffsShown(f)).toBe(0);
    let firstPuffT = -1;
    let landedT = -1;
    for (let t = 0.05; t < 1; t += DT) {
      for (let i = 0; i < f.maxChips; i++) if (landedT < 0 && f.cBig[i] && f.cLive[i] && (f.cAge[i] as number) >= (f.cFall[i] as number)) landedT = t;
      if (firstPuffT < 0 && puffsShown(f) > 0) firstPuffT = t;
      f.step(DT, () => {});
    }
    expect(landedT).toBeGreaterThan(0.25);
    expect(firstPuffT).toBeGreaterThanOrEqual(landedT - 1e-9); // dust only once a chip has landed
    expect(firstPuffT).toBeLessThan(landedT + 2 * DT);
    for (let t = 0; t < 0.6; t += DT) f.step(DT, () => {});
    expect(puffsShown(f)).toBe(3);
    // each puff rises at a big chip's landing point and drifts DOWNWIND (the street's one wind), never round
    for (let i = 0; i < f.maxPuffs; i++) {
      if (!f.puff(i, puff)) continue;
      const dx = puff.x - (f.pX[i] as number);
      const dy = puff.y - (f.pY[i] as number);
      expect(dx * FX_WIND.x + dy * FX_WIND.y).toBeGreaterThan(0);
      expect(dx * FX_WIND.y - dy * FX_WIND.x).toBeCloseTo(0, 6);
      expect(puff.w).toBeGreaterThan(puff.h); // stretched along the wind
      expect(puff.alpha).toBeLessThanOrEqual(0.36);
    }
    for (let t = 0; t < CHIP_LIFE_S + PUFF_LIFE_S; t += DT) f.step(DT, () => {});
    expect(f.live).toBe(0);
  });

  it("chips accelerate as they fall (not an ease-out from the top) and their shadows close in", () => {
    const f = new DustFalls(4, 8, mulberry32(3));
    f.spawn(0, 0, 0);
    const heights: number[] = [];
    const shadowGaps: number[] = [];
    let i0 = -1;
    for (let t = 0; t < 0.6; t += 0.02) {
      f.step(0.02, () => {});
      if (i0 < 0) for (let i = 0; i < f.maxChips; i++) if (f.chip(i, chip)) i0 = i;
      if (i0 >= 0 && f.chip(i0, chip)) {
        heights.push((f.cY[i0] as number) - chip.y);
        shadowGaps.push(Math.hypot(chip.sx - chip.x, chip.sy - chip.y));
      }
    }
    const drop1 = (heights[0] as number) - (heights[2] as number);
    const drop2 = (heights[3] as number) - (heights[5] as number);
    expect(drop2).toBeGreaterThan(drop1);
    expect(shadowGaps[shadowGaps.length - 1] as number).toBeLessThan(shadowGaps[0] as number);
  });

  it("B4: one debris_fall per fall, on its first big chip's landing (not the spawn); the burst's falls are silent", () => {
    const f = new DustFalls(40, 60, mulberry32(11));
    const pans: number[] = [];
    const play = (p: number) => pans.push(p);
    f.spawn(3, 3, 0.4);
    f.step(DT, play);
    expect(pans).toEqual([]); // not on the spawn
    const probe = new DustFalls(40, 60, mulberry32(11));
    probe.spawn(3, 3, 0.4);
    const land = firstLanding(probe);
    let heardAt = -1;
    for (let t = DT; t < 2; t += DT) {
      f.step(DT, play);
      if (heardAt < 0 && pans.length > 0) heardAt = t + DT;
    }
    expect(pans.map((p) => +p.toFixed(5))).toEqual([0.4]); // once, panned as before
    expect(Math.abs(heardAt - land)).toBeLessThan(3 * DT);
    f.spawn(5, 5, Number.NaN); // a collapse-burst fall
    for (let t = 0; t < 2; t += DT) f.step(DT, play);
    expect(pans.length).toBe(1);
    expect(f.sounds).toBe(1);
    expect(f.falls).toBe(2);
  });

  it("?fx=low: 4 chips per fall (the 3 big ones still drive the 3 puffs); a full pool skips, never steals", () => {
    const low = new DustFalls(20, 30, mulberry32(5), true);
    low.spawn(0, 0, 0);
    let n = 0;
    for (let i = 0; i < low.maxChips; i++) n += low.cLive[i] as number;
    expect(n).toBe(FALL_CHIPS_LOW);
    const tiny = new DustFalls(3, 8, mulberry32(5));
    tiny.spawn(0, 0, 0);
    tiny.spawn(1, 1, 0);
    expect(tiny.live).toBe(8 + 3);
  });

  it("review N2: after a long frame (hitch, woken tab) landings more than 0.25 s late are dropped, not played in a burst", () => {
    const f = new DustFalls(40, 60, mulberry32(9));
    const pans: number[] = [];
    for (let k = 0; k < 8; k++) f.spawn(k, 0, 0.1 * k);
    f.step(2, (p) => pans.push(p)); // 2 s at once: every landing is ≥ 1.5 s late
    expect(pans).toEqual([]);
    expect(f.sounds).toBe(0);
    // a landing only a little late (one slow frame) still plays
    const g = new DustFalls(40, 60, mulberry32(9));
    g.spawn(0, 0, 0.5);
    let played = 0;
    g.step(0.45 + SOUND_LATE_S / 2, () => played++);
    expect(played).toBe(1);
  });
});

