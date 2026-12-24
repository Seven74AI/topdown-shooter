import { describe, expect, it } from "vitest";
import { DOWNTOWN_MAP, loadBalance, pickCity, type DistrictMap } from "@topdown/shared";
import { EXTRACT_SHOTS } from "../cameraDirector";
import { downtownBase } from "./downtownTake";
import { mapBounds, type CityScene } from "./drawCity";
import { fanOf, type Rect } from "./roofLayout";
import {
  FAN_SHARE,
  SMOKE,
  SMOKE_REACH,
  STACKS,
  STEAM,
  STEAM_REACH,
  STEAM_SHARE,
  fanSpeed,
  fanTurns,
  fansOf,
  newPuff,
  newestPuff,
  onCavedCorner,
  puffAt,
  roofObstacles,
  smokeReachK,
  stackLit,
  stacksOf,
  staysOver,
  steamVentsOf,
  ventSteams,
  type Plume,
} from "./roofLife";
import { takeLookOf, type TakeLook } from "./takeLook";
import { downtownScene } from "./testScene";

/** Story 9.24: which chimneys, fans and vents live on the roofs, and where their smoke and steam can go. */
const balance = loadBalance();
const downtown = takeLookOf(DOWNTOWN_MAP) as TakeLook;
const cities = new Map<number, DistrictMap>();
const cityOf = (seed: number): DistrictMap => {
  let m = cities.get(seed);
  if (!m) cities.set(seed, (m = pickCity(seed, balance).map));
  return m;
};
/** 50 seeds, ten per test (making a city takes a third of a second). */
const TENS = [1, 11, 21, 31, 41].map((from) => Array.from({ length: 10 }, (_, i) => from + i));
const inside = (a: Rect, b: Rect): boolean => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
const touch = (a: Rect, b: Rect): boolean => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-6;

/** Every circle the base painter draws (it draws in metres). */
function paintedArcs(stage: number): [number, number, number][] {
  const arcs: [number, number, number][] = [];
  const grad = { addColorStop: () => {} };
  const g = new Proxy({} as Record<string, unknown>, {
    get: (_t, k) => (k === "arc" ? (x: number, y: number, r: number) => void arcs.push([x, y, r]) : String(k).startsWith("create") ? () => grad : () => {}),
    set: () => true,
  }) as unknown as CanvasRenderingContext2D;
  const cs = { ...downtownScene(stage), materials: { tile: () => null } } as unknown as CityScene;
  downtownBase(g, 1, cs, mapBounds(DOWNTOWN_MAP));
  return arcs;
}
/** Runs a plume for a while and returns the box its puffs (and shadows) covered, relative to its mouth. */
function covered(p: Plume, reachK: number, shadow: boolean): Rect {
  const o = newPuff();
  let [x0, y0, x1, y1] = [0, 0, 0, 0];
  let puffs = 0;
  for (let t = 50; t < 350; t += 0.037) {
    const last = newestPuff(p, t);
    for (let k = last - p.n; k <= last; k++) {
      if (!puffAt(p, reachK, 0, 0, t, k, 11, o)) continue;
      puffs++;
      const h = o.size / 2;
      x0 = Math.min(x0, o.x - h);
      y0 = Math.min(y0, o.y - h);
      x1 = Math.max(x1, o.x + h, shadow ? o.sx + h : 0);
      y1 = Math.max(y1, o.y + h, shadow ? o.sy + h : 0);
    }
  }
  expect(puffs).toBeGreaterThan(10_000);
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

describe("Story 9.24: the roof layout is what the painter draws", () => {
  it("Downtown: 41 fans and 24 vents, each exactly under a painted one", () => {
    const roofs = [...downtown.roofs.values()];
    const fans = roofs.flatMap((l) => l.units.map(fanOf));
    const vents = roofs.flatMap((l) => l.vents);
    expect(roofs).toHaveLength(6);
    expect(fans).toHaveLength(41);
    expect(vents).toHaveLength(24);
    const arcs = paintedArcs(1);
    for (const f of fans) expect(arcs.some(([x, y, r]) => near(x, f.x) && near(y, f.y) && near(r, f.r))).toBe(true);
    for (const v of vents) expect(arcs.some(([x, y, r]) => near(x, v.x) && near(y, v.y) && near(r, 0.055))).toBe(true);
    expect(arcs.filter(([, , r]) => near(r, 0.055))).toHaveLength(24); // no painted vent is missing from the layout
  });
});

describe("Story 9.24: the chimneys", () => {
  it("Downtown has the picked two: the long one on the apartments, the short one on the diner (D1), painted once each", () => {
    expect(downtown.stacks).toEqual([
      { kind: "long", roof: "nw_apartments", x: expect.closeTo(12.45, 9), y: 2.75 },
      { kind: "short", roof: "sw_diner", x: 1.2, y: 24.1 },
    ]);
    for (const stage of [1, 5]) {
      const arcs = paintedArcs(stage);
      const flues = arcs.filter(([, y, r]) => (near(y, 2.75) && near(r, 0.16 * 0.64)) || (near(y, 24.1) && near(r, 0.17 * 0.64)));
      expect(flues, `stage ${stage}`).toHaveLength(6); // four pots and two
    }
  });
  it("the short one goes out at Ruins, the long one never", () => {
    expect([1, 2, 3, 4, 5].map((s) => stackLit("long", s))).toEqual([true, true, true, true, true]);
    expect([1, 2, 3, 4, 5].map((s) => stackLit("short", s))).toEqual([true, true, true, false, false]);
  });
  it("Downtown's smoke stays over its own roof", () => {
    for (const s of downtown.stacks) expect(staysOver((downtown.roofs.get(s.roof) as { box: Rect }).box, s.x + STACKS[s.kind].mouthX, s.y, SMOKE_REACH)).toBe(true);
  });
  it.each(TENS)("random cities %i, …: at most two, clear of everything, the smoke over its own roof, the same every time", (...seeds) => {
    let two = 0;
    for (const seed of seeds) {
      const look = takeLookOf(cityOf(seed)) as TakeLook;
      const { stacks, roofs, dressing } = look;
      expect(stacks.length).toBeLessThanOrEqual(2);
      if (stacks.length === 2) two++;
      expect(new Set(stacks.map((s) => s.kind)).size).toBe(stacks.length);
      expect(new Set(stacks.map((s) => s.roof)).size).toBe(stacks.length);
      expect(stacksOf(look.map, dressing, [...roofs.values()].reverse())).toEqual(stacks);
      for (const s of stacks) {
        const l = roofs.get(s.roof);
        if (!l) throw new Error(`no roof ${s.roof}`);
        expect(s.roof).not.toBe("gas_kiosk");
        expect(dressing.roofFeature[s.roof]).not.toBe("metal");
        const k = STACKS[s.kind];
        const box: Rect = { x: s.x - k.w / 2 - 0.07, y: s.y - k.h / 2 - 0.07, w: k.w + 0.14, h: k.h + 0.14 };
        const deck: Rect = { x: l.box.x + l.parapet, y: l.box.y + l.parapet, w: l.box.w - 2 * l.parapet, h: l.box.h - 2 * l.parapet };
        expect(inside(box, deck), `${seed} ${s.roof} parapet`).toBe(true);
        for (const o of roofObstacles(l, dressing)) expect(touch(box, o), `${seed} ${s.roof}`).toBe(false);
        expect(staysOver(l.box, s.x + k.mouthX, s.y, SMOKE_REACH), `${seed} ${s.roof} smoke`).toBe(true);
      }
    }
    expect(two).toBeGreaterThan(0);
  });
  it("one roof that fits: one chimney, the long one; the other roofs are never forced to take the second", () => {
    const roofs = [...downtown.roofs.values()].map((l) => (l.name === "nw_apartments" ? l : { ...l, box: { ...l.box, w: 3 } }));
    const stacks = stacksOf(cityOf(1), downtown.dressing, roofs);
    expect(stacks.map((s) => [s.kind, s.roof])).toEqual([["long", "nw_apartments"]]);
  });
  it("no roof that fits: no chimney", () => {
    const small = [...downtown.roofs.values()].map((l) => ({ ...l, box: { ...l.box, w: 3 } }));
    expect(stacksOf(cityOf(1), downtown.dressing, small)).toEqual([]);
  });
});

describe("Story 9.24: smoke and steam", () => {
  it("never leave the reach the placement rules use, in five minutes of puffs, and come close to it", () => {
    for (const [p, reach, shadow] of [[SMOKE, SMOKE_REACH, true], [STEAM, STEAM_REACH, false]] as const) {
      const c = covered(p, 1, shadow);
      expect(-c.x).toBeLessThanOrEqual(reach.left + 1e-3);
      expect(-c.y).toBeLessThanOrEqual(reach.up + 1e-3);
      expect(c.x + c.w).toBeLessThanOrEqual(reach.right);
      expect(c.y + c.h).toBeLessThanOrEqual(reach.down);
      expect(c.x + c.w).toBeGreaterThan(reach.right * 0.8);
    }
  });
  it("rain shortens the smoke from stage 3", () => {
    expect([1, 2, 3, 4, 5].map(smokeReachK)).toEqual([1, 1, 0.75, 0.75, 0.75]);
    expect(covered(SMOKE, 0.75, true).w).toBeLessThan(covered(SMOKE, 1, true).w);
  });
});

describe("Story 9.24: fans", () => {
  it("lose their power stage by stage, evenly over the roofs", () => {
    const fans = fansOf(downtown.roofs.values());
    for (const l of downtown.roofs.values()) {
      const own = fans.filter((f) => f.roof === l.name);
      expect(own.length).toBeGreaterThan(0);
      [1, 2, 3, 4, 5].forEach((stage) => expect(own.filter((f) => fanTurns(f, stage)).length, `${l.name} ${stage}`).toBe(Math.ceil(own.length * (FAN_SHARE[stage - 1] as number))));
    }
    expect([1, 2, 3, 4, 5].map((s) => fans.filter((f) => fanTurns(f, s)).length)).toEqual([41, 33, 22, 11, 0]);
  });
  it("turn 0.7–1.2 times a second, slower and catching from stage 3, never backwards", () => {
    for (const f of fansOf(downtown.roofs.values())) {
      const turns = fanSpeed(f, 1, 0) / (2 * Math.PI);
      expect(turns).toBeGreaterThanOrEqual(0.7);
      expect(turns).toBeLessThanOrEqual(1.2);
      let sum = 0;
      for (let i = 0; i < 4000; i++) {
        const w = fanSpeed(f, 3, i * 0.05);
        expect(w).toBeGreaterThan(0);
        sum += w;
      }
      expect(sum / 4000 / f.speed).toBeCloseTo(0.6, 1);
    }
  });
});

describe("Story 9.24: the caps cover the widest view", () => {
  // the rescue's fly-out zooms out to 0.6 of the normal 24 m view (`EXTRACT_SHOTS.fly.zoom`): 40 × 22.5 m at 16:9
  const W = 24 / EXTRACT_SHOTS.fly.zoom;
  const H = 13.5 / EXTRACT_SHOTS.fly.zoom;
  /** The most fans in any view of the fly-out's size (a view that holds the most can be moved until a fan touches its left and its top edge). */
  const peak = (fans: readonly { x: number; y: number; r: number }[]): number => {
    let best = 0;
    for (const a of fans) {
      const x = a.x + a.r;
      const row = fans.filter((f) => f.x + f.r >= x && f.x - f.r <= x + W);
      for (const b of row) {
        const y = b.y + b.r;
        let n = 0;
        for (const f of row) if (f.y + f.r >= y && f.y - f.r <= y + H) n++;
        best = Math.max(best, n);
      }
    }
    return best;
  };
  it.each(TENS)("random cities %i, …: every fan in a fly-out view turns", (...seeds) => {
    const peaks = seeds.map((seed) => peak(fansOf((takeLookOf(cityOf(seed)) as TakeLook).roofs.values())));
    expect(Math.max(...peaks)).toBeGreaterThan(48); // the first cap was too small for it
    expect(Math.max(...peaks), peaks.join()).toBeLessThanOrEqual(balance.controls.fx.maxRoofFans);
  });
});

describe("Story 9.24: steaming vents (D2)", () => {
  const count = (vents: { roof: string }[], roof: string): number => vents.filter((v) => v.roof === roof).length;
  it("1 to 4 per roof from the run's seed: the same seed the same vents, both ends reached over 50 seeds", () => {
    const seen = new Set<number>();
    const all = new Set<string>();
    for (let seed = 1; seed <= 50; seed++) {
      const v = steamVentsOf(downtown.roofs.values(), seed);
      expect(steamVentsOf(downtown.roofs.values(), seed)).toEqual(v);
      all.add(v.map((q) => `${q.x},${q.y}`).join());
      for (const name of downtown.roofs.keys()) {
        const n = count(v, name);
        expect(n).toBeGreaterThanOrEqual(1);
        expect(n).toBeLessThanOrEqual(4);
        seen.add(n);
      }
      for (const q of v) expect(staysOver((downtown.roofs.get(q.roof) as { box: Rect }).box, q.x, q.y, STEAM_REACH)).toBe(true);
    }
    expect([...seen].sort()).toEqual([1, 2, 3, 4]);
    expect(all.size).toBeGreaterThan(45);
  });
  it.each(TENS)("random cities %i, …: every roof with vents steams, over itself only", (...seeds) => {
    for (const seed of seeds) {
      const { roofs } = takeLookOf(cityOf(seed)) as TakeLook;
      const v = steamVentsOf(roofs.values(), seed);
      let withVents = 0;
      for (const l of roofs.values()) {
        const n = count(v, l.name);
        if (l.vents.length > 0) withVents++;
        expect(n).toBeGreaterThanOrEqual(l.vents.length > 0 ? 1 : 0);
        expect(n).toBeLessThanOrEqual(4);
      }
      expect(withVents).toBeGreaterThan(5);
      for (const q of v) expect(staysOver((roofs.get(q.roof) as { box: Rect }).box, q.x, q.y, STEAM_REACH)).toBe(true);
    }
  });
  it("go cold by the stage's share, and none is left at Collapse", () => {
    for (const seed of [1, 42, 777]) {
      const v = steamVentsOf(downtown.roofs.values(), seed);
      expect(v.length).toBeGreaterThan(5);
      [1, 2, 3, 4, 5].forEach((stage) => expect(v.filter((q) => ventSteams(q, stage)).length).toBe(Math.ceil(v.length * (STEAM_SHARE[stage - 1] as number))));
    }
  });
});

describe("Story 9.24: caved corners", () => {
  it("take what lies under them from their own stage, and nothing else", () => {
    const d = downtown.dressing;
    // the diner's corner (stage 4), the apartments' (stage 5)
    for (const [x, y, from] of [[6, 24, 4], [17, 9, 5]] as const) for (let stage = 1; stage <= 5; stage++) expect(onCavedCorner(d, stage, x, y, 0.1), `${x},${y} stage ${stage}`).toBe(stage >= from);
    expect(onCavedCorner(d, 5, 2.9, 23, 0.05)).toBe(false); // beside the hole
    expect(onCavedCorner(d, 5, 2.9, 22.9, 0.4)).toBe(true); // its rim crosses the edge
    for (const s of downtown.stacks) expect(onCavedCorner(d, 5, s.x, s.y, 0.8)).toBe(false);
  });
});
