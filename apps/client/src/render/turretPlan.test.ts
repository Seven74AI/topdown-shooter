/** Story 14.6: the game's timing functions against the approved plan's own (`docs/art/14-6/src/plan.ts`). */
import { describe, expect, it } from "vitest";
import { BITES, DIE_AT, NUM, PLACE_AT, REST, UP_AT, brassAt as planBrass, looksOf, piecesAt as planPieces, planAt, shotsOf } from "../../../../docs/art/14-6/src/plan";
import { TURRET, brassAt, kickAt, lookOf, partOf, piecesAt, placeLight, tryTurn, upgradeArm, upgradeLift, upgradeLight, upgradeLook, watchTurn, wreckAlpha } from "./turretPlan";

const times = (from: number, to: number): number[] => Array.from({ length: 401 }, (_, i) => from + ((to - from) * i) / 400);

describe("Story 14.6: the turrets' plan", () => {
  it("keeps the plan's numbers", () => {
    expect(TURRET.angles).toBe(NUM.angles);
    expect(TURRET.gunTurnRate).toBe(NUM.gunTurnRate);
    for (const k of ["part", "light", "recoil", "brass", "place", "upgrade", "hurt", "destroy", "bar"] as const) for (const [n, v] of Object.entries(TURRET[k])) if (n in NUM[k]) expect(v, `${k}.${n}`).toBe((NUM[k] as Record<string, number>)[n]);
  });

  it("the same look and part as the plan for every turret, half and half", () => {
    const n = [0, 0, 0, 0];
    for (let id = 1; id <= 4000; id++) {
      expect({ look: lookOf(id), part: partOf(id) }).toEqual(looksOf(id));
      const k = lookOf(id) * 2 + partOf(id);
      n[k] = (n[k] as number) + 1;
    }
    for (const c of n) expect(c / 4000).toBeCloseTo(0.25, 1);
  });

  it("the first five turrets of a run already show both looks and both parts", () => {
    const five = [1, 2, 3, 4, 5];
    expect([new Set(five.map(lookOf)).size, new Set(five.map(partOf)).size]).toEqual([2, 2]); // before the second mix: five patrol cars, then five drum lids
  });

  it("watching, firing, placing, upgrading: the plan's angles, slides, heights and light at every moment", () => {
    for (const part of [0, 1] as const) {
      for (const t of times(0, 6)) expect(REST + watchTurn(part, t)).toBeCloseTo(planAt(0, part, "idle", t).brain, 9);
      for (const t of times(0, 2)) expect(kickAt(planAt(0, part, "fire", t).shot)).toBeCloseTo(planAt(0, part, "fire", t).kick, 9);
      for (const t of times(PLACE_AT + 0.001, 1.4)) {
        const s = planAt(0, part, "place", t);
        expect(REST + tryTurn(s.landed)).toBeCloseTo(s.gun, 9);
        expect(TURRET.light.watch * placeLight(s.landed)).toBeCloseTo(s.light, 9);
      }
      for (const t of times(UP_AT + 0.001, 1.8)) {
        const s = planAt(0, part, "upgrade", t);
        expect([upgradeArm(s.upgraded), upgradeLift(s.upgraded), upgradeLight(s.upgraded), REST + upgradeLook(s.upgraded)].map((v) => v.toFixed(9))).toEqual([s.arm, s.partLift, s.light, s.brain].map((v) => v.toFixed(9)));
      }
    }
    expect(BITES.length).toBeGreaterThan(0);
  });

  it("the wreck's pieces and the spent cases", () => {
    const o = { gap: 0, gx: 0, gy: 0, ga: 0, px: 0, py: 0, pa: 0 };
    for (const x of times(0, 4.4)) for (const a of [0, 2.7]) {
      const w = planPieces(a, x);
      piecesAt(o, a, x);
      [[o.gap, w.gap], [o.gx, w.gun[0]], [o.gy, w.gun[1]], [o.ga, w.gun[2]], [o.px, w.part[0]], [o.py, w.part[1]], [o.pa, w.part[2]]].forEach(([g, p]) => expect(g).toBeCloseTo(p as number, 9));
      expect(wreckAlpha(x)).toBeCloseTo(planAt(0, 0, "destroy", DIE_AT + x).wreck, 9);
    }
    const c = { x: 0, y: 0, r: 0, k: 0, alpha: 0 };
    const shot = shotsOf("fire")[0] as { t: number; a: number; dist: number };
    for (const age of times(0, TURRET.brass.flyS + TURRET.brass.stayS)) {
      const w = planBrass(shot, 3, shot.t + age);
      brassAt(c, shot.a, 3, age);
      if (w) for (const [g, p] of [[c.x, w.x], [c.y, w.y], [c.r, w.r], [c.k, w.k], [c.alpha, w.a]] as const) expect(g).toBeCloseTo(p, 6);
    }
  });
});
