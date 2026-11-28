import { describe, expect, it } from "vitest";
import { chargeLaneProgress, chargeStopTick } from "./bossTelegraph";
import { BITS_S, BD, BOSS_DEPTH, CL, SD, SD_RIM, TH, TH_RIM, bitAt, billowSize, chevronCount, displayLevel, flare, headAngle, litTicks, ringSegBox, sparkAt, sparkCount, tickAlpha, tickAngle, type BitLook, type SparkLook } from "./bossWarnLook";

/** Story 9.21: the photoreal warnings' pure geometry (SD-A, TH-R, CL-A, CR-R, P1-G, BD-R). */
describe("Story 9.21: the Behemoth's warnings as light", () => {
  it("the dial: floor(p × 72) ticks lit for the slam, floor(p × 48) for the throw, all of them on the hit; clockwise from the top", () => {
    for (let k = 0; k <= 1000; k++) {
      const p = k / 1000;
      expect(litTicks(p, SD.ticks)).toBe(Math.floor(p * 72));
      expect(litTicks(p, TH.ticks)).toBe(Math.floor(p * 48));
    }
    expect(litTicks(1, 72)).toBe(72);
    expect(litTicks(1.2, 48)).toBe(48);
    expect(litTicks(-0.1, 48)).toBe(0);
    expect(tickAngle(0, 72)).toBeCloseTo(-Math.PI / 2);
    expect(tickAngle(18, 72)).toBeCloseTo(0); // a quarter turn: 3 o'clock (clockwise on screen, y down)
    // the head rides the same clock: at p it sits where tick p × n would be
    for (const p of [0, 0.25, 0.5, 0.731]) expect(headAngle(p)).toBeCloseTo(tickAngle(p * 72, 72));
  });

  it("fresh ticks glow hot, older ones cool to an ember over a quarter turn (SD-A 18 of 72, TH-R 12 of 48)", () => {
    expect(tickAlpha(53, 0.75, 72, SD.cool, 1)).toBeGreaterThan(0.9);
    expect(tickAlpha(0, 0.75, 72, SD.cool, 1)).toBeCloseTo(0.5);
    expect(tickAlpha(10, 1, 48, TH.cool, 1)).toBeCloseTo(0.5);
    expect(tickAlpha(47, 47.5 / 48, 48, TH.cool, 0.5)).toBeGreaterThan(0.45);
  });

  it("the release flare: 1 on the hit, out after the boss's 0.15 s flash, nothing before", () => {
    expect(flare(-0.01)).toBe(0);
    expect(flare(0)).toBe(1);
    expect(flare(0.075)).toBeCloseTo(0.5);
    expect(flare(0.15)).toBe(0);
    expect(flare(1)).toBe(0);
  });

  it("the light stays at its warning's edge: the rims' bloom crosses 4.5 m / 3 m by ≤ 0.35 m; ticks and sparks inside", () => {
    const sd = ringSegBox(SD_RIM);
    expect(sd.x0 + sd.w).toBeLessThanOrEqual(4.5 + 0.35 + 1e-9);
    expect(sd.w).toBeCloseTo(1.83, 1); // ≈ 1.8 × 3.9 m
    expect(sd.h).toBeCloseTo(3.9, 1);
    expect(8 * sd.w * sd.h).toBeCloseTo(57, 0); // ≈ 57 m² of ADD (today's full disc: ≈ 83)
    const th = ringSegBox(TH_RIM);
    expect(th.x0 + th.w).toBeLessThanOrEqual(3 + 0.3 + 1e-9);
    const s: SparkLook = { d: 0, a: 0, alpha: 0, len: 0 };
    for (let i = 0; i < 100; i++)
      for (let t = 0; t < 4; t += 0.37) {
        sparkAt(i, t, 4.5, 2, 0.6, 1, s);
        expect(s.d).toBeLessThanOrEqual(4.5);
        expect(s.d).toBeGreaterThanOrEqual(4.5 - (4.5 - 2) * SD.sparkDrift - 1e-9);
        expect(s.alpha).toBeGreaterThanOrEqual(0);
      }
    // tick inset: the dial sits inside the rim
    const k = 4.5 / 252;
    expect(4.5 - (SD.insetPx + SD.insetMinorPx) * k + SD.minorM / 2).toBeLessThan(4.5);
  });

  it("sparks: 30 → 100 over the windup, halved with ?fx=low", () => {
    expect(sparkCount(0, false)).toBe(30);
    expect(sparkCount(1, false)).toBe(100);
    expect(sparkCount(1, true)).toBe(50);
  });

  it("CL-A: the sweep's front reaches the lane's end exactly as the rush starts (the hit tick), not before", () => {
    const look = { progress: 0, visible: false, alpha: 0 };
    const L = 12;
    const front = (p: number): number => L * p - CL.frontM / 2 + CL.frontM / 2; // the front's leading edge
    chargeLaneProgress(119, 100, 120, chargeStopTick(120, 8, 12), look);
    expect(front(look.progress)).toBeLessThan(L);
    chargeLaneProgress(120, 100, 120, chargeStopTick(120, 8, 12), look);
    expect(front(look.progress)).toBeCloseTo(L);
    expect(chevronCount(14)).toBeLessThanOrEqual(6);
    expect(chevronCount(14)).toBeGreaterThan(0);
  });

  it("bits stay within their reach and are gone by 0.55 s", () => {
    const b: BitLook = { x: 0, y: 0, hop: 0, size: 0, rot: 0, fade: 0 };
    for (let i = 0; i < 9; i++)
      for (let t = 0; t <= BITS_S; t += 0.05) {
        bitAt(i, 40, t, TH.bitsReachM, b);
        expect(Math.hypot(b.x, b.y)).toBeLessThanOrEqual(TH.bitsReachM * 1.1 + 1e-9);
      }
    bitAt(0, 40, BITS_S, 2.4, b);
    expect(b.fade).toBeCloseTo(0);
  });

  it("P1-G: steady during a warning, building 80 → 100 %; the failing-display flicker only while it walks", () => {
    expect(displayLevel(0, 0.45)).toBeCloseTo(0.8);
    expect(displayLevel(1, 0.45)).toBeCloseTo(1);
    expect(displayLevel(0.5, 0.45)).toBeCloseTo(0.9);
    expect(displayLevel(-1, 0.45)).toBe(0.45);
  });

  it("BD-R: a billow is never turned: wide across its motion (× 1.4), short along it (× 0.85); a still puff stays round", () => {
    const o = { w: 0, h: 0 };
    billowSize(1, 3, 0, o);
    expect(o.w).toBeCloseTo(BD.along);
    expect(o.h).toBeCloseTo(BD.across);
    billowSize(1, 0, -2, o);
    expect(o.w).toBeCloseTo(BD.across);
    expect(o.h).toBeCloseTo(BD.along);
    billowSize(2, 0, 0, o);
    expect(o.w).toBe(2);
    expect(o.h).toBe(2);
  });

  it("BD-R depths: decals < dust < bits < body < grit", () => {
    const body = BOSS_DEPTH.body;
    expect(BOSS_DEPTH.decal).toBeLessThan(body + BD.dustDz);
    expect(body + BD.dustDz).toBeLessThan(body);
    expect(body + BD.bitsDz).toBeLessThan(body);
    expect(body + BD.dustDz).toBeLessThan(body + BD.bitsDz);
    expect(body + BD.gritDz).toBeGreaterThan(body);
  });
});

import { bitsLive } from "./bossWarnLook";

/** Review L5 (Story 9.21): no bits drawn without a clock (online, before the server clock is ready). */
describe("Story 9.21 review L5: bits need a real time", () => {
  it("live only from the impact to 0.55 s; never on NaN / ±Infinity", () => {
    expect(bitsLive(0)).toBe(true);
    expect(bitsLive(BITS_S)).toBe(true);
    expect(bitsLive(-0.01)).toBe(false);
    expect(bitsLive(BITS_S + 0.01)).toBe(false);
    expect(bitsLive(Number.NaN)).toBe(false);
    expect(bitsLive(Number.POSITIVE_INFINITY)).toBe(false);
    expect(bitsLive(Number.NEGATIVE_INFINITY)).toBe(false);
  });
});
