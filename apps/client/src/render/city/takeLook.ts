import { DOWNTOWN_MAP, cityStreets, shopfrontsOf, type CityStreet, type DistrictMap, type MapBox, type ShopfrontFace } from "@topdown/shared";
import { dressingOf, isLowWall, isPump, walkOf } from "./cityDressing";
import { rng } from "./drawCity";
import type { Dressing } from "./dressing";
import { buildingBox, roofLayoutOf, type RoofLayout } from "./roofLayout";
import { stacksOf, type RoofStack } from "./roofLife";

/**
 * Story 11.6: what the approved city painter (`downtownTake.ts`) knows about ONE map beyond its boxes: where the lanes
 * run, what cracked, when each front breaks. Downtown's numbers are the approved page's, untouched (its pictures are
 * pixel-identical: `tools/art/cityPixels.ts hash`); a generated city's come from its streets and its own props.
 */
const TAU = Math.PI * 2;

/** A wall with a height in the dressing that is no roof: the pumps, the low walls, the bus. */
export const notBuilding = (name: string, d: Dressing): boolean => d.pumps.includes(name) || d.walls.includes(name) || name === "city_bus" || name === "bus_hull";

/** A straight line along a street: `h` runs along x at y = `at`, `v` along y at x = `at`; from `a` to `b` (m). */
export interface StreetLine {
  readonly axis: "h" | "v";
  readonly at: number;
  readonly a: number;
  readonly b: number;
}
type Rect4 = readonly [number, number, number, number];
export interface Plan {
  cracks: { pts: number[]; w: number; road: boolean }[];
  potholes: { x: number; y: number; r: number; seed: number }[];
  patches: { x: number; y: number; w: number; h: number }[];
}
/** Where a front breaks, and where else (generated cities: two windows on one long front). */
export interface GlassBreak {
  readonly stage: number;
  readonly x: number;
  readonly more?: readonly { readonly stage: number; readonly x: number }[];
}
/** A front the painter draws: a lit shop, or (generated cities) a dark one round a window the horde comes out of. */
export interface TakeFront extends MapBox {
  readonly face: ShopfrontFace;
  readonly dark?: boolean;
}
export interface TakeLook {
  readonly map: DistrictMap;
  readonly dressing: Dressing;
  readonly plan: Plan;
  /** The polished wheel paths, in drawing order. */
  readonly polish: readonly StreetLine[];
  /** The oil lines (lane middles) and the stretch each leaves out (a crossing). */
  readonly oil: readonly (StreetLine & { readonly skip: readonly [number, number] })[];
  /** Where tyres wear the paint. */
  readonly wear: readonly StreetLine[];
  /** Stop bars before the crosswalks: x, y, w, h. */
  readonly stopBars: readonly Rect4[];
  /** The gas station's forecourt: fuel stains, tyre dirt (each an area), the pump islands, the puddle beside them. */
  readonly fuelStains: Rect4;
  readonly dirtStains: Rect4;
  readonly islands: readonly Rect4[];
  readonly forecourtPuddle: readonly [number, number];
  /** Weeds along the back of each parking lot: x, width, y. */
  readonly lotWeeds: readonly (readonly [number, number, number])[];
  readonly fronts: readonly TakeFront[];
  /** When each front's glass breaks and where along it (x on a front facing north or south, y on the others). */
  readonly glassBreak: Readonly<Record<string, GlassBreak>>;
  /** The way a breach's rubble falls (the wall's outward normal). */
  readonly breachOut: (sp: { readonly x: number; readonly y: number; readonly jitterAxis: string }) => readonly [number, number];
  /** Story 9.24: what stands on each building's roof, by building name. */
  readonly roofs: ReadonlyMap<string, RoofLayout>;
  /** Story 9.24: the brick chimneys (at most two), from the map alone. */
  readonly stacks: readonly RoofStack[];
  /** Cached by the painter: the kerb lines. */
  edges: unknown;
}

/** A crack polyline from a start, wandering with straight runs and sharp kinks (GD style). */
export function crackPath(R: () => number, x: number, y: number, ang: number, len: number, step = 0.12): number[] {
  const pts = [x, y];
  let a = ang;
  for (let t = 0; t < len; t += step) {
    a += (R() - 0.5) * 0.3 + (R() < 0.08 ? (R() - 0.5) * 1.2 : 0);
    x += Math.cos(a) * step;
    y += Math.sin(a) * step;
    pts.push(x, y);
  }
  return pts;
}


/** Downtown's cracks, potholes and patches (Story 9.2's page), decided once from fixed seeds. */
function downtownPlan(): Plan {
  const R = rng("dt_a_cracks");
  const cracks: Plan["cracks"] = [];
  // main street (y 12–20): wheel paths y 13.2, 14.8, 17.2, 18.8; centre joint y 16
  for (const wy of [13.2, 14.8, 16, 17.2, 18.8]) {
    for (let x = 0.5; x < 47; ) {
      const len = 1.2 + R() * 3.2;
      if (R() < 0.55) cracks.push({ pts: crackPath(R, x, wy + (R() - 0.5) * 0.2, (R() - 0.5) * 0.15, len, 0.14), w: 0.012 + R() * 0.01, road: true });
      x += len + 0.8 + R() * 3;
    }
  }
  // cross street (x 20–28): wheel paths x 21.2, 22.8, 25.2, 26.8; centre x 24
  for (const wx of [21.2, 22.8, 24, 25.2, 26.8]) {
    for (let y = 0.5; y < 31.5; ) {
      const len = 1.2 + R() * 3;
      if ((y < 10.5 || y > 21.5) && R() < 0.55) cracks.push({ pts: crackPath(R, wx + (R() - 0.5) * 0.2, y, Math.PI / 2 + (R() - 0.5) * 0.15, len, 0.14), w: 0.012 + R() * 0.01, road: true });
      y += len + 0.8 + R() * 3;
    }
  }
  // transverse cracks every 5–9 m, curb to curb (they start at a gutter: water)
  for (let x = 2; x < 47; x += 5 + R() * 4) if (x < 18.5 || x > 29.5) cracks.push({ pts: crackPath(R, x, 12.2, Math.PI / 2 + (R() - 0.5) * 0.3, 2.5 + R() * 5.2, 0.15), w: 0.01 + R() * 0.012, road: true });
  for (let y = 2; y < 31; y += 5 + R() * 4) if (y < 10 || y > 22) cracks.push({ pts: crackPath(R, 20.2, y, (R() - 0.5) * 0.3, 2.5 + R() * 5.2, 0.15), w: 0.01 + R() * 0.012, road: true });
  // sidewalk slab corners
  for (const s of DOWNTOWN_MAP.stages[0] ?? []) {
    if (s.kind !== "sidewalk") continue;
    const n = Math.round(((s.maxX - s.minX) * (s.maxY - s.minY)) / 9);
    for (let i = 0; i < n; i++) {
      const cx = Math.floor(s.minX + R() * (s.maxX - s.minX)) + (R() < 0.5 ? 0 : 1);
      const cy = Math.floor(s.minY + R() * (s.maxY - s.minY)) + (R() < 0.5 ? 0 : 1);
      if (cx <= s.minX || cx >= s.maxX || cy <= s.minY || cy >= s.maxY) continue;
      cracks.push({ pts: crackPath(R, cx, cy, R() * TAU, 0.35 + R() * 0.5, 0.07), w: 0.006, road: false });
    }
  }
  // potholes where a gutter meets a crack / a wheel path (old, small; water fills them at Breakdown)
  const potholes: Plan["potholes"] = [
    { x: 6.8, y: 12.55, r: 0.28, seed: 1 },
    { x: 16.4, y: 19.45, r: 0.34, seed: 2 },
    { x: 33.5, y: 19.4, r: 0.26, seed: 3 },
    { x: 44.6, y: 12.6, r: 0.3, seed: 4 },
    { x: 20.6, y: 25.4, r: 0.26, seed: 5 },
    { x: 27.4, y: 6.4, r: 0.3, seed: 6 },
    { x: 22.8, y: 14.6, r: 0.22, seed: 7 },
    { x: 11.6, y: 14.8, r: 0.2, seed: 8 },
  ];
  const patches: Plan["patches"] = [
    { x: 3.2, y: 15.2, w: 2.6, h: 1.1 },
    { x: 23.4, y: 23.5, w: 1.2, h: 4.2 },
    { x: 37.5, y: 12.4, w: 1.4, h: 3.4 },
    { x: 13.5, y: 18.6, w: 3.4, h: 1.0 },
    { x: 20.8, y: 3.2, w: 2.2, h: 2.2 },
  ];
  return { cracks, potholes, patches };
}

/** When each shop front's glass breaks: the stage its window spawn opens (map `spawns`, Story 4.3). */
export const GLASS_BREAK: Readonly<Record<string, GlassBreak>> = {
  shopfront_corner_shop: { stage: 2, x: 4 },
  shopfront_diner: { stage: 2, x: 3.5 },
  shopfront_offices: { stage: 2, x: 34 },
  shopfront_gas_kiosk: { stage: 3, x: 44.5 },
  shopfront_apartments: { stage: 3, x: 14.5 },
};


const line = (axis: "h" | "v", at: number, a: number, b: number): StreetLine => ({ axis, at, a, b });
const ALL = [-Infinity, Infinity] as const;

/** Every roof of a map (its solids with a height that are not a pump, a low wall or the bus). */
function roofsOf(map: DistrictMap, d: Dressing): Map<string, RoofLayout> {
  const out = new Map<string, RoofLayout>();
  for (const s of map.solids) if (d.heightByName[s.name] !== undefined && !notBuilding(s.name, d)) out.set(s.name, roofLayoutOf(buildingBox(s), d));
  return out;
}

function downtownLook(): TakeLook {
  const dressing = dressingOf(DOWNTOWN_MAP);
  const roofs = roofsOf(DOWNTOWN_MAP, dressing);
  return {
    map: DOWNTOWN_MAP,
    dressing,
    roofs,
    stacks: stacksOf(DOWNTOWN_MAP, dressing, roofs.values()),
    plan: downtownPlan(),
    polish: [...[13.2, 14.8, 17.2, 18.8].flatMap((y) => [line("h", y, 0, 20), line("h", y, 28, 48)]), ...[21.2, 22.8, 25.2, 26.8].map((x) => line("v", x, 0, 32))],
    oil: [...[14, 18].map((y) => ({ ...line("h", y, 0.5, 47.5), skip: [19.5, 28.5] as const })), ...[22, 26].map((x) => ({ ...line("v", x, 0.5, 31.5), skip: [10, 22] as const }))],
    wear: [...[13.2, 14.8, 17.2, 18.8].map((y) => line("h", y, ...ALL)), ...[21.2, 22.8, 25.2, 26.8].map((x) => line("v", x, ...ALL))],
    // right-hand traffic: eastbound in the south half stops at the west crosswalk, and so on
    stopBars: [
      [18.05, 16.15, 0.3, 3.7],
      [29.65, 12.15, 0.3, 3.7],
      [20.15, 10.05, 3.7, 0.3],
      [24.15, 21.65, 3.7, 0.3],
    ],
    fuelStains: [32, 2.5, 4, 6],
    dirtStains: [29, 1, 18, 10.5],
    islands: [[32.05, 2.6, 3, 6.3]],
    forecourtPuddle: [33.5, 9.6],
    lotWeeds: [[10.6, 9.2, 22.15]],
    fronts: shopfrontsOf(DOWNTOWN_MAP),
    glassBreak: GLASS_BREAK,
    breachOut: (sp) => (sp.jitterAxis === "x" ? [0, 1] : [-1, 0]),
    edges: null,
  };
}

const wOf = (b: MapBox): number => b.maxX - b.minX;
const hOf = (b: MapBox): number => b.maxY - b.minY;
/** A window with no shop round it gets a dark front this wide (m). */
const DARK_FRONT_M = 3.2;

function cityLook(map: DistrictMap, streets: readonly CityStreet[]): TakeLook {
  const dressing = dressingOf(map);
  const roofs = roofsOf(map, dressing);
  const ground = map.stages[0] ?? [];
  const ofKind = (kind: string): MapBox[] => ground.filter((p) => p.kind === kind);
  const [main, north, south] = streets as readonly [CityStreet, CityStreet, CityStreet];
  const lo = Math.min(north.minX, south.minX);
  const hi = Math.max(north.maxX, south.maxX);
  const cy = (main.minY + main.maxY) / 2;
  const cxN = (north.minX + north.maxX) / 2;
  const cxS = (south.minX + south.maxX) / 2;
  const polish: StreetLine[] = [];
  const oil: (StreetLine & { skip: readonly [number, number] })[] = [];
  for (const s of streets) {
    if (s.kind === "alley") continue;
    const x = s.axis === "x";
    const c = x ? (s.minY + s.maxY) / 2 : (s.minX + s.maxX) / 2;
    const a = x ? s.minX : s.minY;
    const b = x ? s.maxX : s.maxY;
    const axis = x ? "h" : "v";
    const none = [-1, -1] as const;
    // avenues: two lanes (wheel paths 1.2 and 2.8 m off the middle, as Downtown); side streets: one lane
    for (const d of s.kind === "avenue" ? [-2.8, -1.2, 1.2, 2.8] : [-0.8, 0.8]) {
      if (s === main) polish.push(line("h", c + d, a, lo), line("h", c + d, hi, b));
      else polish.push(line(axis, c + d, a, b));
    }
    for (const d of s.kind === "avenue" ? [-2, 2] : [0]) oil.push({ ...line(axis, c + d, a + 0.5, b - 0.5), skip: s === main ? [lo - 0.5, hi + 0.5] : none });
  }
  const pumps = map.solids.filter((s) => isPump(s.name));
  const cols = new Map<number, MapBox>();
  for (const p of pumps) {
    const q = cols.get(p.minX);
    cols.set(p.minX, q ? { name: q.name, minX: p.minX, maxX: p.maxX, minY: Math.min(q.minY, p.minY), maxY: Math.max(q.maxY, p.maxY) } : p);
  }
  const islands = [...cols.values()].map((c): Rect4 => [c.minX - 0.45, c.minY - 0.4, wOf(c) + 0.9, hOf(c) + 0.8]);
  const fore = ofKind("forecourt")[0] as MapBox;
  const at = (f: (b: MapBox) => number, min: boolean): number => (min ? Math.min : Math.max)(...pumps.map(f));
  const px0 = at((b) => b.minX, true) - 1.2;
  const py0 = at((b) => b.minY, true) - 1;
  const px1 = at((b) => b.maxX, false) + 1.2;
  const py1 = at((b) => b.maxY, false) + 1;

  const fronts: TakeFront[] = [...shopfrontsOf(map)];
  const buildings = map.solids.filter((s) => !isPump(s.name) && !isLowWall(s.name));
  const inside = (x: number, y: number): boolean => buildings.some((b) => x >= b.minX && x <= b.maxX && y >= b.minY && y <= b.maxY);
  const glassBreak: Record<string, GlassBreak> = {};
  for (const sp of map.spawnPoints) {
    if (sp.kind !== "window") continue;
    const alongX = sp.jitterAxis === "x";
    const t = alongX ? sp.x : sp.y;
    let f = fronts.find((q) => !q.dark && sp.x >= q.minX && sp.x <= q.maxX && sp.y >= q.minY && sp.y <= q.maxY && (q.face === "n" || q.face === "s") === alongX);
    if (!f) {
      // the wall it climbs out of: the side whose probe point (0.9 m on) is a building
      const low = alongX ? inside(sp.x, sp.y - 0.9) : inside(sp.x - 0.9, sp.y);
      const w = DARK_FRONT_M / 2;
      const wall = buildings.find((b) => (alongX ? sp.x >= b.minX && sp.x <= b.maxX && Math.abs((low ? b.maxY : b.minY) - sp.y) < 1 : sp.y >= b.minY && sp.y <= b.maxY && Math.abs((low ? b.maxX : b.minX) - sp.x) < 1));
      if (!wall) continue;
      const edge = alongX ? (low ? wall.maxY : wall.minY) : low ? wall.maxX : wall.minX;
      const from = Math.max(alongX ? wall.minX : wall.minY, t - w);
      const to = Math.min(alongX ? wall.maxX : wall.maxY, t + w);
      const deep = low ? [edge, edge + 2] : [edge - 2, edge];
      const [d0, d1] = deep as [number, number];
      f = { name: `dark_${sp.name}`, face: alongX ? (low ? "n" : "s") : low ? "w" : "e", dark: true, ...(alongX ? { minX: from, maxX: to, minY: d0, maxY: d1 } : { minX: d0, maxX: d1, minY: from, maxY: to }) };
      fronts.push(f);
    }
    const was = glassBreak[f.name];
    const now = { stage: sp.minStage, x: t };
    if (!was) glassBreak[f.name] = now;
    else {
      const all = [{ stage: was.stage, x: was.x }, ...(was.more ?? []), now].sort((p, q) => p.stage - q.stage);
      const [first, ...more] = all as [typeof now, ...(typeof now)[]];
      glassBreak[f.name] = { ...first, more };
    }
  }

  return {
    map,
    dressing,
    roofs,
    stacks: stacksOf(map, dressing, roofs.values()),
    plan: cityPlan(map, streets),
    polish,
    oil,
    wear: polish,
    stopBars: [
      [lo - 1.5 - 0.45, cy + 0.15, 0.3, 3.7],
      [hi + 1.5 + 0.15, cy - 3.85, 0.3, 3.7],
      [cxN - 3.85, main.minY - 1.5 - 0.45, 3.7, 0.3],
      [cxS + 0.15, main.maxY + 1.5 + 0.15, 3.7, 0.3],
    ],
    fuelStains: [px0, py0, px1 - px0, py1 - py0],
    dirtStains: [fore.minX + 1, fore.minY + 1, wOf(fore) - 2, hOf(fore) - 2],
    islands,
    forecourtPuddle: [(px0 + px1) / 2, Math.min(fore.maxY - 0.5, py1)],
    lotWeeds: ofKind("lot").map((l) => [l.minX + 0.4, wOf(l) - 0.8, l.minY + 0.15] as const),
    fronts,
    glassBreak,
    breachOut: (sp) => (sp.jitterAxis === "x" ? (inside(sp.x, sp.y - 1) ? [0, 1] : [0, -1]) : inside(sp.x + 1, sp.y) ? [-1, 0] : [1, 0]),
    edges: null,
  };
}

/** A city's cracks, potholes and patches: Downtown's rules (along the wheel paths, kerb to kerb, slab corners) on its own streets. */
function cityPlan(map: DistrictMap, streets: readonly CityStreet[]): Plan {
  const R = rng(`city_cracks_${map.version}`);
  const cracks: Plan["cracks"] = [];
  const potholes: Plan["potholes"] = [];
  const patches: Plan["patches"] = [];
  const main = streets[0] as CityStreet;
  for (const s of streets) {
    const x = s.axis === "x";
    const walk = walkOf(s);
    const a = x ? s.minX : s.minY;
    const b = x ? s.maxX : s.maxY;
    const side0 = (x ? s.minY : s.minX) + walk;
    const side1 = (x ? s.maxY : s.maxX) - walk;
    const c = (side0 + side1) / 2;
    const along = x ? 0 : Math.PI / 2;
    const put = (t: number, o: number, turn: number, len: number, step: number, w: number): void => {
      cracks.push({ pts: crackPath(R, x ? t : o, x ? o : t, turn, len, step), w, road: true });
    };
    const paths = s.kind === "avenue" ? [-2.8, -1.2, 0, 1.2, 2.8] : s.kind === "street" ? [-0.8, 0.8] : [0];
    for (const d of paths) {
      for (let t = a + 0.5; t < b - 1; ) {
        const len = Math.min(b - t, 1.2 + R() * 3.2);
        if (R() < (s.kind === "alley" ? 0.35 : 0.5)) put(t, c + d + (R() - 0.5) * 0.2, along + (R() - 0.5) * 0.15, len, 0.14, 0.012 + R() * 0.01);
        t += len + 0.8 + R() * 3;
      }
    }
    if (s.kind === "alley") continue;
    // kerb to kerb every 5–9 m: they start at a gutter (water)
    for (let t = a + 2; t < b - 1; t += 5 + R() * 4) put(t, side0 + 0.2, Math.PI / 2 - along + (R() - 0.5) * 0.3, Math.min(side1 - side0 - 0.4, 2.5 + R() * 5.2), 0.15, 0.01 + R() * 0.012);
    const n = s.kind === "avenue" ? Math.round((b - a) / 12) : 1;
    for (let i = 0; i < n; i++) {
      const t = a + 2 + R() * (b - a - 4);
      const o = R() < 0.5 ? side0 + 0.5 : side1 - 0.5;
      potholes.push({ x: x ? t : o, y: x ? o : t, r: 0.2 + R() * 0.14, seed: potholes.length + 1 });
    }
    if (s === main || R() < 0.6) {
      const t = a + 3 + R() * Math.max(0, b - a - 8);
      const o = side0 + 0.5 + R() * Math.max(0, side1 - side0 - 2.5);
      const l = 1.4 + R() * 2.6;
      const w = 1 + R() * 0.8;
      patches.push(x ? { x: t, y: o, w: l, h: w } : { x: o, y: t, w, h: l });
    }
  }
  for (const s of map.stages[0] ?? []) {
    if (s.kind !== "sidewalk") continue;
    const n = Math.round((wOf(s) * hOf(s)) / 9);
    for (let i = 0; i < n; i++) {
      const x = Math.floor(s.minX + R() * wOf(s)) + (R() < 0.5 ? 0 : 1);
      const y = Math.floor(s.minY + R() * hOf(s)) + (R() < 0.5 ? 0 : 1);
      if (x > s.minX && x < s.maxX && y > s.minY && y < s.maxY) cracks.push({ pts: crackPath(R, x, y, R() * TAU, 0.35 + R() * 0.5, 0.07), w: 0.006, road: false });
    }
  }
  return { cracks, potholes, patches };
}

const cache = new WeakMap<DistrictMap, TakeLook>();
/** The painter's look of a map: Downtown's, or a generated city's; null: the painter doesn't draw it. */
export function takeLookOf(map: DistrictMap): TakeLook | null {
  const hit = cache.get(map);
  if (hit) return hit;
  const streets = cityStreets(map);
  const look = map === DOWNTOWN_MAP ? downtownLook() : streets ? cityLook(map, streets) : null;
  if (look) cache.set(map, look);
  return look;
}
