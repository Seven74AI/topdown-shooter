import { describe, expect, it } from "vitest";
import { loadBalance } from "../../config/balance";
import { createWorld } from "../../core/world";
import { applyDecayStage } from "../../decay/applyDecayStage";
import type { DistrictMap, MapBox } from "../districtMap";
import * as C from "./checkCity";
import { pickCity } from "./pickCity";

/** Story 11.2: every check catches the fault it is for (a fair city with one thing broken). */
const balance = loadBalance();
const { map } = pickCity(1, balance);
const box = (name: string, minX: number, minY: number, maxX: number, maxY: number): MapBox => ({ name, minX, minY, maxX, maxY });
const wall = (...b: MapBox[]): DistrictMap => ({ ...map, solids: [...map.solids, ...b] });
const at = (m: DistrictMap, stage = 1, mask = 0) => {
  const w = createWorld({ balance, seed: 0, map: m, systems: { waves: () => {} } });
  if (stage > 1) applyDecayStage(w, stage, mask);
  return w;
};
const north = map.bossEntries.find((e) => e.name === "street_north")!;

describe("Story 11.2: checkCity", () => {
  it("the fair city passes them all", () => {
    expect(C.checkCity(map, balance)).toEqual([]);
  });

  it("A, B, F, anchors: a wall across the north street seals its end", () => {
    const w = at(wall(box("seal", 0, 6, 70, 6.5)));
    expect([C.checkSealed(w), C.checkSpawnsReach(w), C.checkNoTraps(w), C.checkAnchors(w)]).toEqual([false, false, false, false]);
  });

  it("A: a pocket only one late decay stage closes is found", () => {
    const m: DistrictMap = { ...map, decay: [...map.decay, { ...box("late", 0, 6, 70, 6.5), stage: 4, action: "block", kind: "", target: "", radiusM: 0, variant: -1 }] };
    expect(C.checkSealed(at(m, 3))).toBe(true);
    expect(C.checkCity(m, balance)).toContain("A");
  });

  it("C: a box, a later mutation, a fire or a spawn in the start area", () => {
    expect(C.checkStartArea(map, balance)).toBe(true);
    const b = box("x", 33, 33, 34, 34);
    expect(C.checkStartArea(wall(b), balance)).toBe(false);
    for (const action of ["add", "block", "ignite"] as const) {
      const d = { ...b, stage: 3, action, kind: action === "add" ? ("car" as const) : ("" as const), target: "", radiusM: 0, variant: -1 };
      expect(C.checkStartArea({ ...map, decay: [d] }, balance), action).toBe(false);
    }
    expect(C.checkStartArea({ ...map, spawnPoints: [{ name: "s", x: 32, y: 35, minStage: 4, kind: "manhole", jitterAxis: "x" }] }, balance)).toBe(false);
    expect(C.checkTeamStart(at(map))).toBe(true);
  });

  it("D: an open 15 × 15 m square", () => {
    const open = { ...map, solids: map.solids.filter((s) => s.maxX < 20 || s.minX > 50), cover: [] };
    expect(C.checkCover(at(open))).toBe(false);
  });

  it("E and G: chokes are counted, a 2.5 m street is refused", () => {
    expect(C.checkChokes({ ...map, solids: [] })).toBe(false);
    const two = (gap: number): DistrictMap => ({ ...map, solids: [{ ...box("a", 0, 0, 20, 20), building: true }, { ...box("b", 20 + gap, 0, 50, 20), building: true }] });
    expect(C.checkStreetWidth(two(3))).toBe(true);
    expect(C.checkStreetWidth(two(2.5))).toBe(false);
  });

  it("anchors: 0 or 2 pads, a pad too far west or off centre, 3 entries, a box in the pad's circle", () => {
    const spots = map.eventSpots;
    const pad = spots.find((s) => s.kind === "evac_pad")!;
    const plan = (eventSpots: DistrictMap["eventSpots"]) => C.checkAnchorPlan({ ...map, eventSpots });
    expect(plan(spots)).toBe(true);
    expect(plan(spots.filter((s) => s !== pad))).toBe(false);
    expect(plan([...spots, { ...pad, name: "pad_2" }])).toBe(false);
    expect(plan(spots.map((s) => (s === pad ? { ...pad, x: 28 } : s)))).toBe(false);
    expect(C.checkAnchorPlan({ ...map, bossEntries: map.bossEntries.slice(1) })).toBe(false);
    expect(C.checkAnchors(at(wall(box("near_pad", 37.5, 35, 38, 35.5))))).toBe(false);
  });

  it("anchors: an entry less than 4 m clear", () => {
    expect(C.checkAnchors(at(wall(box("post", north.x + 1, 0, north.x + 1.5, 0.5))))).toBe(false);
  });

  it("the layouts checked cover every mask a run can have (the ones skipped have the same walls and spawns)", () => {
    const cases = C.cityCases(map);
    expect(new Set(cases.map((c) => c.stage))).toEqual(new Set([1, 2, 3, 4])); // stage 5 adds nothing (6.4 D6)
    expect(cases.length).toBeGreaterThan(20);
  });
});
