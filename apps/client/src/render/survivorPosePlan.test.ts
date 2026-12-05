/**
 * Story 9.3 (AC 3, 4): the pose timeline on the game's state. The reload pose lasts exactly the event's reload time
 * (and follows the trained time), the swap lowers the weapon for swapS, swings and kicks play from the event, the
 * flame head turn holds 0.3 s (Q1), downed waves / slumps / reaches toward the reviver's side (Q6), revive cuts to
 * the hold (Q5). Every key a plan names exists in the family, and every arms picture name is a valid atlas name.
 */
import { describe, expect, it } from "vitest";
import { loadBalance } from "@topdown/shared";
import { isFrameName } from "./city/atlasLayout";
import { FAMILIES, KEYS, POSE_WEAPONS, familyOf, groupPictures, zGroups, weaponZ, zOf } from "./city/survivorPose";
import { SURV_POSE } from "./survivorPoseAnim";
import { shoeTurn, reviverSideOf, wrapAngle, clockFlame, clockReload, clockReset, clockShot, clockSwap, holdKey, newPoseClock, newPoseNow, poseAt, reloadSegs, type PoseInput } from "./survivorPosePlan";

const B = loadBalance();
const input = (weapon: string, nowS: number, o: Partial<PoseInput> = {}): PoseInput => ({
  weapon,
  status: "alive",
  nowS,
  timeMs: nowS * 1000,
  stats: B.weapons[weapon] as PoseInput["stats"],
  swapS: B.player.swapS,
  downedLeftS: 20,
  reviverSide: 0,
  reviverAngle: 0,
  pulsePeriodS: 0.8,
  ...o,
});

describe("Story 9.3: pose keys", () => {
  it("every weapon has a family; every key's arms pictures have atlas names; z rows exist for every key", () => {
    for (const w of POSE_WEAPONS) expect(FAMILIES).toContain(familyOf(w));
    for (const fam of FAMILIES) {
      for (const name of groupPictures(fam)) expect(isFrameName(name), name).toBe(true);
      for (const k of KEYS[fam]) {
        expect(zGroups(fam, k.id).length).toBeGreaterThan(0);
        expect(["over", "under"]).toContain(weaponZ(fam, k.id));
      }
    }
    for (const name of groupPictures("base")) expect(isFrameName(name), name).toBe(true);
  });

  it("layer order (page v2): pistol hands under the slide, rack over; axe and chainsaw hands over; hip weapons under the torso", () => {
    expect([zOf("pistol", "hold", "L"), zOf("pistol", "hold", "R")]).toEqual(["under", "under"]);
    expect(zOf("pistol", "rack", "L")).toBe("over");
    expect([zOf("axe", "guard", "L"), zOf("axe", "guard", "R")]).toEqual(["over", "over"]);
    expect(weaponZ("chainsaw", "hold")).toBe("under");
    expect(weaponZ("flame_ft", "hold")).toBe("under");
    expect(zOf("flame_ft", "valveA", "L")).toBe("top");
    expect(weaponZ("rifle", "hold")).toBe("over");
  });
});

describe("Story 9.3: pose timeline", () => {
  it("every reload plan names keys of its family and ends on the hold exactly at the reload time", () => {
    for (const w of POSE_WEAPONS) {
      const st = B.weapons[w] as { reloadS?: number; magazine?: number };
      if (!st.reloadS) continue;
      for (const T of [st.reloadS, st.reloadS * 0.8]) {
        const segs = reloadSegs(w, T, st);
        const ids = new Set(KEYS[familyOf(w)].map((k) => k.id));
        for (const s of segs) {
          expect(ids.has(s.a), `${w} ${s.a}`).toBe(true);
          if (s.b) expect(ids.has(s.b), `${w} ${s.b}`).toBe(true);
          expect(s.t1).toBeGreaterThanOrEqual(s.t0);
        }
        expect((segs[segs.length - 1] as { t1: number }).t1).toBeCloseTo(T, 6);
      }
    }
  });

  it("the reload pose lasts exactly the event's reloadS (trained time too), then the hold", () => {
    for (const [w, T] of [["assault_rifle", 2], ["assault_rifle", 1.6], ["shotgun", 2.5], ["gas_torch", 3]] as const) {
      const c = newPoseClock();
      const o = newPoseNow();
      clockReload(c, w, T, 10);
      poseAt(c, input(w, 10.05), o);
      expect(o.a.id).not.toBe("hold");
      poseAt(c, input(w, 10 + T - SURV_POSE.reloadEndS - 0.02), o);
      expect(o.a.id).not.toBe("hold");
      poseAt(c, input(w, 10 + T - 0.01), o);
      expect(o.a.id).toBe("hold");
      poseAt(c, input(w, 10 + T + 0.01), o);
      expect(o.a.id).toBe("hold");
      expect(o.hd).toBe(0);
    }
  });

  it("a swap lowers the weapon for swapS; a shot or a swap ends a reload's pose", () => {
    const c = newPoseClock();
    const o = newPoseNow();
    clockSwap(c, 5);
    expect(poseAt(c, input("pistol", 5.1), o).a.id).toBe("chest");
    expect(poseAt(c, input("pistol", 5 + B.player.swapS + 0.01), o).a.id).toBe("hold");
    clockReload(c, "pistol", 1, 6);
    clockShot(c, "pistol", 6.5, 3);
    expect(poseAt(c, input("pistol", 6.6), o).a.id).toBe("hold");
  });

  it("gun kicks peak on the shot's rise and settle; shotgun pumps between shots", () => {
    const c = newPoseClock();
    const o = newPoseNow();
    clockShot(c, "shotgun", 1, 1.2);
    expect(poseAt(c, input("shotgun", 1.035), o).kick).toBeCloseTo(0.22, 3);
    expect(poseAt(c, input("shotgun", 1.3), o).a.id).toBe("pump");
    expect(poseAt(c, input("shotgun", 1.6), o).kick).toBe(0);
  });

  it("melee: guard → strike → follow-through; a chained machete swing is the backhand", () => {
    const c = newPoseClock();
    const o = newPoseNow();
    expect(poseAt(c, input("fire_axe", 0.5), o).a.id).toBe(holdKey("axe"));
    clockShot(c, "fire_axe", 1, 1.4);
    expect(poseAt(c, input("fire_axe", 1.02), o).a.id).toBe("mid");
    expect(poseAt(c, input("fire_axe", 1.2), o).a.id).toBe("end");
    expect(poseAt(c, input("fire_axe", 1.6), o).a.id).toBe("guard");
    clockShot(c, "machete", 2, 2.5);
    expect(c.backhand).toBe(false);
    clockShot(c, "machete", 2.4, 2.5);
    expect(c.backhand).toBe(true);
    clockShot(c, "machete", 2.8, 2.5);
    expect(c.backhand).toBe(false);
  });

  it("Q1: the flame head turn holds 0.3 s after the flame stops", () => {
    const c = newPoseClock();
    const o = newPoseNow();
    clockFlame(c, true, 1);
    expect(poseAt(c, input("flamethrower", 1.5), o).hd).toBeCloseTo(SURV_POSE.flameHead, 6);
    clockFlame(c, false, 2);
    expect(poseAt(c, input("flamethrower", 2.25), o).hd).toBeCloseTo(SURV_POSE.flameHead, 6);
    expect(poseAt(c, input("flamethrower", 2.35), o).hd).toBe(0);
  });

  it("downed: waves on the ring's beat, slumps in the last 5 s, reaches toward the reviver's side (Q6); revive cuts to the hold (Q5)", () => {
    const c = newPoseClock();
    const o = newPoseNow();
    poseAt(c, input("pistol", 3, { status: "downed", timeMs: 0 }), o);
    expect(o.fam).toBe("down");
    expect([o.a.id, o.b?.id]).toEqual(["waveA", "waveB"]);
    poseAt(c, input("pistol", 3, { status: "downed", timeMs: 1700 }), o);
    expect(o.a.id).toBe("waveB");
    expect(poseAt(c, input("pistol", 3, { status: "downed", downedLeftS: 0.5 }), o).a.id).toBe("slump");
    c.reviveAt = 3;
    expect(poseAt(c, input("pistol", 4, { status: "downed", reviverSide: 1, reviverAngle: 0.5 }), o).a.id).toBe("reach");
    expect(o.hd).toBeCloseTo(0.5, 6);
    expect(poseAt(c, input("pistol", 4, { status: "downed", reviverSide: -1, reviverAngle: -2 }), o).a.id).toBe("reachL");
    expect(o.hd).toBeCloseTo(-SURV_POSE.reviveHeadMax, 6);
    clockReset(c);
    expect(poseAt(c, input("pistol", 4.1), o).a.id).toBe("hold");
  });

  it("allocates nothing per frame once warm (the same output object, cached plans)", () => {
    const c = newPoseClock();
    const o = newPoseNow();
    clockReload(c, "assault_rifle", 2, 0);
    const r = poseAt(c, input("assault_rifle", 0.5), o);
    expect(r).toBe(o);
  });
});

describe("Story 9.3 review M1: the shoes' travel angle wraps across ±π", () => {
  it("facing 170°, walking −170° is +20° off the facing (not −340°); a sweep across the seam stays within (−π, π]", () => {
    const d = (deg: number): number => (deg * Math.PI) / 180;
    expect(wrapAngle(d(-170) - d(170))).toBeCloseTo(d(20), 9);
    expect(wrapAngle(d(170) - d(-170))).toBeCloseTo(d(-20), 9);
    for (let f = -180; f <= 180; f += 0.01) {
      const w = wrapAngle(d(f + 5) - d(f)); // walking 5° left of wherever we face (wrapped facing)
      expect(w).toBeCloseTo(d(5), 6);
      const raw = Math.atan2(Math.sin(d(f + 5)), Math.cos(d(f + 5))) - Math.atan2(Math.sin(d(f)), Math.cos(d(f)));
      const v = wrapAngle(raw);
      expect(v).toBeGreaterThan(-Math.PI);
      expect(v).toBeLessThanOrEqual(Math.PI);
      expect(v).toBeCloseTo(d(5), 6);
    }
  });
});

describe("Story 9.3 review L4 + L5", () => {
  it("L4: revived mid-reload, the reload pose resumes for the time the sim still counts; with none running, the hold", () => {
    const c = newPoseClock();
    const o = newPoseNow();
    clockReload(c, "assault_rifle", 2, 10);
    expect(poseAt(c, input("assault_rifle", 10.5, { status: "downed" }), o).fam).toBe("down"); // downed shows the downed pose
    clockReset(c); // revived at 11 s: 1 s of reload left
    expect(poseAt(c, input("assault_rifle", 11), o).a.id).not.toBe("hold");
    expect(poseAt(c, input("assault_rifle", 12.01), o).a.id).toBe("hold");
  });

  it("L5: the reach side switches only past ±0.15 rad of straight ahead / behind (no flicker in front or behind)", () => {
    let side = reviverSideOf(0, 0.01);
    expect(side).toBe(1);
    for (const a of [-0.1, 0.1, -0.14, Math.PI - 0.1, -Math.PI + 0.1]) {
      side = reviverSideOf(side, a);
      expect(side, `${a}`).toBe(1);
    }
    expect(reviverSideOf(1, -0.2)).toBe(-1);
    expect(reviverSideOf(-1, 0.1)).toBe(-1);
    expect(reviverSideOf(-1, 0.2)).toBe(1);
    expect(reviverSideOf(-1, Math.PI - 0.1)).toBe(-1);
  });
});

describe("Story 9.3 review L8: kicks as the page", () => {
  it("SMG falls in 0.075 s and the kick is the max of the running kicks (the previous shot's tail counts)", () => {
    const c = newPoseClock();
    const o = newPoseNow();
    clockShot(c, "smg", 1, 12);
    expect(poseAt(c, input("smg", 1 + 0.02 + 0.075 + 0.001), o).kick).toBe(0); // done after rise + 0.075
    clockShot(c, "pistol", 2, 3);
    clockShot(c, "pistol", 2.05, 3); // a second shot 50 ms later: the first is still falling
    const first = 0.1 * (1 - (0.06 - 0.03) / 0.15) ** 2; // the first shot's kick at 2.06
    const second = 0.1 * (0.01 / 0.03); // the second's, still rising
    expect(poseAt(c, input("pistol", 2.06), o).kick).toBeCloseTo(Math.max(first, second), 6);
  });
});

describe("Story 9.3 re-review R1-L2: the shoes don't flip when backpedalling", () => {
  const d = (deg: number): number => (deg * Math.PI) / 180;
  it("forward and strafe as before (half the travel angle); straight back keeps the toes on the facing", () => {
    expect(shoeTurn(0)).toBe(0);
    expect(shoeTurn(d(-90))).toBeCloseTo(d(-45), 9); // the page's strafe
    expect(shoeTurn(d(40))).toBeCloseTo(d(20), 9);
    expect(shoeTurn(Math.PI)).toBeCloseTo(0, 9);
    expect(shoeTurn(-Math.PI)).toBeCloseTo(0, 9);
  });

  it("stateful 0.01° sweep with oscillation across ±π and ±π/2: the shoes never turn more than half the step", () => {
    // the aim jitters round straight behind / straight sideways while the survivor moves: the travel angle d (wrapped as
    // PlayerView does) oscillates ±3° round each seam, advancing 0.01° per frame; each frame's shoe turn is compared
    // with the frame before (the stateful check: a flip is a jump between consecutive frames)
    for (const seam of [180, -180, 90, -90, 0]) {
      let prevTurn = Number.NaN;
      let prevD = Number.NaN;
      for (let k = 0; k <= 6000; k++) {
        const raw = seam + 3 * Math.sin(k / 150) + (k % 600) * 0.01 - 3; // oscillation + a slow 0.01° drift
        const dd = wrapAngle(d(raw));
        const turn = shoeTurn(dd);
        if (!Number.isNaN(prevTurn)) {
          const step = Math.abs(wrapAngle(dd - prevD));
          expect(Math.abs(turn - prevTurn), `seam ${seam}° at ${raw.toFixed(2)}°`).toBeLessThanOrEqual(0.5 * step + 1e-9);
        }
        prevTurn = turn;
        prevD = dd;
      }
    }
  });
});
