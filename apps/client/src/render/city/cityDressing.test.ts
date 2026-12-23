import { describe, expect, it } from "vitest";
import { DOWNTOWN_MAP, cityStreets, loadBalance, pickCity, shopfrontsOf, type DistrictMap } from "@topdown/shared";
import { bakeDensity } from "./bakeTiles";
import { BARRIER_LAMPS, barrierLampsOf } from "./drawCity";
import { dressingOf, isLowWall, isPump } from "./cityDressing";
import { DOWNTOWN_DRESSING, MAP_PX_PER_M as P } from "./dressing";
import { takeLookOf } from "./takeLook";

/** Story 11.6: what the art of a generated city is made of. */
const balance = loadBalance();
const cities = Array.from({ length: 30 }, (_, i) => pickCity(i + 1, balance).map);
const inside = (b: { minX: number; minY: number; maxX: number; maxY: number }, x: number, y: number): boolean => x > b.minX && x < b.maxX && y > b.minY && y < b.maxY;
const buildings = (m: DistrictMap) => m.solids.filter((s) => !isPump(s.name) && !isLowWall(s.name));

describe("the dressing of a map", () => {
  it("Downtown keeps its own; a drawn map without one has no look of the take", () => {
    expect(dressingOf(DOWNTOWN_MAP)).toBe(DOWNTOWN_DRESSING);
    expect(takeLookOf(DOWNTOWN_MAP)?.dressing).toBe(DOWNTOWN_DRESSING);
    const other = { ...DOWNTOWN_MAP, name: "other" };
    expect(cityStreets(other)).toBeNull();
    expect(takeLookOf(other)).toBeNull();
  });

  it("every building has a height and a roof; neighbours that share a wall mostly wear different decks", () => {
    let pairs = 0;
    let same = 0;
    for (const m of cities) {
      const d = dressingOf(m);
      const list = buildings(m);
      for (const b of list) {
        expect(d.heightByName[b.name], b.name).toBeGreaterThanOrEqual(4);
        expect(d.roofLike?.[b.name], b.name).toBeTruthy();
        for (const q of list) {
          if (q.name <= b.name || !(b.minX <= q.maxX && b.maxX >= q.minX && b.minY <= q.maxY && b.maxY >= q.minY)) continue;
          pairs++;
          if (d.roofLike?.[b.name] === d.roofLike?.[q.name]) same++;
        }
      }
      const feats = Object.values(d.roofFeature);
      expect(feats.filter((f) => f === "tank").length).toBeLessThanOrEqual(3);
      expect(feats.filter((f) => f === "skylights").length).toBeLessThanOrEqual(3);
    }
    expect(pairs).toBeGreaterThan(100);
    expect(same / pairs).toBeLessThan(0.25);
  });

  it("lamps stand on sidewalks, drains and puddles on the road, manholes where the horde climbs out", () => {
    for (const m of cities) {
      const d = dressingOf(m);
      const walks = (m.stages[0] ?? []).filter((p) => p.kind === "sidewalk");
      expect(d.lamps.length).toBeGreaterThan(5);
      expect(d.lampDirs).toHaveLength(d.lamps.length);
      for (const [x, y] of d.lamps) {
        expect(walks.some((w) => inside(w, x / P, y / P))).toBe(true);
        expect(m.solids.some((s) => inside(s, x / P, y / P))).toBe(false);
      }
      for (const [x, y] of d.drains) expect([...walks, ...m.solids].some((s) => inside(s, x / P, y / P))).toBe(false);
      for (const [x, y, rx, ry] of d.floodPuddles) for (const [dx, dy] of [[rx, 0], [-rx, 0], [0, ry], [0, -ry]] as const) expect(m.solids.some((s) => inside(s, x + dx, y + dy))).toBe(false);
      expect(d.manholes).toHaveLength(m.spawnPoints.filter((p) => p.kind === "manhole").length);
    }
  });

  it("every window the horde uses has a front that breaks at its stage; every shop has a light", () => {
    let dark = 0;
    for (const m of cities) {
      const look = takeLookOf(m)!;
      for (const f of shopfrontsOf(m)) expect(look.dressing.shopLight[f.name], f.name).toBeTruthy();
      const windows = m.spawnPoints.filter((s) => s.kind === "window");
      for (const sp of windows) {
        const f = look.fronts.find((q) => sp.x >= q.minX && sp.x <= q.maxX && sp.y >= q.minY && sp.y <= q.maxY && look.glassBreak[q.name] !== undefined);
        expect(f, `${m.version} ${sp.name}`).toBeTruthy();
        const br = look.glassBreak[f!.name]!;
        const at = sp.jitterAxis === "x" ? sp.x : sp.y;
        expect([br, ...(br.more ?? [])].some((k) => k.x === at && k.stage === sp.minStage), `${m.version} ${sp.name}`).toBe(true);
      }
      dark += look.fronts.filter((f) => f.dark).length;
    }
    expect(dark).toBeGreaterThan(0);
  });

  it("the same city is dressed the same way on every phone", () => {
    const a = pickCity(5, balance).map;
    const b = pickCity(5, balance).map;
    expect(a).not.toBe(b);
    expect(dressingOf(a)).toEqual(dressingOf(b));
    expect(takeLookOf(a)?.plan).toEqual(takeLookOf(b)?.plan);
  });
});

describe("barrierLampsOf (review M2)", () => {
  it("has a lamp for both ends of every barrier a map can have; Downtown keeps its 8", () => {
    expect(barrierLampsOf(DOWNTOWN_MAP)).toBe(BARRIER_LAMPS);
    let more = 0;
    for (const m of cities) {
      const n = m.cover.filter((c) => c.kind === "barrier").length;
      expect(barrierLampsOf(m)).toBeGreaterThanOrEqual(2 * n);
      if (barrierLampsOf(m) > BARRIER_LAMPS) more++;
    }
    expect(more).toBeGreaterThan(0);
  });
});

describe("bakeDensity (one 2048 texture for Downtown, tiles for a city)", () => {
  it("Downtown keeps its density; a 70 m city gets at least 32 px per metre", () => {
    for (const z of [10, 30, 42, 60]) expect(bakeDensity(48, 32, z)).toBe(Math.round(Math.min(48, 42, Math.max(32, z))));
    for (const z of [10, 42, 60]) expect(bakeDensity(70, 70, z)).toBe(32);
  });
});
