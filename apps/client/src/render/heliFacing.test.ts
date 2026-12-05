import { describe, expect, it } from "vitest";
import { DESCEND_S, HELI_LIGHT, HELI_YAW, BEAM_R_M, BEAM_SWEEP_HZ, heliFacing, heliLight, heliPose, type HeliFacing, type HeliLight, type HeliPose } from "./heliPose";

const D2R = Math.PI / 180;
const pose = (): HeliPose => ({ phase: "gone", dx: 0, dy: 0, scale: 1, alpha: 0 });
const face = (): HeliFacing => ({ yaw: 0, rate: 0, bank: 0 });
const light = (): HeliLight => ({ on: false, x: 0, y: 0, r: 0, a: 0 });
const FLY_DX = 30;
const FLY_S = 8;
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Story 9.2 (Q8, Q10, LS-A, Q7): the helicopter faces where it goes; the searchlight comes from its nose. */
describe("heliFacing (Q8)", () => {
  it("settles 200° → 180° over the descent, holds 180° on the pad (the door south)", () => {
    expect(heliFacing(0, 0, -1, false, FLY_DX, face()).yaw).toBeCloseTo(HELI_YAW.approachDeg * D2R);
    expect(heliFacing(DESCEND_S / 2, 0, -1, false, FLY_DX, face()).yaw).toBeCloseTo(190 * D2R);
    expect(heliFacing(DESCEND_S + 5, 0, -1, false, FLY_DX, face()).yaw).toBeCloseTo(Math.PI);
  });

  it("an Extract turns right through north onto the exit track in 1.4 s, then the nose leads the motion (start, middle, end)", () => {
    const left = 20;
    const exit = Math.atan2(-11, FLY_DX);
    let prev = Math.PI;
    for (let t = 0; t <= HELI_YAW.turnS; t += 0.01) {
      const y = heliFacing(left + t, 0, left, true, FLY_DX, face()).yaw;
      expect(y).toBeGreaterThanOrEqual(prev - 1e-9); // increasing screen angle = a right turn (via north from west)
      prev = y;
    }
    expect(wrap(heliFacing(left + HELI_YAW.turnS, 0, left, true, FLY_DX, face()).yaw - exit)).toBeCloseTo(0);
    // after the turn: the heading points along the motion of 12.2's path
    for (const t of [2, 4, 6.5]) {
      const a = heliPose(left + t, 0, left, true, pose(), FLY_S, FLY_DX);
      const b = heliPose(left + t + 0.01, 0, left, true, pose(), FLY_S, FLY_DX);
      const motion = Math.atan2(b.dy - a.dy, b.dx - a.dx);
      expect(Math.abs(wrap(heliFacing(left + t, 0, left, true, FLY_DX, face()).yaw - motion))).toBeLessThan(0.02);
    }
  });

  it("a Stay lift-off keeps the pad heading; the bank is capped at 12°", () => {
    expect(heliFacing(21, 0, 20, false, FLY_DX, face()).yaw).toBeCloseTo(Math.PI);
    let max = 0;
    for (let t = 0; t < 2; t += 0.01) max = Math.max(max, Math.abs(heliFacing(20 + t, 0, 20, true, FLY_DX, face()).bank));
    expect(max).toBeLessThanOrEqual(HELI_YAW.bankMaxDeg * D2R + 1e-9);
    expect(max).toBeGreaterThan(5 * D2R);
  });
});

describe("heliLight (Q10, LS-A, Q7)", () => {
  it("flying: the pool sweeps ±40° round the heading, 6 m out, once every 2 s", () => {
    const p = heliPose(0.5, 0, -1, false, pose());
    expect(BEAM_SWEEP_HZ).toBe(0.5);
    let lo = 9;
    let hi = -9;
    for (let t = 0; t < 2; t += 0.005) {
      const l = heliLight(t, -100, -1, { ...p, phase: "descending" }, Math.PI, light());
      const a = wrap(Math.atan2(l.y - p.dy, l.x - p.dx) - Math.PI);
      lo = Math.min(lo, a);
      hi = Math.max(hi, a);
      expect(Math.hypot(l.x - p.dx, l.y - p.dy)).toBeCloseTo(HELI_LIGHT.reachM);
      expect(l.r).toBe(BEAM_R_M);
    }
    expect(hi * 180 / Math.PI).toBeCloseTo(40, 0);
    expect(lo * 180 / Math.PI).toBeCloseTo(-40, 0);
    const a0 = heliLight(0.3, -100, -1, { ...p, phase: "descending" }, Math.PI, light());
    const a2 = heliLight(2.3, -100, -1, { ...p, phase: "descending" }, Math.PI, light());
    expect(a2.x).toBeCloseTo(a0.x);
    expect(a2.y).toBeCloseTo(a0.y);
  });

  it("on the pad (LS-A): a steady 1.5 m pool on the boarding area south of the door; off during the Extract fly-out", () => {
    const p = heliPose(10, 0, -1, false, pose());
    const a = heliLight(10, 0, -1, p, Math.PI, light());
    const b = heliLight(11.3, 0, -1, p, Math.PI, light());
    expect([a.x, a.y, a.r]).toEqual([b.x, b.y, b.r]);
    expect(a.x).toBeCloseTo(-0.4); // beside the crew chief (stands at −0.6, 2.1)
    expect(a.y).toBeCloseTo(2.4);
    expect(a.r).toBe(HELI_LIGHT.doorR);
    expect(a.on).toBe(true);
    const f = heliPose(22, 0, 20, true, pose(), FLY_S, FLY_DX);
    expect(heliLight(22, 0, 20, f, 0, light()).on).toBe(false);
  });
});
