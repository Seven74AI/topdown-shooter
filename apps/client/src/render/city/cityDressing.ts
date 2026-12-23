import { cityStreets, shopfrontsOf, type CityStreet, type DistrictMap, type MapBox } from "@topdown/shared";
import { rng } from "./drawCity";
import { DOWNTOWN_DRESSING, MAP_PX_PER_M, dressingFor, type CarStyle, type Dressing } from "./dressing";

/**
 * Story 11.6: the dressing of a generated city, made from the map alone (its version is the seed), so every phone
 * dresses the same city the same way. Gameplay never reads it.
 *
 * DESIGN BRIEF (`dead-city-model`): the same old downtown as 9.2, grown by another planner. Everything follows from the
 * streets: lamps stand on the kerb and lean over the road, drains sit in the gutters, tall blocks stand on the avenues
 * and low ones in the side streets, a shop's name is painted on the roof over its lit front, and the roofs only wear
 * Downtown's six approved decks.
 */
const P = MAP_PX_PER_M;
/** Lamp spacing along an avenue / a side street (m) and the most lamps in a city (each has a drop-out disc). */
const LAMP_STEP_AVENUE_M = 11;
const LAMP_STEP_STREET_M = 15;
const MAX_LAMPS = 26;
/** The lamp head sits this far inside the kerb (Downtown's 0.2 m). */
const LAMP_IN_M = 0.2;
const DRAIN_STEP_M = 13;
/** Landmark roofs stay landmarks: at most this many water tanks and skylight blocks in a city. */
const MAX_TANKS = 3;
const MAX_SKYLIGHTS = 3;
/** Shop names by roof width: the painted letters are about 0.72 m wide each. */
const SIGNS = ["MART", "DINER", "PAWN", "BAR", "LAUNDRY", "HARDWARE", "BOOKS", "PIZZA", "RADIO", "TAILOR", "BANK", "HOTEL"] as const;
const LETTER_M = 0.72;
const SHOP_LIGHTS: readonly (readonly [string, number])[] = [
  ["255,196,120", 0.75],
  ["255,190,120", 0.35],
  ["255,150,110", 0.75],
  ["200,220,255", 0.35],
  ["210,235,255", 0.7],
];
const NEON = ["255,60,80", "90,220,255"] as const;

/** The caved corner's outline from a roof's north-east corner (Downtown's diner), in metres. */
const CAVED = [-4, 0, 0, 0, 0, 5, -0.5, 4.3, -1, 4.6, -1.3, 3.6, -2, 3.4, -2.4, 2.5, -3.1, 2.4, -3.3, 1.4, -3.8, 1] as const;

/** Any box in metres (a street has no name). */
type Area = Omit<MapBox, "name">;
const inBox = (b: Area, x: number, y: number): boolean => x >= b.minX && x <= b.maxX && y >= b.minY && y <= b.maxY;
const wOf = (b: Area): number => b.maxX - b.minX;
const hOf = (b: Area): number => b.maxY - b.minY;
export const isPump = (name: string): boolean => name.startsWith("gas_pump");
export const isLowWall = (name: string): boolean => name.startsWith("lot_wall");

/** A street's sidewalk depth (m): 2 on the avenues, 1 on side streets of 6 m or more, none on the rest. */
export function walkOf(s: CityStreet): number {
  if (s.kind === "avenue") return 2;
  return s.kind === "street" && (s.axis === "x" ? hOf(s) : wOf(s)) >= 6 ? 1 : 0;
}

function lampsOf(map: DistrictMap, streets: readonly CityStreet[]): { at: [number, number][]; dir: [number, number][] } {
  const walks = (map.stages[0] ?? []).filter((p) => p.kind === "sidewalk");
  const at: [number, number][] = [];
  const dir: [number, number][] = [];
  for (const s of streets) {
    const walk = walkOf(s);
    if (walk === 0) continue;
    const x = s.axis === "x";
    const step = s.kind === "avenue" ? LAMP_STEP_AVENUE_M : LAMP_STEP_STREET_M;
    const from = x ? s.minX : s.minY;
    const to = x ? s.maxX : s.maxY;
    let side = 0;
    for (let t = from + step * 0.4; t < to - 1; t += step, side ^= 1) {
      const c = x ? (side ? s.maxY - walk + LAMP_IN_M : s.minY + walk - LAMP_IN_M) : side ? s.maxX - walk + LAMP_IN_M : s.minX + walk - LAMP_IN_M;
      const px = x ? t : c;
      const py = x ? c : t;
      if (at.length >= MAX_LAMPS || !walks.some((w) => px > w.minX + 0.15 && px < w.maxX - 0.15 && py > w.minY + 0.15 && py < w.maxY - 0.15)) continue;
      at.push([px * P, py * P]);
      const d = side ? -1 : 1;
      dir.push(x ? [0, d] : [d, 0]);
    }
  }
  return { at, dir };
}

function drainsOf(streets: readonly CityStreet[], inRoad: (x: number, y: number) => boolean): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (const s of streets) {
    const walk = walkOf(s);
    if (walk === 0) continue;
    const x = s.axis === "x";
    for (let t = (x ? s.minX : s.minY) + 6; t < (x ? s.maxX : s.maxY) - 2; t += DRAIN_STEP_M) {
      const low = out.length % 2 === 0;
      const c = x ? (low ? s.minY + walk + 0.1 : s.maxY - walk - 0.1) : low ? s.minX + walk + 0.1 : s.maxX - walk - 0.1;
      if (inRoad(x ? t : c, x ? c : t)) out.push([(x ? t : c) * P, (x ? c : t) * P, x ? 0 : 1]);
    }
  }
  return out;
}

const cache = new WeakMap<DistrictMap, Dressing>();
/** The dressing of any map: Downtown's own, a generated city's (from its version), or none. */
export function dressingOf(map: DistrictMap): Dressing {
  const streets = cityStreets(map);
  if (!streets) return dressingFor(map.name);
  let d = cache.get(map);
  if (!d) cache.set(map, (d = dressCity(map, streets)));
  return d;
}

function dressCity(map: DistrictMap, streets: readonly CityStreet[]): Dressing {
  const R = rng(`city_dressing_${map.version}`);
  const pick = <T>(a: readonly T[]): T => a[Math.floor(R() * a.length)] as T;
  const buildings = map.solids.filter((s) => !isPump(s.name) && !isLowWall(s.name));
  const walks = (map.stages[0] ?? []).filter((p) => p.kind === "sidewalk");
  const fronts = shopfrontsOf(map);
  const avenues = streets.filter((s) => s.kind === "avenue");
  const touching = (b: Area, s: Area): boolean => b.minX <= s.maxX && b.maxX >= s.minX && b.minY <= s.maxY && b.maxY >= s.minY;

  const heightByName: Record<string, number> = {};
  const roofFeature: Record<string, "tank" | "skylights" | "metal"> = {};
  const roofLike: Record<string, string> = {};
  const signs: Record<string, string> = {};
  const names = [...SIGNS] as string[];
  const decks = ["nw_corner_shop", "sw_diner", "nw_apartments", "se_offices", "se_warehouse"];
  /** A deck no neighbour already wears (they share a wall). */
  const deckFor = (b: Area, from: readonly string[]): string => {
    const near = buildings.filter((q) => roofLike[q.name] !== undefined && touching(q, b)).map((q) => roofLike[q.name]);
    const free = from.filter((k) => !near.includes(k));
    return pick(free.length > 0 ? free : from);
  };
  const count = (f: string): number => Object.values(roofFeature).filter((v) => v === f).length;
  for (const b of buildings) {
    const w = wOf(b);
    const h = hOf(b);
    const onAvenue = avenues.some((s) => touching(b, s));
    if (b.name === "gas_kiosk") {
      heightByName[b.name] = 4;
      roofLike[b.name] = "gas_kiosk";
      signs[b.name] = w >= 8 * LETTER_M ? "FUEL 24H" : "FUEL";
      continue;
    }
    // tall blocks on the avenues, low ones behind; a shallow building is never tall
    heightByName[b.name] = Math.min(Math.min(w, h) < 5 ? 6 : 18, Math.round(onAvenue ? 7 + R() * 11 : 4 + R() * 6));
    const front = fronts.some((f) => touching(b, f));
    if (w >= 8 && h >= 7 && R() < (onAvenue ? 0.2 : 0.55)) {
      roofLike[b.name] = "se_warehouse";
      roofFeature[b.name] = "metal";
    } else if (count("skylights") < MAX_SKYLIGHTS && w >= 9 && h >= 9 && R() < 0.45) {
      roofLike[b.name] = "se_offices";
      roofFeature[b.name] = "skylights";
    } else if (count("tank") < MAX_TANKS && w >= 5.5 && h >= 7 && R() < 0.35) {
      roofLike[b.name] = "nw_apartments";
      roofFeature[b.name] = "tank";
    } else {
      roofLike[b.name] = deckFor(b, decks.slice(0, 4));
      const fit = names.findIndex((n) => n.length * LETTER_M + 0.8 <= w);
      if (front && fit >= 0 && h >= 5) signs[b.name] = names.splice(Math.min(names.length - 1, fit + Math.floor(R() * 2)), 1)[0] as string;
    }
    const s = signs[b.name];
    if (s && s.length * LETTER_M + 0.8 > w) delete signs[b.name];
  }

  const shopLight: Record<string, readonly [string, number]> = {};
  const neon: [number, number, number, number, string, number][] = [];
  for (const f of fronts) {
    shopLight[f.name] = pick(SHOP_LIGHTS);
    if (neon.length < 3 && R() < 0.4) neon.push([((f.minX + f.maxX) / 2) * P, ((f.minY + f.maxY) / 2) * P, wOf(f) >= hOf(f) ? 65 : 20, wOf(f) >= hOf(f) ? 20 : 65, pick(NEON), 0.32]);
  }
  // window light of a few buildings that have no shop: along the face that touches a sidewalk
  const spill: [number, number, number, number, number, number, string, number][] = [];
  for (const w of walks) {
    if (spill.length >= 5 || R() < 0.45 || fronts.some((f) => touching(f, w))) continue;
    const b = buildings.find((q) => touching(q, w));
    if (!b) continue;
    const col = pick(["255,190,120", "200,220,255"]);
    const x0 = Math.max(b.minX, w.minX) * P;
    const x1 = Math.min(b.maxX, w.maxX) * P;
    const y0 = Math.max(b.minY, w.minY) * P;
    const y1 = Math.min(b.maxY, w.maxY) * P;
    if (x1 - x0 > P) spill.push(b.maxY <= w.minY ? [x0, y0, x1, y0, 0, 1, col, 0.28] : [x0, y1, x1, y1, 0, -1, col, 0.28]);
    else if (y1 - y0 > P) spill.push(b.maxX <= w.minX ? [x0, y0, x0, y1, 1, 0, col, 0.28] : [x1, y0, x1, y1, -1, 0, col, 0.28]);
  }

  const blocked = [...map.solids, ...walks];
  const inRoad = (x: number, y: number): boolean => x > 0 && y > 0 && x < map.widthM && y < map.heightM && !blocked.some((b) => inBox(b, x, y));
  const lamps = lampsOf(map, streets);
  // the car with its lights on: one that points right, as the light cone does
  const lit = map.cover.find((c) => c.kind === "car" && c.name.startsWith("street_car") && wOf(c) > hOf(c));
  const cars: Record<string, CarStyle> = lit ? { [lit.name]: { front: "right", variant: 4 } } : {};

  // two caved corners (the Ruins one, then the Collapse one), on the corner nearest the map's middle
  const ruinedRoofs = [...buildings]
    .filter((b) => wOf(b) >= 6 && hOf(b) >= 7 && !signs[b.name] && roofFeature[b.name] !== "tank")
    .sort((a, b) => Math.hypot((a.minX + a.maxX) / 2 - map.widthM / 2, (a.minY + a.maxY) / 2 - map.heightM / 2) - Math.hypot((b.minX + b.maxX) / 2 - map.widthM / 2, (b.minY + b.maxY) / 2 - map.heightM / 2))
    .slice(0, 2)
    .map((b, i) => {
      const right = (b.minX + b.maxX) / 2 < map.widthM / 2;
      const down = (b.minY + b.maxY) / 2 < map.heightM / 2;
      const k = Math.min(1, (wOf(b) * 0.5) / 4, (hOf(b) * 0.5) / 5);
      const poly = CAVED.map((v, j) => (j % 2 === 0 ? (right ? b.maxX + v * k : b.minX - v * k) : down ? b.maxY - v * k : b.minY + v * k));
      return { poly, stage: 4 + i, seed: 111 + i * 10 };
    });

  const floodPuddles: [number, number, number, number][] = [];
  for (let i = 0; i < 60 && floodPuddles.length < 8; i++) {
    const s = pick(streets);
    const x = s.minX + R() * wOf(s);
    const y = s.minY + R() * hOf(s);
    const long = 1.4 + R() * 2.6;
    const across = 0.7 + R() * 0.4;
    const [rx, ry] = s.axis === "x" ? [long, across] : [across, long];
    // the whole puddle lies on the road, never up a wall
    if (inRoad(x, y) && !map.solids.some((b) => x + rx > b.minX && x - rx < b.maxX && y + ry > b.minY && y - ry < b.maxY)) floodPuddles.push([x, y, rx, ry]);
  }

  return Object.freeze({
    ...DOWNTOWN_DRESSING,
    heightByName,
    signs,
    roofFeature,
    roofLike,
    pumps: map.solids.filter((s) => isPump(s.name)).map((s) => s.name),
    walls: map.solids.filter((s) => isLowWall(s.name)).map((s) => s.name),
    cars,
    alleys: streets.filter((s) => s.kind === "alley").map((s) => [s.minX * P, s.minY * P, wOf(s) * P, hOf(s) * P] as const),
    lamps: lamps.at,
    lampDirs: lamps.dir,
    flickerLamp: lamps.at.length > 2 ? Math.floor(R() * lamps.at.length) : -1,
    spill,
    shopLight,
    neon,
    // the zombies' manholes are real covers
    manholes: map.spawnPoints.filter((p) => p.kind === "manhole").map((p) => [p.x * P, p.y * P] as const),
    drains: drainsOf(streets, inRoad),
    runningCar: lit?.name ?? "",
    canopy: "gas_canopy",
    busSkidY: [],
    busGlass: null,
    ruinedRoofs,
    floodPuddles,
  });
}
