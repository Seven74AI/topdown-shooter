import { canonicalJson, fnv1a32 } from "../../core/hash";
import { createRng, type Rng } from "../../core/rng";
import { streamSeed } from "../../core/seedStreams";
import type { BossEntry, DistrictMap } from "../districtMap";
import { CityBuilder, m } from "./cityBuilder";
import { GAS_STATION, type Side } from "./gasStation";
import { AVENUE_W, CITY_UNITS, overlap, planStreets, rectH, rectW, touches, type Rect, type Street, type StreetPlan } from "./streetPlan";

/**
 * Epic 11: a city seed → a normal `DistrictMap`. Pure and integer-only (half metres): the server, every
 * phone and the tests build byte-identical maps from the same `(citySeed, generatorVersion)`.
 *
 * ANY change to what a seed builds must bump `CITY_GENERATOR_VERSION` (the digest fixture fails otherwise).
 */
export const CITY_GENERATOR_VERSION = 1;
export const RANDOM_CITY = "random";
/** City seeds fill 4 characters of the city code (31 of each, `cityCode.ts`): 31⁴. */
export const CITY_SEED_COUNT = 923_521;

/** Free length kept between two things standing in the same side street (4 m), or avenue (6 m: the Behemoth weaves through). */
const STREET_GAP = 8;
const AVENUE_GAP = 12;
/** Nothing stands this close to a map edge (7 m: the boss's way in, the edge spawns). */
const EDGE_CLEAR = 14;
const CAR_LEN = 9;
const CAR_W = 4;
/** Avenue sidewalk depth. */
const WALK = 4;
const MOVERS = 4;
const MOVERS_PICK = 2;
const FIRES = 3;
const FIRES_PICK = 2;
const RUBBLE_ALLEYS = 3;
const PILES = 3;
/** Stage 2+ spawns keep this far from the map centre (the start area's half diagonal + 9 m, squared half metres). */
const SPAWN_CENTRE_D2 = 24 * 24;
/** Event spots stay within 30 m of the centre. */
const SPOT_RANGE = 60;

class NoRoom extends Error {}

/** (a: along the street from its low end, c: across it from its low side) → map. */
function inStreet(s: Street, a0: number, c0: number, a1: number, c1: number): Rect {
  return s.axis === "x" ? { x0: s.x0 + a0, y0: s.y0 + c0, x1: s.x0 + a1, y1: s.y0 + c1 } : { x0: s.x0 + c0, y0: s.y0 + a0, x1: s.x0 + c1, y1: s.y0 + a1 };
}
const streetLen = (s: Street): number => (s.axis === "x" ? rectW(s) : rectH(s));
const streetWidth = (s: Street): number => (s.axis === "x" ? rectH(s) : rectW(s));

function shuffle<T>(rng: Rng, list: T[]): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    const t = list[i] as T;
    list[i] = list[j] as T;
    list[j] = t;
  }
  return list;
}

/** Finds free stretches of street for cars, piles and lines. */
class StreetSlots {
  private readonly used = new Map<Street, [number, number][]>();
  constructor(
    private readonly rng: Rng,
    private readonly b: CityBuilder,
    /** Where a street opens onto another: nothing stands in a junction. */
    private readonly junctions: readonly Rect[],
    private readonly plan: StreetPlan,
  ) {}

  /** In a side street nothing stands within 2 m of another street's mouth: it would close it. */
  private inMouth(s: Street, r: Rect): boolean {
    if (s.kind === "avenue") return false;
    const g: Rect = { x0: r.x0 - 4, y0: r.y0 - 4, x1: r.x1 + 4, y1: r.y1 + 4 };
    return this.plan.streets.some((t) => t !== s && overlap(t, g));
  }

  /** A free stretch `len` long in one of `streets`, or null. `rectsOf` gives every box it would hold at any stage. */
  find(streets: readonly Street[], len: number, rectsOf: (s: Street, a: number) => readonly Rect[]): { s: Street; a: number } | null {
    if (streets.length === 0) return null;
    for (let t = 0; t < 60; t++) {
      const s = this.rng.pick(streets);
      const inner = s.kind === "avenue" ? AVENUE_GAP / 2 : 2;
      const gap = s.kind === "avenue" ? AVENUE_GAP : STREET_GAP;
      const lo = s.loEdge ? EDGE_CLEAR : inner;
      const hi = streetLen(s) - (s.hiEdge ? EDGE_CLEAR : inner) - len;
      if (hi < lo) continue;
      const a = this.rng.int(lo, hi);
      const used = this.used.get(s) ?? [];
      if (used.some(([p, q]) => a < q + gap && a + len > p - gap)) continue;
      const rects = rectsOf(s, a);
      if (rects.some((r) => !this.b.clearOfStart(r) || this.inMouth(s, r) || this.junctions.some((j) => overlap(j, r)) || this.b.standing.some((o) => overlap(o, r)) || this.b.appearing.some((o) => overlap(o, r)))) continue;
      used.push([a, a + len]);
      this.used.set(s, used);
      return { s, a };
    }
    return null;
  }
}

/** The side of `block` at the map edge (its back), else a random one. */
function backOf(rng: Rng, block: Rect): Side[] {
  const edges: Side[] = [];
  if (block.y0 === 0) edges.push("n");
  if (block.x1 === CITY_UNITS) edges.push("e");
  if (block.y1 === CITY_UNITS) edges.push("s");
  if (block.x0 === 0) edges.push("w");
  const rest = (["n", "e", "s", "w"] as const).filter((x) => !edges.includes(x));
  return [...shuffle(rng, edges), ...shuffle(rng, rest)];
}

/** Buildings of one block: 1–3 houses wall to wall along its longer side. Returns their footprints. */
function fillBlock(b: CityBuilder, rng: Rng, block: Rect, first: number): Rect[] {
  const alongX = rectW(block) >= rectH(block);
  const len = alongX ? rectW(block) : rectH(block);
  const n = Math.min(rng.int(1, 3), Math.floor(len / 12));
  const out: Rect[] = [];
  let a = 0;
  for (let i = 0; i < Math.max(1, n); i++) {
    const left = Math.max(1, n) - 1 - i;
    const end = left === 0 ? len : rng.int(a + 12, len - 12 * left);
    out.push(alongX ? { ...block, x0: block.x0 + a, x1: block.x0 + end } : { ...block, y0: block.y0 + a, y1: block.y0 + end });
    a = end;
  }
  out.forEach((r, i) => b.solid(`building_${first + i}`, r, true));
  return out;
}

/** A parking lot: a row of cars nose to its back, a low wall in the middle of the rest. */
function fillLot(b: CityBuilder, rng: Rng, lot: Rect, n: number): void {
  b.prop(1, `parking_lot_${n}`, lot, "lot", "stage1_ground");
  const back = backOf(rng, lot)[0] as Side;
  const alongX = back === "n" || back === "s";
  const len = alongX ? rectW(lot) : rectH(lot);
  const cars = Math.min(4, Math.floor((len - 2) / 8));
  let k = 0;
  for (let i = 0; i < cars; i++) {
    if (rng.int(0, 99) < 20) continue;
    const a = 2 + i * 8;
    const r: Rect = alongX
      ? { x0: lot.x0 + a, x1: lot.x0 + a + CAR_W, y0: back === "n" ? lot.y0 : lot.y1 - CAR_LEN, y1: back === "n" ? lot.y0 + CAR_LEN : lot.y1 }
      : { y0: lot.y0 + a, y1: lot.y0 + a + CAR_W, x0: back === "w" ? lot.x0 : lot.x1 - CAR_LEN, x1: back === "w" ? lot.x0 + CAR_LEN : lot.x1 };
    b.addCover(`lot_${n}_car_${++k}`, r, "car");
  }
  const depth = alongX ? rectH(lot) : rectW(lot);
  const far = CAR_LEN + ((depth - CAR_LEN) >> 1);
  const d = back === "n" || back === "w" ? far : depth - far;
  const half = rng.int(3, 4);
  const mid = len >> 1;
  b.solid(`lot_wall_${n}`, alongX ? { x0: lot.x0 + mid - half, x1: lot.x0 + mid + half, y0: lot.y0 + d, y1: lot.y0 + d + 1 } : { y0: lot.y0 + mid - half, y1: lot.y0 + mid + half, x0: lot.x0 + d, x1: lot.x0 + d + 1 });
}

function groundProps(b: CityBuilder, plan: StreetPlan, blocks: readonly Rect[]): void {
  const { main, north, south } = plan.avenues;
  let n = 0;
  const walk = (r: Rect): void => b.prop(1, `sidewalk_${++n}`, r, "sidewalk", "stage1_ground");
  const strips = (s: Street, d: number): void => {
    for (const k of [...blocks, ...plan.caps]) {
      if (!touches(k, s)) continue;
      const x0 = Math.max(k.x0, s.x0);
      const x1 = Math.min(k.x1, s.x1);
      const y0 = Math.max(k.y0, s.y0);
      const y1 = Math.min(k.y1, s.y1);
      if (k.y1 === s.y0) walk({ x0, x1, y0: s.y0, y1: s.y0 + d });
      else if (k.y0 === s.y1) walk({ x0, x1, y0: s.y1 - d, y1: s.y1 });
      else if (k.x1 === s.x0) walk({ y0, y1, x0: s.x0, x1: s.x0 + d });
      else if (k.x0 === s.x1) walk({ y0, y1, x0: s.x1 - d, x1: s.x1 });
    }
  };
  for (const s of [main, north, south]) strips(s, WALK);
  for (const s of plan.streets) if (s.kind === "street" && streetWidth(s) >= 12) strips(s, 2);
  const cross = (name: string, r: Rect): void => b.prop(1, `crosswalk_${name}`, r, "crosswalk", "stage1_ground");
  cross("north", { x0: north.x0 + WALK, x1: north.x1 - WALK, y0: main.y0 - 3, y1: main.y0 });
  cross("south", { x0: south.x0 + WALK, x1: south.x1 - WALK, y0: main.y1, y1: main.y1 + 3 });
  const lo = Math.min(north.x0, south.x0);
  const hi = Math.max(north.x1, south.x1);
  cross("west", { x0: lo - 3, x1: lo, y0: main.y0 + WALK, y1: main.y1 - WALK });
  cross("east", { x0: hi, x1: hi + 3, y0: main.y0 + WALK, y1: main.y1 - WALK });
  const lane = (name: string, r: Rect): void => b.prop(1, `lane_${name}`, r, "lane", "stage1_ground");
  const cy = main.y0 + 12;
  lane("west", { x0: 2, x1: lo - 4, y0: cy - 0.2, y1: cy + 0.2 });
  lane("east", { x0: hi + 4, x1: CITY_UNITS - 2, y0: cy - 0.2, y1: cy + 0.2 });
  lane("north", { x0: north.x0 + 11.8, x1: north.x0 + 12.2, y0: 1, y1: main.y0 - 4 });
  lane("south", { x0: south.x0 + 11.8, x1: south.x0 + 12.2, y0: main.y1 + 4, y1: CITY_UNITS - 1 });
}

/** Story 11.3 (stages 1–4 objects): curb cars, movers, the bus, police lines, fires, rubble. */
function furnish(b: CityBuilder, rng: Rng, plan: StreetPlan): void {
  const { main, north, south } = plan.avenues;
  const avenues = [main, main, north, south]; // the main avenue is twice as long
  const sides = plan.streets.filter((s) => s.kind === "street");
  const junctions: Rect[] = [
    { x0: north.x0, x1: north.x1, y0: main.y0, y1: main.y0 + 12 },
    { x0: south.x0, x1: south.x1, y0: main.y1 - 12, y1: main.y1 },
  ];
  // Wave 1 needs cover near the open start area: a short barrier on a curb either side of it.
  for (const [i, a] of [rng.int(46, 51), rng.int(83, 88)].entries()) {
    const c = rng.int(0, 1) === 1 ? AVENUE_W - WALK - 1 : WALK;
    b.addCover(`barrier_${i + 1}`, inStreet(main, a, c, a + 6, c + 1), "barrier");
  }
  const slots = new StreetSlots(rng, b, junctions, plan);
  const need = <T>(v: T | null): T => {
    if (v === null) throw new NoRoom();
    return v;
  };
  /** Across an avenue: the curb lane of either side, and the road lane beside it. */
  const curb = (hiSide: boolean): number => (hiSide ? AVENUE_W - WALK - CAR_W : WALK);
  const road = (hiSide: boolean): number => (hiSide ? 11 : 9);

  // Alleys that can fall: nothing opens onto them, so filling one whole never cuts another street off.
  const fallen = shuffle(rng, plan.streets.filter((s) => s.kind === "alley" && !s.joined)).slice(0, RUBBLE_ALLEYS);
  if (fallen.length < RUBBLE_ALLEYS) throw new NoRoom();

  // Stage 2: 2 of 4 curb cars end up in the road.
  for (let i = 1; i <= MOVERS; i++) {
    const hiSide = rng.int(0, 1) === 1;
    const at = need(slots.find(avenues, CAR_LEN, (s, a) => [inStreet(s, a, curb(hiSide), a + CAR_LEN, curb(hiSide) + CAR_W), inStreet(s, a, road(hiSide), a + CAR_LEN, road(hiSide) + CAR_W)]));
    const from = inStreet(at.s, at.a, curb(hiSide), at.a + CAR_LEN, curb(hiSide) + CAR_W);
    const to = inStreet(at.s, at.a, road(hiSide), at.a + CAR_LEN, road(hiSide) + CAR_W);
    b.addCover(`curb_car_${i}`, from, "car");
    const v = { group: "panic_cars_moved", variant: `panic_move_curb_car_${i}`, pick: MOVERS_PICK };
    b.mutate({ name: `curb_car_${i}_leaves_curb`, stage: 2, action: "remove", target: `curb_car_${i}`, r: from, ...v });
    b.mutate({ name: `curb_car_${i}_in_road`, stage: 2, action: "add", kind: "car", r: to, ...v });
  }
  // Two side streets get a police line with a 2 m way round, when there is room; one avenue a half line.
  const line = (name: string, streets: readonly Street[], gap: number): void => {
    const hiSide = rng.int(0, 1) === 1;
    const rect = (s: Street, a: number): Rect => (hiSide ? inStreet(s, a, gap, a + 1, streetWidth(s)) : inStreet(s, a, 0, a + 1, streetWidth(s) - gap));
    const at = slots.find(streets, 1, (s, a) => [rect(s, a)]);
    if (at) b.mutate({ name, stage: 2, action: "add", kind: "barrier", r: rect(at.s, at.a) });
  };
  line("police_line_1", sides, 4);
  line("police_line_2", sides, 4);
  line("police_line_3", [north, south], 12);

  // Stage 3: 2 of 3 parked cars catch fire. They stand in the side streets, off everyone's only way.
  /** Side streets: flush with the wall, or 1 m off it where there is a sidewalk. */
  const parkAt = (s: Street, hiSide: boolean, w: number): number => {
    const off = streetWidth(s) >= 12 ? 2 : 0;
    return hiSide ? streetWidth(s) - off - w : off;
  };
  for (let i = 1; i <= FIRES; i++) {
    const hiSide = rng.int(0, 1) === 1;
    const rect = (s: Street, a: number): Rect => inStreet(s, a, parkAt(s, hiSide, CAR_W), a + CAR_LEN, parkAt(s, hiSide, CAR_W) + CAR_W);
    const at = need(slots.find(sides, CAR_LEN, (s, a) => [rect(s, a)]));
    const r = rect(at.s, at.a);
    b.addCover(`street_car_${i}`, r, "car");
    b.mutate({ name: `fire_street_car_${i}_ignites`, stage: 3, action: "ignite", target: `street_car_${i}`, r, group: "breakdown_car_fire", variant: `fire_street_car_${i}`, pick: FIRES_PICK });
  }
  // The bus, when an avenue still has room, and more parked cars.
  if (rng.int(0, 99) < 60) {
    const hiSide = rng.int(0, 1) === 1;
    const rect = (s: Street, a: number): Rect => inStreet(s, a, hiSide ? 15 : 4, a + 20, hiSide ? 20 : 9);
    const at = slots.find(avenues, 20, (s, a) => [rect(s, a)]);
    if (at) b.addCover("bus_hull", rect(at.s, at.a), "bus");
  }
  const extra = rng.int(2, 4);
  for (let i = 1; i <= extra; i++) {
    const hiSide = rng.int(0, 1) === 1;
    const rect = (s: Street, a: number): Rect => {
      const c = s.kind === "avenue" ? curb(hiSide) : parkAt(s, hiSide, CAR_W);
      return inStreet(s, a, c, a + CAR_LEN, c + CAR_W);
    };
    const at = slots.find([...avenues, ...sides], CAR_LEN, (s, a) => [rect(s, a)]);
    if (at) b.addCover(`parked_car_${i}`, rect(at.s, at.a), "car");
  }
  {
    const rect = (s: Street, a: number): Rect => inStreet(s, a, 9, a + 2, 15);
    const at = slots.find(avenues, 2, (s, a) => [rect(s, a)]);
    if (at) b.addCover("sandbags_1", rect(at.s, at.a), "sandbags", 3);
  }
  // Stage 4: one alley of three falls, wall to wall over its whole length (a dead end up to its closed end).
  fallen.forEach((s, i) => b.mutate({ name: `rubble_alley_${i + 1}`, stage: 4, action: "block", r: { x0: s.x0, y0: s.y0, x1: s.x1, y1: s.y1 }, group: "ruins_alley", variant: `ruins_alley_${i + 1}`, pick: 1 }));
  for (let i = 1; i <= PILES; i++) {
    const hiSide = rng.int(0, 1) === 1;
    const rect = (s: Street, a: number): Rect => {
      const c = s.kind === "avenue" ? (hiSide ? AVENUE_W - WALK - 3 : WALK) : parkAt(s, hiSide, 3);
      return inStreet(s, a, c, a + 4, c + 3);
    };
    const at = slots.find([...avenues, ...sides], 4, (s, a) => [rect(s, a)]);
    if (at) b.mutate({ name: `rubble_pile_${i}`, stage: 4, action: "block", r: rect(at.s, at.a) });
  }
  const centre: Rect = { x0: 70, y0: 70, x1: 70, y1: 70 };
  for (const k of ["concrete", "brick", "slab"]) b.mutate({ name: `ruins_look_${k}`, stage: 4, action: "look", r: centre, group: "ruins_look", variant: `ruins_look_${k}`, pick: 1 });
  for (const k of ["haze", "fog_bank", "ash", "flood"]) b.mutate({ name: `collapse_${k}`, stage: 5, action: "look", r: centre, group: "collapse_style", variant: `collapse_${k}`, pick: 1 });
}

/**
 * Check D by construction: while a 15 × 15 m square holds nothing at stage 1, a 2 m barrier goes near its
 * middle, off the avenues' roadway (the Behemoth's way) and 2 m from everything else.
 */
function fillOpenSquares(b: CityBuilder, rng: Rng, plan: StreetPlan): void {
  const N = 30;
  const road = [plan.avenues.main, plan.avenues.north, plan.avenues.south].map((s): Rect => (s.axis === "x" ? { x0: s.x0, x1: s.x1, y0: s.y0 + WALK + 1, y1: s.y1 - WALK - 1 } : { y0: s.y0, y1: s.y1, x0: s.x0 + WALK + 1, x1: s.x1 - WALK - 1 }));
  const allowed = (r: Rect): boolean => {
    if (r.x0 < 0 || r.y0 < 0 || r.x1 > CITY_UNITS || r.y1 > CITY_UNITS || !b.clearOfStart(r) || road.some((s) => overlap(s, r))) return false;
    const g: Rect = { x0: r.x0 - 4, y0: r.y0 - 4, x1: r.x1 + 4, y1: r.y1 + 4 };
    // Its own wall or lot edge may be closer than 2 m only when it stands flush against it.
    return !b.appearing.some((o) => overlap(o, g)) && !b.standing.some((o) => overlap(o, r) || (overlap(o, g) && !touches(o, r)));
  };
  let n = 0;
  for (let y = 0; y + N <= CITY_UNITS; y += 2) {
    for (let x = 0; x + N <= CITY_UNITS; x += 2) {
      const sq: Rect = { x0: x, y0: y, x1: x + N, y1: y + N };
      if (b.standing.some((o) => overlap(o, sq))) continue;
      for (let t = 0; t < 80; t++) {
        const alongX = rng.int(0, 1) === 1;
        const w = alongX ? 4 : 1;
        const h = alongX ? 1 : 4;
        const x0 = x + rng.int(6, N - 6 - w);
        const y0 = y + rng.int(6, N - 6 - h);
        const r: Rect = { x0, y0, x1: x0 + w, y1: y0 + h };
        if (!allowed(r)) continue;
        b.addCover(`barrier_${++n + 2}`, r, "barrier");
        break;
      }
    }
  }
}

function placeSpawns(b: CityBuilder, rng: Rng, plan: StreetPlan, buildings: readonly Rect[]): void {
  const { main, north, south } = plan.avenues;
  const END = CITY_UNITS / 2 - 0.5;
  // Stage 1: every street end at the map edge.
  b.spawn("street_west", 0.5, m(main.y0 + 12), "street", 1, "y");
  b.spawn("street_east", END, m(main.y0 + 12), "street", 1, "y");
  b.spawn("street_north", m(north.x0 + 12), 0.5, "street", 1, "x");
  b.spawn("street_south", m(south.x0 + 12), END, "street", 1, "x");
  let n = 0;
  for (const s of plan.streets) {
    const mid = s.axis === "x" ? m(s.y0 + s.y1) / 2 : m(s.x0 + s.x1) / 2;
    const kind = s.kind === "alley" ? "alley" : "street";
    for (const lo of [true, false]) {
      if (!(lo ? s.loEdge : s.hiEdge)) continue;
      const e = lo ? 0.5 : END;
      n++;
      if (s.axis === "x") b.spawn(`${kind}_end_${n}`, e, mid, kind, 1, "y");
      else b.spawn(`${kind}_end_${n}`, mid, e, kind, 1, "x");
    }
  }
  const free = (x: number, y: number, axis: "x" | "y"): boolean => {
    if ((x - 70) * (x - 70) + (y - 70) * (y - 70) < SPAWN_CENTRE_D2) return false;
    if (x < 6 || y < 6 || x > CITY_UNITS - 6 || y > CITY_UNITS - 6) return false;
    for (const s of b.spawnPoints) if ((s.x * 2 - x) * (s.x * 2 - x) + (s.y * 2 - y) * (s.y * 2 - y) < 100) return false;
    return b.spawnFits(x, y, axis);
  };
  const inQuarter = (q: number, x: number, y: number): boolean => x < 70 === (q % 2 === 0) && y < 70 === q < 2;
  /** One spawn in quarter q of the map; the quarter rule is dropped after 60 misses. */
  const wall = (name: string, kind: "window" | "breach", stage: number, q: number): void => {
    for (let t = 0; t < 160; t++) {
      const r = rng.pick(buildings);
      const side = rng.int(0, 3);
      const alongX = side < 2;
      const lo = (alongX ? r.x0 : r.y0) + 3;
      const hi = (alongX ? r.x1 : r.y1) - 3;
      if (hi < lo) continue;
      const a = rng.int(lo, hi);
      const x = alongX ? a : side === 2 ? r.x0 - 1.2 : r.x1 + 1.2;
      const y = alongX ? (side === 0 ? r.y0 - 1.2 : r.y1 + 1.2) : a;
      if ((t < 60 && !inQuarter(q, x, y)) || !free(x, y, alongX ? "x" : "y")) continue;
      b.spawn(name, m(x), m(y), kind, stage, alongX ? "x" : "y");
      return;
    }
    throw new NoRoom();
  };
  const streets = [main, north, south, ...plan.streets.filter((s) => s.kind === "street")];
  const manhole = (name: string, stage: number, q: number): void => {
    for (let t = 0; t < 160; t++) {
      const s = rng.pick(streets);
      const p = inStreet(s, rng.int(4, streetLen(s) - 4), rng.int(4, streetWidth(s) - 4), 0, 0);
      if ((t < 60 && !inQuarter(q, p.x0, p.y0)) || !free(p.x0, p.y0, s.axis)) continue;
      b.spawn(name, m(p.x0), m(p.y0), "manhole", stage, s.axis);
      return;
    }
    throw new NoRoom();
  };
  const turn = rng.int(0, 3);
  for (let i = 0; i < 4; i++) wall(`window_${i + 1}`, "window", 2, (i + turn) % 4);
  for (let i = 0; i < 4; i++) manhole(`manhole_${i + 1}`, 2, (i + turn) % 4);
  for (let i = 0; i < 4; i++) wall(`window_${i + 5}`, "window", 3, (i + turn) % 4);
  for (let i = 0; i < 4; i++) manhole(`manhole_${i + 5}`, 3, (i + turn) % 4);
  for (let i = 0; i < 2; i++) wall(`breach_${i + 1}`, "breach", 4, (i * 3 + turn) % 4);
}

function placeEvents(b: CityBuilder, rng: Rng, plan: StreetPlan): void {
  const { main, north, south } = plan.avenues;
  const laneY: Rect = { x0: 0, x1: CITY_UNITS, y0: main.y0 + WALK, y1: main.y1 - WALK };
  b.lane("lane_main_eastbound", laneY, "e");
  b.lane("lane_main_westbound", laneY, "w");
  if (north.x0 === south.x0) {
    // Only a crossing has a street that spans the map north to south.
    const laneX: Rect = { x0: north.x0 + WALK, x1: north.x1 - WALK, y0: 0, y1: CITY_UNITS };
    b.lane("lane_cross_southbound", laneX, "s");
    b.lane("lane_cross_northbound", laneX, "n");
  }
  const streets = [main, main, north, south, ...plan.streets.filter((s) => s.kind === "street")];
  const place = (kind: "crate" | "survivor" | "safe", count: number): void => {
    for (let i = 1; i <= count; i++) {
      let done = false;
      for (let t = 0; t < 120 && !done; t++) {
        const s = rng.pick(streets);
        const p = inStreet(s, rng.int(5, streetLen(s) - 5), rng.int(3, streetWidth(s) - 3), 0, 0);
        const x = p.x0;
        const y = p.y0;
        if ((x - 70) * (x - 70) + (y - 70) * (y - 70) > SPOT_RANGE * SPOT_RANGE || !b.spotFits(x, y)) continue;
        if (b.eventSpots.some((o) => (o.x * 2 - x) * (o.x * 2 - x) + (o.y * 2 - y) * (o.y * 2 - y) < 36)) continue;
        b.spot(`${kind}_${i}`, kind, x, y);
        done = true;
      }
      if (!done) throw new NoRoom();
    }
  };
  b.spot("evac_pad", "evac_pad", 70, 70);
  place("crate", 10);
  place("survivor", 8);
  place("safe", 6);
}

/** Lit shop fronts (sidewalk strips nothing ever lands on) and the loose debris of stages 2–5. */
function dress(b: CityBuilder, rng: Rng, plan: StreetPlan, buildings: readonly Rect[]): void {
  const { main, north, south } = plan.avenues;
  let n = 0;
  for (const r of shuffle(rng, [...buildings])) {
    for (const s of [main, north, south]) {
      if (n >= 6 || !touches(r, s)) continue;
      let strip: Rect;
      if (s.axis === "x") strip = { x0: Math.max(r.x0, s.x0) + 1, x1: Math.min(r.x1, s.x1) - 1, y0: r.y1 === s.y0 ? s.y0 : s.y1 - WALK, y1: r.y1 === s.y0 ? s.y0 + WALK : s.y1 };
      else strip = { y0: Math.max(r.y0, s.y0) + 1, y1: Math.min(r.y1, s.y1) - 1, x0: r.x1 === s.x0 ? s.x0 : s.x1 - WALK, x1: r.x1 === s.x0 ? s.x0 + WALK : s.x1 };
      if (rectW(strip) <= 0 || rectH(strip) <= 0 || Math.max(rectW(strip), rectH(strip)) < 8) continue;
      if (b.standing.some((o) => overlap(o, strip)) || b.appearing.some((o) => overlap(o, strip))) continue;
      b.prop(1, `shopfront_${++n}`, strip, "shopfront", "stage1_shopfronts");
      break;
    }
  }
  const streets = [main, north, south, ...plan.streets.filter((s) => s.kind === "street")];
  for (const [stage, debris, spills] of [[2, 3, 0], [3, 5, 1], [4, 9, 4], [5, 10, 7]] as const) {
    for (let i = 1; i <= debris + spills; i++) {
      const s = rng.pick(streets);
      const kind = i <= debris ? "debris" : "spill";
      const p = inStreet(s, rng.int(2, streetLen(s) - 5), rng.int(1, streetWidth(s) - 4), 0, 0);
      const r: Rect = { x0: p.x0, y0: p.y0, x1: p.x0 + rng.int(2, 3), y1: p.y0 + rng.int(1, 2) };
      if (b.standing.some((o) => overlap(o, r)) || b.appearing.some((o) => overlap(o, r))) continue;
      b.prop(stage, `stage${stage}_${kind}_${i}`, r, kind);
    }
  }
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    for (const v of Object.values(value)) deepFreeze(v);
    Object.freeze(value);
  }
  return value;
}

/** One street of a generated city, in metres: what the art draws lanes, lamps and gutters along (Story 11.6). */
export interface CityStreet {
  readonly kind: Street["kind"];
  readonly axis: "x" | "y";
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}
const streetsOfCity = new WeakMap<DistrictMap, readonly CityStreet[]>();
/** The streets of a generated city (the avenue, its two arms, then side streets and alleys); null for a drawn map. */
export const cityStreets = (map: DistrictMap): readonly CityStreet[] | null => streetsOfCity.get(map) ?? null;

/**
 * The city of `citySeed`, or null when its plan has no room for a part every city needs (such a seed is
 * never accepted: `pickCity`). Not checked here: `checkCity` judges it, on the server only.
 */
export function generateCity(citySeed: number, generatorVersion: number = CITY_GENERATOR_VERSION): DistrictMap | null {
  if (generatorVersion !== CITY_GENERATOR_VERSION) throw new Error(`generateCity: generator version ${generatorVersion}, this build has ${CITY_GENERATOR_VERSION}`);
  if (!Number.isInteger(citySeed) || citySeed < 0 || citySeed >= CITY_SEED_COUNT) throw new Error(`generateCity: city seed ${citySeed} out of range`);
  const rng = createRng(streamSeed(citySeed, "city"));
  const b = new CityBuilder();
  let plan: StreetPlan;
  try {
    plan = planStreets(rng);
    const blocks = shuffle(rng, [...plan.blocks]);
    // Story 11.4: one gas station.
    let gas: Rect | null = null;
    for (const block of blocks) {
      const back = backOf(rng, block).find((s) => GAS_STATION.fits(block, s));
      if (!back) continue;
      gas = block;
      GAS_STATION.build(b, rng, block, back);
      break;
    }
    if (!gas) return null;
    const lots = rng.int(1, 2);
    let lot = 0;
    const buildings: Rect[] = [];
    for (const block of blocks) {
      if (block === gas) continue;
      if (lot < lots && Math.min(rectW(block), rectH(block)) >= 18) {
        fillLot(b, rng, block, ++lot);
        continue;
      }
      buildings.push(...fillBlock(b, rng, block, buildings.length + 1));
    }
    plan.caps.forEach((r, i) => b.solid(`dead_end_${i + 1}`, r, true));
    groundProps(b, plan, plan.blocks);
    furnish(b, rng, plan);
    fillOpenSquares(b, rng, plan);
    placeSpawns(b, rng, plan, buildings);
    placeEvents(b, rng, plan);
    dress(b, rng, plan, buildings);
  } catch (e) {
    if (e instanceof NoRoom) return null;
    throw e;
  }
  const bossEntries: BossEntry[] = b.spawnPoints.slice(0, 4).map((s) => ({ name: s.name, x: s.x, y: s.y }));
  const body = {
    name: RANDOM_CITY,
    widthM: m(CITY_UNITS),
    heightM: m(CITY_UNITS),
    spawnPoints: b.spawnPoints,
    solids: b.solids,
    cover: b.cover,
    hazards: b.hazards,
    stages: b.stages,
    decay: b.decay,
    decayVariants: b.decayVariants,
    eventSpots: b.eventSpots,
    stampedeLanes: b.stampedeLanes,
    bossEntries,
  };
  const map = deepFreeze({ ...body, version: fnv1a32(canonicalJson(body)).toString(16).padStart(8, "0") });
  // beside the map, not in it: the art reads it, the rules and the map's version don't
  const { main, north, south } = plan.avenues;
  streetsOfCity.set(map, Object.freeze([main, north, south, ...plan.streets].map((s) => Object.freeze({ kind: s.kind, axis: s.axis, minX: m(s.x0), minY: m(s.y0), maxX: m(s.x1), maxY: m(s.y1) }))));
  return map;
}
