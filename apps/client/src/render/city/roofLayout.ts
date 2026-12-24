import type { MapBox } from "@topdown/shared";
import { MAP_PX_PER_M, type Dressing } from "./dressing";
import { rng } from "./drawCity";

/**
 * Story 9.24: what stands on one roof, as data (metres, map space). Split out of `downtownTake.ts › roofFurniture` with
 * the same random draws in the same order, so the painter draws what it always drew (`tools/art/cityPixels.ts hash`)
 * and the moving parts (`RoofLifeView`) sit exactly on the painted ones. Pure: the building's box and the dressing.
 */
const P = MAP_PX_PER_M;

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}
export interface RoofLayout {
  readonly name: string;
  /** The building's footprint. */
  readonly box: Rect;
  /** The parapet's width. */
  readonly parapet: number;
  /** The water tank: centre and radius. */
  readonly tank: { readonly x: number; readonly y: number; readonly r: number } | null;
  /** The plant room beside a tank or skylights, and its height. */
  readonly plant: (Rect & { readonly hM: number; readonly col: string }) | null;
  readonly skylights: readonly Rect[];
  /** The painted roof letters' area, or null. */
  readonly sign: Rect | null;
  /** The HVAC boxes, each with a fan (`fanOf`). */
  readonly units: readonly Rect[];
  /** The vent pipes' centres (the pipe is `VENT_R` wide). */
  readonly vents: readonly { readonly x: number; readonly y: number }[];
}
export const VENT_R = 0.11;

/** The fan of an HVAC box: its centre and radius. */
export const fanOf = (u: Rect): { x: number; y: number; r: number } => ({ x: u.x + u.w * 0.62, y: u.y + u.h / 2, r: Math.min(u.w, u.h) * 0.32 });

interface PxRect {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** The game's own roof-unit placement (`drawCity.ts › placeAll`, same random stream): the units stay where they are. */
function placeAll(R: () => number, ix: number, iy: number, iw: number, ih: number, n: number, minW: number, maxW: number, avoid: PxRect[]): PxRect[] {
  const out = avoid.slice();
  for (let t = 0; t < n * 30 && out.length < n + avoid.length; t++) {
    const w = minW + R() * (maxW - minW);
    const h = w * (0.55 + R() * 0.5);
    const x = ix + R() * (iw - w);
    const y = iy + R() * (ih - h);
    if (out.some((o) => x < o.x + o.w + 8 && x + w + 8 > o.x && y < o.y + o.h + 8 && y + h + 8 > o.y)) continue;
    out.push({ x, y, w, h });
  }
  return out.slice(avoid.length);
}
const inM = (r: PxRect): Rect => ({ x: r.x / P, y: r.y / P, w: r.w / P, h: r.h / P });

export function roofLayoutOf(b: Rect & { readonly name: string }, d: Dressing): RoofLayout {
  // in map px, like the game, then converted
  const R = rng(b.name);
  const X = b.x * P;
  const Y = b.y * P;
  const Wp = b.w * P;
  const Hp = b.h * P;
  const pad = Math.min(6, Wp / 6, Hp / 6);
  const ix = X + pad;
  const iy = Y + pad;
  const iw = Wp - 2 * pad;
  const ih = Hp - 2 * pad;
  const feature = d.roofFeature[b.name];
  // consume the game's stream exactly as `drawCity.ts › building` does before placing units
  if (feature !== "metal") {
    for (let i = 0; i < (iw * ih) / 40; i++) {
      R();
      R();
      R();
    }
    for (let i = 0; i < 5; i++) {
      R();
      R();
      R();
      R();
      R();
    }
  }
  const avoid: PxRect[] = [];
  let tank: RoofLayout["tank"] = null;
  let plant: RoofLayout["plant"] = null;
  const skylights: Rect[] = [];
  if (feature === "tank") {
    const tx = (ix + iw * 0.7) / P;
    const ty = (iy + ih * 0.25) / P;
    tank = { x: tx, y: ty, r: 18 / P };
    avoid.push({ x: tx * P - 26, y: ty * P - 26, w: 52, h: 52 });
    const u = { x: ix + 18, y: iy + ih - 70, w: 46, h: 40 };
    plant = { ...inM(u), hM: 2.4, col: "#6f6c66" };
    avoid.push(u);
  }
  if (feature === "skylights") {
    const u = { x: ix + 30, y: iy + 40, w: 70, h: 56 };
    plant = { ...inM(u), hM: 3, col: "#6d7176" };
    avoid.push(u);
    for (let q = 0; q < 3; q++) {
      const s = { x: ix + 130, y: iy + 120 + q * 46, w: 80, h: 30 };
      skylights.push(inM(s));
      avoid.push(s);
    }
  }
  let sign: Rect | null = null;
  if (d.signs[b.name]) {
    const sy = Hp > Wp * 1.2 ? Y + Hp * 0.3 : Y + Hp * 0.62;
    const s = { x: X + Wp / 2 - 80, y: sy - 22, w: 160, h: 44 };
    sign = inM(s);
    avoid.push(s);
  }
  const m = 16;
  const n = Math.round((iw * ih) / 9000);
  let units: Rect[] = [];
  const vents: { x: number; y: number }[] = [];
  if (iw > 2 * m + 40 && ih > 2 * m + 40) {
    units = placeAll(R, ix + m, iy + m, iw - 2 * m, ih - 2 * m, n, 18, 34, avoid).map(inM);
    for (let i = 0; i < 4; i++) {
      const x = (ix + m + R() * (iw - 2 * m)) / P;
      const y = (iy + m + R() * (ih - 2 * m)) / P;
      vents.push({ x, y });
    }
  }
  return { name: b.name, box: { x: b.x, y: b.y, w: b.w, h: b.h }, parapet: Math.min(0.32, b.w / 12), tank, plant, skylights, sign, units, vents };
}

/** A map box as the painter's building box. */
export const buildingBox = (b: MapBox): Rect & { name: string } => ({ x: b.minX, y: b.minY, w: b.maxX - b.minX, h: b.maxY - b.minY, name: b.name });
